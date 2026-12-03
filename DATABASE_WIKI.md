# Gerai Nino — Database Schema & API Manual

> **Database**: SQLite (`/root/data/gerai-nino.db`)  
> **API Base**: `http://localhost:3001/api` (Next.js 14 App Router)  
> **Updated**: 2026-12-03

---

## 1. Database Schema

### 1.1 Tables Overview

| Table | Purpose | Rows (approx) |
|-------|---------|---------------|
| `stock` | Master barang (produk + consumable) | 7 |
| `stock_movement` | Log pergerakan stok (IN/OUT) | ~50 |
| `harga` | Daftar harga jual (variants & packages) | 6 |
| `transaksi` | Header penjualan | ~15 |
| `transaksi_items` | Detail item per transaksi | ~25 |
| `pembelian` | Header pembelian stok | - |
| `pembelian_items` | Detail item pembelian | - |
| `shifts` | Shift kasir (open/close) | - |
| `shift_audit` | Audit log shift | - |

---

### 1.2 Table Definitions

#### `stock` — Master Barang
```sql
CREATE TABLE stock (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,                    -- "Rice Cup", "Donat"
  category TEXT NOT NULL CHECK (category IN ('produk', 'consumable')),
  type TEXT NOT NULL CHECK (type IN ('stock', 'non-stock')),
  unit TEXT NOT NULL DEFAULT 'pcs',             -- pcs, box, pack, kg, liter
  current_qty INTEGER NOT NULL DEFAULT 0,       -- Real-time quantity
  min_qty INTEGER NOT NULL DEFAULT 0,           -- Alert threshold
  harga_beli INTEGER DEFAULT 0,                 -- Cost price (optional)
  harga_jual INTEGER DEFAULT 0,                 -- Sale price (optional)
  is_active INTEGER NOT NULL DEFAULT 1,         -- 1=active, 0=inactive
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  initial_qty INTEGER NOT NULL DEFAULT 0
);
```

**Indexes**: `idx_stock_category_type`, `idx_stock_active`

**Current Data**:
| id | name | category | type | current_qty | harga_jual |
|---|---|---|---|---|---|
| 33 | Donat | produk | stock | 23 | 0 |
| 34 | Dimsum | produk | stock | 2 | 0 |
| 35 | Nasi Tim | produk | non-stock | -6 | 0 |
| 36 | Dus besar | consumable | stock | 9 | 0 |
| 37 | Dus kecil | consumable | stock | 4 | 0 |
| 38 | Styrofoam | consumable | stock | 9 | 0 |
| 39 | Rice Cup | consumable | stock | 1 | 0 |

> **Key Rules**:
> - `type = 'stock'` → **kurangi stok** saat transaksi (via trigger)
> - `type = 'non-stock'` → **tidak kurangi stok** (Nasi Tim)
> - `category` hanya untuk grouping UI, tidak affect logic stok

---

#### `stock_movement` — Log Pergerakan Stok
```sql
CREATE TABLE stock_movement (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stock_id INTEGER NOT NULL,                    -- FK → stock.id
  movement_type TEXT NOT NULL CHECK (movement_type IN ('in', 'out')),
  quantity INTEGER NOT NULL,                    -- Jumlah pcs
  reference_type TEXT NOT NULL CHECK (reference_type IN (
    'pembelian', 'transaksi', 'adjustment', 'retur', 'rusak', 'lainnya'
  )),
  reference_id INTEGER,                         -- transaksi.id, pembelian.id, etc
  reference_note TEXT,
  unit_cost INTEGER DEFAULT 0,                  -- Harga per unit saat movement
  total_cost INTEGER DEFAULT 0,                 -- quantity * unit_cost
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  created_by TEXT DEFAULT 'system',
  FOREIGN KEY (stock_id) REFERENCES stock(id) ON DELETE RESTRICT
);
```

**Indexes**: `idx_stock_movement_stock_id`, `idx_stock_movement_waktu`, `idx_stock_movement_ref`

**Triggers**: Auto-update `stock.current_qty` on INSERT/DELETE

---

#### `harga` — Daftar Harga Jual (Variants)
```sql
CREATE TABLE harga (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT UNIQUE NOT NULL,                    -- "Donat toping /6"
  harga INTEGER NOT NULL,                       -- Harga jual
  satuan TEXT NOT NULL DEFAULT 'pcs',           -- pcs, paket, cup
  isi INTEGER NOT NULL DEFAULT 1,               -- Multiplier: /6=6, /12=12, /3=3
  tipe TEXT NOT NULL DEFAULT 'stock' CHECK (tipe IN ('stock', 'non-stock')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  category TEXT NOT NULL DEFAULT 'produk' CHECK (category IN ('produk', 'consumable'))
);
```

