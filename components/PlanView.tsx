"use client";

import type { Plan, PlanAction, TraceStep } from "@/lib/agent";

export type Decision = "approved" | "skipped";
export type LogEntry = { id: string; title: string; decision: Decision; at: string };

type Props = {
  plan: Plan;
  trace: TraceStep[];
  decisions: Record<string, Decision>;
  log: LogEntry[];
  onDecide: (a: PlanAction, d: Decision) => void;
  onDownload: (a: PlanAction) => void;
};

const label: Record<PlanAction["type"], string> = {
  rebook: "New flight",
  claim: "Compensation claim",
  change_request: "Change request",
  reminder: "Follow-up reminder",
};

function Icon({ type }: { type: PlanAction["type"] }) {
  const common = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (type === "rebook")
    return <svg {...common}><path d="M2 14l8-2 4-8h3l-2 8 5 1v2l-5 1 2 6h-3l-4-6-8-2z" /></svg>;
  if (type === "claim")
    return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>;
  if (type === "change_request")
    return <svg {...common}><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>;
  return <svg {...common}><path d="M6 9a6 6 0 0112 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 004 0" /></svg>;
}

export default function PlanView({ plan, trace, decisions, log, onDecide, onDownload }: Props) {
  const decided = Object.keys(decisions).length;
  const approved = Object.values(decisions).filter((d) => d === "approved").length;
  const all = decided === plan.actions.length;

  return (
    <section className="mt-16" aria-label="Your rescue plan">
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 className="w-cond text-4xl font-extrabold leading-none tracking-tight sm:text-5xl">What happened</h2>
          <p className="mt-4 max-w-[58ch] text-lg leading-relaxed">{plan.summary}</p>
        </div>
        <div className="lg:col-span-5">
          <h3 className="w-narrow text-lg font-bold">What this affects</h3>
          <ul className="mt-3 space-y-2">
            {plan.affected.map((x, i) => (
              <li key={i} className="flex gap-3 text-[15px] leading-snug">
                <svg className="mt-0.5 shrink-0 text-caution" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M12 3l10 18H2z" />
                  <path d="M12 10v5M12 17.5v.5" stroke="#fbfdff" strokeWidth="2" strokeLinecap="round" />
                </svg>
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <h2 className="w-cond text-3xl font-extrabold tracking-tight">Your plan</h2>
          <p className="mt-1 text-sm opacity-70">Nothing is sent or booked until you approve it.</p>
          <div className="mt-5 space-y-6">
            {plan.actions.map((a, i) => {
              const decision = decisions[a.id];
              return (
                <div key={a.id} className="ticket-wrap print-in" style={{ animationDelay: `${i * 160}ms` }}>
                  <article className="ticket">
                    <div className="p-5 sm:p-6">
                      <div className="flex items-center gap-2 text-sm font-semibold text-route">
                        <Icon type={a.type} />
                        <span>{label[a.type]}</span>
                      </div>
                      <h3 className="w-narrow mt-2 text-2xl font-bold leading-tight">{a.title}</h3>
                      <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed opacity-80">{a.details}</p>
                      {a.carbon_label && (
                        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-confirm/10 px-3 py-1 text-sm font-semibold text-confirm">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M5 19C5 8 12 4 20 4c0 8-3 15-13 15zM5 19l8-8" /></svg>
                          {a.carbon_label}
                        </p>
                      )}
                      {a.draft && (
                        <details className="mt-4 rounded-md border border-ink/15 bg-paper/50 p-3">
                          <summary className="cursor-pointer text-sm font-semibold">Read the draft</summary>
                          <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap font-sans text-sm leading-relaxed">{a.draft}</pre>
                        </details>
                      )}
                    </div>

                    <div className="ticket-stub">
                      <div className="barcode" aria-hidden />
                      {!decision ? (
                        <div className="flex flex-col gap-2">
                          <button onClick={() => onDecide(a, "approved")} className="rounded-md bg-ink px-4 py-2.5 font-semibold text-ticket hover:bg-[#1c4670]">Approve</button>
                          <button onClick={() => onDecide(a, "skipped")} className="rounded-md border border-ink/30 px-4 py-2 font-medium hover:bg-ink/5">Skip</button>
                        </div>
                      ) : (
                        <div className="relative flex min-h-24 flex-col justify-end gap-1 text-sm">
                          <span className={`stamp ${decision === "approved" ? "text-confirm" : "text-ink/50"}`}>{decision}</span>
                          {decision === "approved" && a.draft && (
                            <button onClick={() => navigator.clipboard.writeText(a.draft!)} className="text-left font-semibold underline underline-offset-2">Copy the draft</button>
                          )}
                          {decision === "approved" && a.ics && (
                            <button onClick={() => onDownload(a)} className="text-left font-semibold underline underline-offset-2">Add to calendar</button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                </div>
              );
            })}
          </div>
        </div>

        <aside className="lg:col-span-4">
          <h2 className="w-cond text-3xl font-extrabold tracking-tight">Decisions</h2>
          {all ? (
            <p className="mt-3 rounded-md border border-confirm/40 bg-confirm/10 p-4 font-semibold text-confirm">
              Trip rescued. You approved {approved} of {plan.actions.length}.
            </p>
          ) : (
            <p className="mt-3 text-sm opacity-70">{decided} of {plan.actions.length} decided.</p>
          )}
          {log.length > 0 && (
            <ul className="mt-4 space-y-2 border-l-2 border-ink/20 pl-4 text-sm">
              {log.map((l, i) => (
                <li key={i}><span className="tabular opacity-60">{l.at}</span> {l.decision === "approved" ? "Approved" : "Skipped"}: {l.title}</li>
              ))}
            </ul>
          )}
          <details className="mt-8">
            <summary className="cursor-pointer text-sm font-semibold">How the agent worked</summary>
            <ol className="mt-2 list-decimal pl-5 text-sm opacity-80">
              {trace.map((t, i) => <li key={i}>{t.tool}</li>)}
            </ol>
          </details>
        </aside>
      </div>
    </section>
  );
}
