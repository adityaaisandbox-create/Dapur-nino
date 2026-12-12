import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const movementId = Number(id);

    const movement = await prisma.stockMovement.findUnique({
      where: { id: movementId },
      include: {
        stock: {
          select: { name: true, category: true, type: true, unit: true },
        },
      },
    });

    if (!movement) {
      return NextResponse.json({ error: 'Stock movement not found' }, { status: 404 });
    }

    return NextResponse.json({ data: movement });
  } catch (error) {
    console.error('GET /api/stock/movement/[id] error:', error);
    return NextResponse.json({ error: 'Failed to fetch stock movement' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const movementId = Number(id);
    const body = await req.json();
    const { stock_id, movement_type, quantity, reference_type, reference_id, reference_note, unit_cost } = body;

    const existing = await prisma.stockMovement.findUnique({ where: { id: movementId } });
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
      where: { id: movementId },
      data: updates,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('PATCH /api/stock/movement/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update stock movement' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const movementId = Number(id);

    const existing = await prisma.stockMovement.findUnique({ where: { id: movementId } });
    if (!existing) {
      return NextResponse.json({ error: 'Stock movement not found' }, { status: 404 });
    }

    await prisma.stockMovement.delete({ where: { id: movementId } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/stock/movement/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete stock movement' }, { status: 500 });
  }
}