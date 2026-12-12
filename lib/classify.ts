import Anthropic from "@anthropic-ai/sdk";

export type Candidate = { id: string; from: string; subject: string; date: string };

// Layer 2 safety check: only sender and subject are shown to the model, never the body.
export async function keepAirlineDisruptions(items: Candidate[]): Promise<Candidate[]> {
  if (items.length === 0 || !process.env.ANTHROPIC_API_KEY) return items;
  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const res = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
      max_tokens: 300,
      messages: [
        {
          role: "user",
          content:
            "From this list of email senders and subjects, return the ids of emails that are an airline notice about a cancelled, delayed or disrupted flight. " +
            'Answer with JSON only, like {"ids":["a","b"]}.\n\n' +
            JSON.stringify(items.map(({ id, from, subject }) => ({ id, from, subject }))),
        },
      ],
    });
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const keep = new Set<string>(parsed.ids ?? []);
    return items.filter((i) => keep.has(i.id));
  } catch {
    return items;
  }
}
