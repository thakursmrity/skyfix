"use client";

export type Expenses = { currency: string; meals: string; hotel: string; transport: string };

export const emptyExpenses: Expenses = { currency: "EUR", meals: "", hotel: "", transport: "" };

const FIELDS = [
  ["meals", "Meals and drinks"],
  ["hotel", "Hotel"],
  ["transport", "Airport and hotel transport"],
] as const;

/** The paragraph added to the claim letter, or nothing when no amount is entered. */
export function expenseNote(e: Expenses): string {
  const lines = FIELDS.map(([key, label]) => [label, Number(e[key])] as const).filter(([, n]) => n > 0);
  if (!lines.length) return "";
  const total = lines.reduce((sum, [, n]) => sum + n, 0);
  return `Please also reimburse the costs I paid while waiting:\n${lines.map(([label, n]) => `- ${label}: ${e.currency} ${n.toFixed(2)}`).join("\n")}\nTotal: ${e.currency} ${total.toFixed(2)}\nI can provide receipts.`;
}

type Props = { covered: boolean; value: Expenses; onChange: (e: Expenses) => void; locked: boolean };

export default function CareCard({ covered, value, onChange, locked }: Props) {
  const total = FIELDS.reduce((sum, [key]) => sum + Math.max(0, Number(value[key]) || 0), 0);
  return (
    <section className="panel p-5" aria-label="While you wait">
      <h2 className="text-base font-bold">While you wait</h2>
      <p className="text-sm text-muted">
        {covered ? "Under EU261 and UK261, ask the airline for these at the airport." : "Rules differ on this route. Ask the airline what it provides."}
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {["Meals and drinks", "Hotel, if you stay overnight", "Transport to and from the hotel", "Two calls or emails"].map((item) => (
          <li key={item}>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-sm font-medium">
              <input type="checkbox" className="h-4 w-4 accent-[#0f7a55]" />
              {item}
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-muted">Tick what you have received.</p>

      <h3 className="mt-5 text-sm font-bold">Paid for something yourself?</h3>
      <p className="text-sm text-muted">Enter it and Skyfix adds it to your claim letter. Keep the receipts.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <label className="text-xs font-semibold text-muted">
          Currency
          <select value={value.currency} disabled={locked} onChange={(e) => onChange({ ...value, currency: e.target.value })} className="mt-1 block w-full rounded-lg border border-line bg-white px-2 py-2 text-sm text-ink">
            {["EUR", "GBP", "CHF", "USD", "INR"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {FIELDS.map(([key, label]) => (
          <label key={key} className="text-xs font-semibold text-muted">
            {key === "transport" ? "Transport" : label}
            <input
              type="number" min="0" inputMode="decimal" placeholder="0" disabled={locked} value={value[key]}
              onChange={(e) => onChange({ ...value, [key]: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
            />
          </label>
        ))}
      </div>
      {total > 0 && <p className="mt-3 text-sm font-semibold text-confirm" role="status">{value.currency} {total.toFixed(2)} {locked ? "was included in your claim." : "added to your claim letter."}</p>}
    </section>
  );
}
