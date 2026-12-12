import { NextResponse } from "next/server";
import { getToken } from "@/lib/google";

export async function GET() {
  return NextResponse.json({ connected: Boolean(await getToken()) });
}
