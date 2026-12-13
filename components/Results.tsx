"use client";

import { useState } from "react";
import type { Plan, TraceStep } from "@/lib/agent";
import { airport } from "@/lib/airports";
import Impact from "@/components/Impact";
import RouteChart from "@/components/RouteChart";
import EmailPreview, { type Sent } from "@/components/EmailPreview";
import CalendarCard from "@/components/CalendarCard";
import Phone from "@/components/Phone";
import CareCard, { emptyExpenses, expenseNote } from "@/components/CareCard";

type Props = { plan: Plan; steps: TraceStep[]; connected: boolean; account: string; demoTo: string };

const city = (code?: string) => airport(code)?.city ?? code ?? "";
const nice = (date?: string) =>
  date && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : date;

function get<T extends TraceStep["tool"]>(steps: TraceStep[], tool: T) {
  return steps.find((s) => s.tool === tool) as Extract<TraceStep, { tool: T }> | undefined;
}

type Step = "rebook" | "claim" | "remind";

function Section({ title, hint, done, open, next, children }: { title: string; hint: string; done?: boolean; open: boolean; next?: () => void; children: React.ReactNode }) {
  // Closed steps stay mounted so an edited message is not lost.
  return (
    <section className={open ? "panel p-5" : "hidden"}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">{title}</h2>
          <p className="text-sm text-muted">{hint}</p>
        </div>
        <span className={`chip ${done ? "bg-confirm/10 text-confirm" : "bg-caution/10 text-caution"}`}>{done ? "Done" : "Needs you"}</span>
      </div>
      {children}
      {done && next && (
        <button className="btn btn-primary mt-4" onClick={next}>Next step</button>
      )}
    </section>
  );
}

