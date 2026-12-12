import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const harga = await prisma.harga.findUnique({
      where: { id: Number(id) },
      include: {
        hargaStocks: {
          include: {
            stock: {
              select: { name: true, unit: true, currentQty: true },
            },
          },
        },
      },
    });

    if (!harga) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const stockMappings = harga.hargaStocks.map((hs) => ({
      ...hs,
      stock_name: hs.stock.name,
      stock_unit: hs.stock.unit,
      stock_qty: hs.stock.currentQty,
    }));

    return NextResponse.json({
      success: true,
      data: {
        ...harga,
        stocks: stockMappings,
      },
    });
  } catch (error) {
    console.error("GET /api/harga/[id] error:", error);
    return NextResponse.json({ error: "Failed to fetch product detail" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const body = await req.json();
    const { nama, harga, satuan, isi, tipe, category, is_active, stocks } = body;

    const existing = await prisma.harga.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const updates: Record<string, any> = {};
    if (nama !== undefined) updates.nama = nama;
    if (harga !== undefined) updates.harga = harga;
    if (satuan !== undefined) updates.satuan = satuan;
    if (isi !== undefined) updates.isi = isi;
    if (tipe !== undefined) updates.tipe = tipe;
    if (category !== undefined) updates.category = category;
    if (is_active !== undefined) updates.isActive = is_active;

    await prisma.harga.update({
      where: { id: Number(id) },
      data: {
        ...updates,
        ...(stocks !== undefined && Array.isArray(stocks)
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
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("PATCH /api/harga/[id] error:", error);
    if (error instanceof Error && error.message.includes("Unique constraint failed")) {
      return NextResponse.json({ error: "Price entry with this name already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const existing = await prisma.harga.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await prisma.$transaction([
      prisma.hargaStock.deleteMany({ where: { hargaId: Number(id) } }),
      prisma.harga.delete({ where: { id: Number(id) } }),
    ]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/harga/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete product" }, { status: 500 });
  }
}