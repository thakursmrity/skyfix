import { NextResponse } from "next/server";
import { SEARCH_QUERY, getToken, gmailFetch } from "@/lib/google";
import { keepAirlineDisruptions, type Candidate } from "@/lib/classify";

// ?quick=1 is the background alert check: subject rules only, no model call.
export async function GET(req: Request) {
  const token = await getToken();
  if (!token) return NextResponse.json({ error: "Connect Gmail first." }, { status: 401 });
  const quick = new URL(req.url).searchParams.get("quick") === "1";
  try {
    const list = await gmailFetch(token, `messages?maxResults=15&q=${encodeURIComponent(SEARCH_QUERY)}`);
    const ids: string[] = (list.messages ?? []).map((m: { id: string }) => m.id);
    const items: Candidate[] = await Promise.all(
      ids.map(async (id) => {
        const m = await gmailFetch(token, `messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`);
        const h = (name: string) => m.payload?.headers?.find((x: { name: string }) => x.name.toLowerCase() === name.toLowerCase())?.value ?? "";
        return { id, from: h("From"), subject: h("Subject"), date: h("Date") };
      }),
    );
    const matches = await keepAirlineDisruptions(items, quick);
    return NextResponse.json({ matches });
  } catch (e) {
    const expired = e instanceof Error && e.message === "expired";
    return NextResponse.json(
      { error: expired ? "Your Gmail connection expired. Connect again." : "Could not search Gmail." },
      { status: expired ? 401 : 500 },
    );
  }
}
