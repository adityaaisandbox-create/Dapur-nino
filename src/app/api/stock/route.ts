import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const stock = await prisma.stock.findMany({
      where: { isActive: true },
      orderBy: [{ category: 'asc' }, { type: 'asc' }, { name: 'asc' }],
    });

    return NextResponse.json({ data: stock });
  } catch (error) {
    console.error('GET /api/stock error:', error);
    return NextResponse.json({ error: 'Failed to fetch stock' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, category, type, unit, current_qty, min_qty, harga_beli, harga_jual } = body;

    if (!name || !category || !type) {
      return NextResponse.json({ error: 'Missing required fields: name, category, type' }, { status: 400 });
    }

    const stock = await prisma.stock.create({
      data: {
        name,
        category,
        type,
        unit: unit || 'pcs',
        currentQty: current_qty || 0,
        minQty: min_qty || 0,
        hargaBeli: harga_beli || 0,
        hargaJual: harga_jual || 0,
        isActive: true,
      },
    });

    return NextResponse.json({ id: stock.id }, { status: 201 });
  } catch (error: unknown) {
    console.error('POST /api/stock error:', error);
    if (error instanceof Error && error.message.includes('Unique constraint failed')) {
      return NextResponse.json({ error: 'Stock name already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create stock item' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, name, category, type, unit, current_qty, min_qty, harga_beli, harga_jual, is_active } = body;

    if (!id) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 });
    }

    const existing = await prisma.stock.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Stock item not found' }, { status: 404 });
    }

    const updates: Record<string, any> = {};
    if (name !== undefined) updates.name = name;
    if (category !== undefined) updates.category = category;
    if (type !== undefined) updates.type = type;
    if (unit !== undefined) updates.unit = unit;
    if (current_qty !== undefined) updates.currentQty = current_qty;
    if (min_qty !== undefined) updates.minQty = min_qty;
    if (harga_beli !== undefined) updates.hargaBeli = harga_beli;
    if (harga_jual !== undefined) updates.hargaJual = harga_jual;
    if (is_active !== undefined) updates.isActive = is_active;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    await prisma.stock.update({
      where: { id },
      data: updates,
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('PATCH /api/stock error:', error);
    if (error instanceof Error && error.message.includes('Unique constraint failed')) {
      return NextResponse.json({ error: 'Stock name already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to update stock item' }, { status: 500 });
  }
}