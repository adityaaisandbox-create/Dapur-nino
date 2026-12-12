import { NextRequest, NextResponse } from 'next/server';
import { createPembelian, updatePembelian, deletePembelian } from '@/lib/actions/stock';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const pembelian = await prisma.pembelian.findMany({
      include: { items: true },
      orderBy: { waktu: 'desc' },
    });

    const result = pembelian.map((p) => ({
      id: p.id,
      invoice_id: p.invoiceId,
      supplier: p.supplier,
      waktu: p.waktu,
      total: p.total,
      status: p.status,
      note: p.note,
      items: p.items.map((item) => ({
        name: item.itemName,
        qty: item.qty,
        unit_cost: item.unitCost,
        subtotal: item.subtotal,
        stock_id: item.stockId,
      })),
    }));

    return NextResponse.json({ data: result });
  } catch (error) {
    console.error('GET /api/pembelian error:', error);
    return NextResponse.json({ error: 'Failed to fetch purchases' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { invoice_id, supplier, waktu, total, status, note, items } = body;

    if (!invoice_id || !supplier || !waktu || !total || !items || !Array.isArray(items)) {
      return NextResponse.json({ error: 'Missing required fields: invoice_id, supplier, waktu, total, items' }, { status: 400 });
    }

    const result = await createPembelian({
      invoiceId: invoice_id,
      supplier,
      waktu,
      total,
      status: status || 'received',
      note: note || null,
      items: items.map((item: any) => ({
        stockId: item.stock_id,
        itemName: item.name,
        qty: item.qty,
        unitCost: item.unit_cost,
        subtotal: item.subtotal || item.qty * item.unit_cost,
      })),
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error: unknown) {
    console.error('POST /api/pembelian error:', error);
    if (error instanceof Error && error.message.includes('Stock item not found')) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
      return NextResponse.json({ error: 'Purchase invoice ID already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create purchase' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, invoice_id, supplier, waktu, total, status, note, items } = body;

    if (!id) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 });
    }

    const existing = await prisma.pembelian.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json({ error: 'Purchase not found' }, { status: 404 });
    }

    const result = await updatePembelian(Number(id), {
      invoiceId: invoice_id,
      supplier,
      waktu,
      total,
      status,
      note,
      items: items?.map((item: any) => ({
        stockId: item.stock_id,
        itemName: item.name,
        qty: item.qty,
        unitCost: item.unit_cost,
        subtotal: item.subtotal || item.qty * item.unit_cost,
      })),
    });

    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error('PATCH /api/pembelian error:', error);
    if (error instanceof Error && error.message.includes('Stock item not found')) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
      return NextResponse.json({ error: 'Purchase invoice ID already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to update purchase' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 });
    }

    await deletePembelian(Number(id));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/pembelian error:', error);
    return NextResponse.json({ error: 'Failed to delete purchase' }, { status: 500 });
  }
}