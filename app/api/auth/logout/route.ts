import { NextResponse } from "next/server";
import { TOKEN_COOKIE, getToken } from "@/lib/google";

export async function POST() {
  const token = await getToken();
  if (token) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST" }).catch(() => {});
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(TOKEN_COOKIE);
  return res;
}
