import type Anthropic from "@anthropic-ai/sdk";
import itinerary from "@/data/itinerary.json";
import flights from "@/data/flights.json";
import emissions from "@/data/emissions.json";
import rules from "@/data/rules.json";

type Flight = (typeof flights)[number];

export const noticeTool: Anthropic.Tool = {
  name: "record_notice",
  description: "Record the details of the cancelled flight.",
  input_schema: {
    type: "object",
    properties: {
      airline: { type: "string" },
      flight: { type: "string", description: "Flight number, for example AU112" },
      from: { type: "string", description: "Origin IATA airport code" },
      to: { type: "string", description: "Destination IATA airport code" },
      date: { type: "string", description: "Departure date, YYYY-MM-DD" },
      departure_time: { type: "string", description: "Scheduled departure, HH:MM" },
      booking_ref: { type: "string" },
      reason: { type: "string", description: "Reason given, in a few words" },
      notice_days: { type: "number", description: "Days between the notice and departure, 0 if unclear" },
    },
    required: [],
  },
};

export const submitPlanTool: Anthropic.Tool = {
    name: "submit_plan",
    description:
      "Submit the rescue plan. Every action waits for the traveller to approve it.",
    input_schema: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Two sentence plain language summary of what happened and what you propose." },
        affected: {
          type: "array",
          items: { type: "string" },
          description: "Short lines describing what the cancellation affects.",
        },
        actions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              type: { type: "string", enum: ["rebook", "claim", "change_request", "reminder"] },
              title: { type: "string" },
              details: { type: "string", description: "One or two sentences on why." },
              draft: { type: "string", description: "Full draft text for claim or change_request actions." },
              option_id: { type: "string", description: "For rebook actions, the option id." },
              carbon_label: { type: "string", description: "For rebook actions, for example '41 kg CO2e, lowest carbon'." },
              reminder_date: { type: "string", description: "For reminder actions, an ISO date such as 2026-12-27." },
            },
            required: ["id", "type", "title", "details"],
          },
        },
      },
      required: ["summary", "affected", "actions"],
    },
  };

export function runTool(name: string, input: Record<string, unknown>): unknown {
  switch (name) {
    case "get_itinerary":
      return itinerary;
    case "search_alternatives": {
      const from = String(input.from ?? "").toUpperCase();
      const to = String(input.to ?? "").toUpperCase();
      const results = (flights as Flight[]).filter((f) => f.from === from && f.to === to);
      return results.length ? results : { message: "No options found for that route" };
    }
    case "check_knock_on": {
      const cancelled = String(input.cancelled_flight ?? "").toUpperCase();
      const idx = itinerary.flights.findIndex((f) => f.flight === cancelled);
      if (idx === -1) return { message: "Flight not found in itinerary" };
      const later = itinerary.flights.slice(idx + 1);
      return {
        cancelled: itinerary.flights[idx],
        affected_connections: later,
        note: later.length
          ? "These later flights may be missed or need to be moved."
          : "No later flights are connected.",
      };
    }
    case "carbon_compare": {
      const ids = (input.option_ids as string[]) ?? [];
      const rows = ids
        .map((id) => (flights as Flight[]).find((f) => f.id === id))
        .filter((f): f is Flight => Boolean(f))
        .map((f) => {
          const perKm = (emissions.kg_per_km as Record<string, number>)[f.mode] ?? 0.15;
          return { id: f.id, flight: f.flight, mode: f.mode, kg_co2e: Math.round(f.distance_km * perKm) };
        });
      const lowest = rows.length ? rows.reduce((a, b) => (a.kg_co2e <= b.kg_co2e ? a : b)).id : null;
      return { options: rows, lowest_carbon_id: lowest, note: emissions.note };
    }
    case "calculate_compensation": {
      const km = Number(input.distance_km ?? 0);
      const notice = Number(input.notice_days ?? 0);
      const band = rules.bands.find((b) => km <= b.max_km);
      return {
        amount_eur: band?.amount_eur ?? 0,
        notice_days: notice,
        likely_eligible_on_notice: notice < 14,
        conditions: rules.conditions,
        note: rules.note,
      };
    }
    default:
      return { error: `Unknown tool ${name}` };
  }
}
