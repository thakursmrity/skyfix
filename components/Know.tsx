const link = "font-semibold underline underline-offset-2";

function Out({ href, children }: { href: string; children: React.ReactNode }) {
  return <a className={link} href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

export default function Know() {
  return (
    <section className="mt-12" aria-label="Good to know">
      <h2 className="w-cond text-4xl font-extrabold tracking-tight">Good to know</h2>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {[
          ["2.5%", "of global CO2 comes from aviation. Its total effect on warming so far is higher, about 4%."],
          ["1 in 10", "people in the world fly in most years, so a single flight weighs a lot in a flyer's own footprint."],
          ["600", "euros is the top EU261 amount for a long cancelled flight, when the rules apply and the airline is at fault."],
        ].map(([n, d]) => (
          <div key={n} className="rounded-2xl border border-ink/10 bg-ticket p-5">
            <p className="w-cond text-5xl font-extrabold text-route">{n}</p>
            <p className="mt-2 text-sm leading-relaxed">{d}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-2xl border border-ink/10 bg-ticket p-5">
        <h3 className="w-narrow text-xl font-bold">If your flight is cancelled</h3>
        <ol className="mt-3 grid gap-4 text-sm md:grid-cols-4">
          {[
            ["Get it in writing", "Keep the email and ask the reason. The reason decides what you are owed."],
            ["Choose", "You can usually ask for a refund or another flight."],
            ["Ask for care", "Under EU261, meals and a hotel can be owed while you wait."],
            ["Keep receipts", "Claim reasonable costs, and follow up if there is no reply."],
          ].map(([t, d], i) => (
            <li key={t} className="border-t-4 border-airway pt-2">
              <p className="font-bold">{i + 1}. {t}</p>
              <p className="mt-1 opacity-80">{d}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs opacity-70">
          General information, not legal advice. Sources: <Out href="https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_en.htm">EU air passenger rights</Out>,{" "}
          <Out href="https://ourworldindata.org/co2-emissions-from-aviation">aviation emissions</Out>,{" "}
          <Out href="https://ourworldindata.org/global-aviation-emissions">who flies</Out>.
        </p>
      </div>
    </section>
  );
}
