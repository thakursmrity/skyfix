import { NextResponse } from "next/server";
import { extractText, getToken, gmailFetch } from "@/lib/google";

// Reads one message body, only after the traveller picked it from the matches.
export async function GET(req: Request) {
  const token = await getToken();
  if (!token) return NextResponse.json({ error: "Connect Gmail first." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id || !/^[A-Za-z0-9]+$/.test(id)) return NextResponse.json({ error: "Missing email id." }, { status: 400 });
  try {
    const m = await gmailFetch(token, `messages/${id}?format=full`);
    const h = (name: string) => m.payload?.headers?.find((x: { name: string }) => x.name === name)?.value ?? "";
    const text = `From: ${h("From")}\nSubject: ${h("Subject")}\nDate: ${h("Date")}\n\n${extractText(m.payload)}`;
    return NextResponse.json({ email: text });
  } catch {
    return NextResponse.json({ error: "Could not read that email." }, { status: 500 });
  }
}
