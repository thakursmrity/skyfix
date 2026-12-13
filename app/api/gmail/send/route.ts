import { NextResponse } from "next/server";
import { demoInbox, getToken, gmailFetch } from "@/lib/google";

// Sends one approved request to the demo airline inbox. The browser cannot choose the recipient.
export async function POST(req: Request) {
  const token = await getToken();
  if (!token) return NextResponse.json({ error: "Connect Gmail first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const subject = String(body.subject ?? "").replace(/[\r\n]+/g, " ").slice(0, 150).trim();
  const text = String(body.text ?? "").slice(0, 5000).trim();
  if (!subject || !text) return NextResponse.json({ error: "Nothing to send." }, { status: 400 });

  try {
    const profile = await gmailFetch(token, "profile");
    const to = demoInbox(profile.emailAddress);
    const message = [
      `To: ${to}`,
      `Subject: =?UTF-8?B?${Buffer.from(`[Skyfix demo] ${subject}`).toString("base64")}?=`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      Buffer.from(text).toString("base64"),
    ].join("\r\n");
    const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ raw: Buffer.from(message).toString("base64url") }),
    });
    if (res.status === 403)
      return NextResponse.json({ error: "Skyfix is not allowed to send yet. Disconnect Gmail, connect again and allow sending." }, { status: 403 });
    if (!res.ok) throw new Error(`Gmail error ${res.status}`);
    return NextResponse.json({ to });
  } catch {
    return NextResponse.json({ error: "The email could not be sent. Connect Gmail again and retry." }, { status: 500 });
  }
}
