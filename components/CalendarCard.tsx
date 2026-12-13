"use client";

import { useState } from "react";
import { buildIcs } from "@/lib/ics";

type Props = { title: string; date: string; details: string; added: boolean; onAdded: () => void };

export default function CalendarCard({ title, date, details, added, onAdded }: Props) {
  const [note, setNote] = useState("");
  const day = new Date(`${date}T00:00:00Z`);
  const next = new Date(day.getTime() + 86_400_000);
  const compact = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
  const google = `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${compact(day)}/${compact(next)}`,
    details,
  })}`;

  function download() {
    const url = URL.createObjectURL(new Blob([buildIcs(title, date, details)], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "skyfix-reminder.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNote("Downloaded skyfix-reminder.ics. Open it to add the event to Apple Calendar or Outlook.");
    onAdded();
  }

  return (
    <div>
      <div className="flex gap-4 rounded-lg border border-line p-4">
        <div className="w-16 shrink-0 overflow-hidden rounded-lg border border-line text-center">
          <p className="bg-route py-0.5 text-xs font-semibold text-white">{day.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}</p>
          <p className="py-1 text-2xl font-bold">{day.getUTCDate()}</p>
        </div>
        <div className="min-w-0">
          <p className="font-semibold">{title}</p>
          <p className="text-sm text-muted">All day, {day.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</p>
          <p className="mt-1 text-sm">{details}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          className="btn btn-primary"
          href={google}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => { setNote("Google Calendar opened in a new tab. Press Save there."); onAdded(); }}
        >
          Add to Google Calendar
        </a>
        <button className="btn btn-secondary" onClick={download}>Download for Apple or Outlook</button>
      </div>
      {(note || added) && <p className="mt-2 text-sm font-medium text-confirm" role="status">{note}</p>}
    </div>
  );
}
