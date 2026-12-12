import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export async function GET() {
  const text = await readFile(path.join(process.cwd(), "data", "cancellation-email.txt"), "utf8");
  return NextResponse.json({ email: text });
}
