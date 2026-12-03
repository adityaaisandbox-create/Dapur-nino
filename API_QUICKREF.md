# API Quick Reference Card

## Base URL
```
http://192.168.131.100:3001/api
```

---

## Stock
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/stock` | List all stock |
| GET | `/stock/33` | Get stock by ID |
| POST | `/stock` | Create stock |
| PATCH | `/stock/33` | Update stock |
| DELETE | `/stock/33` | Deactivate stock |
| GET | `/stock/movement` | List movements |
| POST | `/stock/movement` | Manual adjustment |

---

## Harga (Prices)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/harga` | List all prices |
| GET | `/harga/3` | Get price by ID |
| POST | `/harga` | Create price |
| PATCH | `/harga/3` | Update price |
| DELETE | `/harga/3` | Deactivate price |

---

## Penjualan (Transactions)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/penjualan` | List transactions |
| GET | `/penjualan?shift_id=6` | Filter by shift |
| POST | `/penjualan` | Create transaction |
| GET | `/penjualan/76` | Get transaction detail |
| PATCH | `/penjualan/76` | Update transaction |
| DELETE | `/penjualan/76` | Cancel transaction |

**Create Transaction Body**:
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

---

## Shifts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/shifts` | List shifts |
| POST | `/shifts` | Open shift |
| PATCH | `/shifts/6` | Close shift |

---

## Pembelian (Purchases)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/pembelian` | List purchases |
| POST | `/pembelian` | Create purchase |

**Create Purchase Body**:
```json
{
  "invoice_id": "PO-20261203-001",
  "supplier": "Supplier ABC",
  "items": [
    { "stock_id": 33, "item_name": "Donat", "qty": 100, "unit_cost": 2000 }
  ]
}
```

---

## cURL Examples

```bash
# List stock
curl http://localhost:3001/api/stock | jq '.data[] | {name, current_qty, type}'

# Create transaction
curl -X POST http://localhost:3001/api/penjualan \
  -H "Content-Type: application/json" \
  -d '{"customer":"Test","payment_method":"Cash","items":[{"stock_id":33,"item_name":"Donat toping /6","qty":1,"unit_price":23000}]}'

# Check stock movements
curl "http://localhost:3001/api/stock/movement?stock_id=33" | jq '.data[] | {waktu, movement_type, quantity, reference_type}'

# Open shift
curl -X POST http://localhost:3001/api/shifts \
  -H "Content-Type: application/json" \
  -d '{"shift_date":"2026-12-03","shift_number":1,"opened_by":"Kasir A"}'
```

---

## Stock ID Reference

| ID | Name | Category | Type | Tracks Stock |
|---|---|---|---|---|
| 33 | Donat | produk | stock | ✅ |
| 34 | Dimsum | produk | stock | ✅ |
| 35 | Nasi Tim | produk | non-stock | ❌ |
| 36 | Dus besar | consumable | stock | ✅ |
| 37 | Dus kecil | consumable | stock | ✅ |
| 38 | Styrofoam | consumable | stock | ✅ |
| 39 | Rice Cup | consumable | stock | ✅ |

---

## Package Multipliers

| Harga Item | isi | Multiplier | Maps to Stock |
|---|---|---|---|
| Donat toping /6 | 6 | ×6 | Donat (id:33) |
| Donat toping /12 | 12 | ×12 | Donat (id:33) |
| Dimsum /3 | 3 | ×3 | Dimsum (id:34) |
| Nasi Tim | 1 | ×1 | (none) |
| Donat polos/gula | 1 | ×1 | (none) |

---

## Status Codes

| Code | Meaning |
|---|---|
| 200 | Success |
| 201 | Created |
| 400 | Bad Request |
| 404 | Not Found |
| 500 | Server Error |

---

## Error Format
```json
{
  "success": false,
  "data": null,
  "error": "Descriptive error message"
}
```