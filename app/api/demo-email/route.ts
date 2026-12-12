import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

const FILES: Record<string, string> = {
  email: "cancellation-email.txt",
  whatsapp: "sample-whatsapp.txt",
};

export async function GET(req: Request) {
  const type = new URL(req.url).searchParams.get("type") ?? "email";
  const file = FILES[type] ?? FILES.email;
  const text = await readFile(path.join(process.cwd(), "data", file), "utf8");
  return NextResponse.json({ email: text });
}