**Indexes**: `idx_harga_nama`, `idx_harga_active`

**Current Data**:
| id | nama | harga | satuan | isi | tipe | category |
|---|---|---|---|---|---|---|
| 1 | Donat polos/gula | 3000 | pcs | 1 | stock | produk |
| 2 | Donat toping | 5000 | pcs | 1 | stock | produk |
| 3 | Donat toping /6 | 23000 | paket | 6 | stock | produk |
| 4 | Donat toping /12 | 45000 | paket | 12 | stock | produk |
| 5 | Dimsum /3 | 10000 | paket | 3 | stock | produk |
| 6 | Nasi Tim | 10000 | cup | 1 | non-stock | produk |

> **Package Multiplier Logic**: `isi` field + trigger `CASE` on `item_name LIKE '%/12%'` etc.

---

#### `transaksi` — Header Penjualan
```sql
CREATE TABLE transaksi (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id TEXT UNIQUE NOT NULL,              -- "TX-20261128-001"
  customer TEXT NOT NULL,
  waktu TEXT NOT NULL,                          -- "YYYY-MM-DD HH:MM:SS"
  phone TEXT NOT NULL,                          -- Payment method: Cash, QRIS, Transfer
  address TEXT NOT NULL,                        -- "Gerai Nino (WIB)"
  total INTEGER NOT NULL,
  photo TEXT,                                   -- URL foto struk
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN (
    'pending', 'completed', 'cancelled', 'refunded'
  )),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  payment_method TEXT NOT NULL DEFAULT 'Cash' CHECK (payment_method IN (
    'QRIS', 'Cash', 'ShopeePay', 'Dana', 'GoPay'
  )),
  shift_id INTEGER REFERENCES shifts(id)
);
```

**Indexes**: `idx_transaksi_invoice`, `idx_transaksi_waktu`, `idx_transaksi_status`, `idx_transaksi_shift`

---

#### `transaksi_items` — Detail Item Transaksi
```sql
CREATE TABLE transaksi_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaksi_id INTEGER NOT NULL,
  stock_id INTEGER,                             -- NULL for non-stock items
  item_name TEXT NOT NULL,                      -- "Donat toping /6"
  category TEXT NOT NULL,                       -- "produk" / "consumable"
  type TEXT NOT NULL,                           -- "stock" / "non-stock"
  qty INTEGER NOT NULL,                         -- Jumlah paket (1 paket = isi pcs)
  unit_price INTEGER NOT NULL,                  -- Harga per paket
  subtotal INTEGER NOT NULL,                    -- qty * unit_price
  FOREIGN KEY (transaksi_id) REFERENCES transaksi(id) ON DELETE CASCADE
);
```

**Indexes**: `idx_transaksi_items_transaksi`, `idx_transaksi_items_stock`

**Trigger**: `trg_transaksi_items_after_insert` → Insert ke `stock_movement` dengan multiplier:
```sql
CASE 
  WHEN NEW.item_name LIKE '%/12%' THEN NEW.qty * 12
  WHEN NEW.item_name LIKE '%/6%'  THEN NEW.qty * 6
  WHEN NEW.item_name LIKE '%/3%'  THEN NEW.qty * 3
  ELSE NEW.qty
END
```

---

#### `pembelian` & `pembelian_items` — Pembelian Stok
```sql
CREATE TABLE pembelian (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id TEXT UNIQUE NOT NULL,
  supplier TEXT NOT NULL,
  waktu TEXT NOT NULL,
  total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN (
    'ordered', 'received', 'cancelled'
  )),
  note TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE pembelian_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pembelian_id INTEGER NOT NULL,
  stock_id INTEGER NOT NULL,
  item_name TEXT NOT NULL,
  qty INTEGER NOT NULL,
  unit_cost INTEGER NOT NULL,
  subtotal INTEGER NOT NULL,
  FOREIGN KEY (pembelian_id) REFERENCES pembelian(id) ON DELETE CASCADE,
  FOREIGN KEY (stock_id) REFERENCES stock(id) ON DELETE RESTRICT
);
```

**Trigger**: `trg_pembelian_items_after_insert` → `stock_movement` type='in', reference_type='pembelian'

---

