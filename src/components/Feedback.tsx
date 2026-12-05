"use client";

import { useState } from "react";
import type { Issue, IssueKind } from "@/lib/analysis/checks";
import { MEASURE_VERSION } from "@/lib/analysis/measure";
import { buildFeedback, NOTE_MAX, type Correction } from "@/lib/feedback";
import { IssueBadge } from "./Issues";
import type { Photo } from "./PhotosProvider";

const CHOICES: { kind: IssueKind; label: string }[] = [
  { kind: "dark", label: "Too dark" },
  { kind: "bright", label: "Too bright" },
  { kind: "shake", label: "Shaky" },
  { kind: "focus", label: "Out of focus" },
  { kind: "grain", label: "Grainy" },
];

const sentKey = (id: string) => `photo-coach:feedback:${id}`;

function wasSent(id: string): boolean {
  try {
    return localStorage.getItem(sentKey(id)) !== null;
  } catch {
    return false;
  }
}

type State = "closed" | "open" | "sending" | "sent" | "failed";

/** "Not right?": lets someone say what is really wrong with a photo, to tune the checks. */
export function Feedback({ photo, issues, tip }: { photo: Photo; issues: Issue[]; tip?: Issue }) {
  // Photos only exist in this browser, so this never runs on the server.
  const [state, setState] = useState<State>(() => (wasSent(photo.id) ? "sent" : "closed"));
  const [picked, setPicked] = useState<Correction[]>([]);
  const [note, setNote] = useState("");

  if (!photo.stats) return null;
  const stats = photo.stats;

  if (state === "sent") {
    return (
      <p role="status" className="flex items-center gap-2 px-1 text-[15px] text-muted">
        <IssueBadge kind="good" tone="good" size={22} />
        Thanks! Your answer helps the checks get better.
      </p>
    );
  }

  if (state === "closed") {
    return (
      <button
        type="button"
        onClick={() => setState("open")}
        className="min-h-11 self-center px-3 text-[15px] font-medium text-muted underline decoration-line underline-offset-4 hover:text-ink"
      >
        Not right? Tell us
      </button>
    );
  }

  const toggle = (c: Correction) => {
    if (c === "none") setPicked(picked.includes("none") ? [] : ["none"]);
    else setPicked(picked.includes(c) ? picked.filter((p) => p !== c) : [...picked.filter((p) => p !== "none"), c]);
  };

  const send = async () => {
    setState("sending");
    const body = buildFeedback({
      issues,
      tip,
      actual: picked,
      note,
      format: photo.format,
      meta: photo.meta,
      stats,
      measureVersion: MEASURE_VERSION,
    });
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(String(res.status));
      try {
        localStorage.setItem(sentKey(photo.id), new Date().toISOString());
      } catch {
        // Fine: it was still sent.
      }
      setState("sent");
    } catch {
      setState("failed");
    }
  };

  const choices: { kind: Correction; label: string }[] = issues.length > 0 ? [...CHOICES, { kind: "none", label: "Nothing, it's fine" }] : CHOICES;

  return (
    <section aria-label="Tell us what's wrong" className="flex flex-col gap-3 rounded-2xl bg-surface p-3.5">
      <span className="text-[15px] font-bold">What&apos;s really wrong with it?</span>
      <div className="grid grid-cols-2 gap-2">
        {choices.map(({ kind, label }) => {
          const on = picked.includes(kind);
          return (
            <button
              key={kind}
              type="button"
              onClick={() => toggle(kind)}
              aria-pressed={on}
              className={`flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-left text-[15px] leading-tight font-bold ${
                kind === "none" ? "col-span-2" : ""
              } ${on ? "bg-ink text-bg" : "bg-card text-ink"}`}
            >
              <IssueBadge kind={kind === "none" ? "good" : kind} tone={kind === "none" ? "good" : "small"} size={22} />
              {label}
            </button>
          );
        })}
      </div>
      <input
        type="text"
        value={note}
        maxLength={NOTE_MAX}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Anything else? (optional)"
        aria-label="Anything else"
        className="min-h-11 rounded-xl border border-card-line bg-card px-3 text-[15px] placeholder:text-muted"
      />
      {state === "failed" && <p className="text-[15px] font-medium text-accent-ink">Couldn&apos;t send. Check your connection and try again.</p>}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={send}
          disabled={picked.length === 0 || state === "sending"}
          className="flex min-h-12 grow items-center justify-center rounded-xl bg-accent font-bold text-on-accent hover:bg-accent-ink disabled:opacity-40"
        >
          {state === "sending" ? "Sending…" : "Send"}
        </button>
        <button type="button" onClick={() => setState("closed")} className="min-h-12 px-4 font-medium text-muted hover:text-ink">
          Cancel
        </button>
      </div>
      <p className="text-sm text-muted">Sends the app&apos;s measurements and camera settings. Not your photo.</p>
    </section>
  );
}
