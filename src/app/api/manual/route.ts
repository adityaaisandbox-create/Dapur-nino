import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

export async function GET() {
  try {
    const filePath = path.join(process.cwd(), "DATABASE_WIKI.md");
    const stat = await fs.stat(filePath);
    const content = await fs.readFile(filePath, "utf-8");

    return NextResponse.json({
      success: true,
      content,
      lastModified: stat.mtime.toISOString(),
    });
  } catch (error) {
    console.error("GET /api/manual error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to read manual" },
      { status: 500 }
    );
  }
}