#### `shifts` & `shift_audit` — Shift Kasir
```sql
CREATE TABLE shifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shift_date TEXT NOT NULL,
  shift_number INTEGER NOT NULL,
  opened_at TEXT NOT NULL,
  closed_at TEXT,
  opened_by TEXT NOT NULL,
  closed_by TEXT,
  cash_total INTEGER DEFAULT 0,
  qris_total INTEGER DEFAULT 0,
  transfer_total INTEGER DEFAULT 0,
  status TEXT DEFAULT 'open',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(shift_date, shift_number)
);

CREATE TABLE shift_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shift_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  reason TEXT,
  actor TEXT,
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## 2. API Reference

### 2.1 Base URL
```
http://localhost:3001/api
```

### 2.2 Common Response Format
```json
{
  "success": true,
  "data": [...],
  "error": null
}
```

Error:
```json
{
  "success": false,
  "data": null,
  "error": "Error message"
}
```

---

### 2.3 Stock API

#### `GET /api/stock` — List All Stock
**Query**: `?active=true` (default), `?category=produk|consumable`

**Response**:
```json
{
  "success": true,
  "data": [
    {
      "id": 33,
      "name": "Donat",
      "category": "produk",
      "type": "stock",
      "unit": "pcs",
      "current_qty": 23,
      "min_qty": 0,
      "harga_beli": 0,
      "harga_jual": 0,
      "is_active": 1,
      "created_at": "2026-11-28T...",
      "updated_at": "2026-12-03T...",
      "initial_qty": 100
    }
  ]
}
```

#### `GET /api/stock/[id]` — Get Single Stock
**Response**: Single stock object (same structure)

#### `POST /api/stock` — Create Stock
**Body**:
```json
{
  "name": "Donat Baru",
  "category": "produk",
  "type": "stock",
  "unit": "pcs",
  "current_qty": 50,
  "min_qty": 10,
  "harga_beli": 2000,
  "harga_jual": 5000
}
```

#### `PATCH /api/stock/[id]` — Update Stock
**Body**: Partial update (any fields above)

#### `DELETE /api/stock/[id]` — Deactivate Stock (soft delete)
Sets `is_active = 0`

#### `GET /api/stock/movement` — List Stock Movements
**Query**: `?stock_id=33`, `?from=2026-12-01`, `?to=2026-12-31`, `?type=in|out`

#### `POST /api/stock/movement` — Manual Adjustment
**Body**:
```json
{
  "stock_id": 33,
  "movement_type": "in",
  "quantity": 10,
  "reference_type": "adjustment",
  "reference_note": "Koreksi stok fisik",
  "unit_cost": 2000
}
```

---

### 2.4 Harga API

#### `GET /api/harga` — List All Prices
**Query**: `?active=true`, `?category=produk|consumable`

**Response**:
```json
{
  "success": true,
  "data": [
    {
      "id": 3,
      "nama": "Donat toping /6",
      "harga": 23000,
      "satuan": "paket",
      "isi": 6,
      "tipe": "stock",
      "is_active": 1,
      "created_at": "2026-11-28T...",
      "updated_at": "2026-12-03T...",
      "category": "produk"
    }
  ]
}
```

#### `POST /api/harga` — Create Price
**Body**:
```json
{
  "nama": "Donat toping /24",
  "harga": 85000,
  "satuan": "paket",
  "isi": 24,
  "tipe": "stock",
  "category": "produk"
}
```

#### `PATCH /api/harga/[id]` — Update Price
#### `DELETE /api/harga/[id]` — Deactivate Price

---

### 2.5 Penjualan (Transaksi) API

#### `GET /api/penjualan` — List Transactions
**Query**: `?shift_id=6`, `?from=2026-12-01`, `?to=2026-12-31`, `?status=completed`

**Response**:
```json
{
  "success": true,
  "data": [
    {
      "id": 76,
      "invoice_id": "TX-20261203-001",
      "customer": "Walk-in",
      "waktu": "2026-12-03 14:30:00",
      "phone": "Cash",
      "address": "Gerai Nino (WIB)",
      "total": 33000,
      "photo": null,
      "status": "completed",
      "created_at": "2026-12-03T...",
      "updated_at": "2026-12-03T...",
      "payment_method": "Cash",
      "shift_id": 6,
      "items": [
        {
          "id": 101,
          "transaksi_id": 76,
          "stock_id": 33,
          "item_name": "Donat toping /6",
          "category": "produk",
          "type": "stock",
          "qty": 1,
          "unit_price": 23000,
          "subtotal": 23000
        },
        {
          "id": 102,
          "transaksi_id": 76,
          "stock_id": 39,
          "item_name": "Rice Cup",
          "category": "consumable",
          "type": "stock",
          "qty": 1,
          "unit_price": 10000,
          "subtotal": 10000
        }
      ]
    }
  ]
}
```

#### `POST /api/penjualan` — Create Transaction
**Body**:
```json
{
  "customer": "Walk-in",
  "payment_method": "Cash",
  "items": [
    { "stock_id": 33, "item_name": "Donat toping /6", "qty": 1, "unit_price": 23000 },
    { "stock_id": 39, "item_name": "Rice Cup", "qty": 2, "unit_price": 5000 }
  ]
}
```

**Logic**:
- Auto-generates `invoice_id` (TX-YYYYMMDD-NNN)
- Inserts to `transaksi` + `transaksi_items`
- Trigger `trg_transaksi_items_after_insert` → `stock_movement` OUT dengan multiplier
- `stock.current_qty` auto-decrement via trigger

#### `GET /api/penjualan/[id]` — Get Transaction Detail
#### `PATCH /api/penjualan/[id]` — Update Transaction
**Body**:
```json
{
  "customer": "Updated Name",
  "payment_method": "QRIS",
  "items": [
    { "id": 101, "stock_id": 33, "item_name": "Donat toping /6", "qty": 2, "unit_price": 23000 },
    { "stock_id": 34, "item_name": "Dimsum /3", "qty": 1, "unit_price": 10000 }
  ]
}
```
**Logic**: 
- Reverse old stock movements (DELETE from stock_movement where reference_id=transaksi_id)
- Insert new items → new stock_movement OUT
- Update transaksi total

#### `DELETE /api/penjualan/[id]` — Cancel Transaction
Sets status = 'cancelled', reverses stock movements

---

### 2.6 Shifts API

#### `GET /api/shifts` — List Shifts
**Query**: `?status=open|closed`, `?date=2026-12-03`

#### `POST /api/shifts` — Open New Shift
**Body**:
```json
{
  "shift_date": "2026-12-03",
  "shift_number": 1,
  "opened_by": "Kasir A"
}
```

#### `PATCH /api/shifts/[id]` — Close Shift
**Body**:
```json
{
  "closed_by": "Kasir A",
  "cash_total": 500000,
  "qris_total": 300000,
  "transfer_total": 100000
}
```

---

### 2.7 Pembelian API

#### `GET /api/pembelian` — List Purchases
#### `POST /api/pembelian` — Create Purchase
**Body**:
```json
{
  "invoice_id": "PO-20261203-001",
  "supplier": "Supplier ABC",
  "items": [
    { "stock_id": 33, "item_name": "Donat", "qty": 100, "unit_cost": 2000 },
    { "stock_id": 36, "item_name": "Dus besar", "qty": 50, "unit_cost": 500 }
  ]
}
```
**Logic**: Insert pembelian + pembelian_items → trigger → stock_movement IN → stock.current_qty increment

---

## 3. Frontend Dropdown Logic (PenjualanForm.tsx)

### 3.1 Data Sources
```typescript
// 2 API calls
const stockRes = await fetch("/api/stock");      // 7 items
const hargaRes = await fetch("/api/harga");      // 6 items
```

### 3.2 Merge Logic (Client-side)
```typescript
const merged = [];

