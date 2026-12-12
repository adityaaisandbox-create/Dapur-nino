import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { StockCategory, StockType } from '@prisma/client';

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const transaksi = await prisma.transaksi.findUnique({
      where: { id: Number(id) },
      include: {
        items: true,
      },
    });

    if (!transaksi) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    const result = {
      id: transaksi.id,
      invoiceId: transaksi.invoiceId,
      customer: transaksi.customer,
      waktu: transaksi.waktu,
      phone: transaksi.phone,
      payment_method: transaksi.phone,
      address: transaksi.address,
      total: transaksi.total,
      photo: transaksi.photo,
      status: transaksi.status,
      updated_at: transaksi.updatedAt,
      items: transaksi.items.map((item) => ({
        name: item.itemName,
        qty: item.qty,
        unit_price: item.unitPrice,
        isProduk: item.category === 'produk',
        stock_id: item.stockId,
      })),
    };

    return NextResponse.json({ result });
  } catch (error) {
    console.error('GET /api/penjualan/[id] error:', error);
    return NextResponse.json({ error: 'Failed to fetch transaction' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const transId = Number(id);
    const body = await req.json();
    const { invoiceId, customer, waktu, phone, payment_method, address, total, photo, status, items, _expectedUpdatedAt } = body;

    const validPaymentMethods = ['QRIS', 'Cash', 'ShopeePay', 'Dana', 'GoPay'];
    const pm = payment_method || phone;
    if (pm && !validPaymentMethods.includes(pm)) {
      return NextResponse.json({ error: 'Invalid payment_method. Must be one of: QRIS, Cash, ShopeePay, Dana, GoPay' }, { status: 400 });
    }

    const existing = await prisma.transaksi.findUnique({ where: { id: transId } });
    if (!existing) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    // Concurrency check: compare updated_at timestamp
    if (_expectedUpdatedAt && existing.updatedAt.toISOString() !== _expectedUpdatedAt) {
      return NextResponse.json(
        {
          error: 'CONFLICT',
          message: 'Data sudah diubah oleh user lain. Silakan refresh halaman dan coba lagi.',
          serverData: {
            id: existing.id,
            invoice_id: existing.invoiceId,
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
        },
        { status: 409 }
      );
    }

    // If changing to/from completed status with new items, handle stock reversal first
    const oldStatus = existing.status;
    const newStatus = status || existing.status;

    if (oldStatus !== newStatus && newStatus === 'completed' && items && Array.isArray(items)) {
      await prisma.$transaction(async (tx) => {
        // Reverse old items first
        const oldItems = await tx.transaksiItem.findMany({ where: { transaksiId: transId } });

        for (const oldItem of oldItems) {
          if (oldItem.type === 'stock' && oldItem.stockId) {
            await tx.stockMovement.create({
              data: {
                stockId: oldItem.stockId,
                movementType: 'in',
                quantity: oldItem.qty,
                referenceType: 'transaksi',
                referenceId: transId,
                referenceNote: `Reverse: Transaksi ${transId}`,
              },
            });

            await tx.stock.update({
              where: { id: oldItem.stockId },
              data: { currentQty: { increment: oldItem.qty } },
            });
          }
        }

        // Delete old items and insert new ones
        await tx.transaksiItem.deleteMany({ where: { transaksiId: transId } });

        for (const item of items) {
          let category: StockCategory = item.isProduk ? 'produk' : 'consumable';
          let type: StockType = item.isProduk ? 'stock' : 'non_stock';

          if (item.stock_id) {
            const stockItem = await tx.stock.findUnique({ where: { id: item.stock_id } });
            if (stockItem) {
              category = stockItem.category;
              type = stockItem.type;
            }
          }

          await tx.transaksiItem.create({
            data: {
              transaksiId: transId,
              stockId: item.stock_id ?? null,
              itemName: item.name,
              category,
              type,
              qty: item.qty,
              unitPrice: item.unit_price || 0,
              subtotal: item.subtotal || item.qty * (item.unit_price || 0),
            },
          });

          if (item.isProduk && item.stock_id) {
            await tx.stockMovement.create({
              data: {
                stockId: item.stock_id,
                movementType: 'out',
                quantity: item.qty,
                referenceType: 'transaksi',
                referenceId: transId,
                referenceNote: `Penjualan transaksi ${transId}`,
              },
            });

            await tx.stock.update({
              where: { id: item.stock_id },
              data: { currentQty: { decrement: item.qty } },
            });
          }
        }
      });
    }

    // Update main transaction
    const updates: Record<string, any> = {};
    if (invoiceId !== undefined) updates.invoiceId = invoiceId;
    if (customer !== undefined) updates.customer = customer;
    if (waktu !== undefined) updates.waktu = waktu;
    if (phone !== undefined) updates.phone = phone;
    if (pm !== undefined) updates.phone = pm;
    if (address !== undefined) updates.address = address;
    if (total !== undefined) updates.total = total;
    if (photo !== undefined) updates.photo = photo;
    if (status !== undefined) updates.status = status;

    if (Object.keys(updates).length > 0) {
      await prisma.transaksi.update({
        where: { id: transId },
        data: updates,
      });
    }

    // Update items if provided
    if (items && Array.isArray(items)) {
      await prisma.$transaction(async (tx) => {
        const oldItems = await tx.transaksiItem.findMany({ where: { transaksiId: transId } });

        for (const oldItem of oldItems) {
          if (oldItem.type === 'stock' && oldItem.stockId) {
            await tx.stockMovement.create({
              data: {
                stockId: oldItem.stockId,
                movementType: 'in',
                quantity: oldItem.qty,
                referenceType: 'transaksi',
                referenceId: transId,
                referenceNote: `Reverse for update: Transaksi ${transId}`,
              },
            });

            await tx.stock.update({
              where: { id: oldItem.stockId },
              data: { currentQty: { increment: oldItem.qty } },
            });
          }
        }

        await tx.transaksiItem.deleteMany({ where: { transaksiId: transId } });

        for (const item of items) {
          let category: StockCategory = item.isProduk ? 'produk' : 'consumable';
          let type: StockType = item.isProduk ? 'stock' : 'non_stock';

          if (item.stock_id) {
            const stockItem = await tx.stock.findUnique({ where: { id: item.stock_id } });
            if (stockItem) {
              category = stockItem.category;
              type = stockItem.type;
            }
          }

          await tx.transaksiItem.create({
            data: {
              transaksiId: transId,
              stockId: item.stock_id ?? null,
              itemName: item.name,
              category,
              type,
              qty: item.qty,
              unitPrice: item.unit_price || 0,
              subtotal: item.subtotal || item.qty * (item.unit_price || 0),
            },
          });

          if (item.isProduk && item.stock_id) {
            await tx.stockMovement.create({
              data: {
                stockId: item.stock_id,
                movementType: 'out',
                quantity: item.qty,
                referenceType: 'transaksi',
                referenceId: transId,
                referenceNote: `Penjualan transaksi ${transId} (update)`,
              },
            });

            await tx.stock.update({
              where: { id: item.stock_id },
              data: { currentQty: { decrement: item.qty } },
            });
          }
        }
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('PATCH /api/penjualan/[id] error:', error);
    if (error instanceof Error && error.message.includes('Unique constraint failed')) {
      return NextResponse.json({ error: 'Invoice ID already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to update transaction' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const transId = Number(id);

    if (!transId) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 });
    }

    const existing = await prisma.transaksi.findUnique({ where: { id: transId } });
    if (!existing) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    // Only allow deletion if not completed
    if (existing.status === 'completed') {
      return NextResponse.json({ error: 'Cannot delete completed transaction without reversing stock first' }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      // Delete transaction items and reverse stock
      const items = await tx.transaksiItem.findMany({ where: { transaksiId: transId } });

      for (const item of items) {
        if (item.type === 'stock' && item.stockId) {
          await tx.stockMovement.create({
            data: {
              stockId: item.stockId,
              movementType: 'in',
              quantity: item.qty,
              referenceType: 'transaksi',
              referenceId: transId,
              referenceNote: `Reverse deletion: Transaksi ${transId}`,
            },
          });

          await tx.stock.update({
            where: { id: item.stockId },
            data: { currentQty: { increment: item.qty } },
          });
        }
      }

      await tx.transaksiItem.deleteMany({ where: { transaksiId: transId } });
      await tx.transaksi.delete({ where: { id: transId } });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/penjualan/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete transaction' }, { status: 500 });
  }
}