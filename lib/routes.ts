import { airport, distanceKm } from "@/lib/airports";
import emissions from "@/data/emissions.json";
import type { Option } from "@/lib/agent";

export const kgForKm = (km: number) => Math.round(km * emissions.kg_per_km.flight_long);

const HUBS = ["DXB", "DOH", "IST", "FRA", "SIN", "ORD"];

/** Ways to fly a route, worked out from airport positions. These are estimates, not real flights. */
export function estimateRoutes(from?: string, to?: string): Option[] {
  const a = airport(from);
  const b = airport(to);
  if (!a || !b) return [];
  const build = (via?: string): Option => {
    const hub = airport(via);
    const km = hub ? distanceKm(a, hub) + distanceKm(hub, b) : distanceKm(a, b);
    return {
      id: via ? `VIA-${via}` : "DIRECT",
      airline: "Routing estimate",
      flight: hub ? `Via ${hub.city}` : "Direct",
      from: a.code,
      to: b.code,
      via,
      stops: via ? 1 : 0,
      mode: "flight_long",
      distance_km: km,
      hours: Math.round(km / 800 + 0.5 + (via ? 2 : 0)),
      // Each extra take off burns more fuel, so a stop carries a small surcharge.
      kg_co2e: kgForKm(km) + (via ? 40 : 0),
      estimate: true,
      notes: "Ask the airline for seats",
    };
  };
  const direct = distanceKm(a, b);
  const vias = HUBS.filter((h) => h !== a.code && h !== b.code)
    .map((h) => build(h))
    .filter((o) => o.distance_km < direct * 1.5)
    .sort((x, y) => x.distance_km - y.distance_km)
    .slice(0, 2);
  // Short European hops usually have a rail alternative with far lower emissions.
  const rail: Option[] =
    a.eu && b.eu && direct < 1000 && ![a.code, b.code].includes("DUB")
      ? [{
          id: "RAIL", airline: "Rail estimate", flight: "By train", from: a.code, to: b.code, stops: 1, mode: "train",
          distance_km: Math.round(direct * 1.25), hours: Math.round((direct * 1.25) / 120 + 0.5),
          kg_co2e: Math.round(direct * 1.25 * emissions.kg_per_km.train), estimate: true, notes: "Check rail times before you choose",
        }]
      : [];
  return [build(), ...vias.slice(0, rail.length ? 1 : 2), ...rail];
}
