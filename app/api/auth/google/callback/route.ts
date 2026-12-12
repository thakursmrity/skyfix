import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { STATE_COOKIE, TOKEN_COOKIE, appOrigin, redirectUri } from "@/lib/google";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const saved = jar.get(STATE_COOKIE)?.value;
  const home = new URL("/", appOrigin(req));

  if (!code || !state || state !== saved) {
    home.searchParams.set("gmail", "error");
    return NextResponse.redirect(home);
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: redirectUri(req),
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) {
    home.searchParams.set("gmail", "error");
    return NextResponse.redirect(home);
  }
  const { access_token, expires_in } = await tokenRes.json();
  home.searchParams.set("gmail", "connected");
  const res = NextResponse.redirect(home);
  res.cookies.set(TOKEN_COOKIE, access_token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: Math.max(60, (expires_in ?? 3600) - 60),
    path: "/",
  });
  res.cookies.delete(STATE_COOKIE);
  return res;
}
