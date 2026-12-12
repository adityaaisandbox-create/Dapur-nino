'use server';

import { prisma } from '@/lib/prisma';

// Optional revalidatePath for non-Next.js contexts (e.g., testing)
const revalidatePath = (() => {
  // Check if we're in a Next.js context by checking for NEXT_RUNTIME env
  if (process.env.NEXT_RUNTIME) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { revalidatePath: nextRevalidatePath } = require('next/cache');
      return nextRevalidatePath;
    } catch {
      return () => {};
    }
  }
  return () => {}; // no-op for testing/standalone
})();

export type StockCategory = 'produk' | 'consumable';
export type StockType = 'stock' | 'non_stock';
export type MovementType = 'in' | 'out';
export type ReferenceType = 'pembelian' | 'transaksi' | 'adjustment' | 'retur' | 'rusak' | 'lainnya';
export type TransaksiStatus = 'pending' | 'completed' | 'cancelled' | 'refunded';
export type PembelianStatus = 'ordered' | 'received' | 'cancelled';

export interface CreateTransaksiItem {
  stockId?: number | null;
  itemName: string;
  category: StockCategory;
  type: StockType;
  qty: number;
  unitPrice: number;
  subtotal?: number;
}

export interface CreateTransaksiData {
  invoiceId: string;
  customer: string;
  waktu: string;
  phone: string;
  address: string;
  total: number;
  photo?: string | null;
  items: CreateTransaksiItem[];
  shiftId?: number | null;
}

export interface CreatePembelianItem {
  stockId: number;
  itemName: string;
  qty: number;
  unitCost: number;
  subtotal?: number;
}

export interface CreatePembelianData {
  invoiceId: string;
  supplier: string;
  waktu: string;
  total: number;
  status?: PembelianStatus;
  note?: string | null;
  items: CreatePembelianItem[];
}

export interface CreateStockMovementData {
  stockId: number;
  movementType: MovementType;
  quantity: number;
  referenceType: ReferenceType;
  referenceId?: number | null;
  referenceNote?: string | null;
  unitCost?: number;
}

/**
 * Update stock.currentQty and create stock_movement record
 * This replaces the SQLite triggers
 */
async function handleStockMovement(
  tx: any,
  stockId: number,
  movementType: MovementType,
  quantity: number,
  referenceType: ReferenceType,
  referenceId?: number | null,
  referenceNote?: string | null,
  unitCost?: number
) {
  const totalCost = quantity * (unitCost || 0);

  // Update stock current_qty
  await tx.stock.update({
    where: { id: stockId },
    data: {
      currentQty: movementType === 'in' 
        ? { increment: quantity } 
        : { decrement: quantity },
      updatedAt: new Date(),
    },
  });

  // Create stock_movement record
  await tx.stockMovement.create({
    data: {
      stockId,
      movementType,
      quantity,
      referenceType,
      referenceId,
      referenceNote,
      unitCost: unitCost || 0,
      totalCost,
      waktu: new Date(),
      createdBy: 'system',
    },
  });
}

/**
 * Create transaksi with automatic stock movement OUT
 * Replaces: trg_transaksi_items_after_insert trigger
 */
export async function createTransaksi(data: CreateTransaksiData) {
  // Validate stock availability for 'stock' type items
  for (const item of data.items) {
    if (item.type === 'stock' && item.stockId) {
      const stock = await prisma.stock.findUnique({ where: { id: item.stockId } });
      if (!stock) {
        throw new Error(`Stock item not found: ${item.itemName}`);
      }
      if (stock.currentQty < item.qty) {
        throw new Error(`Stok tidak cukup untuk ${stock.name}: tersedia ${stock.currentQty}, butuh ${item.qty}`);
      }
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    // Create transaksi
    const transaksi = await tx.transaksi.create({
      data: {
        invoiceId: data.invoiceId,
        customer: data.customer,
        waktu: data.waktu,
        phone: data.phone,
        address: data.address,
        total: data.total,
        photo: data.photo,
        status: 'completed',
        shiftId: data.shiftId,
      },
    });

    // Create transaksi_items + stock_movement OUT
    for (const item of data.items) {
      await tx.transaksiItem.create({
        data: {
          transaksiId: transaksi.id,
          stockId: item.stockId ?? null,
          itemName: item.itemName,
          category: item.category,
          type: item.type,
          qty: item.qty,
          unitPrice: item.unitPrice,
          subtotal: item.subtotal ?? item.qty * item.unitPrice,
        },
      });

      // Handle stock movement OUT for 'stock' type items
      if (item.type === 'stock' && item.stockId) {
        await handleStockMovement(
          tx,
          item.stockId,
          'out',
          item.qty,
          'transaksi',
          transaksi.id,
          undefined,
          item.unitPrice
        );
      }
    }

    return transaksi;
  });

  revalidatePath('/admin/list/penjualan');
  revalidatePath('/admin/list/stock-movement');
  revalidatePath('/admin/list/produk');
  
  return { id: result.id, invoiceId: result.invoiceId };
}

