import Anthropic from "@anthropic-ai/sdk";
import { runTool, submitPlanTool, noticeTool } from "@/lib/tools";
import { airport, distanceKm } from "@/lib/airports";
import { estimateRoutes, kgForKm } from "@/lib/routes";
import { buildIcs } from "@/lib/ics";

export type PlanAction = {
  id: string;
  type: "rebook" | "claim" | "change_request" | "reminder";
  title: string;
  details: string;
  draft?: string;
  option_id?: string;
  carbon_label?: string;
  reminder_date?: string;
  ics?: string;
};

export type Plan = { summary: string; affected: string[]; actions: PlanAction[] };

export type Notice = {
  airline?: string;
  flight?: string;
  from?: string;
  to?: string;
  date?: string;
  departure_time?: string;
  booking_ref?: string;
  reason?: string;
  notice_days?: number;
};

export type Option = {
  id: string; airline: string; flight: string; from: string; to: string; via?: string;
  departs?: string; arrives?: string; stops: number; mode: string; notes: string; kg_co2e?: number;
  distance_km: number; hours?: number; estimate?: boolean;
};

export type Compensation = { coverage: "applies" | "depends_on_airline" | "not_covered" | "unknown"; amount_eur?: number; distance_km?: number };

export type TraceStep =
  | { tool: "read_notice"; notice: Notice }
  | { tool: "check_trip"; matched: boolean; connections: { flight: string; from: string; to: string }[] }
  | { tool: "search_flights"; options: Option[] }
  | { tool: "compare_carbon"; options: Option[]; lowest?: string; original_kg?: number }
  | { tool: "check_compensation"; compensation: Compensation }
  | { tool: "write_plan" };

const WRITER = `You are Skyfix, helping a traveller after a flight cancellation. The facts below were gathered by Skyfix tools from the airline message and demo data.
Call submit_plan once.
- summary: two short sentences a first time flyer would understand. No jargon, codes only next to city names.
- Options marked estimate are routing ideas, not real flights: never call them booked or available seats.
- affected: up to three very short lines.
- actions: a rebook action for the cancelled route only if options are listed (balance arrival time and carbon), a rebook action for an affected connection only if options are listed, one claim action with a short polite letter (under 150 words) in draft, and one reminder about 14 days from today.
- details: one short sentence each.
Rules: nothing is sent or booked by you. Use only the facts given and never invent a flight or booking detail. Say compensation depends on the airline's reason. If coverage is not_covered or unknown, do not quote an amount.`;

// A small fast model reads the message; the main model writes the plan. Two calls in total.
const FAST_MODEL = () => process.env.ANTHROPIC_FAST_MODEL ?? "claude-haiku-5-5";
const MODEL = () => process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";

async function callTool(
  client: Anthropic,
  params: { model: string; max_tokens: number; system: string; tool: Anthropic.Tool; content: string; effort?: "low" },
): Promise<unknown> {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: params.content }];
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client.messages.create({
      model: params.model,
      max_tokens: params.max_tokens,
      system: params.system,
      tools: [params.tool],
      messages,
      ...(params.effort ? { output_config: { effort: params.effort } } : {}),
    });
    const use = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (use && res.stop_reason !== "max_tokens") return use.input;
    if (!use && res.content.length) {
      messages.push({ role: "assistant", content: res.content });
      messages.push({ role: "user", content: `Call ${params.tool.name} now.` });
    }
  }
  throw new Error("The agent did not produce a plan. Try again.");
}

