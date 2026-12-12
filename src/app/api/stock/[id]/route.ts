import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const stockId = Number(id);

    const stock = await prisma.stock.findUnique({
      where: { id: stockId },
    });

    if (!stock) {
      return NextResponse.json({ error: 'Stock item not found' }, { status: 404 });
    }

    return NextResponse.json({ data: stock });
  } catch (error) {
    console.error('GET /api/stock/[id] error:', error);
    return NextResponse.json({ error: 'Failed to fetch stock item' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const stockId = Number(id);
    const body = await req.json();
    const { name, category, type, unit, current_qty, min_qty, harga_beli, harga_jual, is_active } = body;

    const existing = await prisma.stock.findUnique({ where: { id: stockId } });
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

    const updated = await prisma.stock.update({
      where: { id: stockId },
      data: updates,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error: unknown) {
    console.error('PATCH /api/stock/[id] error:', error);
    if (error instanceof Error && error.message.includes('Unique constraint failed')) {
      return NextResponse.json({ error: 'Stock name already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to update stock item' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const stockId = Number(id);

    const existing = await prisma.stock.findUnique({ where: { id: stockId } });
    if (!existing) {
      return NextResponse.json({ error: 'Stock item not found' }, { status: 404 });
    }

    await prisma.stock.update({
      where: { id: stockId },
      data: { isActive: false },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/stock/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete stock item' }, { status: 500 });
  }
}