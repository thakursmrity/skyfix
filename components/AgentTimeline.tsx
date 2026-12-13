"use client";

import type { TraceStep } from "@/lib/agent";

const STAGES: [TraceStep["tool"], string][] = [
  ["read_notice", "Read the airline notice"],
  ["check_trip", "Check connecting flights"],
  ["search_flights", "Find other ways to travel"],
  ["compare_carbon", "Compare carbon"],
  ["check_compensation", "Check compensation"],
  ["write_plan", "Draft your emails"],
];

export default function AgentTimeline({ steps, running }: { steps: TraceStep[]; running: boolean }) {
  // write_plan is announced when it starts; the other steps when they finish.
  const done = running ? steps.filter((s) => s.tool !== "write_plan").length : STAGES.length;
  return (
    <ol className="panel space-y-3 p-5" aria-live="polite">
      {STAGES.map(([tool, title], i) => {
        const state = i < done ? "done" : i === done ? "active" : "todo";
        return (
          <li key={tool} className={`flex items-center gap-3 text-sm ${state === "todo" ? "text-muted" : "font-semibold"}`}>
            {state === "active" ? (
              <span className="spin h-5 w-5 rounded-full border-2 border-line border-t-airway" />
            ) : (
              <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${state === "done" ? "bg-confirm text-white" : "border-2 border-line"}`}>
                {state === "done" ? "✓" : ""}
              </span>
            )}
            {title}
          </li>
        );
      })}
    </ol>
  );
}
