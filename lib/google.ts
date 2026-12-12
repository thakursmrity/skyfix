import { cookies } from "next/headers";

export const TOKEN_COOKIE = "skyfix_gmail_token";
export const STATE_COOKIE = "skyfix_oauth_state";
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

export function appOrigin(req: Request): string {
  return process.env.APP_URL ?? new URL(req.url).origin;
}

export function redirectUri(req: Request): string {
  return `${appOrigin(req)}/api/auth/google/callback`;
}

export async function getToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(TOKEN_COOKIE)?.value ?? null;
}

export const SEARCH_QUERY =
  "(subject:cancelled OR subject:canceled OR subject:cancellation OR subject:disruption OR subject:rescheduled) " +
  "subject:(flight OR booking OR trip OR journey) newer_than:90d";

export async function gmailFetch(token: string, path: string) {
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(res.status === 401 ? "expired" : `Gmail error ${res.status}`);
  return res.json();
}

type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[] };

function decode(data?: string): string {
  return data ? Buffer.from(data, "base64url").toString("utf8") : "";
}

function findBody(part: Part, mime: string): string {
  if (part.mimeType === mime && part.body?.data) return decode(part.body.data);
  for (const p of part.parts ?? []) {
    const found = findBody(p, mime);
    if (found) return found;
  }
  return "";
}

export function extractText(payload: Part): string {
  const plain = findBody(payload, "text/plain");
  if (plain) return plain.trim();
  const html = findBody(payload, "text/html");
  return html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
