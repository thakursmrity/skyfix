"use client";

import { useState } from "react";

function Out({ href, children }: { href: string; children: React.ReactNode }) {
  return <a className="font-semibold text-airway underline underline-offset-2" href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

const EU = "https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_en.htm";

const QUIZ: [string, boolean, string][] = [
  ["The airline can hand me a voucher instead of cash compensation, whether I like it or not.", false, "Under EU261 you can insist on money. A voucher needs your written agreement."],
  ["If a storm cancels my flight, the airline can still owe me meals and a hotel.", true, "Care is owed while you wait, even when fixed compensation is not."],
  ["If I was told three weeks before departure, I still get the fixed compensation.", false, "With at least 14 days of notice, fixed compensation is not owed. A refund or new flight still is."],
  ["A refund for a cancelled flight should arrive within 7 days.", true, "EU261 sets seven days for refunding the ticket."],
];

function Quiz() {
  const [answers, setAnswers] = useState<Record<number, boolean>>({});
  const answered = Object.keys(answers).length;
  const score = QUIZ.filter(([, truth], i) => answers[i] === truth).length;
  return (
    <section className="panel p-6 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="display text-xl font-bold">Myth or fact?</h2>
        <p className="text-sm font-semibold text-muted" role="status">
          {answered === QUIZ.length ? `You got ${score} of ${QUIZ.length}` : `${answered} of ${QUIZ.length} answered`}
        </p>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {QUIZ.map(([q, truth, why], i) => {
          const done = i in answers;
          const right = answers[i] === truth;
          return (
            <div key={q} className={`flex flex-col rounded-xl border p-5 ${!done ? "border-line bg-paper" : right ? "border-confirm/40 bg-confirm/10" : "border-caution/40 bg-caution/10"}`}>
              <p className="font-semibold leading-relaxed">{q}</p>
              {done ? (
                <p className="mt-3 text-sm leading-relaxed"><strong>{right ? "Correct." : "Not quite."} It is a {truth ? "fact" : "myth"}.</strong> {why}</p>
              ) : (
                <div className="mt-auto flex gap-2 pt-4">
                  <button className="btn btn-secondary flex-1" onClick={() => setAnswers((a) => ({ ...a, [i]: false }))}>Myth</button>
                  <button className="btn btn-secondary flex-1" onClick={() => setAnswers((a) => ({ ...a, [i]: true }))}>Fact</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-muted">General information, not legal advice. <Out href={EU}>EU air passenger rights</Out></p>
    </section>
  );
}

function Calculator() {
  const [km, setKm] = useState(800);
  const owed = km <= 1500 ? 250 : km <= 3500 ? 400 : 600;
  // Same illustrative factors as the trip screen. Rail track is assumed a quarter longer than the flight.
  const flight = Math.round(km * 0.15);
  const train = Math.round(km * 1.25 * 0.035);
  return (
    <section className="overflow-hidden rounded-2xl bg-night p-6 text-white sm:p-8">
      <h2 className="display text-xl font-bold">Slide to your flight distance</h2>
      <label htmlFor="km" className="mt-4 block text-4xl font-bold tabular">{km.toLocaleString("en")} km</label>
      <input id="km" type="range" min={300} max={9000} step={100} value={km} onChange={(e) => setKm(Number(e.target.value))} className="mt-3 w-full accent-[#7aa2ff]" />
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-white/10 p-5">
          <p className="text-sm text-white/70">Fixed amount under EU261</p>
          <p className="mt-1 text-3xl font-bold text-[#ffd479]">EUR {owed}</p>
        </div>
        <div className="rounded-xl bg-white/10 p-5">
          <p className="text-sm text-white/70">CO2 per seat by air</p>
          <p className="mt-1 text-3xl font-bold text-[#ff9aa5]">{flight.toLocaleString("en")} kg</p>
        </div>
        <div className="rounded-xl bg-white/10 p-5">
          <p className="text-sm text-white/70">CO2 per seat by rail</p>
          <p className="mt-1 text-3xl font-bold text-[#7ee0b5]">{km <= 1500 ? `${train} kg` : "Too far"}</p>
        </div>
      </div>
      <p className="mt-4 text-xs text-white/60">Compensation needs short notice and airline fault. CO2 figures are illustrative estimates.</p>
    </section>
  );
}

function Facts() {
  return (
    <section>
      <h2 className="display text-xl font-bold">Things most flyers don&apos;t know</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {[
          ["2.5%", "of global CO2 comes from aviation, yet it has caused about 4% of warming so far.", "bg-[#e8efff] text-[#1f3f99]", "https://ourworldindata.org/co2-emissions-from-aviation"],
          ["1 in 10", "people in the world fly in most years. One flight weighs a lot in a flyer's footprint.", "bg-[#e3f5ec] text-[#0b5c40]", "https://ourworldindata.org/global-aviation-emissions"],
          ["6 years", "is how far back you can usually claim in England and Wales. An old cancellation may still count.", "bg-[#fff1d6] text-[#7a4b00]", "https://blog.moneysavingexpert.com/news/2014/06/flight-delays-you-can-claim-from-six-years-back-not-two-judges-rule"],
        ].map(([n, d, tone, href]) => (
          <div key={n} className={`rounded-2xl p-6 ${tone}`}>
            <p className="display text-4xl font-bold">{n}</p>
            <p className="mt-3 text-sm leading-relaxed text-ink">{d}</p>
            <p className="mt-3 text-xs"><a className="underline" href={href} target="_blank" rel="noopener noreferrer">Source</a></p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Know() {
  return (
    <div className="space-y-8">
      <Quiz />
      <Calculator />
      <Facts />
      <section className="panel p-6 sm:p-8">
        <h2 className="display text-xl font-bold">If your flight is cancelled today</h2>
        <ol className="mt-5 grid gap-6 md:grid-cols-4">
          {[
            ["Get it in writing", "Keep the email and ask the reason. The reason decides what you are owed."],
            ["Choose", "You can usually ask for a refund or another flight."],
            ["Ask for care", "Under EU261, meals and a hotel can be owed while you wait."],
            ["Keep receipts", "Claim reasonable costs, and follow up if there is no reply."],
          ].map(([t, d], i) => (
            <li key={t} className="border-t-4 border-airway pt-3">
              <p className="font-semibold">{i + 1}. {t}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{d}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
