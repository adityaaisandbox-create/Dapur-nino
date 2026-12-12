import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const harga = await prisma.harga.findMany({
      where: { isActive: true },
      include: {
        hargaStocks: {
          include: {
            stock: {
              select: { name: true, unit: true, currentQty: true, type: true },
            },
          },
        },
      },
      orderBy: { nama: 'asc' },
    });

    const hargaWithStocks = harga.map((h) => ({
      ...h,
      stocks: h.hargaStocks.map((hs) => ({
        ...hs,
        stock_name: hs.stock.name,
        stock_unit: hs.stock.unit,
        stock_qty: hs.stock.currentQty,
        stock_type: hs.stock.type,
      })),
    }));

    return NextResponse.json({ data: hargaWithStocks });
  } catch (error) {
    console.error('GET /api/harga error:', error);
    return NextResponse.json({ error: 'Failed to fetch price list' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { nama, harga, satuan, isi, tipe, category, stocks } = body;

    if (!nama || harga === undefined || harga === null) {
      return NextResponse.json({ error: 'Missing required fields: nama, harga' }, { status: 400 });
    }

    const newHarga = await prisma.harga.create({
      data: {
        nama,
        harga,
        satuan: satuan || 'pcs',
        isi: isi || 1,
        tipe: tipe || 'stock',
        category: category || 'produk',
        isActive: true,
        hargaStocks: stocks && Array.isArray(stocks)
          ? {
              create: stocks
                .filter((s: any) => s.stock_id && s.qty > 0)
                .map((s: any) => ({
                  stockId: s.stock_id,
                  qty: s.qty,
                })),
            }
          : undefined,
      },
      include: { hargaStocks: { include: { stock: true } } },
    });

    const hargaWithStocks = {
      ...newHarga,
      stocks: newHarga.hargaStocks.map((hs) => ({
        ...hs,
        stock_name: hs.stock.name,
        stock_unit: hs.stock.unit,
        stock_qty: hs.stock.currentQty,
        stock_type: hs.stock.type,
      })),
    };

    return NextResponse.json({ data: hargaWithStocks }, { status: 201 });
  } catch (error: unknown) {
    console.error('POST /api/harga error:', error);
    if (error instanceof Error && error.message.includes('Unique constraint failed')) {
      return NextResponse.json({ error: 'Price entry with this name already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create price entry' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, nama, harga, satuan, isi, tipe, category, is_active, stocks } = body;

    if (!id) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 });
    }

    const existing = await prisma.harga.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json({ error: 'Price entry not found' }, { status: 404 });
    }

    const updates: Record<string, any> = {};

    if (nama !== undefined) updates.nama = nama;
    if (harga !== undefined) updates.harga = harga;
    if (satuan !== undefined) updates.satuan = satuan;
    if (isi !== undefined) updates.isi = isi;
    if (tipe !== undefined) updates.tipe = tipe;
    if (category !== undefined) updates.category = category;
    if (is_active !== undefined) updates.isActive = is_active;

    if (Object.keys(updates).length === 0 && !stocks) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const updatedHarga = await prisma.harga.update({
      where: { id: Number(id) },
      data: {
        ...updates,
        ...(stocks && Array.isArray(stocks)
          ? {
              hargaStocks: {
                deleteMany: {},
                create: stocks
                  .filter((s: any) => s.stock_id && s.qty > 0)
                  .map((s: any) => ({
                    stockId: s.stock_id,
                    qty: s.qty,
                  })),
              },
            }
          : {}),
      },
      include: { hargaStocks: { include: { stock: true } } },
    });

    const hargaWithStocks = {
      ...updatedHarga,
      stocks: updatedHarga.hargaStocks.map((hs) => ({
        ...hs,
        stock_name: hs.stock.name,
        stock_unit: hs.stock.unit,
        stock_qty: hs.stock.currentQty,
        stock_type: hs.stock.type,
      })),
    };

    return NextResponse.json({ data: hargaWithStocks });
  } catch (error: unknown) {
    console.error('PATCH /api/harga error:', error);
    if (error instanceof Error && error.message.includes('Unique constraint failed')) {
      return NextResponse.json({ error: 'Price entry with this name already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to update price entry' }, { status: 500 });
  }
}