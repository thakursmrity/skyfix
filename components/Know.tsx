function Out({ href, children }: { href: string; children: React.ReactNode }) {
  return <a className="font-semibold text-airway underline underline-offset-2" href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

export default function Know() {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="panel p-6">
        <h2 className="text-lg font-bold">If your flight is cancelled</h2>
        <ol className="mt-4 space-y-4">
          {[
            ["Get it in writing", "Keep the email and ask the reason. The reason decides what you are owed."],
            ["Choose", "You can usually ask for a refund or another flight."],
            ["Ask for care", "Under EU261, meals and a hotel can be owed while you wait."],
            ["Keep receipts", "Claim reasonable costs, and follow up if there is no reply."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-airway/10 text-sm font-bold text-airway">{i + 1}</span>
              <span><span className="block font-semibold">{t}</span><span className="text-sm text-muted">{d}</span></span>
            </li>
          ))}
        </ol>
        <h3 className="mt-6 font-bold">Fixed amounts under EU261</h3>
        <table className="mt-2 w-full text-sm">
          <tbody className="divide-y divide-line">
            {[["Up to 1,500 km", "EUR 250"], ["1,500 to 3,500 km", "EUR 400"], ["Over 3,500 km", "EUR 600"]].map(([a, b]) => (
              <tr key={a}><td className="py-2">{a}</td><td className="py-2 text-right font-semibold">{b}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted">Simplified. Short notice and airline fault are needed. General information, not legal advice. <Out href="https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_en.htm">EU air passenger rights</Out></p>
      </section>
      <section className="panel p-6">
        <h2 className="text-lg font-bold">Flying and the climate</h2>
        <dl className="mt-4 space-y-4">
          {[
            ["2.5%", "of global CO2 comes from aviation. Its total effect on warming so far is higher, about 4%."],
            ["1 in 10", "people in the world fly in most years, so one flight weighs a lot in a flyer's own footprint."],
          ].map(([n, d]) => (
            <div key={n} className="flex items-baseline gap-4">
              <dt className="w-24 shrink-0 text-3xl font-bold text-confirm">{n}</dt>
              <dd className="text-sm">{d}</dd>
            </div>
          ))}
        </dl>
        <ul className="mt-6 space-y-3 border-t border-line pt-4 text-sm">
          <li><strong>Fly direct when you can.</strong> Take off and climb burn a lot of fuel, and detours add distance.</li>
          <li><strong>Economy goes further.</strong> Premium seats take more room, so each carries a bigger share.</li>
          <li><strong>Short hop? Check rail.</strong> Where a train exists, it usually emits far less than flying.</li>
        </ul>
        <p className="mt-4 text-xs text-muted">
          Sources: <Out href="https://ourworldindata.org/co2-emissions-from-aviation">aviation emissions</Out>, <Out href="https://ourworldindata.org/global-aviation-emissions">who flies</Out>
        </p>
      </section>
    </div>
  );
}