export default function Results({ plan, steps, connected, account, demoTo }: Props) {
  const notice = get(steps, "read_notice")?.notice ?? {};
  const trip = get(steps, "check_trip");
  const carbon = get(steps, "compare_carbon");
  const money = get(steps, "check_compensation")?.compensation;
  const main = (carbon?.options ?? []).filter((o) => o.to === notice.to?.toUpperCase());
  const recommended = plan.actions.find((a) => a.type === "rebook" && main.some((o) => o.id === a.option_id))?.option_id ?? carbon?.lowest ?? main[0]?.id;
  const [picked, setPicked] = useState<string | undefined>(recommended);
  const [rebook, setRebook] = useState<Sent>();
  const [claim, setClaim] = useState<Sent>();
  const [reminded, setReminded] = useState(false);
  const [today] = useState(() => Date.now());
  const [expenses, setExpenses] = useState(emptyExpenses);
  const [chosenStep, setStep] = useState<Step>();

  const choice = main.find((o) => o.id === picked);
  const claimAction = plan.actions.find((a) => a.type === "claim");
  const reminder = plan.actions.find((a) => a.type === "reminder");
  const reminderDate = /^\d{4}-\d{2}-\d{2}$/.test(reminder?.reminder_date ?? "")
    ? reminder!.reminder_date!
    : new Date(today + 14 * 86_400_000).toISOString().slice(0, 10);

  const ref = notice.booking_ref ? ` (booking ${notice.booking_ref})` : "";
  const flight = notice.flight ?? "my flight";
  const wanted = !choice
    ? ""
    : choice.mode === "train" && choice.estimate
      ? "a train"
      : choice.estimate
        ? `the next available ${choice.stops ? `service ${choice.flight.toLowerCase()}` : "direct flight"}`
        : `flight ${choice.flight}`;
  const rebookSubject = `Rebooking request for ${flight}${ref}`;
  const rebookText = choice
    ? `Hello,\n\nMy flight ${flight} from ${city(notice.from)} to ${city(notice.to)}${notice.date ? ` on ${nice(notice.date)}` : ""} was cancelled${ref}.\n\nPlease rebook me on ${wanted} from ${city(choice.from)} to ${city(choice.to)} at no extra cost, and confirm the new times.\n\nThank you.`
    : "";
  const claimSubject = `Compensation claim for ${flight}${ref}`;

  const ok = (s?: Sent) => s?.state === "sent" || s?.state === "demo";
  const from = connected ? account : "you (demo mode)";
  const to = connected ? `${demoTo} (demo airline inbox)` : "Demo airline inbox";
  const pay = money?.amount_eur ? `EUR ${money.amount_eur}` : "Refund";
  const route = `${city(notice.from)} to ${city(notice.to)}`;

  const facts = [
    ["Flight", `${notice.airline ? `${notice.airline} ` : ""}${notice.flight ?? "Not stated"}`],
    ["Date", nice(notice.date) ?? "Not stated"],
    ["Booking", notice.booking_ref ?? "Not stated"],
    ["Also affected", trip?.connections.length ? trip.connections.map((c) => `${city(c.from)} to ${city(c.to)}`).join(", ") : "No connections found"],
    ["You could claim", pay],
  ];

  const list: { id: Step; label: string; done: boolean }[] = [
    ...(main.length ? [{ id: "rebook" as Step, label: "Rebook", done: ok(rebook) }] : []),
    ...(claimAction ? [{ id: "claim" as Step, label: "Claim", done: ok(claim) }] : []),
    { id: "remind", label: "Remind", done: reminded },
  ];
  const step = chosenStep ?? list[0].id;
  const doneCount = list.filter((s) => s.done).length;
  const after = (id: Step) => {
    const at = list.findIndex((s) => s.id === id);
    const target = [...list.slice(at + 1), ...list.slice(0, at)].find((s) => !s.done);
    return target ? () => setStep(target.id) : undefined;
  };
  const saved = carbon?.original_kg && choice?.kg_co2e ? carbon.original_kg - choice.kg_co2e : 0;

  return (
    <div className="space-y-5">
      <div className="sticky top-14 z-10 -mx-4 -mt-6 border-b border-line bg-white px-4 py-3 sm:-mx-8 sm:px-8">
        <dl className="flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
          <div className="mr-auto font-bold">{route}</div>
          <div className="flex gap-2"><dt className="text-muted">Claim</dt><dd className="font-semibold">{pay}</dd></div>
          {choice && (
            <div className="flex gap-2">
              <dt className="text-muted">{saved < 0 ? "Extra CO2" : "CO2 saved"}</dt>
              <dd className={`tabular font-semibold ${saved > 0 ? "text-confirm" : ""}`}>{Math.abs(saved).toLocaleString("en")} kg</dd>
            </div>
          )}
          <div className="flex items-center gap-2">
            <dt className="sr-only">Progress</dt>
            <dd className="font-semibold">{doneCount} of {list.length} done</dd>
            <dd aria-hidden className="h-2 w-24 rounded-full bg-paper">
              <div className="h-full rounded-full bg-confirm transition-all" style={{ width: `${(doneCount / list.length) * 100}%` }} />
            </dd>
          </div>
        </dl>
      </div>

      <section className="panel p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{route}</h1>
          <span className="chip bg-route/10 text-route">Cancelled</span>
        </div>
        <p className="mt-2 max-w-[75ch] text-sm leading-relaxed">{plan.summary}</p>
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-3 xl:grid-cols-5">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="text-sm font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted">
          {money?.coverage === "applies" && "Compensation is likely owed on top of a new trip, if the airline is at fault."}
          {money?.coverage === "depends_on_airline" && "Compensation is owed only if your airline is from the EU or UK."}
          {(money?.coverage === "not_covered" || money?.coverage === "unknown") && "No fixed EU or UK amount for this route. Ask for a refund or new flight."}
        </p>
      </section>

      <figure className="panel p-2">
        <RouteChart
          key={picked}
          from={notice.from}
          to={notice.to}
          connections={trip?.connections ?? []}
          vias={choice?.via ? [choice.via] : []}
          stage={steps.length}
          picked={Boolean(choice)}
          wide
        />
        <figcaption className="flex flex-wrap gap-x-5 gap-y-1 px-2 pt-2 text-xs text-muted">
          <span><span className="mr-1 inline-block h-0.5 w-5 border-t-2 border-dashed border-route align-middle" /> Cancelled</span>
          {choice && <span><span className="mr-1 inline-block h-0.5 w-5 bg-airway align-middle" /> Your pick: {choice.flight}{choice.mode === "train" ? " (line shows the link, not the track)" : ""}</span>}
          {Boolean(trip?.connections.length) && <span><span className="mr-1 inline-block h-0.5 w-5 border-t-2 border-dashed border-caution align-middle" /> Connection at risk</span>}
        </figcaption>
      </figure>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="min-w-0 space-y-3">
          <CareCard covered={money?.coverage === "applies" || money?.coverage === "depends_on_airline"} value={expenses} onChange={setExpenses} locked={ok(claim)} />
          <div className="panel flex p-1" role="tablist" aria-label="Steps">
            {list.map((s, i) => (
              <button
                key={s.id}
                role="tab"
                aria-selected={step === s.id}
                onClick={() => setStep(s.id)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold ${step === s.id ? "bg-airway/10 text-airway" : "text-muted hover:bg-paper"}`}
              >
                <span className={`grid h-6 w-6 place-items-center rounded-full text-xs text-white ${s.done ? "bg-confirm" : step === s.id ? "bg-airway" : "bg-[#9aa6b8]"}`}>{s.done ? "✓" : i + 1}</span>
                {s.label}
              </button>
            ))}
          </div>
          {main.length > 0 && (
            <Section open={step === "rebook"} next={after("rebook")} title="Choose how to travel" hint="Pick one, then check the email Skyfix wrote." done={ok(rebook)}>
              <div className="divide-y divide-line overflow-hidden rounded-lg border border-line" role="radiogroup">
                {main.map((o) => (
                  <button
                    key={o.id}
                    role="radio"
                    aria-checked={picked === o.id}
                    disabled={ok(rebook)}
                    onClick={() => { setPicked(o.id); setRebook(undefined); }}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left ${picked === o.id ? "bg-airway/5" : "hover:bg-paper"}`}
                  >
                    <span className={`h-4 w-4 shrink-0 rounded-full border-2 ${picked === o.id ? "border-[5px] border-airway" : "border-line"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        {o.estimate ? o.flight : `${o.airline} ${o.flight}`}
                        {o.id === recommended && <span className="chip bg-airway/10 text-airway">Suggested</span>}
                        {o.id === carbon?.lowest && <span className="chip bg-confirm/10 text-confirm">Lowest carbon</span>}
                      </span>
                      <span className="block text-xs text-muted">
                        {o.mode === "train" ? "Rail" : o.stops ? `1 stop${o.via ? ` in ${city(o.via)}` : ""}` : "No stops"}
                        {o.hours ? `, about ${o.hours} ${o.hours === 1 ? "hour" : "hours"}` : ""}
                        {o.departs ? `, leaves ${new Date(o.departs).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
                        {o.estimate ? ". Estimate, not a live seat" : ""}
                      </span>
                    </span>
                    <span className="tabular text-sm font-semibold">{o.kg_co2e?.toLocaleString("en")} kg</span>
                  </button>
                ))}
              </div>
              <div className="mt-4">
                {choice && (
                  <EmailPreview key={choice.id} from={from} to={to} subject={rebookSubject} initial={rebookText} connected={connected} sent={rebook} onSent={setRebook} />
                )}
              </div>
            </Section>
          )}

          {claimAction && (
            <Section open={step === "claim"} next={after("claim")} title="Claim what you are owed" hint="Read the letter, edit it if you like, then send." done={ok(claim)}>
              <EmailPreview from={from} to={to} subject={claimSubject} initial={claimAction.draft ?? claimAction.details} extra={expenseNote(expenses)} connected={connected} sent={claim} onSent={setClaim} />
            </Section>
          )}

          <Section open={step === "remind"} next={after("remind")} title="Follow up" hint="Put a reminder in your calendar so the claim is not forgotten." done={reminded}>
            <CalendarCard
              title={reminder?.title ?? `Chase the airline about ${flight}`}
              date={reminderDate}
              details={reminder?.details ?? "Check for a reply to your requests."}
              added={reminded}
              onAdded={() => setReminded(true)}
            />
          </Section>
        </div>

        <aside className="min-w-0 space-y-5">
          {carbon?.original_kg ? <Impact originalKg={carbon.original_kg} options={main} picked={choice} /> : null}
          <div className="hidden md:block">
          <Phone
            note={ok(claim) || ok(rebook) ? "Your request is on its way. We will remind you to follow up." : `${flight} is cancelled. Your plan is ready.`}
            title={route}
            status={`${flight} cancelled`}
            rows={[
              { label: "New trip", value: ok(rebook) ? "Requested" : choice?.flight ?? "Not chosen", done: ok(rebook) },
              { label: "Claim", value: ok(claim) ? "Sent" : pay, done: ok(claim) },
              { label: "Reminder", value: reminded ? "Added" : nice(reminderDate) ?? reminderDate, done: reminded },
            ]}
          />
          </div>
        </aside>
      </div>
    </div>
  );
}