/**
 * Update transaksi with automatic stock movement handling
 * Handles status changes: completed ↔ cancelled/refunded
 */
export async function updateTransaksi(
  id: string,
  data: Partial<CreateTransaksiData> & { status?: TransaksiStatus }
) {
  const existing = await prisma.transaksi.findUnique({
    where: { id },
    include: { items: true },
  });

  if (!existing) {
    throw new Error('Transaksi not found');
  }

  const newStatus = data.status ?? existing.status;
  const oldStatus = existing.status;

  // If status changes from completed to cancelled/refunded → reverse stock movements
  // If status changes to completed from non-completed → create stock movements
  const shouldReverse = oldStatus === 'completed' && newStatus !== 'completed';
  const shouldCreate = oldStatus !== 'completed' && newStatus === 'completed';

  const result = await prisma.$transaction(async (tx) => {
    // If items are being replaced, reverse old stock movements first
    if (data.items) {
      for (const item of existing.items) {
        if (item.type === 'stock' && item.stockId) {
          // Only reverse if the old status would have created movements
          if (oldStatus === 'completed') {
            await handleStockMovement(
              tx,
              item.stockId,
              'in', // Reverse: OUT becomes IN
              item.qty,
              'transaksi',
              existing.id,
              'Reversal: items updated',
              item.unitPrice
            );
          }
        }
      }
    }

    // Reverse old stock movements if status changes from completed to cancelled/refunded
    if (shouldReverse) {
      for (const item of existing.items) {
        if (item.type === 'stock' && item.stockId) {
          await handleStockMovement(
            tx,
            item.stockId,
            'in', // Reverse: OUT becomes IN
            item.qty,
            'transaksi',
            existing.id,
            'Reversal: status changed from completed',
            item.unitPrice
          );
        }
      }
    }

    // Update transaksi
    const transaksi = await tx.transaksi.update({
      where: { id },
      data: {
        invoiceId: data.invoiceId,
        customer: data.customer,
        waktu: data.waktu,
        phone: data.phone,
        address: data.address,
        total: data.total,
        photo: data.photo,
        status: data.status,
        updatedAt: new Date(),
      },
    });

    // Replace items if provided
    if (data.items) {
      // Delete old items
      await tx.transaksiItem.deleteMany({ where: { transaksiId: id } });

      // Create new items
      for (const item of data.items) {
        await tx.transaksiItem.create({
          data: {
            transaksiId: id,
            stockId: item.stockId ?? null,
            itemName: item.itemName,
            category: item.category,
            type: item.type,
            qty: item.qty,
            unitPrice: item.unitPrice,
            subtotal: item.subtotal ?? item.qty * item.unitPrice,
          },
        });

        // Create new stock movements if status is completed
        if (newStatus === 'completed' && item.type === 'stock' && item.stockId) {
          await handleStockMovement(
            tx,
            item.stockId,
            'out',
            item.qty,
            'transaksi',
            id,
            undefined,
            item.unitPrice
          );
        }
      }
    } else if (shouldCreate) {
      // Status changed to completed, create stock movements for existing items
      for (const item of existing.items) {
        if (item.type === 'stock' && item.stockId) {
          await handleStockMovement(
            tx,
            item.stockId,
            'out',
            item.qty,
            'transaksi',
            id,
            undefined,
            item.unitPrice
          );
        }
      }
    }

    return transaksi;
  });

  revalidatePath('/admin/list/penjualan');
  revalidatePath('/admin/list/stock-movement');
  revalidatePath('/admin/list/produk');
  
  return { success: true };
}

/**
 * Delete transaksi and reverse stock movements if completed
 */
