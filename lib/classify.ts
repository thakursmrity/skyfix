import Anthropic from "@anthropic-ai/sdk";

export type Candidate = { id: string; from: string; subject: string; date: string };

/** Obvious flight disruption subjects need no model, so they cost no tokens. */
export function looksLikeDisruption(subject: string): boolean {
  return /cancel|disrupt|reschedul|delay/i.test(subject) && /flight|airline|booking|trip|journey|PNR/i.test(subject);
}

// Only sender and subject of the unclear ones are shown to the model, never the body.
export async function keepAirlineDisruptions(items: Candidate[], quick = false): Promise<Candidate[]> {
  const sure = new Set(items.filter((i) => looksLikeDisruption(i.subject)).map((i) => i.id));
  const unsure = items.filter((i) => !sure.has(i.id));
  if (!quick && unsure.length && process.env.ANTHROPIC_API_KEY) {
    try {
      const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const res = await client.messages.create({
        model: process.env.ANTHROPIC_FAST_MODEL ?? "claude-haiku-5-5",
        max_tokens: 500,
        messages: [
          {
            role: "user",
            content:
              "Which of these emails are airline or travel agency notices about a cancelled, delayed or disrupted flight? " +
              'Answer with JSON only, like {"ids":["a","b"]}.\n\n' +
              JSON.stringify(unsure.map(({ id, from, subject }) => ({ id, from, subject }))),
          },
        ],
      });
      const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
      const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
      for (const id of parsed.ids ?? []) sure.add(id);
    } catch {
      // The obvious matches are still returned.
    }
  }
  return items.filter((i) => sure.has(i.id));
}
