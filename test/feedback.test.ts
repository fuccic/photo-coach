import { describe, expect, it } from "vitest";
import type { Issue } from "@/lib/analysis/checks";
import type { ImageStats } from "@/lib/analysis/measure";
import { buildFeedback, problemWith } from "@/lib/feedback";

const stats = { width: 1600, height: 1067, cols: 16, rows: 11, tiles: [], meanLuma: 60 } as unknown as ImageStats;
const dark: Issue = { kind: "dark", severity: "small", title: "A bit dark", why: "", area: [1, 2] };

describe("feedback", () => {
  it("keeps settings and stats but drops the date taken", () => {
    const fb = buildFeedback({
      issues: [dark],
      actual: ["dark", "grain", "grain"],
      note: "  noisy too  ",
      format: "jpeg",
      meta: { make: "Canon", model: "Canon EOS 350D", device: null, iso: 400, hasSettings: true, takenAt: new Date() },
      stats,
      measureVersion: 6,
    });
    expect(fb.meta).not.toHaveProperty("takenAt");
    expect(fb.meta?.iso).toBe(400);
    expect(fb.verdict).toEqual([{ kind: "dark", severity: "small" }]);
    expect(fb.actual).toEqual(["dark", "grain"]);
    expect(fb.note).toBe("noisy too");
    expect(problemWith(JSON.parse(JSON.stringify(fb)))).toBeNull();
  });

  it("refuses bodies that didn't come from the app", () => {
    const ok = buildFeedback({ issues: [], actual: ["focus"], format: "heic", stats, measureVersion: 6 });
    expect(problemWith(ok)).toBeNull();
    expect(problemWith(null)).not.toBeNull();
    expect(problemWith({ ...ok, actual: [] })).not.toBeNull();
    expect(problemWith({ ...ok, actual: ["rm -rf"] })).not.toBeNull();
    expect(problemWith({ ...ok, note: "x".repeat(600) })).not.toBeNull();
    expect(problemWith({ ...ok, stats: undefined })).not.toBeNull();
  });
});
