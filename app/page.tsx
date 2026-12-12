"use client";

import { useEffect, useState } from "react";
import type { Plan, PlanAction, TraceStep } from "@/lib/agent";

type Decision = "approved" | "skipped";
type LogEntry = { id: string; title: string; decision: Decision; at: string };
type Tab = "paste" | "gmail" | "whatsapp";
type Match = { id: string; from: string; subject: string; date: string };

const typeLabel: Record<PlanAction["type"], string> = {
  rebook: "Rebook",
  claim: "Compensation claim",
  change_request: "Change request",
  reminder: "Reminder",
};

const WA_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
const WA_JOIN = process.env.NEXT_PUBLIC_WHATSAPP_JOIN_CODE ?? "";

export default function Home() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [trace, setTrace] = useState<TraceStep[]>([]);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [log, setLog] = useState<LogEntry[]>([]);
  const [tab, setTab] = useState<Tab>("paste");
  const [connected, setConnected] = useState(false);
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [gmailNote, setGmailNote] = useState("");

  useEffect(() => {
    fetch("/api/gmail/status").then((r) => r.json()).then((d) => setConnected(d.connected)).catch(() => {});
    const flag = new URLSearchParams(window.location.search).get("gmail");
    if (flag === "error") setGmailNote("Gmail connection failed. Try again.");
    if (flag === "connected") setTab("gmail");
    const wa = new URLSearchParams(window.location.search).get("wa");
    if (wa) {
      try {
        const bin = atob(wa.replace(/-/g, "+").replace(/_/g, "/"));
        const text = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
        setEmail(text);
        setTab("whatsapp");
        rescue(text);
      } catch {
        setError("Could not read the WhatsApp message link.");
      }
    }
    if (flag || wa) window.history.replaceState(null, "", "/");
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

  async function loadDemo(type: "email" | "whatsapp" = "email") {
    const res = await fetch(`/api/demo-email?type=${type}`);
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
          Connect Gmail or WhatsApp, or paste a message. The agent works out what the cancellation affects and prepares the fix. You approve every step.
        </p>
      </header>

      <section className="rounded-xl border border-zinc-200 bg-white p-4">
        <div className="mb-3 flex gap-2 border-b border-zinc-200 pb-2" role="tablist">
          {([
            ["paste", "Paste a message"],
            ["gmail", "Connect Gmail"],
            ["whatsapp", "Connect WhatsApp"],
          ] as [Tab, string][]).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === id ? "bg-blue-700 text-white" : "text-zinc-700 hover:bg-zinc-100"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "paste" && (
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-zinc-600">Paste an airline email or WhatsApp message, or try a sample.</p>
              <div className="flex gap-3 text-sm">
                <button onClick={() => loadDemo("email")} className="text-blue-700 underline">Use sample email</button>
                <button onClick={() => loadDemo("whatsapp")} className="text-blue-700 underline">Use sample WhatsApp message</button>
              </div>
            </div>
            <textarea
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              rows={9}
              placeholder="Paste the airline email or message here"
              className="w-full rounded-lg border border-zinc-300 p-3 font-mono text-sm"
            />
            <button
              onClick={() => rescue()}
              disabled={loading || !email.trim()}
              className="mt-3 rounded-lg bg-blue-700 px-5 py-2.5 font-medium text-white disabled:opacity-50"
            >
              {loading ? "Rescuing your trip..." : "Rescue my trip"}
            </button>
          </div>
        )}

        {tab === "gmail" && (
          !connected ? (
            <div>
              <p className="text-sm text-zinc-600">
                Skyfix searches only for airline flight disruption emails, shows you the match, and reads nothing else until
                you confirm. Read-only access, and you can disconnect anytime.
              </p>
              <a href="/api/auth/google" className="mt-3 inline-block rounded-lg bg-blue-700 px-5 py-2.5 font-medium text-white">
                Connect Gmail
              </a>
              <p className="mt-2 text-xs text-zinc-500">
                The app is in Google test mode, so only approved test accounts can connect. Everyone else can use the paste option.
              </p>
            </div>
          ) : (
            <div>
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
              {loading && <p className="mt-3 text-sm text-blue-700">Rescuing your trip...</p>}
            </div>
          )
        )}

        {tab === "whatsapp" && (
          <div className="text-sm text-zinc-700">
            <ol className="list-decimal space-y-1 pl-5">
              <li>Open WhatsApp with Skyfix using the button below.</li>
              <li>Forward or paste your airline message to Skyfix.</li>
              <li>Skyfix replies with a link. Tap it to see your rescue plan and approve each step.</li>
            </ol>
            {WA_NUMBER ? (
              <a
                href={`https://wa.me/${WA_NUMBER}${WA_JOIN ? `?text=${encodeURIComponent("join " + WA_JOIN)}` : ""}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-block rounded-lg bg-green-700 px-5 py-2.5 font-medium text-white"
              >
                Open WhatsApp
              </a>
            ) : (
              <p className="mt-3 rounded-lg bg-amber-50 p-3 text-amber-800">WhatsApp number is not configured on this deployment yet.</p>
            )}
            {WA_JOIN && (
              <p className="mt-2 text-xs text-zinc-500">
                Demo number runs in the Twilio sandbox, so the first message is the join code. It is prefilled for you.
              </p>
            )}
            {loading && <p className="mt-3 text-blue-700">Rescuing your trip...</p>}
          </div>
        )}

        {gmailNote && tab === "gmail" && <p className="mt-3 text-sm text-zinc-600">{gmailNote}</p>}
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
