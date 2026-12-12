import { createHmac, timingSafeEqual } from "node:crypto";
import { appOrigin } from "@/lib/google";

// Twilio WhatsApp webhook. The traveller forwards an airline message to the Skyfix WhatsApp number.
// We reply right away with a link that opens the rescue plan with that message loaded.
// The agent itself runs in the web app, because Twilio waits only about 15 seconds for a reply.

function xml(text: string) {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response><Message>${esc}</Message></Response>`, {
    headers: { "Content-Type": "text/xml" },
  });
}

function validSignature(url: string, params: Record<string, string>, signature: string | null, token: string) {
  if (!signature) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const expected = createHmac("sha1", token).update(data).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const form = await req.formData();
  const params: Record<string, string> = {};
  form.forEach((v, k) => (params[k] = String(v)));

  const token = process.env.TWILIO_AUTH_TOKEN;
  if (token) {
    const url = `${appOrigin(req)}/api/whatsapp`;
    if (!validSignature(url, params, req.headers.get("x-twilio-signature"), token)) {
      return new Response("Invalid signature", { status: 403 });
    }
  }

  const body = (params.Body ?? "").trim().slice(0, 1500);
  if (!body) return xml("Skyfix: forward me the airline message about your cancelled or delayed flight and I will prepare your rescue plan.");

  const encoded = Buffer.from(body, "utf8").toString("base64url");
  const link = `${appOrigin(req)}/?wa=${encoded}`;
  return xml(`Skyfix: got your message. Open your rescue plan here, and approve each step yourself:\n${link}`);
}