export async function runAgent(
  email: string,
  onStep?: (step: TraceStep) => void,
): Promise<{ plan: Plan; trace: TraceStep[] }> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const trace: TraceStep[] = [];
  const step = (s: TraceStep) => {
    trace.push(s);
    onStep?.(s);
  };
  const today = new Date().toISOString().slice(0, 10);

  const notice = (await callTool(client, {
    model: FAST_MODEL(),
    max_tokens: 1024,
    system: `Extract the cancelled flight from the airline message by calling record_notice. Leave out anything the message does not say. Today is ${today}.`,
    tool: noticeTool,
    content: email.slice(0, 6000),
  })) as Notice;
  step({ tool: "read_notice", notice });

  const flightNo = (notice.flight ?? "").replace(/\s+/g, "").toUpperCase();
  const trip = runTool("check_knock_on", { cancelled_flight: flightNo }) as {
    cancelled?: { distance_km: number; from: string; to: string };
    affected_connections?: { flight: string; from: string; to: string }[];
  };
  // The demo itinerary only counts when both the flight number and the route agree.
  const matched = Boolean(trip.cancelled && trip.cancelled.from === notice.from?.toUpperCase() && trip.cancelled.to === notice.to?.toUpperCase());
  const connections = matched ? (trip.affected_connections ?? []) : [];
  step({ tool: "check_trip", matched, connections });

  const search = (from?: string, to?: string) => {
    const r = runTool("search_alternatives", { from, to });
    return Array.isArray(r) ? (r as Option[]) : [];
  };
  const found = [...search(notice.from, notice.to), ...connections.flatMap((c) => search(c.from, c.to))];
  // With no demo flights for this route, show routing estimates so the choice and carbon are still visible.
  const listed = found.some((o) => o.from === notice.from?.toUpperCase() && o.to === notice.to?.toUpperCase());
  const all = listed ? found : [...estimateRoutes(notice.from, notice.to), ...found];
  step({ tool: "search_flights", options: all });

  const carbon = runTool("carbon_compare", { option_ids: found.map((o) => o.id) }) as {
    options: { id: string; kg_co2e: number }[];
    lowest_carbon_id: string | null;
  };
  const options = all.map((o) => ({ ...o, kg_co2e: o.kg_co2e ?? carbon.options.find((c) => c.id === o.id)?.kg_co2e }));
  const lowest = [...options].sort((a, b) => (a.kg_co2e ?? 0) - (b.kg_co2e ?? 0)).find((o) => o.to === notice.to?.toUpperCase())?.id;
  const from = airport(notice.from);
  const to = airport(notice.to);
  const original_kg = from && to ? kgForKm(distanceKm(from, to)) : undefined;
  step({ tool: "compare_carbon", options, lowest, original_kg });

  // A booked flight on an EU or UK airline is covered even when it lands there from outside.
  const euCarrier = matched && /\b(UK|EU) carrier\b/.test((trip.cancelled as { airline?: string }).airline ?? "");
  const compensation = compensationFor(notice, euCarrier);
  step({ tool: "check_compensation", compensation });

  step({ tool: "write_plan" });
  const plan = (await callTool(client, {
    model: MODEL(),
    max_tokens: 6000,
    effort: "low",
    system: WRITER,
    tool: submitPlanTool,
    content: JSON.stringify({ today, message: email.slice(0, 3000), notice, affected_connections: connections, options, lowest_carbon_id: lowest, compensation }),
  })) as Plan;

  plan.affected ??= [];
  plan.actions = (plan.actions ?? []).map((a) =>
    a.type === "reminder" && a.reminder_date ? { ...a, ics: buildIcs(a.title, a.reminder_date, a.details) } : a,
  );
  return { plan, trace };
}

export function compensationFor(n: Notice, euCarrier: boolean): Compensation {
  const from = airport(n.from);
  const to = airport(n.to);
  if (!from || !to) return { coverage: "unknown" };
  const distance_km = distanceKm(from, to);
  if (!from.eu && !to.eu) return { coverage: "not_covered", distance_km };
  if ((n.notice_days ?? 0) >= 14) return { coverage: "not_covered", distance_km };
  const r = runTool("calculate_compensation", { distance_km, notice_days: n.notice_days ?? 0 }) as { amount_eur: number };
  return { coverage: from.eu || euCarrier ? "applies" : "depends_on_airline", amount_eur: r.amount_eur, distance_km };
}
