"use client";

import { useEffect, useState } from "react";
import type { Plan, PlanAction, TraceStep } from "@/lib/agent";

type Decision = "approved" | "skipped";
type LogEntry = { id: string; title: string; decision: Decision; at: string };
type Match = { id: string; from: string; subject: string; date: string };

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
  const [connected, setConnected] = useState(false);
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [gmailNote, setGmailNote] = useState("");

  useEffect(() => {
    fetch("/api/gmail/status").then((r) => r.json()).then((d) => setConnected(d.connected)).catch(() => {});
    const flag = new URLSearchParams(window.location.search).get("gmail");
    if (flag === "error") setGmailNote("Gmail connection failed. Try again.");
    if (flag) window.history.replaceState(null, "", "/");
  }, []);

  async function findEmails() {
    setSearching(true);
    setGmailNote("");
    setMatches(null);
    try {
      const res = await fetch("/api/gmail/search");
      const data = await res.json();
      if (res.status === 401) setConnected(false);
      if (!res.ok) throw new Error(data.error ?? "Search failed");
      setMatches(data.matches);
      if (data.matches.length === 0) setGmailNote("No flight cancellation emails found in the last 90 days.");
    } catch (e) {
      setGmailNote(e instanceof Error ? e.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  async function useEmail(id: string) {
    setGmailNote("");
    const res = await fetch(`/api/gmail/message?id=${id}`);
    const data = await res.json();
    if (!res.ok) return setGmailNote(data.error ?? "Could not read that email.");
    setEmail(data.email);
    await rescue(data.email);
  }

  async function disconnect() {
    await fetch("/api/auth/logout", { method: "POST" });
    setConnected(false);
    setMatches(null);
    setGmailNote("Gmail disconnected.");
  }

  async function loadDemo() {
    const res = await fetch("/api/demo-email");
    const data = await res.json();
    setEmail(data.email);
  }

  async function rescue(text: string = email) {
    setLoading(true);
    setError("");
    setPlan(null);
    setDecisions({});
    setLog([]);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: text }),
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
          Connect Gmail and the agent finds your flight cancellation email, works out what is affected, and prepares the fix. You approve every step.
        </p>
      </header>

      <section className="rounded-xl border border-zinc-200 bg-white p-4">
        <h2 className="font-semibold">Your cancellation email</h2>
        {!connected ? (
          <div className="mt-2">
            <p className="text-sm text-zinc-600">
              Connect Gmail and Skyfix will look for an airline cancellation email. It searches only for flight disruption
              messages, shows you the match, and reads nothing else until you confirm. Read-only access.
            </p>
            <a href="/api/auth/google" className="mt-3 inline-block rounded-lg bg-blue-700 px-5 py-2.5 font-medium text-white">
              Connect Gmail
            </a>
          </div>
        ) : (
          <div className="mt-2">
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={findEmails}
                disabled={searching || loading}
                className="rounded-lg bg-blue-700 px-5 py-2.5 font-medium text-white disabled:opacity-50"
              >
                {searching ? "Searching Gmail..." : "Find my cancellation email"}
              </button>
              <button onClick={disconnect} className="text-sm text-zinc-600 underline">Disconnect Gmail</button>
            </div>
            {matches && matches.length > 0 && (
              <ul className="mt-3 space-y-2">
                {matches.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 p-3 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{m.subject}</div>
                      <div className="truncate text-zinc-500">{m.from} · {m.date}</div>
                    </div>
                    <button
                      onClick={() => useEmail(m.id)}
                      disabled={loading}
                      className="shrink-0 rounded-lg bg-green-700 px-4 py-1.5 font-medium text-white disabled:opacity-50"
                    >
                      Use this one
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {gmailNote && <p className="mt-3 text-sm text-zinc-600">{gmailNote}</p>}
        {loading && <p className="mt-3 text-sm text-blue-700">Rescuing your trip...</p>}
        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

        <details className="mt-4 border-t border-zinc-200 pt-3">
          <summary className="cursor-pointer text-sm text-zinc-600">Or paste an email manually</summary>
          <div className="mt-2 flex items-center justify-end">
            <button onClick={loadDemo} className="text-sm text-blue-700 underline">Load demo email</button>
          </div>
          <textarea
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            rows={8}
            placeholder="Paste the airline email here"
            className="mt-1 w-full rounded-lg border border-zinc-300 p-3 font-mono text-sm"
          />
          <button
            onClick={() => rescue()}
            disabled={loading || !email.trim()}
            className="mt-2 rounded-lg border border-blue-700 px-4 py-2 text-sm font-medium text-blue-700 disabled:opacity-50"
          >
            Rescue my trip
          </button>
        </details>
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
