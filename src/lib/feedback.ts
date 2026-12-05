import type { Issue, IssueKind } from "./analysis/checks";
import type { ImageStats } from "./analysis/measure";
import type { PhotoMeta } from "./exif";
import type { PhotoFormat } from "./fileTypes";

/**
 * "Not right?" feedback: what the app said about a photo and what the person says is really wrong.
 * It carries the app's measurements and the camera settings so the checks can be rerun and tuned
 * later, but never the photo itself, its file name, when it was taken or where.
 */

export const FEEDBACK_VERSION = 1;

/** What the person can say is really wrong: a problem kind, or "none" when a flag was wrong. */
export type Correction = IssueKind | "none";
export const CORRECTIONS: readonly Correction[] = ["dark", "bright", "shake", "focus", "grain", "none"];

export const NOTE_MAX = 500;
/** A full set of tile stats is about 20 KB; anything far bigger is not from the app. */
export const BODY_MAX = 64 * 1024;

export type Feedback = {
  v: typeof FEEDBACK_VERSION;
  /** What the app said. An empty list means "Looks good". */
  verdict: { kind: IssueKind; severity: Issue["severity"]; darkScene?: true }[];
  /** The tip shown on a "Looks good" photo, if any. */
  tip?: IssueKind;
  /** What the person says is really wrong. */
  actual: Correction[];
  note?: string;
  format: PhotoFormat;
  /** Camera settings, without the date it was taken. */
  meta?: Omit<PhotoMeta, "takenAt">;
  stats: ImageStats;
  measureVersion: number;
};

/** Builds what is sent when someone says a verdict is wrong. */
export function buildFeedback(input: {
  issues: Issue[];
  tip?: Issue;
  actual: Correction[];
  note?: string;
  format: PhotoFormat;
  meta?: PhotoMeta;
  stats: ImageStats;
  measureVersion: number;
}): Feedback {
  const meta: Partial<PhotoMeta> | undefined = input.meta ? { ...input.meta } : undefined;
  if (meta) delete meta.takenAt;
  const note = input.note?.trim().slice(0, NOTE_MAX);
  return {
    v: FEEDBACK_VERSION,
    verdict: input.issues.map((i) => ({ kind: i.kind, severity: i.severity, ...(i.darkScene ? { darkScene: true as const } : {}) })),
    ...(input.tip ? { tip: input.tip.kind } : {}),
    actual: [...new Set(input.actual)],
    ...(note ? { note } : {}),
    format: input.format,
    meta: meta as Feedback["meta"],
    stats: input.stats,
    measureVersion: input.measureVersion,
  };
}

const KINDS = new Set<string>(["dark", "bright", "shake", "focus", "grain"]);

/** Checks a posted body on the server. Returns the reason it was refused, or null when it is fine. */
export function problemWith(body: unknown): string | null {
  if (!body || typeof body !== "object") return "not an object";
  const b = body as Record<string, unknown>;
  if (b.v !== FEEDBACK_VERSION) return "unknown version";
  if (!Array.isArray(b.actual) || b.actual.length === 0 || b.actual.length > CORRECTIONS.length) return "actual missing";
  if (!b.actual.every((a) => typeof a === "string" && (CORRECTIONS as readonly string[]).includes(a))) return "actual not a known kind";
  if (!Array.isArray(b.verdict) || b.verdict.length > KINDS.size) return "verdict missing";
  if (!b.verdict.every((v) => v && typeof v === "object" && KINDS.has((v as { kind?: string }).kind ?? ""))) return "verdict not a known kind";
  if (b.tip !== undefined && !KINDS.has(String(b.tip))) return "tip not a known kind";
  if (b.note !== undefined && (typeof b.note !== "string" || b.note.length > NOTE_MAX)) return "note too long";
  if (typeof b.format !== "string" || b.format.length > 10) return "format missing";
  if (typeof b.measureVersion !== "number") return "measureVersion missing";
  const s = b.stats as Record<string, unknown> | undefined;
  if (!s || typeof s !== "object" || typeof s.width !== "number" || !Array.isArray(s.tiles)) return "stats missing";
  return null;
}
