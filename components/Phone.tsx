type Row = { label: string; value: string; done?: boolean };

/** A picture of the planned companion app. It mirrors what the web app is showing. */
export default function Phone({ title, status, rows, note }: { title: string; status: string; rows: Row[]; note?: string }) {
  return (
    <figure className="mx-auto w-full max-w-[270px]">
      <div className="rounded-[2.2rem] border-[7px] border-night bg-paper p-3 pb-4">
        <div className="mx-auto mb-3 h-4 w-20 rounded-full bg-night" />
        {note && (
          <div className="mb-2 rounded-xl border border-line bg-white p-2.5 text-xs">
            <p className="font-bold">Skyfix <span className="font-normal text-muted">now</span></p>
            <p className="mt-0.5">{note}</p>
          </div>
        )}
        <div className="rounded-xl bg-night p-3 text-white">
          <p className="text-sm font-bold">{title}</p>
          <p className="mt-1 text-xs text-white/70">{status}</p>
        </div>
        <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-white">
          {rows.map((r) => (
            <li key={r.label} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
              <span className="text-muted">{r.label}</span>
              <span className={`text-right font-semibold ${r.done ? "text-confirm" : ""}`}>{r.value}</span>
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="mt-2 text-center text-xs text-muted">Mobile app preview. The phone app is not released yet.</figcaption>
    </figure>
  );
}