// 1. All stock items (base entries)
for (const s of stockData) {
  merged.push({
    id: s.id,
    name: s.name,
    isProduk: s.type === 'stock',
    unit_price: s.harga_jual || 0,
    current_qty: s.current_qty,
    stock_id: s.id,
    isi: 1
  });
}

// 2. All harga variants (package entries)
for (const h of hargaData) {
  const stockName = h.nama.split(' /')[0].split(' ')[0].toLowerCase();
  const matchingStock = stockData.find(s => s.name.toLowerCase().includes(stockName));
  
  merged.push({
    id: h.id + 1000,              // Offset to avoid collision
    name: h.nama,                  // "Donat toping /6"
    isProduk: h.tipe === 'stock',  // Track stock via stock_id
    unit_price: h.harga,           // Package price
    current_qty: matchingStock?.current_qty,
    stock_id: matchingStock?.id,   // Link to stock master
    isi: h.isi                     // 6, 12, 3
  });
}
```

### 3.3 Result: 13 Dropdown Options
| Label | value | stock_id | isProduk | isi | Notes |
|---|---|---|---|---|---|
| Donat (Stok: 23) | Donat | 33 | true | 1 | Base stock |
| Donat toping /6 | Donat toping /6 | 33 | true | 6 | Package |
| Donat toping /12 | Donat toping /12 | 33 | true | 12 | Package |
| Donat polos/gula | Donat polos/gula | null | true | 1 | No stock tracking |
| Dimsum (Stok: 2) | Dimsum | 34 | true | 1 | Base stock |
| Dimsum /3 | Dimsum /3 | 34 | true | 3 | Package |
| Dus besar (Stok: 9) | Dus besar | 36 | true | 1 | Consumable |
| Dus kecil (Stok: 4) | Dus kecil | 37 | true | 1 | Consumable |
| Styrofoam (Stok: 9) | Styrofoam | 38 | true | 1 | Consumable |
| Rice Cup (Stok: 1) | Rice Cup | 39 | true | 1 | Consumable |
| Nasi Tim | Nasi Tim | null | false | 1 | Non-stock |

> **Rule**: `stock_id` exists → kurangi stok. `stock_id: null` → tidak kurangi stok.

---

## 4. Stock Deduction Rules

| Item | Category | Type | Stock Tracked? | Multiplier |
|---|---|---|---|---|
| Donat | produk | stock | ✅ | 1 |
| Donat toping /6 | produk | stock | ✅ (via Donat id:33) | 6 |
| Donat toping /12 | produk | stock | ✅ (via Donat id:33) | 12 |
| Dimsum | produk | stock | ✅ | 1 |
| Dimsum /3 | produk | stock | ✅ (via Dimsum id:34) | 3 |
| Nasi Tim | produk | non-stock | ❌ | 1 |
| Rice Cup | consumable | stock | ✅ | 1 |
| Dus besar | consumable | stock | ✅ | 1 |
| Dus kecil | consumable | stock | ✅ | 1 |
| Styrofoam | consumable | stock | ✅ | 1 |

**Trigger Logic** (`trg_transaksi_items_after_insert`):
```sql
INSERT INTO stock_movement (stock_id, movement_type, quantity, ...)
VALUES (
  NEW.stock_id,
  'out',
  CASE 
    WHEN NEW.item_name LIKE '%/12%' THEN NEW.qty * 12
    WHEN NEW.item_name LIKE '%/6%'  THEN NEW.qty * 6
    WHEN NEW.item_name LIKE '%/3%'  THEN NEW.qty * 3
    ELSE NEW.qty
  END,
  'transaksi', NEW.transaksi_id, 0, 0, 'system'
);
```

---

## 5. Common Operations

### 5.1 Check Current Stock (CLI)
```bash
sqlite3 /root/data/gerai-nino.db "SELECT name, current_qty FROM stock WHERE is_active=1;"
```

### 5.2 Check Stock Movements
```bash
sqlite3 /root/data/gerai-nino.db "
SELECT sm.waktu, s.name, sm.movement_type, sm.quantity, sm.reference_type, sm.reference_id
FROM stock_movement sm
JOIN stock s ON sm.stock_id = s.id
ORDER BY sm.waktu DESC LIMIT 20;
"
```

### 5.3 Manual Stock Adjustment
```bash
sqlite3 /root/data/gerai-nino.db "
INSERT INTO stock_movement (stock_id, movement_type, quantity, reference_type, reference_note, created_by)
VALUES (33, 'in', 10, 'adjustment', 'Koreksi manual', 'admin');
"
```

### 5.4 View Transaction with Items
```bash
sqlite3 /root/data/gerai-nino.db "
SELECT t.invoice_id, t.customer, t.waktu, t.total,
       ti.item_name, ti.qty, ti.unit_price, ti.subtotal, ti.stock_id
