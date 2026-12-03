import { NextRequest, NextResponse } from "next/server";
import { getDb, initDb } from "@/lib/db/schema";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    await initDb();
    const db = await getDb();
    const { id } = await ctx.params;

    const harga = await db.get("SELECT * FROM harga WHERE id = ?", [id]);
    if (!harga) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const stockMappings = await db.all(
      `SELECT hs.*, s.name as stock_name, s.unit as stock_unit, s.current_qty as stock_qty
       FROM harga_stock hs
       JOIN stock s ON hs.stock_id = s.id
       WHERE hs.harga_id = ?`,
      [id]
    );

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
    await initDb();
    const db = await getDb();
    const { id } = await ctx.params;

    const body = await req.json();
    const { nama, harga, satuan, isi, tipe, category, is_active, stocks } = body;

    const existing = await db.get("SELECT * FROM harga WHERE id = ?", [id]);
    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const updates: string[] = [];
    const params: any[] = [];

    if (nama !== undefined) {
      updates.push("nama = ?");
      params.push(nama);
    }
    if (harga !== undefined) {
      updates.push("harga = ?");
      params.push(harga);
    }
    if (satuan !== undefined) {
      updates.push("satuan = ?");
      params.push(satuan);
    }
    if (isi !== undefined) {
      updates.push("isi = ?");
      params.push(isi);
    }
    if (tipe !== undefined) {
      updates.push("tipe = ?");
      params.push(tipe);
    }
    if (category !== undefined) {
      updates.push("category = ?");
      params.push(category);
    }
    if (is_active !== undefined) {
      updates.push("is_active = ?");
      params.push(is_active);
    }

    if (updates.length > 0) {
      updates.push("updated_at = CURRENT_TIMESTAMP");
      params.push(id);

      await db.run(
        `UPDATE harga SET ${updates.join(", ")} WHERE id = ?`,
        params
      );
    }

    // Update stock mappings if provided
    if (stocks !== undefined) {
      // Delete existing mappings
      await db.run("DELETE FROM harga_stock WHERE harga_id = ?", [id]);

      // Insert new mappings
      for (const stock of stocks) {
        if (stock.stock_id && stock.qty > 0) {
          await db.run(
            "INSERT INTO harga_stock (harga_id, stock_id, qty) VALUES (?, ?, ?)",
            [id, stock.stock_id, stock.qty]
          );
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("PATCH /api/harga/[id] error:", error);
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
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
    await initDb();
    const db = await getDb();
    const { id } = await ctx.params;

    const existing = await db.get("SELECT * FROM harga WHERE id = ?", [id]);
    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await db.run("DELETE FROM harga_stock WHERE harga_id = ?", [id]);
    await db.run("DELETE FROM harga WHERE id = ?", [id]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/harga/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete product" }, { status: 500 });
  }
}