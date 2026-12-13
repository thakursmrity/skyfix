"use client";

import { useState } from "react";

export type Sent = { state: "sending" | "sent" | "demo" | "error"; note?: string };

type Props = {
  from: string;
  to: string;
  subject: string;
  initial: string;
  /** Added under the message, and sent with it. */
  extra?: string;
  connected: boolean;
  sent?: Sent;
  onSent: (s?: Sent) => void;
};

export default function EmailPreview({ from, to, subject, initial, extra, connected, sent, onSent }: Props) {
  const [text, setText] = useState(initial);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const done = sent?.state === "sent" || sent?.state === "demo";
  const full = extra ? `${text}\n\n${extra}` : text;
  const time = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  async function send() {
    if (!connected) return onSent({ state: "demo", note: `Demo send at ${time()}. No email left your browser. Connect Gmail to send for real.` });
    onSent({ state: "sending" });
    const res = await fetch("/api/gmail/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, text: full }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok) return onSent({ state: "error", note: data?.error ?? "Sending failed." });
    onSent({ state: "sent", note: `Sent to ${data.to} at ${time()}. It is in your Gmail Sent folder.` });
  }

  async function copy() {
    await navigator.clipboard.writeText(`${subject}\n\n${full}`).catch(() => {});
    setCopied(true);
  }

  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <dl className="grid grid-cols-[4.5rem_1fr] gap-y-1 border-b border-line bg-[#f8fafc] px-4 py-3 text-sm">
        <dt className="text-muted">From</dt>
        <dd className="truncate">{from}</dd>
        <dt className="text-muted">To</dt>
        <dd className="truncate">{to}</dd>
        <dt className="text-muted">Subject</dt>
        <dd className="font-semibold">{connected ? `[Skyfix demo] ${subject}` : subject}</dd>
      </dl>
      {open ? (
      <textarea
        aria-label={`Message: ${subject}`}
        value={text}
        readOnly={done}
        onChange={(e) => setText(e.target.value)}
        rows={Math.min(14, text.split("\n").length + 3)}
        className="block w-full resize-y bg-white px-4 py-3 text-sm leading-relaxed"
      />
      ) : (
        <p className="line-clamp-3 whitespace-pre-line px-4 pt-3 text-sm leading-relaxed">{text.replace(/\n{2,}/g, "\n")}</p>
      )}
      {extra && (
        <p className="mx-4 mt-2 whitespace-pre-line rounded-lg bg-confirm/10 px-3 py-2 text-sm leading-relaxed">{extra}</p>
      )}
      <button className="px-4 py-2 text-sm font-semibold text-airway" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {open ? "Show less" : done ? "Show full message" : "Show full message and edit"}
      </button>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
        <button className="btn btn-primary" onClick={send} disabled={done || sent?.state === "sending"}>
          {done ? "Sent" : sent?.state === "sending" ? "Sending" : connected ? "Send email" : "Send in demo mode"}
        </button>
        <button className="btn btn-secondary" onClick={copy}>{copied ? "Copied" : "Copy text"}</button>
        {sent?.note && (
          <p className={`w-full text-sm font-medium ${sent.state === "error" ? "text-route" : "text-confirm"}`} role="status">{sent.note}</p>
        )}
      </div>
    </div>
  );
}
