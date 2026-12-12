import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const pembelian = await prisma.pembelian.findUnique({
      where: { id: Number(id) },
      include: { items: true },
    });

    if (!pembelian) {
      return NextResponse.json({ error: 'Purchase not found' }, { status: 404 });
    }

    const result = {
      id: pembelian.id,
      invoice_id: pembelian.invoiceId,
      supplier: pembelian.supplier,
      waktu: pembelian.waktu,
      total: pembelian.total,
      status: pembelian.status,
      note: pembelian.note,
      items: pembelian.items.map((item) => ({
        name: item.itemName,
        qty: item.qty,
        unit_cost: item.unitCost,
        subtotal: item.subtotal,
        stock_id: item.stockId,
      })),
    };

    return NextResponse.json({ data: result });
  } catch (error) {
    console.error('GET /api/pembelian/[id] error:', error);
    return NextResponse.json({ error: 'Failed to fetch purchase' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const body = await req.json();
    const { invoice_id, supplier, waktu, total, status, note, items } = body;

    const existing = await prisma.pembelian.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json({ error: 'Purchase not found' }, { status: 404 });
    }

    const updates: Record<string, any> = {};
    if (invoice_id !== undefined) updates.invoiceId = invoice_id;
    if (supplier !== undefined) updates.supplier = supplier;
    if (waktu !== undefined) updates.waktu = waktu;
    if (total !== undefined) updates.total = total;
    if (status !== undefined) updates.status = status;
    if (note !== undefined) updates.note = note;

    await prisma.$transaction(async (tx) => {
      if (items && Array.isArray(items)) {
        await tx.pembelianItem.deleteMany({ where: { pembelianId: Number(id) } });
        updates.items = {
          create: items.map((item: any) => ({
            stockId: item.stock_id,
            itemName: item.name,
            qty: item.qty,
            unitCost: item.unit_cost,
            subtotal: item.subtotal || item.qty * item.unit_cost,
          })),
        };
      }

      await tx.pembelian.update({
        where: { id: Number(id) },
        data: updates,
      });
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('PATCH /api/pembelian/[id] error:', error);
    if (error instanceof Error && error.message.includes('Unique constraint failed')) {
      return NextResponse.json({ error: 'Purchase invoice ID already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to update purchase' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;

    const existing = await prisma.pembelian.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json({ error: 'Purchase not found' }, { status: 404 });
    }

    await prisma.$transaction([
      prisma.pembelianItem.deleteMany({ where: { pembelianId: Number(id) } }),
      prisma.pembelian.delete({ where: { id: Number(id) } }),
    ]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/pembelian/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete purchase' }, { status: 500 });
  }
}