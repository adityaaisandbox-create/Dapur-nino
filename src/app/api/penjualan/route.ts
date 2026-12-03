import { NextRequest, NextResponse } from 'next/server';
import { getDb, initDb } from '@/lib/db/schema';

export async function GET(req: NextRequest) {
  try {
    await initDb();
    const db = await getDb();

    // Get current active shift (priority 1: all=true)
    const searchParams = req.nextUrl.searchParams;
    const shiftParam = searchParams.get('shift_id');

    let targetShiftId = null;

    if (shiftParam === 'all') {
      // Show all transactions
      targetShiftId = null;
    } else if (shiftParam && !isNaN(Number(shiftParam))) {
      // Specific shift ID requested
      targetShiftId = Number(shiftParam);
    } else {
      // Default: only current active shift
      const today = new Date().toLocaleString('en-CA', { timeZone: 'Asia/Jakarta' }).split(',')[0];
      const currentShift = await db.get(
        `SELECT id FROM shifts WHERE shift_date = ? AND status = 'open' ORDER BY shift_number DESC LIMIT 1`,
        [today]
      );
      targetShiftId = currentShift?.id || null;
    }

    let sql = `
      SELECT t.*, 
        GROUP_CONCAT(i.item_name || ':' || i.qty || ':' || i.unit_price || ':' || i.category || ':' || i.type || ':' || COALESCE(i.stock_id, '')) as items_list
      FROM transaksi t
      LEFT JOIN transaksi_items i ON t.id = i.transaksi_id
    `;

    if (targetShiftId) {
      sql += ` WHERE t.shift_id = ?`;
    }

    sql += ` GROUP BY t.id ORDER BY t.waktu DESC`;

    const params = targetShiftId ? [targetShiftId] : [];
    const transaksi = await db.all(sql, params);

    const result = transaksi.map((t: any) => ({
      id: t.id,
      invoiceId: t.invoice_id,
      customer: t.customer,
      waktu: t.waktu,
      phone: t.phone,
      payment_method: t.payment_method,
      address: t.address,
      total: t.total,
      photo: t.photo,
      status: t.status,
      updated_at: t.updated_at,
      shift_id: t.shift_id,
      items: t.items_list ? t.items_list.split(',').map((s: string) => {
        const parts = s.split(':');
        const name = parts[0];
        const qty = parseInt(parts[1]);
        const price = parseInt(parts[2]);
        const category = parts[3];
        const type = parts[4];
        const stock_id = parts[5] ? parseInt(parts[5]) : null;
        const isProduk = category === 'produk'; // produk = has stock, consumable = no stock
        return { name, qty, unit_price: price, isProduk, stock_id };
      }) : [],
    }));

    return NextResponse.json({ data: result });
  } catch (error) {
    console.error('GET /api/penjualan error:', error);
    return NextResponse.json({ error: 'Failed to fetch transactions' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await initDb();
    const db = await getDb();

    const body = await req.json();
    const { invoiceId, customer, waktu, phone, payment_method, address, total, photo, items } = body;

    if (!invoiceId || !customer || !waktu || !address || !total || !items || !Array.isArray(items)) {
      return NextResponse.json({ error: 'Missing required fields: invoiceId, customer, waktu, address, total, items' }, { status: 400 });
    }

    const validPaymentMethods = ['QRIS', 'Cash', 'ShopeePay', 'Dana', 'GoPay'];
    if (payment_method && !validPaymentMethods.includes(payment_method)) {
      return NextResponse.json({ error: 'Invalid payment_method. Must be one of: QRIS, Cash, ShopeePay, Dana, GoPay' }, { status: 400 });
    }

    // Validate stock availability for produk (isProduk: true) items
    for (const item of items) {
      const isProduk = item.isProduk ?? (item.category === 'produk');
      if (isProduk && item.stock_id) {
        const stock = await db.get('SELECT current_qty, name FROM stock WHERE id = ?', [item.stock_id]);
        if (!stock) {
          return NextResponse.json({ error: `Stock item not found: ${item.name}` }, { status: 400 });
        }
        if (stock.current_qty < item.qty) {
          return NextResponse.json({ error: `Stok tidak cukup untuk ${stock.name}: tersedia ${stock.current_qty}, butuh ${item.qty}` }, { status: 400 });
        }
      }
    }

    // Start transaction
    await db.run('BEGIN TRANSACTION');

    try {
      // Get current open shift - REQUIRED
      const today = new Date().toLocaleString('en-CA', { timeZone: 'Asia/Jakarta' }).split(',')[0];
      const currentShift = await db.get(
        `SELECT id FROM shifts WHERE shift_date = ? AND status = 'open' ORDER BY shift_number DESC LIMIT 1`,
        [today]
      );

      if (!currentShift) {
        await db.run('ROLLBACK');
        return NextResponse.json({ 
          error: 'SHIFT_REQUIRED', 
          message: 'Tidak bisa membuat transaksi. Buka shift terlebih dahulu di halaman Shift & Rekap.' 
        }, { status: 400 });
      }

      const result = await db.run(
        `INSERT INTO transaksi (invoice_id, customer, waktu, phone, payment_method, address, total, photo, status, shift_id)
         VALUES (?, ?, ?, '', ?, ?, ?, ?, 'completed', ?)`,
        [invoiceId, customer, waktu, payment_method || 'Cash', address, total, photo || null, currentShift?.id || null]
      );

      const transaksiId = result.lastID;

      for (const item of items) {
        const isProduk = item.isProduk ?? (item.category === 'produk');
        const category = item.category ?? (isProduk ? 'produk' : 'consumable');
        const type = item.type ?? (isProduk ? 'stock' : 'non-stock');
        await db.run(
          `INSERT INTO transaksi_items (transaksi_id, stock_id, item_name, category, type, qty, unit_price, subtotal)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            transaksiId,
            item.stock_id ?? null,
            item.name,
            category,
            type,
            item.qty,
            item.unit_price || 0,
            item.subtotal || (item.qty * (item.unit_price || 0))
          ]
        );
      }

      await db.run('COMMIT');
      return NextResponse.json({ id: transaksiId, invoiceId }, { status: 201 });
    } catch (err) {
      await db.run('ROLLBACK');
      throw err;
    }
  } catch (error: unknown) {
    console.error('POST /api/penjualan error:', error);
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
      return NextResponse.json({ error: 'Invoice ID already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create transaction' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await initDb();
    const db = await getDb();

    const body = await req.json();
    const { id, invoiceId, customer, waktu, phone, payment_method, address, total, photo, status, items } = body;

    if (!id) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 });
    }

    const validPaymentMethods = ['QRIS', 'Cash', 'ShopeePay', 'Dana', 'GoPay'];
    if (payment_method && !validPaymentMethods.includes(payment_method)) {
      return NextResponse.json({ error: 'Invalid payment_method. Must be one of: QRIS, Cash, ShopeePay, Dana, GoPay' }, { status: 400 });
    }

    const existing = await db.get('SELECT * FROM transaksi WHERE id = ?', [id]);
    if (!existing) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    // Concurrency check: compare updated_at timestamp
    const expectedUpdatedAt = body._expectedUpdatedAt;
    if (expectedUpdatedAt && existing.updated_at !== expectedUpdatedAt) {
      return NextResponse.json({ 
        error: 'CONFLICT', 
        message: 'Data sudah diubah oleh user lain. Silakan refresh halaman dan coba lagi.',
        serverData: {
          id: existing.id,
          invoiceId: existing.invoice_id,
          customer: existing.customer,
          waktu: existing.waktu,
          phone: existing.phone,
          payment_method: existing.payment_method,
          address: existing.address,
          total: existing.total,
          photo: existing.photo,
          status: existing.status,
          updated_at: existing.updated_at
        }
      }, { status: 409 });
    }

    await db.run('BEGIN TRANSACTION');
    try {
      // Get old transaction items
      const oldItems = await db.all(
        'SELECT * FROM transaksi_items WHERE transaksi_id = ?',
        [id]
      );

      // Reverse old movements (if completed)
      if (existing.status === 'completed') {
        for (const item of oldItems) {
          if (item.type === 'stock' && item.qty > 0) {
            await db.run(
              `INSERT INTO stock_movement (stock_id, movement_type, quantity, reference_type, reference_id, unit_cost, total_cost, created_by)
               VALUES (?, 'in', ?, 'transaksi', ?, ?, ?, 'system')`,
              [item.stock_id, item.qty, id, item.unit_cost, item.qty * item.unit_cost]
            );
          }
        }
      }

      // Update main transaction
      const updates: string[] = [];
      const params: any[] = [];

      if (invoiceId !== undefined) {
        updates.push('invoice_id = ?');
        params.push(invoiceId);
      }
      if (customer !== undefined) {
        updates.push('customer = ?');
        params.push(customer);
      }
      if (waktu !== undefined) {
        updates.push('waktu = ?');
        params.push(waktu);
      }
      if (phone !== undefined) {
        updates.push('phone = ?');
        params.push(phone);
      }
      if (payment_method !== undefined) {
        updates.push('payment_method = ?');
        params.push(payment_method);
      }
      if (address !== undefined) {
        updates.push('address = ?');
        params.push(address);
      }
      if (total !== undefined) {
        updates.push('total = ?');
        params.push(total);
      }
      if (photo !== undefined) {
        updates.push('photo = ?');
        params.push(photo);
      }
      if (status !== undefined) {
        updates.push('status = ?');
        params.push(status);
      }

      if (updates.length > 0 || items) {
        updates.push('updated_at = CURRENT_TIMESTAMP');
        params.push(id);

        await db.run(
          `UPDATE transaksi SET ${updates.join(', ')} WHERE id = ?`,
          params
        );
      }

      // Delete old items
      await db.run('DELETE FROM transaksi_items WHERE transaksi_id = ?', [id]);

      // Insert new items if provided
      if (items && Array.isArray(items)) {
        // Validate stock availability first (if transaction will be completed)
        const newStatus = status || existing.status;
        if (newStatus === 'completed') {
          for (const item of items) {
            const isProduk = item.isProduk ?? (item.category === 'produk');
            if (isProduk && item.stock_id) {
              const stock = await db.get('SELECT current_qty, name FROM stock WHERE id = ?', [item.stock_id]);
              if (!stock) {
                throw new Error(`Stock item not found: ${item.name}`);
              }
              if (stock.current_qty < item.qty) {
                throw new Error(`Stok tidak cukup untuk ${stock.name}: tersedia ${stock.current_qty}, butuh ${item.qty}`);
              }
            }
          }
        }

        for (const item of items) {
          const isProduk = item.isProduk ?? (item.category === 'produk');
          const category = item.category ?? (isProduk ? 'produk' : 'consumable');
          const type = item.type ?? (isProduk ? 'stock' : 'non-stock');
          await db.run(
            `INSERT INTO transaksi_items (transaksi_id, stock_id, item_name, category, type, qty, unit_price, subtotal)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              item.stock_id ?? null,
              item.name,
              category,
              type,
              item.qty,
              item.unit_price || 0,
              item.subtotal || (item.qty * (item.unit_price || 0))
            ]
          );
        }
      }

      await db.run('COMMIT');
      return NextResponse.json({ success: true });
    } catch (err) {
      await db.run('ROLLBACK');
      throw err;
    }
  } catch (error: unknown) {
    console.error('PATCH /api/penjualan error:', error);
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
      return NextResponse.json({ error: 'Invoice ID already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to update transaction' }, { status: 500 });
  }
}