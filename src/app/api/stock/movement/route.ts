import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const stockId = searchParams.get('stock_id');
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');
    const movementType = searchParams.get('movement_type');
    const limit = parseInt(searchParams.get('limit') || '100');

    const where: any = {};

    if (stockId) where.stockId = Number(stockId);
    if (movementType) where.movementType = movementType;
    if (startDate || endDate) {
      where.waktu = {};
      if (startDate) where.waktu.gte = new Date(startDate);
      if (endDate) where.waktu.lte = new Date(endDate);
    }

    const movements = await prisma.stockMovement.findMany({
      where,
      include: {
        stock: {
          select: { name: true, category: true, type: true, unit: true },
        },
      },
      orderBy: { waktu: 'desc' },
      take: limit,
    });

    return NextResponse.json({ data: movements });
  } catch (error) {
    console.error('GET /api/stock/movement error:', error);
    return NextResponse.json({ error: 'Failed to fetch stock movements' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { stock_id, movement_type, quantity, reference_type, reference_id, reference_note, unit_cost } = body;

    if (!stock_id || !movement_type || !quantity || !reference_type) {
      return NextResponse.json({ error: 'Missing required fields: stock_id, movement_type, quantity, reference_type' }, { status: 400 });
    }

    const stock = await prisma.stock.findUnique({ where: { id: stock_id } });
    if (!stock) {
      return NextResponse.json({ error: 'Stock item not found' }, { status: 404 });
    }

    if (movement_type === 'out' && stock.currentQty < quantity) {
      return NextResponse.json({ error: `Stok tidak cukup: tersedia ${stock.currentQty}, butuh ${quantity}` }, { status: 400 });
    }

    const total_cost = quantity * (unit_cost || 0);

    const movement = await prisma.stockMovement.create({
      data: {
        stockId: stock_id,
        movementType: movement_type,
        quantity,
        referenceType: reference_type,
        referenceId: reference_id || null,
        referenceNote: reference_note || null,
        unitCost: unit_cost || 0,
        totalCost: total_cost,
      },
    });

    return NextResponse.json({ id: movement.id }, { status: 201 });
  } catch (error) {
    console.error('POST /api/stock/movement error:', error);
    return NextResponse.json({ error: 'Failed to create stock movement' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, stock_id, movement_type, quantity, reference_type, reference_id, reference_note, unit_cost } = body;

    if (!id) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 });
    }

    const existing = await prisma.stockMovement.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Stock movement not found' }, { status: 404 });
    }

    const updates: Record<string, any> = {};
    if (stock_id !== undefined) updates.stockId = stock_id;
    if (movement_type !== undefined) updates.movementType = movement_type;
    if (quantity !== undefined) updates.quantity = quantity;
    if (reference_type !== undefined) updates.referenceType = reference_type;
    if (reference_id !== undefined) updates.referenceId = reference_id;
    if (reference_note !== undefined) updates.referenceNote = reference_note;
    if (unit_cost !== undefined) {
      updates.unitCost = unit_cost;
      updates.totalCost = (quantity ?? existing.quantity) * (unit_cost || 0);
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    await prisma.stockMovement.update({
      where: { id },
      data: updates,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('PATCH /api/stock/movement error:', error);
    return NextResponse.json({ error: 'Failed to update stock movement' }, { status: 500 });
  }
}