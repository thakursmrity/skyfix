"use client";

import { useState } from "react";
import type { Option, Plan, TraceStep } from "@/lib/agent";
import { airport } from "@/lib/airports";
import Impact from "@/components/Impact";

type Props = { plan: Plan; steps: TraceStep[]; connected: boolean; demoTo: string };
type Sent = { state: "sending" | "sent" | "copied" | "error" | "skipped"; note?: string };

const city = (code?: string) => airport(code)?.city ?? code ?? "";
const card = "rounded-2xl border border-ink/10 bg-ticket p-5 shadow-[0_10px_30px_-18px_rgb(18_48_77/0.45)] sm:p-6";
const primary = "rounded-full bg-ink px-5 py-2.5 font-semibold text-ticket hover:bg-[#1c4670] disabled:opacity-40";

function get<T extends TraceStep["tool"]>(steps: TraceStep[], tool: T) {
  return steps.find((s) => s.tool === tool) as Extract<TraceStep, { tool: T }> | undefined;
}

function Heading({ n, title, hint, done }: { n: number; title: string; hint: string; done?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-bold ${done ? "bg-confirm text-ticket" : "bg-route text-ticket"}`}>
        {done ? "✓" : n}
      </span>
      <div>
        <h2 className="w-narrow text-2xl font-extrabold leading-tight">{title}</h2>
        <p className="text-sm opacity-70">{hint}</p>
      </div>
    </div>
  );
}

export default function Results({ plan, steps, connected, demoTo }: Props) {
  const notice = get(steps, "read_notice")?.notice ?? {};
  const trip = get(steps, "check_trip");
  const carbon = get(steps, "compare_carbon");
  const money = get(steps, "check_compensation")?.compensation;
  const options = carbon?.options ?? [];
  const main = options.filter((o) => o.to === notice.to?.toUpperCase());
  const recommended = plan.actions.find((a) => a.type === "rebook" && main.some((o) => o.id === a.option_id))?.option_id ?? carbon?.lowest ?? main[0]?.id;
  const [picked, setPicked] = useState<string | undefined>(recommended);
  const [rebook, setRebook] = useState<Sent>();
  const [claim, setClaim] = useState<Sent>();
  const [reminded, setReminded] = useState(false);

  const choice = main.find((o) => o.id === picked);
  const claimAction = plan.actions.find((a) => a.type === "claim");
  const reminder = plan.actions.find((a) => a.type === "reminder");
  const max = Math.max(carbon?.original_kg ?? 0, ...main.map((o) => o.kg_co2e ?? 0), 1);

  const ref = notice.booking_ref ? ` (booking ${notice.booking_ref})` : "";
  const flight = notice.flight ?? "my flight";
  const rebookSubject = `Rebooking request for ${flight}${ref}`;
  const rebookText = choice
    ? `Hello,\n\nMy flight ${flight} from ${city(notice.from)} to ${city(notice.to)}${notice.date ? ` on ${notice.date}` : ""} was cancelled${ref}.\n\nPlease move me to ${choice.estimate ? `the next available ${choice.stops ? `service ${choice.flight.toLowerCase()}` : "direct flight"}` : `flight ${choice.flight}`} from ${city(choice.from)} to ${city(choice.to)} at no extra cost, and confirm the new times.\n\nThank you.`
    : "";
  const claimSubject = `Compensation claim for ${flight}${ref}`;

  async function send(subject: string, text: string, set: (s: Sent) => void) {
    if (!connected) {
      await navigator.clipboard.writeText(`${subject}\n\n${text}`).catch(() => {});
      return set({ state: "copied" });
    }
    set({ state: "sending" });
    const res = await fetch("/api/gmail/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, text }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok) return set({ state: "error", note: data?.error ?? "Sending failed." });
    set({ state: "sent", note: `Sent to ${data.to} at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` });
  }

  function calendar() {
    if (!reminder?.ics) return;
    const url = URL.createObjectURL(new Blob([reminder.ics], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "skyfix-reminder.ics";
    a.click();
    URL.revokeObjectURL(url);
    setReminded(true);
  }

  const handled = (s?: Sent) => s?.state === "sent" || s?.state === "copied" || s?.state === "skipped";
  const finished = (handled(rebook) || !main.length) && (handled(claim) || !claimAction) && (reminded || !reminder);
  const sendLabel = connected ? "Approve and send" : "Approve and copy";

  const status = (s?: Sent) =>
    s && (
      <p className={`mt-3 text-sm font-semibold ${s.state === "error" ? "text-route" : "text-confirm"}`} role="status">
        {s.state === "sending" && "Sending"}
        {s.state === "sent" && s.note}
        {s.state === "copied" && "Copied. Paste it into an email to your airline."}
        {s.state === "skipped" && "Skipped"}
        {s.state === "error" && s.note}
      </p>
    );

  return (
    <section className="mt-10 space-y-6" aria-label="Your rescue plan">
      <nav className="sticky top-2 z-10 flex flex-wrap justify-center gap-2 rounded-full border border-ink/10 bg-ticket/95 p-2 shadow-lg backdrop-blur" aria-label="Sections">
        {[["happened", "1. What happened"], ["carbon", "2. Carbon impact"], ["fix", "3. Fix your trip"], ["next", "4. What next"]].map(([id, name]) => (
          <a key={id} href={`#${id}`} className="rounded-full px-4 py-1.5 text-sm font-bold hover:bg-ink hover:text-ticket">{name}</a>
        ))}
      </nav>

      <div id="happened" className="scroll-mt-20 rounded-2xl bg-ink p-6 text-ticket sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide opacity-70">In plain words</p>
        <p className="mt-2 max-w-[70ch] text-xl leading-relaxed">{plan.summary}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className={card}>
          <p className="text-sm font-semibold opacity-60">What is affected</p>
          <p className="w-cond mt-1 text-4xl font-extrabold text-route">{1 + (trip?.connections.length ?? 0)} flight{trip?.connections.length ? "s" : ""}</p>
          <ul className="mt-2 text-sm">
            <li>✕ {city(notice.from)} to {city(notice.to)}: cancelled</li>
            {trip?.connections.map((c) => <li key={c.flight}>⚠ {city(c.from)} to {city(c.to)}: you may miss it</li>)}
          </ul>
        </div>
        <div className={card}>
          <p className="text-sm font-semibold opacity-60">Money you could claim</p>
          <p className="w-cond mt-1 text-4xl font-extrabold text-confirm">{money?.amount_eur ? `EUR ${money.amount_eur}` : "Refund"}</p>
          <p className="mt-2 text-sm">
            {money?.coverage === "applies" && "Likely owed on top of a new flight, if the airline is at fault."}
            {money?.coverage === "depends_on_airline" && "Owed only if your airline is from the EU or UK."}
            {(money?.coverage === "not_covered" || money?.coverage === "unknown") && "No fixed EU or UK amount for this route. Ask for a refund or new flight."}
          </p>
        </div>
      </div>

      <div id="carbon" className="scroll-mt-20">
        {carbon?.original_kg ? <Impact originalKg={carbon.original_kg} options={main} picked={choice} /> : null}
      </div>

      <div id="fix" className="scroll-mt-20" />
      {main.length > 0 && (
        <div className={card}>
          <Heading n={1} title="Pick your new flight" hint="Tap one. The green bar is the cleanest choice." done={handled(rebook)} />
          <div className="mt-5 grid gap-3 md:grid-cols-3" role="radiogroup">
            {main.map((o: Option) => (
              <button
                key={o.id}
                role="radio"
                aria-checked={picked === o.id}
                onClick={() => { setPicked(o.id); setRebook(undefined); }}
                className={`rounded-xl border-2 p-4 text-left transition ${picked === o.id ? "border-route bg-route/5" : "border-ink/15 hover:border-ink/40"}`}
              >
                <span className="flex flex-wrap gap-1.5 text-xs font-bold">
                  {o.id === recommended && <span className="rounded-full bg-route px-2 py-0.5 text-ticket">Suggested</span>}
                  {o.id === carbon?.lowest && <span className="rounded-full bg-confirm px-2 py-0.5 text-ticket">Lowest carbon</span>}
                  {o.estimate && <span className="rounded-full bg-caution/20 px-2 py-0.5">Estimate</span>}
                </span>
                <span className="w-narrow mt-2 block text-xl font-bold">{o.estimate ? o.flight : `${o.airline} ${o.flight}`}</span>
                <span className="block text-sm opacity-70">
                  {o.stops ? `1 stop${o.via ? ` in ${city(o.via)}` : ""}` : "No stops"}
                  {o.hours ? `, about ${o.hours} hours` : ""}
                  {o.departs ? `, leaves ${new Date(o.departs).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
                </span>
                <span className="mt-3 block h-2.5 rounded-full bg-ink/10">
                  <span className={`bar block h-full rounded-full ${o.id === carbon?.lowest ? "bg-confirm" : "bg-airway"}`} style={{ width: `${((o.kg_co2e ?? 0) / max) * 100}%` }} />
                </span>
                <span className="tabular mt-1 block text-sm font-semibold">{o.kg_co2e?.toLocaleString("en")} kg CO2</span>
              </button>
            ))}
          </div>
          {choice?.estimate && <p className="mt-3 text-sm opacity-70">These are possible routings, not live seats. Your request asks the airline to confirm one.</p>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className={primary} disabled={!choice || rebook?.state === "sending" || rebook?.state === "sent"} onClick={() => send(rebookSubject, rebookText, setRebook)}>
              {sendLabel} rebooking request
            </button>
            <button className="font-semibold underline underline-offset-2" onClick={() => setRebook({ state: "skipped" })}>Skip</button>
          </div>
          {status(rebook)}
        </div>
      )}

      {claimAction && (
        <div className={card}>
          <Heading n={2} title="Send your claim letter" hint={connected ? `Goes to the demo airline inbox ${demoTo}. No real airline is contacted.` : "Connect Gmail to send it, or copy it."} done={handled(claim)} />
          <div className="mt-4 rounded-xl border border-ink/15 bg-white p-4">
            <p className="text-sm font-bold">{claimSubject}</p>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap font-sans text-sm leading-relaxed">{claimAction.draft}</pre>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className={primary} disabled={claim?.state === "sending" || claim?.state === "sent"} onClick={() => send(claimSubject, claimAction.draft ?? claimAction.details, setClaim)}>
              {sendLabel} claim
            </button>
            <button className="font-semibold underline underline-offset-2" onClick={() => setClaim({ state: "skipped" })}>Skip</button>
          </div>
          {status(claim)}
        </div>
      )}

      {reminder && (
        <div className={card}>
          <Heading n={3} title="Do not let the airline forget" hint={`A follow up reminder${reminder.reminder_date ? ` on ${reminder.reminder_date}` : ""}.`} done={reminded} />
          <button className={`${primary} mt-4`} onClick={calendar} disabled={!reminder.ics}>Add to my calendar</button>
        </div>
      )}

      <div id="next" className={`scroll-mt-20 ${card} ${finished ? "border-confirm bg-confirm/10" : ""}`}>
        <h2 className="w-cond text-3xl font-extrabold">{finished ? "You are all set" : "What happens next"}</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-4">
          {[
            ["Today", handled(rebook) || handled(claim) ? "Your approved requests are handled" : "Approve the steps above"],
            ["In 1 to 2 days", "The airline should reply about your new flight"],
            [reminder?.reminder_date ?? "In 2 weeks", "Skyfix reminder: chase the claim"],
            ["After that", "Refund or compensation is decided"],
          ].map(([when, what], i) => (
            <li key={when} className="border-t-4 pt-2" style={{ borderColor: i === 0 && finished ? "#1c8a55" : "#b7c6d3" }}>
              <p className="text-sm font-bold">{when}</p>
              <p className="text-sm opacity-80">{what}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
