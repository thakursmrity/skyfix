"use client";

import type { Option } from "@/lib/agent";

// World average is about 4.7 tonnes of CO2 per person per year (Our World in Data), so about 13 kg a day.
const KG_PER_DAY = 4700 / 365;

const link = "font-semibold underline underline-offset-2";

export default function Impact({ originalKg, options, picked }: { originalKg: number; options: Option[]; picked?: Option }) {
  const days = Math.round(originalKg / KG_PER_DAY);
  const shown = Math.min(days, 180);
  const rows: { label: string; kg: number; tone: string }[] = [
    { label: "Your cancelled flight", kg: originalKg, tone: "bg-route" },
    ...options.map((o) => ({
      label: o.estimate ? o.flight : o.flight,
      kg: o.kg_co2e ?? 0,
      tone: o.id === picked?.id ? "bg-confirm" : "bg-airway",
    })),
  ];
  const max = Math.max(...rows.map((r) => r.kg), 1);
  const diff = picked?.kg_co2e ? picked.kg_co2e - originalKg : 0;

  return (
    <div className="overflow-hidden rounded-3xl bg-[#0f3d34] p-6 text-ticket sm:p-8">
      <div className="grid gap-8 lg:grid-cols-2">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[#8fe0b8]">Your carbon story</p>
          <p className="w-cond mt-2 text-5xl font-extrabold leading-none sm:text-6xl">{originalKg.toLocaleString("en")} kg CO2</p>
          <p className="mt-3 text-lg leading-relaxed">
            One seat on this flight equals about <strong>{days} days</strong> of an average person&apos;s whole carbon footprint.
          </p>
          <div className="mt-4 flex flex-wrap gap-1" aria-hidden>
            {Array.from({ length: shown }).map((_, i) => (
              <span key={i} className="pop h-2.5 w-2.5 rounded-sm bg-[#8fe0b8]" style={{ animationDelay: `${i * 8}ms` }} />
            ))}
          </div>
          <p className="mt-2 text-xs opacity-70">Each square is one day. Rough estimate.</p>
        </div>

        <div>
          <p className="font-bold">How your choices compare</p>
          <ul className="mt-3 space-y-3">
            {rows.map((r, i) => (
              <li key={r.label + i}>
                <div className="flex justify-between text-sm">
                  <span>{r.label}</span>
                  <span className="tabular font-bold">{r.kg.toLocaleString("en")} kg</span>
                </div>
                <div className="mt-1 h-3 rounded-full bg-white/15">
                  <div className={`bar h-full rounded-full ${r.tone === "bg-confirm" ? "bg-[#8fe0b8]" : r.tone === "bg-route" ? "bg-[#ff7ab6]" : "bg-[#5cc3c9]"}`} style={{ width: `${(r.kg / max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
          {picked && (
            <p className="mt-4 rounded-xl bg-white/10 p-3 text-sm">
              Your selected route is {diff === 0 ? "about the same as" : `${Math.abs(diff).toLocaleString("en")} kg ${diff > 0 ? "more than" : "less than"}`} the cancelled flight.
            </p>
          )}
        </div>
      </div>

      <div className="mt-8 grid gap-3 md:grid-cols-3">
        {[
          ["Fly direct when you can", "Take off and climb burn a lot of fuel, and detours add distance."],
          ["Economy goes further", "Premium seats take more room, so each carries a bigger share of the emissions."],
          ["Short hop? Check rail", "Where a train exists, it usually emits far less than flying."],
        ].map(([t, d]) => (
          <div key={t} className="rounded-2xl bg-white/10 p-4">
            <p className="font-bold">{t}</p>
            <p className="mt-1 text-sm opacity-85">{d}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs opacity-70">
        Flight figures use illustrative per km factors, not airline data. Background:{" "}
        <a className={link} href="https://ourworldindata.org/carbon-footprint-flying" target="_blank" rel="noopener noreferrer">Our World in Data on flying</a>.
      </p>
    </div>
  );
}
