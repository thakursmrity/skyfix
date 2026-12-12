"use client";

import { useEffect, useRef, useState } from "react";
import type { Plan, PlanAction, TraceStep } from "@/lib/agent";
import RouteChart from "@/components/RouteChart";
import PlanView, { type Decision, type LogEntry } from "@/components/PlanView";

type Tab = "paste" | "gmail" | "whatsapp";
type Match = { id: string; from: string; subject: string; date: string };

const WA_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
const WA_JOIN = process.env.NEXT_PUBLIC_WHATSAPP_JOIN_CODE ?? "";

const STEPS = [
  "Reading your message",
  "Checking what else breaks",
  "Searching other flights",
  "Comparing carbon",
  "Working out compensation",
  "Writing your plan",
];

function stageFor(tool: string): number {
  switch (tool) {
    case "get_itinerary":
    case "check_knock_on":
      return 1;
    case "search_alternatives":
      return 2;
    case "carbon_compare":
      return 3;
    case "calculate_compensation":
      return 4;
    case "submit_plan":
      return 5;
    default:
      return 0;
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const primary = "rounded-md bg-ink px-5 py-2.5 font-semibold text-ticket hover:bg-[#1c4670] disabled:opacity-50";

export default function Home() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState(0);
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
  const stageRef = useRef(0);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/gmail/status").then((r) => r.json()).then((d) => setConnected(d.connected)).catch(() => {});
    const params = new URLSearchParams(window.location.search);
    const flag = params.get("gmail");
    if (flag === "error") setGmailNote("Gmail did not connect. Try connecting again.");
    if (flag) setTab("gmail");
    const wa = params.get("wa");
    if (wa) {
      try {
        const bin = atob(wa.replace(/-/g, "+").replace(/_/g, "/"));
        const text = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
        setEmail(text);
        setTab("whatsapp");
        rescue(text);
      } catch {
        setError("That WhatsApp link could not be read. Forward the message to Skyfix again.");
      }
    }
    if (flag || wa) window.history.replaceState(null, "", "/");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (plan) resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [plan]);

  function advanceTo(target: number) {
    chain.current = chain.current.then(async () => {
      while (stageRef.current < target) {
        stageRef.current += 1;
        setStage(stageRef.current);
        await sleep(950);
      }
    });
  }

  async function loadDemo(type: "email" | "whatsapp") {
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
    stageRef.current = 0;
    setStage(0);
    chain.current = sleep(1400).then(() => undefined);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: text }),
      });
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error ?? "The request failed.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let final: { plan: Plan; trace: TraceStep[] } | null = null;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "step") advanceTo(stageFor(ev.tool));
          else if (ev.type === "plan") final = ev;
          else if (ev.type === "error") throw new Error(ev.message);
        }
      }
      if (!final) throw new Error("The agent stopped before it finished.");
      advanceTo(6);
      await chain.current;
      await sleep(1500);
      setPlan(final.plan);
      setTrace(final.trace);
    } catch (e) {
      setError(`${e instanceof Error ? e.message : "Something went wrong."} Check the message and try again.`);
    } finally {
      setLoading(false);
    }
  }

  async function findEmails() {
    setSearching(true);
    setGmailNote("");
    setMatches(null);
    try {
      const res = await fetch("/api/gmail/search");
      const data = await res.json();
      if (res.status === 401) setConnected(false);
      if (!res.ok) throw new Error(data.error ?? "Gmail search failed.");
      setMatches(data.matches);
      if (data.matches.length === 0) setGmailNote("No flight cancellation emails in the last 90 days. Paste one instead.");
    } catch (e) {
      setGmailNote(e instanceof Error ? e.message : "Gmail search failed.");
    } finally {
      setSearching(false);
    }
  }

  async function useEmail(id: string) {
    setGmailNote("");
    const res = await fetch(`/api/gmail/message?id=${id}`);
    const data = await res.json();
    if (!res.ok) return setGmailNote(data.error ?? "That email could not be read.");
    setEmail(data.email);
    await rescue(data.email);
  }

  async function disconnect() {
    await fetch("/api/auth/logout", { method: "POST" });
    setConnected(false);
    setMatches(null);
    setGmailNote("Gmail disconnected.");
  }

  function decide(a: PlanAction, decision: Decision) {
    setDecisions((d) => ({ ...d, [a.id]: decision }));
    setLog((l) => [...l, { id: a.id, title: a.title, decision, at: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }]);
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

  const chartStage = loading ? stage : plan ? 6 : -1;

  return (
    <main className="mx-auto max-w-6xl px-5 pb-28 pt-8 sm:px-8">
      <header className="flex items-baseline justify-between">
        <span className="w-cond text-3xl font-extrabold tracking-tight">Skyfix</span>
        <span className="hidden text-sm opacity-60 sm:inline">Built by Mission Automatable for Agent Stack 48</span>
      </header>

      <section className="mt-10 grid gap-10 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7">
          <h1 className="w-cond max-w-[14ch] text-5xl font-extrabold leading-[0.95] tracking-tight sm:text-7xl">
            Flight cancelled. Now what?
          </h1>
          <p className="mt-5 max-w-[48ch] text-lg leading-relaxed">
            Skyfix reads the airline&apos;s message, finds what else it breaks, and lines up a way out. You approve every step.
          </p>
          <div className="mt-8">
            <RouteChart stage={chartStage} />
          </div>
        </div>

        <div className="lg:col-span-5">
          {loading ? (
            <div className="rounded-md border border-ink/25 bg-ticket p-6" aria-live="polite">
              <h2 className="w-cond text-3xl font-extrabold tracking-tight">Rescuing your trip</h2>
              <ol className="mt-5 space-y-3">
                {STEPS.map((s, i) => {
                  const state = i < stage ? "done" : i === stage ? "active" : "todo";
                  return (
                    <li key={s} className={`flex items-center gap-3 ${state === "todo" ? "opacity-40" : ""}`}>
                      <span className="step-dot" data-state={state} />
                      <span className={state === "active" ? "font-bold" : ""}>{s}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : (
            <div className="rounded-md border border-ink/25 bg-ticket">
              <div className="flex border-b border-ink/15" role="tablist">
                {([["paste", "Paste"], ["gmail", "Gmail"], ["whatsapp", "WhatsApp"]] as [Tab, string][]).map(([id, name]) => (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => setTab(id)}
                    className={`flex-1 border-b-4 px-4 py-3 font-semibold ${tab === id ? "border-route" : "border-transparent opacity-60 hover:opacity-100"}`}
                  >
                    {name}
                  </button>
                ))}
              </div>

              <div className="p-5">
                {tab === "paste" && (
                  <div>
                    <label htmlFor="msg" className="font-semibold">Airline email or message</label>
                    <textarea
                      id="msg"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      rows={8}
                      placeholder="Paste it here"
                      className="mt-2 w-full rounded-md border border-ink/25 bg-white p-3 text-sm leading-relaxed"
                    />
                    <div className="mt-2 flex gap-4 text-sm">
                      <button onClick={() => loadDemo("email")} className="font-semibold underline underline-offset-2">Try a sample email</button>
                      <button onClick={() => loadDemo("whatsapp")} className="font-semibold underline underline-offset-2">Try a sample WhatsApp message</button>
                    </div>
                    <button onClick={() => rescue()} disabled={!email.trim()} className={`${primary} mt-4 w-full`}>
                      Rescue my trip
                    </button>
                  </div>
                )}

                {tab === "gmail" &&
                  (!connected ? (
                    <div>
                      <p className="leading-relaxed">
                        Skyfix searches only for airline flight disruption emails and shows you the match. It reads an email only after you pick it. Access is read-only and you can disconnect anytime.
                      </p>
                      <a href="/api/auth/google" className={`${primary} mt-4 block text-center`}>Connect Gmail</a>
                      <p className="mt-3 text-sm opacity-70">Gmail is in test mode, so only approved accounts can connect. Anyone else can use Paste.</p>
                    </div>
                  ) : (
                    <div>
                      <button onClick={findEmails} disabled={searching} className={`${primary} w-full`}>
                        {searching ? "Searching your inbox" : "Find my cancellation email"}
                      </button>
                      {matches && matches.length > 0 && (
                        <ul className="mt-4 space-y-2">
                          {matches.map((m) => (
                            <li key={m.id} className="flex items-center justify-between gap-3 rounded-md border border-ink/20 p-3 text-sm">
                              <div className="min-w-0">
                                <div className="truncate font-semibold">{m.subject}</div>
                                <div className="truncate opacity-60">{m.from}</div>
                              </div>
                              <button onClick={() => useEmail(m.id)} className="shrink-0 rounded-md bg-ink px-3 py-1.5 font-semibold text-ticket">Use this email</button>
                            </li>
                          ))}
                        </ul>
                      )}
                      <button onClick={disconnect} className="mt-4 text-sm font-semibold underline underline-offset-2">Disconnect Gmail</button>
                    </div>
                  ))}

                {tab === "whatsapp" && (
                  <div>
                    <p className="leading-relaxed">Send the airline message to Skyfix on WhatsApp. Skyfix replies with a link that opens your plan, ready to approve.</p>
                    {WA_NUMBER ? (
                      <a
                        href={`https://wa.me/${WA_NUMBER}${WA_JOIN ? `?text=${encodeURIComponent("join " + WA_JOIN)}` : ""}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${primary} mt-4 block text-center`}
                      >
                        Open WhatsApp
                      </a>
                    ) : (
                      <p className="mt-4 rounded-md bg-caution/15 p-3 text-sm">The WhatsApp number is not set up on this deployment yet.</p>
                    )}
                    {WA_JOIN && <p className="mt-3 text-sm opacity-70">This runs in the Twilio sandbox, so your first message is the join code. It is filled in for you.</p>}
                  </div>
                )}

                {gmailNote && tab === "gmail" && <p className="mt-3 text-sm">{gmailNote}</p>}
                {error && <p className="mt-3 rounded-md bg-route/10 p-3 text-sm font-medium text-route" role="alert">{error}</p>}
              </div>
            </div>
          )}
        </div>
      </section>

      <div ref={resultsRef} className="scroll-mt-6">
        {plan && <PlanView plan={plan} trace={trace} decisions={decisions} log={log} onDecide={decide} onDownload={downloadIcs} />}
      </div>
    </main>
  );
}
