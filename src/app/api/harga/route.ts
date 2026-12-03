import { NextRequest, NextResponse } from 'next/server';
import { getDb, initDb } from '@/lib/db/schema';

export async function GET() {
  try {
    await initDb();
    const db = await getDb();

    const harga = await db.all(`
      SELECT h.*, s.name as stock_name, s.current_qty as stock_qty, s.type as stock_type
      FROM harga h
      LEFT JOIN stock s ON h.stock_id = s.id
      WHERE h.is_active = 1
      ORDER BY h.nama
    `);

    // Fetch stock mappings for each harga
    const hargaWithStocks = await Promise.all(
      harga.map(async (h) => {
        const stocks = await db.all(
          `SELECT hs.*, s.name as stock_name, s.unit as stock_unit, s.current_qty as stock_qty, s.type as stock_type
           FROM harga_stock hs
           JOIN stock s ON hs.stock_id = s.id
           WHERE hs.harga_id = ?`,
          [h.id]
        );
        return { ...h, stocks };
      })
    );

    return NextResponse.json({ data: hargaWithStocks });
  } catch (error) {
    console.error('GET /api/harga error:', error);
    return NextResponse.json({ error: 'Failed to fetch price list' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await initDb();
    const db = await getDb();

    const body = await req.json();
    const { nama, harga, satuan, isi, tipe, category, stocks } = body;

    if (!nama || harga === undefined || harga === null) {
      return NextResponse.json({ error: 'Missing required fields: nama, harga' }, { status: 400 });
    }

    const result = await db.run(
      `INSERT INTO harga (nama, harga, satuan, isi, tipe, category)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [nama, harga, satuan || 'pcs', isi || 1, tipe || 'stock', category || 'produk']
    );

    const newId = result.lastID;

    // Insert stock mappings if provided
    if (stocks && Array.isArray(stocks)) {
      for (const stock of stocks) {
        if (stock.stock_id && stock.qty > 0) {
          await db.run(
            "INSERT INTO harga_stock (harga_id, stock_id, qty) VALUES (?, ?, ?)",
            [newId, stock.stock_id, stock.qty]
          );
        }
      }
    }

    return NextResponse.json({ id: newId }, { status: 201 });
  } catch (error: unknown) {
    console.error('POST /api/harga error:', error);
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
      return NextResponse.json({ error: 'Price entry with this name already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create price entry' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await initDb();
    const db = await getDb();

    const body = await req.json();
    const { id, nama, harga, satuan, isi, tipe, stock_id, category, is_active } = body;

    if (!id) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 });
    }

    const existing = await db.get('SELECT * FROM harga WHERE id = ?', [id]);
    if (!existing) {
      return NextResponse.json({ error: 'Price entry not found' }, { status: 404 });
    }

    const updates: string[] = [];
    const params: any[] = [];

    if (nama !== undefined) {
      updates.push('nama = ?');
      params.push(nama);
    }
    if (harga !== undefined) {
      updates.push('harga = ?');
      params.push(harga);
    }
    if (satuan !== undefined) {
      updates.push('satuan = ?');
      params.push(satuan);
    }
    if (isi !== undefined) {
      updates.push('isi = ?');
      params.push(isi);
    }
    if (tipe !== undefined) {
      updates.push('tipe = ?');
      params.push(tipe);
    }
    if (stock_id !== undefined) {
      updates.push('stock_id = ?');
      params.push(stock_id);
    }
    if (category !== undefined) {
      updates.push('category = ?');
      params.push(category);
    }
    if (is_active !== undefined) {
      updates.push('is_active = ?');
      params.push(is_active);
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    updates.push('updated_at = CURRENT_TIMESTAMP');
    params.push(id);

    await db.run(
      `UPDATE harga SET ${updates.join(', ')} WHERE id = ?`,
      params
    );

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('PATCH /api/harga error:', error);
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
      return NextResponse.json({ error: 'Price entry with this name already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to update price entry' }, { status: 500 });
  }
}