export async function deleteTransaksi(id: number) {
  const existing = await prisma.transaksi.findUnique({
    where: { id },
    include: { items: true },
  });

  if (!existing) {
    throw new Error('Transaksi not found');
  }

  await prisma.$transaction(async (tx) => {
    // Reverse stock movements if completed
    if (existing.status === 'completed') {
      for (const item of existing.items) {
        if (item.type === 'stock' && item.stockId) {
          await handleStockMovement(
            tx,
            item.stockId,
            'in', // Reverse
            item.qty,
            'transaksi',
            existing.id,
            'Reversal: transaksi deleted',
            item.unitPrice
          );
        }
      }
    }

    // Delete stock movements for this transaksi
    await tx.stockMovement.deleteMany({ where: { referenceType: 'transaksi', referenceId: id } });

    // Delete items (cascade will handle this, but explicit is clearer)
    await tx.transaksiItem.deleteMany({ where: { transaksiId: id } });
    
    // Delete transaksi
    await tx.transaksi.delete({ where: { id } });
  });

  revalidatePath('/admin/list/penjualan');
  revalidatePath('/admin/list/stock-movement');
  revalidatePath('/admin/list/produk');
  
  return { success: true };
}

/**
 * Create pembelian with automatic stock movement IN
 * Replaces: trg_pembelian_items_after_insert trigger
 */
export async function createPembelian(data: CreatePembelianData) {
  const result = await prisma.$transaction(async (tx) => {
    const pembelian = await tx.pembelian.create({
      data: {
        invoiceId: data.invoiceId,
        supplier: data.supplier,
        waktu: data.waktu,
        total: data.total,
        status: data.status || 'received',
        note: data.note,
      },
    });

    // Create pembelian_items + stock_movement IN
    for (const item of data.items) {
      await tx.pembelianItem.create({
        data: {
          pembelianId: pembelian.id,
          stockId: item.stockId,
          itemName: item.itemName,
          qty: item.qty,
          unitCost: item.unitCost,
          subtotal: item.subtotal ?? item.qty * item.unitCost,
        },
      });

      // Handle stock movement IN only if status is 'received'
      if ((data.status || 'received') === 'received') {
        await handleStockMovement(
          tx,
          item.stockId,
          'in',
          item.qty,
          'pembelian',
          pembelian.id,
          undefined,
          item.unitCost
        );
      }
    }

    return pembelian;
  });

  revalidatePath('/admin/list/pembelian');
  revalidatePath('/admin/list/stock-movement');
  revalidatePath('/admin/list/produk');
  
  return { id: result.id, invoiceId: result.invoiceId };
}

/**
 * Update pembelian with automatic stock movement handling
 * Handles status changes: received ↔ ordered/cancelled
 */
export async function updatePembelian(
  id: number,
  data: Partial<CreatePembelianData> & { status?: PembelianStatus }
) {
  const existing = await prisma.pembelian.findUnique({
    where: { id },
    include: { items: true },
  });

  if (!existing) {
    throw new Error('Pembelian not found');
  }

  const newStatus = data.status ?? existing.status;
  const oldStatus = existing.status;

  const shouldReverse = oldStatus === 'received' && newStatus !== 'received';
  const shouldCreate = oldStatus !== 'received' && newStatus === 'received';

  const result = await prisma.$transaction(async (tx) => {
    // If items are being replaced, reverse old stock movements first
    if (data.items) {
      for (const item of existing.items) {
        // Only reverse if the old status would have created movements
        if (oldStatus === 'received') {
          await handleStockMovement(
            tx,
            item.stockId,
            'out', // Reverse: IN becomes OUT
            item.qty,
            'pembelian',
            existing.id,
            'Reversal: items updated',
            item.unitCost
          );
        }
      }
    }

    if (shouldReverse) {
      for (const item of existing.items) {
        await handleStockMovement(
          tx,
          item.stockId,
          'out', // Reverse: IN becomes OUT
          item.qty,
          'pembelian',
          existing.id,
          'Reversal: status changed from received',
          item.unitCost
        );
      }
    }

    const pembelian = await tx.pembelian.update({
      where: { id },
      data: {
        invoiceId: data.invoiceId,
        supplier: data.supplier,
        waktu: data.waktu,
        total: data.total,
        status: data.status,
        note: data.note,
        updatedAt: new Date(),
      },
    });

    if (data.items) {
      await tx.pembelianItem.deleteMany({ where: { pembelianId: id } });

      for (const item of data.items) {
        await tx.pembelianItem.create({
          data: {
            pembelianId: id,
            stockId: item.stockId,
            itemName: item.itemName,
            qty: item.qty,
            unitCost: item.unitCost,
            subtotal: item.subtotal ?? item.qty * item.unitCost,
          },
        });

        if (newStatus === 'received') {
          await handleStockMovement(
            tx,
            item.stockId,
            'in',
            item.qty,
            'pembelian',
            id,
            undefined,
            item.unitCost
          );
        }
      }
    } else if (shouldCreate) {
      for (const item of existing.items) {
        await handleStockMovement(
          tx,
          item.stockId,
          'in',
          item.qty,
          'pembelian',
          id,
          undefined,
          item.unitCost
        );
      }
    }

    return pembelian;
  });

  revalidatePath('/admin/list/pembelian');
  revalidatePath('/admin/list/stock-movement');
  revalidatePath('/admin/list/produk');
  
  return { success: true };
}

