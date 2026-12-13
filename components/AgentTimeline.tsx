"use client";

import type { Option, TraceStep } from "@/lib/agent";

const STAGES: { tool: TraceStep["tool"]; title: string; busy: string }[] = [
  { tool: "read_notice", title: "Read the airline message", busy: "Finding the flight, route and reason" },
  { tool: "check_trip", title: "Check the rest of your trip", busy: "Looking for connections that break" },
  { tool: "search_flights", title: "Find other flights", busy: "Searching the route" },
  { tool: "compare_carbon", title: "Compare carbon", busy: "Estimating emissions" },
  { tool: "check_compensation", title: "Check compensation", busy: "Measuring distance and rules" },
  { tool: "write_plan", title: "Write your plan and claim letter", busy: "Drafting. This is the longest step" },
];

const Chip = ({ children, tone = "" }: { children: React.ReactNode; tone?: string }) => (
  <span className={`rounded-full border border-ink/20 bg-white px-2.5 py-1 text-xs font-semibold ${tone}`}>{children}</span>
);

function Carbon({ options, lowest }: { options: Option[]; lowest?: string }) {
  const max = Math.max(...options.map((o) => o.kg_co2e ?? 0), 1);
  return (
    <ul className="mt-2 space-y-1.5">
      {options.map((o) => (
        <li key={o.id} className="grid grid-cols-[6.5rem_1fr_4rem] items-center gap-2 text-xs">
          <span className="truncate font-semibold">{o.flight}</span>
          <span className="h-2.5 rounded-full bg-ink/10">
            <span className={`bar block h-full rounded-full ${o.id === lowest ? "bg-confirm" : "bg-airway"}`} style={{ width: `${((o.kg_co2e ?? 0) / max) * 100}%` }} />
          </span>
          <span className="tabular text-right">{o.kg_co2e} kg</span>
        </li>
      ))}
    </ul>
  );
}

function Finding({ s }: { s: TraceStep }) {
  const row = "mt-2 flex flex-wrap gap-1.5";
  if (s.tool === "read_notice") {
    const n = s.notice;
    return (
      <div className={row}>
        {n.flight && <Chip>{n.flight}</Chip>}
        {n.from && n.to && <Chip>{n.from} to {n.to}</Chip>}
        {n.date && <Chip>{n.date} {n.departure_time}</Chip>}
        {n.reason && <Chip tone="text-route">{n.reason}</Chip>}
      </div>
    );
  }
  if (s.tool === "check_trip")
    return (
      <div className={row}>
        {s.connections.length
          ? s.connections.map((c) => <Chip key={c.flight} tone="text-caution">{c.flight} {c.from} to {c.to} at risk</Chip>)
          : <Chip>{s.matched ? "No connections affected" : "No other booking on file"}</Chip>}
      </div>
    );
  if (s.tool === "search_flights")
    return (
      <div className={row}>
        {s.options.length
          ? s.options.map((o) => <Chip key={o.id}>{o.flight} {o.from} to {o.to}{o.via ? ` via ${o.via}` : ""}</Chip>)
          : <Chip tone="text-route">No flights for this route in the demo data</Chip>}
      </div>
    );
  if (s.tool === "compare_carbon") return s.options.length ? <Carbon options={s.options} lowest={s.lowest} /> : <div className={row}><Chip>Nothing to compare</Chip></div>;
  if (s.tool === "check_compensation") {
    const c = s.compensation;
    return (
      <div className={row}>
        {c.distance_km && <Chip>{c.distance_km.toLocaleString("en")} km</Chip>}
        {c.coverage === "applies" && <Chip tone="text-confirm">Up to EUR {c.amount_eur} likely</Chip>}
        {c.coverage === "depends_on_airline" && <Chip>EUR {c.amount_eur} only if the airline is EU or UK based</Chip>}
        {c.coverage === "not_covered" && <Chip>Outside EU and UK rules</Chip>}
        {c.coverage === "unknown" && <Chip>Route not recognised</Chip>}
      </div>
    );
  }
  return null;
}

export default function AgentTimeline({ steps, running }: { steps: TraceStep[]; running: boolean }) {
  // write_plan is announced when it starts; every other step is announced when it finishes.
  const done = steps.filter((s) => s.tool !== "write_plan").length + (!running && steps.some((s) => s.tool === "write_plan") ? 1 : 0);
  return (
    <div className="rounded-xl border border-ink/20 bg-ticket p-5" aria-live="polite">
      <div className="flex items-baseline justify-between">
        <h2 className="w-cond text-3xl font-extrabold tracking-tight">{running ? "Rescuing your trip" : "What Skyfix did"}</h2>
        <span className="tabular text-sm opacity-60">{done} of {STAGES.length}</span>
      </div>
      <div className="mt-3 h-1.5 rounded-full bg-ink/10">
        <div className="h-full rounded-full bg-route transition-all duration-500" style={{ width: `${(done / STAGES.length) * 100}%` }} />
      </div>
      <ol className="mt-4 space-y-3">
        {STAGES.map((stage, i) => {
          const state = i < done ? "done" : i === done && running ? "active" : "todo";
          const found = steps.find((s) => s.tool === stage.tool);
          return (
            <li key={stage.tool} className={`flex gap-3 ${state === "todo" ? "opacity-40" : ""}`}>
              <span className="step-dot mt-1.5 shrink-0" data-state={state} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-snug">{stage.title}</p>
                {state === "active" && <p className="text-sm opacity-70">{stage.busy}</p>}
                {state === "done" && found && <div className="fade-in"><Finding s={found} /></div>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
