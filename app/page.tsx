"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Plan, PlanAction, TraceStep } from "@/lib/agent";
import RouteChart from "@/components/RouteChart";
import AgentTimeline from "@/components/AgentTimeline";
import { guessRoute } from "@/lib/airports";
import PlanView, { type Decision, type LogEntry } from "@/components/PlanView";

type Tab = "paste" | "gmail" | "whatsapp";
type Match = { id: string; from: string; subject: string; date: string };

const WA_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
const WA_JOIN = process.env.NEXT_PUBLIC_WHATSAPP_JOIN_CODE ?? "";

const primary = "rounded-md bg-ink px-5 py-2.5 font-semibold text-ticket hover:bg-[#1c4670] disabled:opacity-50";

export default function Home() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [steps, setSteps] = useState<TraceStep[]>([]);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [account, setAccount] = useState("");
  const [alerts, setAlerts] = useState<Match[]>([]);
  const [toast, setToast] = useState<Match | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [permission, setPermission] = useState("default");
  const [checkedAt, setCheckedAt] = useState("");
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [log, setLog] = useState<LogEntry[]>([]);
  const [tab, setTab] = useState<Tab>("paste");
  const [connected, setConnected] = useState(false);
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [gmailNote, setGmailNote] = useState("");
  const busy = useRef(false);
  const open = useRef<(id: string) => void>(() => {});
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/gmail/status")
      .then((r) => r.json())
      .then((d) => {
        setConnected(d.connected);
        setAccount(d.email ?? "");
      })
      .catch(() => {});
    if ("Notification" in window) setPermission(Notification.permission);
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const onMessage = (e: MessageEvent) => e.data?.type === "open-email" && open.current(e.data.id);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    const params = new URLSearchParams(window.location.search);
    const flag = params.get("gmail");
    if (flag === "error") setGmailNote("Gmail did not connect. Try connecting again.");
    if (flag) setTab("gmail");
    const openId = params.get("open");
    if (openId) open.current(openId);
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
    if (flag || wa || openId) window.history.replaceState(null, "", "/");
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // While Gmail is connected, look for new cancellation emails. Subject rules only, so no tokens are used.
  const watch = useCallback(async () => {
    const res = await fetch("/api/gmail/search?quick=1").catch(() => null);
    if (!res) return;
    if (res.status === 401) {
      setConnected(false);
      setGmailNote("Your Gmail connection expired. Connect again to keep getting alerts.");
      return;
    }
    if (!res.ok) return;
    const found: Match[] = (await res.json()).matches;
    setCheckedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    setAlerts(found);

    const key = `skyfix-seen:${account}`;
    let seen: string[] | null = null;
    try {
      seen = JSON.parse(localStorage.getItem(key) ?? "null");
      localStorage.setItem(key, JSON.stringify([...new Set([...(seen ?? []), ...found.map((m) => m.id)])].slice(-100)));
    } catch {}
    // On the first check, only an email from the last day counts as news.
    const fresh = found.filter((m) => (seen ? !seen.includes(m.id) : Date.now() - Date.parse(m.date) < 86_400_000));
    if (!fresh.length) return;
    const newest = fresh[0];
    setToast(newest);
    if ("Notification" in window && Notification.permission === "granted") {
      const registration = await navigator.serviceWorker?.getRegistration();
      registration?.showNotification("Skyfix: flight cancellation found", {
        body: `${newest.subject}. Tap to start your rescue plan.`,
        tag: newest.id,
        data: { id: newest.id },
      });
    }
  }, [account]);

  useEffect(() => {
    if (!connected) return;
    watch();
    const timer = setInterval(watch, 30_000);
    const onVisible = () => !document.hidden && watch();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [connected, watch]);

  useEffect(() => {
    if (plan) resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [plan]);

  async function loadDemo(type: "email" | "whatsapp") {
    const res = await fetch(`/api/demo-email?type=${type}`);
    const data = await res.json();
    setEmail(data.email);
  }

  async function rescue(text: string = email) {
    if (busy.current) return;
    busy.current = true;
    setEmail(text);
    setLoading(true);
    setError("");
    setPlan(null);
    setDecisions({});
    setLog([]);
    setSteps([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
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
          if (ev.type === "step") setSteps((all) => [...all, ev.step]);
          else if (ev.type === "plan") final = ev;
          else if (ev.type === "error") throw new Error(ev.message);
        }
      }
      if (!final) throw new Error("The agent stopped before it finished.");
      setPlan(final.plan);
    } catch (e) {
      setError(`${e instanceof Error ? e.message : "Something went wrong."} Check the message and try again.`);
    } finally {
      setLoading(false);
      busy.current = false;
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
      if (data.matches.length === 0)
        setGmailNote(`No flight cancellation emails in the last 90 days in ${account || "the connected account"}. If yours went to another address, disconnect and connect that one.`);
    } catch (e) {
      setGmailNote(e instanceof Error ? e.message : "Gmail search failed.");
    } finally {
      setSearching(false);
    }
  }

  async function useEmail(id: string) {
    setGmailNote("");
    setToast(null);
    setBellOpen(false);
    setTab("gmail");
    const res = await fetch(`/api/gmail/message?id=${id}`);
    const data = await res.json();
    if (!res.ok) return setGmailNote(data.error ?? "That email could not be read.");
    setEmail(data.email);
    await rescue(data.email);
  }
  open.current = useEmail;

  async function turnOnAlerts() {
    if (!("Notification" in window)) return;
    setPermission(await Notification.requestPermission());
  }

  async function disconnect() {
    await fetch("/api/auth/logout", { method: "POST" });
    setConnected(false);
    setAccount("");
    setAlerts([]);
    setToast(null);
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

  const found = (tool: TraceStep["tool"]) => steps.find((x) => x.tool === tool);
  const read = found("read_notice") as Extract<TraceStep, { tool: "read_notice" }> | undefined;
  const trip = found("check_trip") as Extract<TraceStep, { tool: "check_trip" }> | undefined;
  const flights = found("search_flights") as Extract<TraceStep, { tool: "search_flights" }> | undefined;
  const guess = steps.length || loading ? guessRoute(email) : {};
  const route = { from: read?.notice.from ?? guess.from, to: read?.notice.to ?? guess.to };
  const active = loading || Boolean(plan);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-28 pt-8 sm:px-8">
      <header className="flex items-center justify-between gap-3">
        <span className="w-cond text-3xl font-extrabold tracking-tight">Skyfix</span>
        {connected ? (
          <div className="relative flex items-center gap-2">
            <button
              onClick={() => setBellOpen((o) => !o)}
              aria-label={`Alerts, ${alerts.length}`}
              className="relative rounded-full border border-ink/20 bg-ticket p-2.5"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M6 9a6 6 0 0112 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 004 0" />
              </svg>
              {alerts.length > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-route px-1.5 text-xs font-bold text-ticket">{alerts.length}</span>}
            </button>
            <div className="flex items-center gap-2 rounded-full border border-ink/20 bg-ticket py-1.5 pl-1.5 pr-3">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-ink font-bold uppercase text-ticket">{(account || "?")[0]}</span>
              <span className="leading-tight">
                <span className="block max-w-[14rem] truncate text-sm font-semibold">{account || "Gmail connected"}</span>
                <button onClick={disconnect} className="block text-xs underline underline-offset-2">Disconnect</button>
              </span>
            </div>
            {bellOpen && (
              <div className="absolute right-0 top-14 z-20 w-80 rounded-xl border border-ink/20 bg-ticket p-3 shadow-xl">
                <p className="font-bold">Flight alerts</p>
                <p className="text-xs opacity-60">{checkedAt ? `Last checked ${checkedAt}` : "Checking"}. Keep this tab open.</p>
                {alerts.length === 0 && <p className="mt-2 text-sm">No cancellation emails yet.</p>}
                <ul className="mt-2 max-h-72 space-y-1 overflow-auto">
                  {alerts.map((m) => (
                    <li key={m.id}>
                      <button onClick={() => useEmail(m.id)} className="w-full rounded-md p-2 text-left text-sm font-semibold hover:bg-ink/5">{m.subject}</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <a href="/api/auth/google" className="rounded-full border border-ink/30 bg-ticket px-4 py-2 text-sm font-semibold">Connect Gmail for alerts</a>
        )}
      </header>

      {connected && permission === "default" && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-route/40 bg-route/10 p-4">
          <p className="font-semibold">Get a notification the moment a cancellation email arrives.</p>
          <button onClick={turnOnAlerts} className={primary}>Turn on notifications</button>
        </div>
      )}
      {connected && permission === "denied" && (
        <p className="mt-5 rounded-xl bg-caution/15 p-3 text-sm">Notifications are blocked for this site. Allow them in your browser&apos;s site settings. Alerts still show here.</p>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-30 w-[min(22rem,90vw)] rounded-xl border-2 border-route bg-ticket p-4 shadow-2xl" role="alert">
          <p className="text-sm font-bold text-route">Flight cancellation found</p>
          <p className="mt-1 font-semibold">{toast.subject}</p>
          <div className="mt-3 flex gap-2">
            <button onClick={() => useEmail(toast.id)} className={primary}>Start rescue</button>
            <button onClick={() => setToast(null)} className="px-3 font-medium">Later</button>
          </div>
        </div>
      )}

      <section className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7">
          {active ? (
            <>
              <h1 className="w-cond text-4xl font-extrabold tracking-tight sm:text-5xl">
                {route.from && route.to ? `${route.from} to ${route.to} is cancelled` : "Your flight is cancelled"}
              </h1>
              <div className="mt-5">
                <RouteChart
                  from={route.from}
                  to={route.to}
                  connections={trip?.connections ?? []}
                  vias={(flights?.options ?? []).flatMap((o) => (o.via ? [o.via] : []))}
                  stage={steps.length}
                />
              </div>
            </>
          ) : (
            <div className="hero-card rounded-2xl p-8 text-ticket sm:p-10">
              <h1 className="w-cond max-w-[14ch] text-5xl font-extrabold leading-[0.95] tracking-tight sm:text-7xl">Flight cancelled. Now what?</h1>
              <p className="mt-5 max-w-[46ch] text-lg leading-relaxed opacity-90">
                Skyfix spots the airline&apos;s email, maps what it breaks, and lines up a way out. You approve every step.
              </p>
              <ol className="mt-8 grid gap-3 sm:grid-cols-3">
                {[["1. Spot", "Alerts you when the email lands"], ["2. Map", "Shows the route and what else is hit"], ["3. Fix", "New flights, carbon and your claim"]].map(([t, d]) => (
                  <li key={t} className="rounded-xl bg-white/10 p-4">
                    <p className="font-bold">{t}</p>
                    <p className="mt-1 text-sm opacity-80">{d}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          {active ? (
            <>
              <AgentTimeline steps={steps} running={loading} />
              {!loading && (
                <button onClick={() => { setPlan(null); setSteps([]); }} className="mt-3 text-sm font-semibold underline underline-offset-2">
                  Rescue another flight
                </button>
              )}
            </>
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
        {plan && <PlanView plan={plan} decisions={decisions} log={log} onDecide={decide} onDownload={downloadIcs} />}
      </div>
    </main>
  );
}