/**
 * Delete pembelian and reverse stock movements if received
 */
export async function deletePembelian(id: number) {
  const existing = await prisma.pembelian.findUnique({
    where: { id },
    include: { items: true },
  });

  if (!existing) {
    throw new Error('Pembelian not found');
  }

  await prisma.$transaction(async (tx) => {
    if (existing.status === 'received') {
      for (const item of existing.items) {
        await handleStockMovement(
          tx,
          item.stockId,
          'out', // Reverse
          item.qty,
          'pembelian',
          existing.id,
          'Reversal: pembelian deleted',
          item.unitCost
        );
      }
    }

    // Delete stock movements for this pembelian
    await tx.stockMovement.deleteMany({ where: { referenceType: 'pembelian', referenceId: id } });

    await tx.pembelianItem.deleteMany({ where: { pembelianId: id } });
    await tx.pembelian.delete({ where: { id } });
  });

  revalidatePath('/admin/list/pembelian');
  revalidatePath('/admin/list/stock-movement');
  revalidatePath('/admin/list/produk');
  
  return { success: true };
}

/**
 * Create manual stock movement (adjustment, retur, rusak, lainnya)
 */
export async function createStockMovement(data: CreateStockMovementData) {
  const stock = await prisma.stock.findUnique({ where: { id: data.stockId } });
  if (!stock) {
    throw new Error('Stock item not found');
  }

  if (data.movementType === 'out' && stock.currentQty < data.quantity) {
    throw new Error(`Stok tidak cukup: tersedia ${stock.currentQty}, butuh ${data.quantity}`);
  }

  const result = await prisma.$transaction(async (tx) => {
    await handleStockMovement(
      tx,
      data.stockId,
      data.movementType,
      data.quantity,
      data.referenceType,
      data.referenceId,
      data.referenceNote,
      data.unitCost
    );

    const movement = await tx.stockMovement.create({
      data: {
        stockId: data.stockId,
        movementType: data.movementType,
        quantity: data.quantity,
        referenceType: data.referenceType,
        referenceId: data.referenceId,
        referenceNote: data.referenceNote,
        unitCost: data.unitCost || 0,
        totalCost: data.quantity * (data.unitCost || 0),
        waktu: new Date(),
        createdBy: 'system',
      },
    });

    return movement;
  });

  revalidatePath('/admin/list/stock-movement');
  revalidatePath('/admin/list/produk');
  
  return { id: result.id };
}

/**
 * Delete stock movement and reverse stock.currentQty
 * Replaces: trg_stock_movement_after_delete trigger
 */
export async function deleteStockMovement(id: number) {
  const existing = await prisma.stockMovement.findUnique({ where: { id } });
  if (!existing) {
    throw new Error('Stock movement not found');
  }

  await prisma.$transaction(async (tx) => {
    // Reverse stock.currentQty
    await tx.stock.update({
      where: { id: existing.stockId },
      data: {
        currentQty: existing.movementType === 'in' 
          ? { decrement: existing.quantity } 
          : { increment: existing.quantity },
        updatedAt: new Date(),
      },
    });

    // Delete stock_movement
    await tx.stockMovement.delete({ where: { id } });
  });

  revalidatePath('/admin/list/stock-movement');
  revalidatePath('/admin/list/produk');
  
  return { success: true };
}