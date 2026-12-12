import { NextRequest, NextResponse } from 'next/server';
import { createTransaksi, updateTransaksi, deleteTransaksi } from '@/lib/actions/stock';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const shiftId = searchParams.get('shift_id');
    const all = searchParams.get('all') === 'true';

    const where: any = {};
    if (all) {
      // No shift filter
    } else if (shiftId && !isNaN(Number(shiftId))) {
      where.shiftId = Number(shiftId);
    } else {
      // Default: current active shift
      const today = new Date().toLocaleString('en-CA', { timeZone: 'Asia/Jakarta' }).split(',')[0];
      const currentShift = await prisma.shift.findFirst({
        where: { shiftDate: today, status: 'open' },
        orderBy: { shiftNumber: 'desc' },
      });
      if (currentShift) where.shiftId = currentShift.id;
    }

    const transaksi = await prisma.transaksi.findMany({
      where,
      include: { items: true },
      orderBy: { waktu: 'desc' },
    });

    const result = transaksi.map((t) => ({
      id: t.id,
      invoiceId: t.invoiceId,
      customer: t.customer,
      waktu: t.waktu,
      phone: t.phone,
      payment_method: t.phone, // Using phone as payment_method in current schema
      address: t.address,
      total: t.total,
      photo: t.photo,
      status: t.status,
      updated_at: t.updatedAt,
      shift_id: t.shiftId,
      items: t.items.map((item) => ({
        name: item.itemName,
        qty: item.qty,
        unit_price: item.unitPrice,
        isProduk: item.category === 'produk',
        stock_id: item.stockId,
        category: item.category,
        type: item.type,
        subtotal: item.subtotal,
      })),
    }));

    return NextResponse.json({ data: result });
  } catch (error) {
    console.error('GET /api/penjualan error:', error);
    return NextResponse.json({ error: 'Failed to fetch transactions' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { invoiceId, customer, waktu, phone, payment_method, address, total, photo, items, shiftId } = body;

    if (!invoiceId || !customer || !waktu || !address || !total || !items || !Array.isArray(items)) {
      return NextResponse.json({ error: 'Missing required fields: invoiceId, customer, waktu, address, total, items' }, { status: 400 });
    }

    const validPaymentMethods = ['QRIS', 'Cash', 'ShopeePay', 'Dana', 'GoPay'];
    if (payment_method && !validPaymentMethods.includes(payment_method)) {
      return NextResponse.json({ error: 'Invalid payment_method. Must be one of: QRIS, Cash, ShopeePay, Dana, GoPay' }, { status: 400 });
    }

    const result = await createTransaksi({
      invoiceId,
      customer,
      waktu,
      phone: payment_method || 'Cash',
      address,
      total,
      photo: photo || null,
      items: items.map((item: any) => ({
        stockId: item.stock_id ?? null,
        itemName: item.name,
        category: item.category ?? (item.isProduk ? 'produk' : 'consumable'),
        type: item.type ?? (item.isProduk ? 'stock' : 'non_stock'),
        qty: item.qty,
        unitPrice: item.unit_price || 0,
        subtotal: item.subtotal ?? item.qty * (item.unit_price || 0),
      })),
      shiftId,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error: unknown) {
    console.error('POST /api/penjualan error:', error);
    if (error instanceof Error && error.message.includes('Stok tidak cukup')) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof Error && error.message.includes('Stock item not found')) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
      return NextResponse.json({ error: 'Invoice ID already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create transaction' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, invoiceId, customer, waktu, phone, payment_method, address, total, photo, status, items } = body;

    if (!id) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 });
    }

    const validPaymentMethods = ['QRIS', 'Cash', 'ShopeePay', 'Dana', 'GoPay'];
    if (payment_method && !validPaymentMethods.includes(payment_method)) {
      return NextResponse.json({ error: 'Invalid payment_method. Must be one of: QRIS, Cash, ShopeePay, Dana, GoPay' }, { status: 400 });
    }

    const existing = await prisma.transaksi.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    // Concurrency check
    const expectedUpdatedAt = body._expectedUpdatedAt;
    if (expectedUpdatedAt && existing.updatedAt.toISOString() !== expectedUpdatedAt) {
      return NextResponse.json({
        error: 'CONFLICT',
        message: 'Data sudah diubah oleh user lain. Silakan refresh halaman dan coba lagi.',
        serverData: {
          id: existing.id,
          invoiceId: existing.invoiceId,
          customer: existing.customer,
          waktu: existing.waktu,
          phone: existing.phone,
          payment_method: existing.phone,
          address: existing.address,
          total: existing.total,
          photo: existing.photo,
          status: existing.status,
          updated_at: existing.updatedAt.toISOString(),
        },
      }, { status: 409 });
    }

    const result = await updateTransaksi(id, {
      invoiceId,
      customer,
      waktu,
      phone: payment_method,
      address,
      total,
      photo,
      status,
      items: items?.map((item: any) => ({
        stockId: item.stock_id ?? null,
        itemName: item.name,
        category: item.category ?? (item.isProduk ? 'produk' : 'consumable'),
        type: item.type ?? (item.isProduk ? 'stock' : 'non_stock'),
        qty: item.qty,
        unitPrice: item.unit_price || 0,
        subtotal: item.subtotal ?? item.qty * (item.unit_price || 0),
      })),
    });

    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error('PATCH /api/penjualan error:', error);
    if (error instanceof Error && error.message.includes('Stok tidak cukup')) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof Error && error.message.includes('Stock item not found')) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
      return NextResponse.json({ error: 'Invoice ID already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to update transaction' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 });
    }

    await deleteTransaksi(parseInt(id, 10));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/penjualan error:', error);
    return NextResponse.json({ error: 'Failed to delete transaction' }, { status: 500 });
  }
}