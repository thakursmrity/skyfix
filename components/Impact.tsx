"use client";

import type { Option } from "@/lib/agent";

// World average is about 4.7 tonnes of CO2 per person per year (Our World in Data), so about 13 kg a day.
const KG_PER_DAY = 4700 / 365;

export default function Impact({ originalKg, options, picked }: { originalKg: number; options: Option[]; picked?: Option }) {
  const days = Math.round(originalKg / KG_PER_DAY);
  const rows = [
    { id: "original", label: "Cancelled flight", kg: originalKg },
    ...options.map((o) => ({ id: o.id, label: o.flight, kg: o.kg_co2e ?? 0 })),
  ];
  const max = Math.max(...rows.map((r) => r.kg), 1);
  const diff = picked?.kg_co2e ? picked.kg_co2e - originalKg : 0;

  return (
    <section className="panel p-5" aria-label="Carbon impact">
      <h2 className="text-base font-bold">Carbon impact</h2>
      <p className="mt-3 text-3xl font-bold tabular">{originalKg.toLocaleString("en")} <span className="text-base font-semibold text-muted">kg CO2 per seat</span></p>
      <p className="mt-1 text-sm">About {days} days of an average person&apos;s whole carbon footprint.</p>
      <ul className="mt-4 space-y-3">
        {rows.map((r) => (
          <li key={r.id}>
            <div className="flex justify-between gap-2 text-sm">
              <span className={r.id === picked?.id ? "font-bold" : ""}>{r.label}{r.id === picked?.id ? " (your pick)" : ""}</span>
              <span className="tabular font-semibold">{r.kg.toLocaleString("en")} kg</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-paper">
              <div
                className={`bar h-full rounded-full ${r.id === "original" ? "bg-route" : r.id === picked?.id ? (diff > 0 ? "bg-caution" : "bg-confirm") : "bg-[#9fb0c8]"}`}
                style={{ width: `${(r.kg / max) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
      {picked && (
        <p className={`mt-4 rounded-lg p-3 text-sm font-medium ${diff < 0 ? "bg-confirm/10 text-confirm" : "bg-paper"}`}>
          {diff === 0 ? "Your pick emits about the same as the cancelled flight." : `Your pick emits ${Math.abs(diff).toLocaleString("en")} kg ${diff > 0 ? "more" : "less"} than the cancelled flight.`}
        </p>
      )}
      <p className="mt-3 text-xs text-muted">
        Estimates from illustrative per km factors, not airline data.{" "}
        <a className="underline" href="https://ourworldindata.org/carbon-footprint-flying" target="_blank" rel="noopener noreferrer">Our World in Data on flying</a>
      </p>
    </section>
  );
}
