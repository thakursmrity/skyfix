"use client";

import { useState } from "react";
import type { Plan, PlanAction, TraceStep } from "@/lib/agent";

type Decision = "approved" | "skipped";
type LogEntry = { id: string; title: string; decision: Decision; at: string };

const typeLabel: Record<PlanAction["type"], string> = {
  rebook: "Rebook",
  claim: "Compensation claim",
  change_request: "Change request",
  reminder: "Reminder",
};

export default function Home() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [trace, setTrace] = useState<TraceStep[]>([]);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [log, setLog] = useState<LogEntry[]>([]);

  async function loadDemo() {
    const res = await fetch("/api/demo-email");
    const data = await res.json();
    setEmail(data.email);
  }

  async function rescue() {
    setLoading(true);
    setError("");
    setPlan(null);
    setDecisions({});
    setLog([]);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Request failed");
      setPlan(data.plan);
      setTrace(data.trace);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  function decide(a: PlanAction, decision: Decision) {
    setDecisions((d) => ({ ...d, [a.id]: decision }));
    setLog((l) => [...l, { id: a.id, title: a.title, decision, at: new Date().toLocaleTimeString() }]);
  }

  function downloadIcs(a: PlanAction) {
    if (!a.ics) return;
    const url = URL.createObjectURL(new Blob([a.ics], { type: "text/calendar" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "skyfix-reminder.ics";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 text-zinc-900">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Skyfix</h1>
        <p className="mt-1 text-zinc-600">
          Paste a flight cancellation email. The agent works out what is affected and prepares the fix. You approve every step.
        </p>
      </header>

      <section className="rounded-xl border border-zinc-200 bg-white p-4">
        <div className="mb-2 flex items-center justify-between">
          <label htmlFor="email" className="text-sm font-medium">Cancellation email</label>
          <button onClick={loadDemo} className="text-sm text-blue-700 underline">Load demo email</button>
        </div>
        <textarea
          id="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          rows={9}
          placeholder="Paste the airline email here"
          className="w-full rounded-lg border border-zinc-300 p-3 font-mono text-sm"
        />
        <button
          onClick={rescue}
          disabled={loading || !email.trim()}
          className="mt-3 rounded-lg bg-blue-700 px-5 py-2.5 font-medium text-white disabled:opacity-50"
        >
          {loading ? "Rescuing your trip..." : "Rescue my trip"}
        </button>
        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
      </section>

      {plan && (
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          <div className="space-y-4 md:col-span-2">
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
              <h2 className="font-semibold">What happened</h2>
              <p className="mt-1 text-sm">{plan.summary}</p>
            </div>

            {plan.actions.map((a) => {
              const decision = decisions[a.id];
              return (
                <article key={a.id} className="rounded-xl border border-zinc-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wide text-blue-700">{typeLabel[a.type]}</span>
                      <h3 className="font-semibold">{a.title}</h3>
                    </div>
                    {a.carbon_label && (
                      <span className="shrink-0 rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800">
                        {a.carbon_label}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-zinc-600">{a.details}</p>

                  {a.draft && (
                    <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-sm">{a.draft}</pre>
                  )}

                  {!decision ? (
                    <div className="mt-3 flex gap-2">
                      <button onClick={() => decide(a, "approved")} className="rounded-lg bg-green-700 px-4 py-1.5 text-sm font-medium text-white">Approve</button>
                      <button onClick={() => decide(a, "skipped")} className="rounded-lg border border-zinc-300 px-4 py-1.5 text-sm">Skip</button>
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                      <span className={decision === "approved" ? "font-medium text-green-700" : "text-zinc-500"}>
                        {decision === "approved" ? "Approved" : "Skipped"}
                      </span>
                      {decision === "approved" && a.draft && (
                        <button onClick={() => navigator.clipboard.writeText(a.draft!)} className="text-blue-700 underline">Copy letter</button>
                      )}
                      {decision === "approved" && a.ics && (
                        <button onClick={() => downloadIcs(a)} className="text-blue-700 underline">Download calendar reminder</button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <aside className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <h2 className="font-semibold">What is affected</h2>
              <ul className="mt-1 list-disc pl-5 text-sm">
                {plan.affected.map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4">
              <h2 className="font-semibold">Approval log</h2>
              {log.length === 0 ? (
                <p className="mt-1 text-sm text-zinc-500">No decisions yet.</p>
              ) : (
                <ul className="mt-1 space-y-1 text-sm">
                  {log.map((l, i) => (
                    <li key={i}>{l.at}: {l.decision} - {l.title}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4">
              <h2 className="font-semibold">How the agent worked</h2>
              <ol className="mt-1 list-decimal pl-5 text-sm text-zinc-600">
                {trace.map((t, i) => <li key={i}>{t.tool}</li>)}
              </ol>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