FROM transaksi t
JOIN transaksi_items ti ON t.id = ti.transaksi_id
WHERE t.id = 76;
"
```

---

## 6. Troubleshooting

### 6.1 Stock Not Decreasing
**Check**:
1. `stock.type = 'stock'` for the item
2. `transaksi_items.stock_id` is NOT NULL
3. Trigger `trg_transaksi_items_after_insert` exists
4. `stock_movement` has new row with `movement_type='out'`

### 6.2 Wrong Quantity Deducted
**Check**:
- `item_name` in `transaksi_items` contains `/6`, `/12`, `/3` for packages
- Trigger `CASE` matches the pattern correctly

### 6.3 Dropdown Missing Variants
**Check**:
- `/api/harga` returns all active variants
- Frontend merge logic finds matching stock via fuzzy match (`split(' /')[0]`)

### 6.4 Dev Server Cache Issues
```bash
cd /root/next-dashboard-ui
rm -rf .next
npm run dev -- -p 3001
```

---

## 7. Deployment Notes

- **DB Path**: `/root/data/gerai-nino.db` (persistent volume)
- **Port**: 3001 (dev), 3000 (prod)
- **Process Manager**: systemd / PM2 for production
- **Auto-restart**: Configure systemd with `Restart=always`
- **Backup**: Daily SQLite backup via cron

```bash
# Backup script
sqlite3 /root/data/gerai-nino.db ".backup /root/backups/gerai-nino-$(date +%F).db"
```

---

*Generated from live database & codebase. Update when schema changes.*