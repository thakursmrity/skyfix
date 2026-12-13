import { NextResponse } from "next/server";
import { demoInbox, getToken, gmailFetch } from "@/lib/google";

export async function GET() {
  const token = await getToken();
  if (!token) return NextResponse.json({ connected: false });
  try {
    const profile = await gmailFetch(token, "profile");
    return NextResponse.json({ connected: true, email: profile.emailAddress, demoTo: demoInbox(profile.emailAddress) });
  } catch (e) {
    const expired = e instanceof Error && e.message === "expired";
    return NextResponse.json({ connected: !expired });
  }
}
