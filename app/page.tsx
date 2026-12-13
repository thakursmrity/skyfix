"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Plan, TraceStep } from "@/lib/agent";
import RouteChart from "@/components/RouteChart";
import AgentTimeline from "@/components/AgentTimeline";
import { airport, guessRoute } from "@/lib/airports";
import Results from "@/components/Results";
import Know from "@/components/Know";
import Phone from "@/components/Phone";

type View = "home" | "trip" | "alerts" | "guide";
type Match = { id: string; from: string; subject: string; date: string };

const NAV: [View, string, string][] = [
  ["home", "Home", "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"],
  ["trip", "My trip", "M2 16l20-7-8 12-3-5-9 0zM11 16l11-7"],
  ["alerts", "Alerts", "M6 9a6 6 0 0112 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 004 0"],
  ["guide", "Know your rights", "M4 5a2 2 0 012-2h13v18H6a2 2 0 01-2-2V5zM4 19a2 2 0 012-2h13"],
];

export default function Home() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [steps, setSteps] = useState<TraceStep[]>([]);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [account, setAccount] = useState("");
  const [demoTo, setDemoTo] = useState("");
  const [alerts, setAlerts] = useState<Match[]>([]);
  const [toast, setToast] = useState<Match | null>(null);
  const [view, setView] = useState<View>("home");
  const [run, setRun] = useState(0);
  const [permission, setPermission] = useState("default");
  const [checkedAt, setCheckedAt] = useState("");
  const [connected, setConnected] = useState(false);
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [gmailNote, setGmailNote] = useState("");
  const busy = useRef(false);
  const open = useRef<(id: string) => void>(() => {});

  useEffect(() => {
    fetch("/api/gmail/status")
      .then((r) => r.json())
      .then((d) => {
        setConnected(d.connected);
        setAccount(d.email ?? "");
        setDemoTo(d.demoTo ?? "");
      })
      .catch(() => {});
    if ("Notification" in window) setPermission(Notification.permission);
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const onMessage = (e: MessageEvent) => e.data?.type === "open-email" && open.current(e.data.id);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    const params = new URLSearchParams(window.location.search);
    const flag = params.get("gmail");
    if (flag === "error") setGmailNote("Gmail did not connect. Try connecting again.");
    const openId = params.get("open");
    if (openId) open.current(openId);
    if (flag || openId) window.history.replaceState(null, "", "/");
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

  async function loadDemo(type: "email" | "real") {
    const res = await fetch(`/api/demo-email?type=${type}`);
    const data = await res.json();
    setEmail(data.email);
    document.getElementById("msg")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function rescue(text: string = email) {
    if (busy.current) return;
    setError("");
    busy.current = true;
    setEmail(text);
    setLoading(true);
    setError("");
    setPlan(null);
    setSteps([]);
    setToast(null);
    setRun((n) => n + 1);
    setView("trip");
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
    setView("home");
    const res = await fetch(`/api/gmail/message?id=${id}`);
    const data = await res.json();
    if (!res.ok) return setGmailNote(data.error ?? "That email could not be read.");
    setMatches(null);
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

  const found = (tool: TraceStep["tool"]) => steps.find((x) => x.tool === tool);
  const read = found("read_notice") as Extract<TraceStep, { tool: "read_notice" }> | undefined;
  const trip = found("check_trip") as Extract<TraceStep, { tool: "check_trip" }> | undefined;
  const flights = found("search_flights") as Extract<TraceStep, { tool: "search_flights" }> | undefined;
  const guess = steps.length || loading ? guessRoute(email) : {};
  const route = { from: read?.notice.from ?? guess.from, to: read?.notice.to ?? guess.to };

  const icon = (d: string) => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );

  const nav = (mobile: boolean) =>
    NAV.map(([id, name, d]) => (
      <button
        key={id}
        onClick={() => { setView(id); window.scrollTo({ top: 0 }); }}
        aria-current={view === id ? "page" : undefined}
        className={
          mobile
            ? `flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-semibold ${view === id ? "text-airway" : "text-muted"}`
            : `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold ${view === id ? "bg-white/15 text-white" : "text-white/65 hover:bg-white/10"}`
        }
      >
        {icon(d)}
        <span>{name}</span>
        {id === "alerts" && alerts.length > 0 && <span className="rounded-full bg-route px-1.5 text-[11px] text-white">{alerts.length}</span>}
      </button>
    ));

  const matchList = (list: Match[]) => (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
      {list.map((m) => (
        <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{m.subject}</p>
            <p className="truncate text-xs text-muted">{m.from}</p>
          </div>
          <button onClick={() => useEmail(m.id)} className="btn btn-secondary">Start rescue</button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="min-h-screen lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-night p-4 text-white lg:flex">
        <button onClick={() => setView("home")} className="px-3 py-2 text-left text-xl font-bold">Skyfix</button>
        <nav className="mt-4 space-y-1">{nav(false)}</nav>
        <p className="mt-auto px-3 text-xs leading-relaxed text-white/55">
          AI agents can use Skyfix tools through{" "}
          <a href="/api/mcp" target="_blank" rel="noopener noreferrer" className="underline">MCP</a>.
        </p>
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-white px-4 sm:px-8">
        <button onClick={() => setView("home")} className="text-lg font-bold lg:hidden">Skyfix</button>
        <p className="hidden text-sm font-semibold lg:block">{NAV.find((n) => n[0] === view)?.[1]}</p>
        {connected ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-airway text-sm font-bold uppercase text-white">{(account || "?")[0]}</span>
            <span className="hidden max-w-[16rem] truncate text-sm font-medium sm:block">{account || "Gmail connected"}</span>
            <button onClick={disconnect} className="btn btn-secondary">Disconnect</button>
          </div>
        ) : (
          <a href="/api/auth/google" className="btn btn-secondary">Connect Gmail</a>
        )}
      </header>

      {toast && (
        <div className="panel fixed right-4 top-16 z-30 w-[min(22rem,92vw)] p-4 shadow-xl" role="alert">
          <p className="text-sm font-bold text-route">Flight cancellation found</p>
          <p className="mt-1 text-sm font-semibold">{toast.subject}</p>
          <div className="mt-3 flex gap-2">
            <button onClick={() => useEmail(toast.id)} className="btn btn-primary">Start rescue</button>
            <button onClick={() => setToast(null)} className="btn btn-secondary">Later</button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-8 lg:pb-12">
        <div className={view === "home" ? "space-y-10" : "hidden"}>
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f1b33] via-[#173a8f] to-[#2b6be0] px-6 pb-24 pt-8 text-white sm:px-12 sm:pt-10">
            <svg viewBox="0 0 420 220" className="pointer-events-none absolute right-4 top-6 hidden w-[26rem] md:block" fill="none" aria-hidden>
              <path d="M20 180 Q190 10 390 70" stroke="#ff8d97" strokeWidth="3" strokeDasharray="6 9" strokeLinecap="round" />
              <path d="M20 180 Q260 230 390 70" stroke="#7ee0b5" strokeWidth="3" strokeLinecap="round" />
              <circle cx="20" cy="180" r="8" fill="#fff" />
              <circle cx="390" cy="70" r="8" fill="#fff" />
              <path d="M196 62l22 22M218 62l-22 22" stroke="#ff8d97" strokeWidth="5" strokeLinecap="round" />
            </svg>
            <h1 className="display relative max-w-[17ch] text-4xl font-bold leading-[1.2] sm:text-5xl sm:leading-[1.2]">Flight cancelled? Sort it in one place.</h1>
            <p className="relative mt-5 max-w-[48ch] text-lg leading-8 text-white/85">
              Add the airline&apos;s notice. Skyfix finds other ways to travel, shows the carbon cost, checks what you are owed and writes the emails.
            </p>
          </section>

          <section className="panel relative mx-auto !-mt-16 w-[calc(100%-1.5rem)] max-w-4xl p-6 shadow-xl sm:p-7" aria-label="Add your cancellation notice">
            <h2 className="display text-lg font-bold">{connected ? "Your Gmail is connected" : "Got the airline's message?"}</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              {connected
                ? "Skyfix can find the cancellation email in your inbox. You can also paste it yourself."
                : "Connect Gmail and Skyfix finds the cancellation email for you. You can also paste it yourself."}
            </p>
            <div className="mt-4">
              {connected ? (
                <button onClick={findEmails} disabled={searching} className="btn btn-primary !px-6 !py-3 !text-base">{searching ? "Searching your inbox" : "Find it in Gmail"}</button>
              ) : (
                <a href="/api/auth/google" className="btn btn-secondary !px-6 !py-3 !text-base">Connect Gmail</a>
              )}
            </div>
            {matches && matches.length > 0 && <div className="mt-4">{matchList(matches)}</div>}
            {gmailNote && <p className="mt-3 text-sm">{gmailNote}</p>}

            <label htmlFor="msg" className="mt-5 block text-sm font-semibold">Or paste the message</label>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start">
              <textarea
                id="msg"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                rows={2}
                placeholder="Paste the email or text from your airline"
                className="w-full flex-1 rounded-xl border border-line bg-paper px-4 py-2.5 text-sm leading-6"
              />
              <button onClick={() => rescue()} disabled={!email.trim() || loading} className="btn btn-primary !py-3">Check this flight</button>
            </div>
            {error && <p className="mt-4 rounded-lg bg-route/10 p-3 text-sm font-medium text-route" role="alert">{error}</p>}

            <div className="mt-6 border-t border-line pt-5">
              <p className="font-semibold">Just testing? Use a ready-made email. No sign in needed.</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {([
                  ["real", "ZRH", "LHR", "BA713, Zurich to London", "border-airway/30 bg-[#eef3ff]"],
                  ["email", "DEL", "LHR", "Delhi to London with a connection", "border-confirm/30 bg-[#eaf7f1]"],
                ] as const).map(([type, a, b, label, tone]) => (
                  <button key={type} onClick={() => loadDemo(type)} className={`rounded-2xl border-2 border-dashed p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${tone}`}>
                    <span className="display flex items-center gap-3 text-2xl font-bold">
                      {a}
                      <span className="flex-1 border-t-2 border-dotted border-ink/30" />
                      {icon(NAV[1][2])}
                      <span className="flex-1 border-t-2 border-dotted border-ink/30" />
                      {b}
                    </span>
                    <span className="mt-2 block text-sm font-medium">{label}</span>
                  </button>
                ))}
              </div>
              <p className="mt-4 text-xs leading-6 text-muted">
                BA713 on 7 December 2026 is <a className="underline" href="https://www.klaimly.co.uk/flights/ba713-zrh-lhr-2026-12-07" target="_blank" rel="noopener noreferrer">listed as cancelled</a>. The message and booking are made up for this demo. Gmail sign in works only for approved test accounts.
              </p>
            </div>
          </section>

          {plan && (
            <button onClick={() => setView("trip")} className="panel flex w-full items-center justify-between gap-3 p-5 text-left">
              <span>
                <span className="block text-xs text-muted">Current trip</span>
                <span className="font-semibold">{airport(route.from)?.city ?? route.from} to {airport(route.to)?.city ?? route.to}</span>
              </span>
              <span className="btn btn-secondary">Open plan</span>
            </button>
          )}

          <div className="grid items-center gap-10 md:grid-cols-[minmax(0,1fr)_280px]">
            <section aria-label="How it works">
              <h2 className="display text-xl font-bold">How it works</h2>
              <ol className="mt-5 space-y-4">
                {[
                  ["Add the notice", "Paste it, or import it from Gmail.", "M4 6h16v12H4zM4 7l8 6 8-6", "bg-[#e8efff] text-airway"],
                  ["Compare your options", "Routes, carbon and compensation side by side.", "M4 20V10M12 20V4M20 20v-7", "bg-[#fff1d6] text-caution"],
                  ["Approve and send", "Read each email first. Add a reminder.", "M5 12l5 5L20 7", "bg-[#e3f5ec] text-confirm"],
                ].map(([t, d, path, tone], i) => (
                  <li key={t} className="panel flex items-center gap-5 p-5">
                    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${tone}`}>{icon(path)}</span>
                    <span>
                      <span className="block font-semibold">{i + 1}. {t}</span>
                      <span className="mt-1 block text-sm leading-6 text-muted">{d}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <button onClick={() => { setView("guide"); window.scrollTo({ top: 0 }); }} className="btn btn-secondary mt-5">Test what you know about your rights</button>
            </section>
            <div className="hidden md:block">
              <Phone
                note="BA713 is cancelled. Tap to see your options."
                title="Zurich to London"
                status="Example alert"
                rows={[
                  { label: "Other ways", value: "Flight or train" },
                  { label: "Claim", value: "Checked for you" },
                  { label: "Reminder", value: "One tap" },
                ]}
              />
            </div>
          </div>
        </div>

        {/* The trip stays mounted so approvals survive a visit to another screen. */}
        <div className={view === "trip" ? "" : "hidden"}>
          {plan ? (
            <Results key={run} plan={plan} steps={steps} connected={connected} account={account} demoTo={demoTo} />
          ) : loading ? (
            <div className="space-y-5">
              <h1 className="text-2xl font-bold">Working on your trip</h1>
              <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
                <AgentTimeline steps={steps} running={loading} />
                <div className="panel p-2">
                  <RouteChart from={route.from} to={route.to} connections={trip?.connections ?? []} vias={(flights?.options ?? []).flatMap((o) => (o.via ? [o.via] : []))} stage={steps.length} />
                </div>
              </div>
            </div>
          ) : (
            <div className="panel p-8 text-center">
              <p className="font-bold">{error ? "That notice could not be checked" : "No trip yet"}</p>
              <p className="mt-1 text-sm text-muted">{error || "Add a cancellation notice and your plan appears here."}</p>
              <button onClick={() => setView("home")} className="btn btn-primary mt-4">Go to Home</button>
            </div>
          )}
        </div>

        {view === "alerts" && (
          <section className="panel p-5">
            <h1 className="text-lg font-bold">Flight alerts</h1>
            {!connected ? (
              <>
                <p className="mt-1 text-sm text-muted">Connect Gmail and Skyfix tells you when a cancellation email arrives.</p>
                <a href="/api/auth/google" className="btn btn-primary mt-4">Connect Gmail</a>
                <p className="mt-2 text-xs text-muted">Skyfix searches only for flight disruption emails and sends only what you approve, to a demo inbox.</p>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm text-muted">{checkedAt ? `Last checked ${checkedAt}` : "Checking"}. Keep this tab open.</p>
                {permission === "default" && <button onClick={turnOnAlerts} className="btn btn-primary mt-3">Turn on notifications</button>}
                {permission === "denied" && <p className="mt-3 text-sm text-caution">Notifications are blocked for this site. Allow them in your browser settings.</p>}
                <div className="mt-4">{alerts.length ? matchList(alerts) : <p className="text-sm">No cancellation emails yet.</p>}</div>
              </>
            )}
          </section>
        )}

        {view === "guide" && <Know />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-white lg:hidden">{nav(true)}</nav>
    </div>
  );
}
