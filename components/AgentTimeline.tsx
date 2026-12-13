"use client";

import type { TraceStep } from "@/lib/agent";

const STAGES: [TraceStep["tool"], string, string][] = [
  ["read_notice", "✉", "Reading your email"],
  ["check_trip", "⇄", "Checking connections"],
  ["search_flights", "✈", "Finding other routes"],
  ["compare_carbon", "☘", "Measuring carbon"],
  ["check_compensation", "€", "Checking your money"],
  ["write_plan", "✎", "Writing your letter"],
];

export default function AgentTimeline({ steps, running }: { steps: TraceStep[]; running: boolean }) {
  // write_plan is announced when it starts; the other steps when they finish.
  const done = running ? steps.filter((s) => s.tool !== "write_plan").length : STAGES.length;
  return (
    <ol className="mt-5 grid grid-cols-3 gap-2 lg:grid-cols-6" aria-live="polite">
      {STAGES.map(([tool, icon, title], i) => {
        const state = i < done ? "done" : i === done ? "active" : "todo";
        return (
          <li
            key={tool}
            className={`rounded-xl border p-3 text-center ${state === "active" ? "working border-route bg-route/10" : "border-ink/10 bg-ticket"} ${state === "todo" ? "opacity-40" : ""}`}
          >
            <span className={`mx-auto grid h-9 w-9 place-items-center rounded-full text-lg ${state === "done" ? "bg-confirm text-ticket" : "bg-ink/10"}`}>
              {state === "done" ? "✓" : icon}
            </span>
            <span className="mt-2 block text-xs font-semibold leading-snug">{title}</span>
          </li>
        );
      })}
    </ol>
  );
}
