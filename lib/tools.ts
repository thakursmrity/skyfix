import type Anthropic from "@anthropic-ai/sdk";
import itinerary from "@/data/itinerary.json";
import flights from "@/data/flights.json";
import emissions from "@/data/emissions.json";
import rules from "@/data/rules.json";

type Flight = (typeof flights)[number];

export const toolDefinitions: Anthropic.Tool[] = [
  {
    name: "get_itinerary",
    description:
      "Returns the traveller's booked flights. Use it to see which other flights are connected to the cancelled one.",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "search_alternatives",
    description:
      "Finds alternative flights or trains. Provide the origin and destination airport or city codes. Returns options with times, stops, distance and notes.",
    input_schema: {
      type: "object",
      properties: {
        from: { type: "string", description: "Origin code, for example DEL" },
        to: { type: "string", description: "Destination code, for example LHR" },
      },
      required: ["from", "to"],
    },
  },
  {
    name: "check_knock_on",
    description:
      "Given a cancelled flight number, lists the other booked flights that are affected, for example a connecting flight that can no longer be made.",
    input_schema: {
      type: "object",
      properties: { cancelled_flight: { type: "string", description: "For example AU112" } },
      required: ["cancelled_flight"],
    },
  },
  {
    name: "carbon_compare",
    description:
      "Returns estimated kg CO2e per passenger for each option id, and which option is the lowest carbon.",
    input_schema: {
      type: "object",
      properties: {
        option_ids: { type: "array", items: { type: "string" }, description: "Option ids such as ALT1" },
      },
      required: ["option_ids"],
    },
  },
  {
    name: "calculate_compensation",
    description:
      "Looks up the flat compensation band for a cancelled flight by distance and returns the amount in EUR plus the conditions that apply.",
    input_schema: {
      type: "object",
      properties: {
        distance_km: { type: "number" },
        notice_days: { type: "number", description: "Days of notice given before departure, 0 if none" },
      },
      required: ["distance_km", "notice_days"],
    },
  },
  {
    name: "submit_plan",
    description:
      "Call this once, last, with the final rescue plan. Every action must wait for the traveller to approve it. Do not call it until you have used the other tools.",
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
  },
];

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
