import { equivalentFocal, grainIso, isStabilized } from "../devices";
import type { PhotoMeta } from "../exif";
import { formatAperture, formatExposureComp, formatIso, formatShutter } from "../format";
import { GRID, type ImageStats } from "./measure";

export type IssueKind = "dark" | "bright" | "shake" | "focus" | "grain";
export type Severity = "big" | "small";

export type Issue = {
  kind: IssueKind;
  severity: Severity;
  title: string;
  /** One or two plain sentences, shown behind "Why?". */
  why: string;
  /** Tile indices (see ImageStats.tiles) where the problem shows most. */
  area: number[];
  /** Found on a photo that is meant to be mostly dark (see isDarkScene). */
  darkScene?: true;
};

/*
 * Thresholds were tuned on sample photos with known amounts of under/over exposure, blur, shake
 * and added grain, measured at the analysis size (about 1600px on the long edge).
 */
/** `grey*`: nothing in the photo gets near white, like snow metered to grey. */
const DARK = { bigMean: 45, bigTop: 110, smallMean: 75, smallP95: 180, greyTop: 170, greyMean: 140 };
const BRIGHT = { bigClip: 0.25, bigMean: 200, smallClip: 0.06, smallMean: 175 };
/** Sharpness is about 1 / blur width in pixels: sharp photos score 1 to 2+. */
const SHARP = { big: 0.55, small: 0.8, smeared: 1.25, smearedBig: 0.9, night: 1.2, smallPreview: 0.95 };
/**
 * Raw files are measured from the small preview inside them (1024px on the long edge for the Rebel
 * XT's DNGs), and shrinking a photo hides softness. On 49 Rebel XT photos a photographer graded for sharpness
 * (Nov 2026), 1024px previews of soft shots scored 0.81 to 0.95 and sharp ones 0.94 and up, while
 * full-size 1600px photos keep the plain limit. Between the two sizes the limit slides.
 */
const PREVIEW = { full: 1600, small: 1024 };
const SMEAR = { shake: 0.3, slow: 0.25, big: 0.45, alone: 0.45 };
/**
 * Lights streaked the same way (see measureLights). Tuned on 52 iPhone photos (27 Night mode, Nov
 * 2026): with 10 or more lights, shaken ones scored 0.45 to 0.77, sharp ones 0.31 or less.
 */
const STREAK = { lights: 10, shake: 0.4, big: 0.6 };
const GRAIN = { big: 4.5, small: 2.5, minIso: 800 };
/**
 * Dark scenes (see isDarkScene). `lit` and `vivid` are shares of the photo's non-black part at full
 * brightness. Moon shots and neon signs score 4% and up. Night streets with a few lamps or a lit
 * monument score 0.5% to 2.5%, and a photographer marked those too dark (50-photo review, Nov 2026),
 * so below `vivid` only a flash shot counts: a flash portrait on black scores 0.5% to 3%, while
 * dim flash group shots that really were too dark stay under `lit`.
 */
const SCENE = { crushed: 0.2, lit: 0.003, vivid: 0.03, blown: 0.0005, blownBig: 0.002 };
/**
 * Face detail (see faceDetail): sharp faces scored 0.76 to 2.2 on the Nov 2026 test photos; faces
 * that moved in Night mode or were caught at a slow shutter 0.4 to 0.71.
 */
const FACE = { small: 0.75, big: 0.55, minScore: 0.7 };
/** Phone shutter speeds this slow or slower let a person's movement show. */
const PHONE_SLOW = 1 / 30;
/** Phone exposures this long are almost always Night mode. */
const NIGHT_MODE = 1 / 4;

const ORDER: IssueKind[] = ["dark", "bright", "shake", "focus", "grain"];

export function findIssues(stats: ImageStats, meta?: PhotoMeta): Issue[] {
  const issues = [dark(stats, meta), bright(stats, meta), faceBlur(stats, meta, blur(stats, meta)), grain(stats, meta)].filter(
    (i): i is Issue => i !== undefined,
  );
  // Grain is mostly a side effect of the light; say so when both show up.
  const grainy = issues.find((i) => i.kind === "grain");
  if (grainy && issues.some((i) => i.kind === "dark")) grainy.why += " Both come from too little light.";
  return issues.sort(
    (a, b) => Number(b.severity === "big") - Number(a.severity === "big") || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind),
  );
}

/**
 * True for photos meant to be mostly dark: the moon or a neon sign on a black sky, a sunset, a
 * flash portrait at night. Their bright parts reach full brightness, so the camera exposed for
 * those and the rest is dark because the scene is. Brightening would only blow out the subject.
 */
export function isDarkScene(s: ImageStats, meta?: PhotoMeta): boolean {
  const lit = (s.highlights ?? 0) / Math.max(1 - s.crushed, 0.01);
  return lit >= SCENE.vivid || (meta?.flashFired === true && s.crushed >= SCENE.crushed && lit >= SCENE.lit);
}

function dark(s: ImageStats, meta?: PhotoMeta): Issue | undefined {
  if (isDarkScene(s, meta)) return undefined;
  const grey = s.p99 < DARK.greyTop && s.meanLuma < DARK.greyMean;
  const big = s.meanLuma < DARK.bigMean || s.p99 < DARK.bigTop;
  const small = (s.meanLuma < DARK.smallMean && s.p95 < DARK.smallP95) || grey;
  if (!big && !small) return undefined;

  const why = [big ? "Most of the photo is lost in shadow." : "The photo came out darker than the scene."];
  if (grey) why.push("Even the brightest parts are grey, not white.");
  if (meta?.exposureComp !== undefined && meta.exposureComp <= -0.7) {
    why.push(`Exposure was turned down to ${formatExposureComp(meta.exposureComp)}.`);
  } else if (meta?.iso !== undefined && meta.iso <= 200) {
    why.push(`ISO was only ${Math.round(meta.iso)}, so there was room to go brighter.`);
  }
  return {
    kind: "dark",
    severity: big ? "big" : "small",
    title: big ? "Too dark" : "A bit dark",
    why: why.join(" "),
    area: tilesWhere(s, (t) => t.luma < 50),
  };
}

function bright(s: ImageStats, meta?: PhotoMeta): Issue | undefined {
  const big = s.clipped > BRIGHT.bigClip || s.meanLuma > BRIGHT.bigMean;
  const small = s.clipped > BRIGHT.smallClip || s.meanLuma > BRIGHT.smallMean;
  if (!big && !small) return blownSpot(s, meta);

  const why: string[] = [];
  if (s.clipped > BRIGHT.smallClip) {
    why.push(`${Math.round(s.clipped * 100)}% of the photo is pure white, so the detail there is gone.`);
  }
  if (s.meanLuma > BRIGHT.smallMean) why.push("The whole photo looks washed out.");
  if (meta?.exposureComp !== undefined && meta.exposureComp >= 0.7) {
    why.push(`Exposure was turned up to ${formatExposureComp(meta.exposureComp)}.`);
  }
  return {
    kind: "bright",
    severity: big ? "big" : "small",
    title: big ? "Too bright" : "A bit bright",
    why: why.join(" "),
    area: tilesWhere(s, (t) => t.clipped > 0.3),
  };
}

function blownSpot(s: ImageStats, meta?: PhotoMeta): Issue | undefined {
  // A white moon or lamp on a dark photo is too small for the check above, but it is the subject.
  // The dark surroundings fool the camera into a long exposure that burns it out.
  if (s.crushed >= SCENE.crushed && isDarkScene(s, meta) && s.clipped >= SCENE.blown && s.clipped >= 0.5 * (s.highlights ?? 0)) {
    return {
      kind: "bright",
      severity: s.clipped >= SCENE.blownBig ? "big" : "small",
      title: "Bright spot blown out",
      why: "The brightest part is pure white, so its detail is gone. The dark around it fooled the camera into going too bright.",
      area: tilesWhere(s, (t) => t.clipped > 0.01),
      darkScene: true,
    };
  }
  return undefined;
}

function blur(s: ImageStats, meta?: PhotoMeta): Issue | undefined {
  if (s.sharpness === null) return undefined;
  // Phones pick their own shutter speed, so a slow one alone doesn't mean shake there.
  const phone = meta?.device?.kind === "phone";
  const slow = phone ? undefined : slowShutter(meta);
  const nightLong = phone && meta?.exposureTime !== undefined && meta.exposureTime >= NIGHT_MODE;
  const smeared = s.smear >= (slow || nightLong ? SMEAR.slow : SMEAR.shake);
  // Night mode lines up and blends its frames, so movement during them softens the photo evenly
  // instead of smearing it one way, and the phone's sharpening keeps a few light edges crisp. Sharp
  // Night mode photos still score 1.3 or more; shaken ones about 1.0 (iPhone 18 Pro, 2026-11 test).
  const nightSoft = nightLong && s.sharpness < SHARP.night;
  // Lights that all streak the same way: the camera moved, however crisp the edges look. Phones
  // only for now: on a tripod, car light trails along a road would look the same.
  const streaked = phone && (s.lights ?? 0) >= STREAK.lights && (s.lightStreak ?? 0) >= STREAK.shake;
  // Shake can leave edges that run along it crisp, so a strong one-way smear counts on its own.
  const softLimit = smallLimit(s);
  const blurry =
    s.sharpness < softLimit ||
    (smeared && s.sharpness < SHARP.smeared) ||
    s.smear >= SMEAR.alone ||
    nightSoft ||
    streaked;
  if (!blurry) return undefined;

  const big =
    s.sharpness < SHARP.big ||
    (s.smear >= SMEAR.big && s.sharpness < SHARP.smearedBig) ||
    (streaked && (s.lightStreak ?? 0) >= STREAK.big);
  // In Night mode, movement during the long capture is a likelier cause than a focus miss.
  const shake = smeared || slow === true || nightLong || streaked;
  const shutter = formatShutter(meta?.exposureTime);
  const why: string[] = [];

  if (shake) {
    why.push(big ? "The whole photo is smeared." : "Details are slightly smeared.");
    if (smeared) why.push("The smear runs one way, which means the camera or the subject moved.");
    if (streaked && !smeared) why.push("The lights turned into streaks that all run the same way, which means the camera moved.");
    if (slow && shutter) {
      why.push(`${shutter} is slow to hold steady${focalText(meta)}. Aim for ${formatShutter(handHeldLimit(meta))} or faster.`);
    }
    // Not the saved shutter speed: that is one frame's, and Night mode stacks many of them
    // (IMG_2703 saved 1/4s for a 3.5s capture).
    if (nightLong) why.push("Night mode keeps taking the photo for a second or more, so the phone and the subject had to stay still that long.");
  } else {
    why.push(big ? "Nothing in the photo is sharp." : "Even the sharpest part is a little soft.");
    if (slow === false && shutter) why.push(`At ${shutter} it isn't shake, so focus missed.`);
    // A phone's small sensor keeps plenty sharp even at f/1.8, and its aperture can't be changed.
    if (!phone && meta?.fNumber !== undefined && meta.fNumber <= 2.8) {
      why.push(`At ${formatAperture(meta.fNumber)} only a thin slice of the scene can be sharp.`);
    }
  }
  const limit = nightSoft ? SHARP.night : smeared ? SHARP.smeared : softLimit;
  return {
    kind: shake ? "shake" : "focus",
    severity: big ? "big" : "small",
    title: shake ? (big ? "Blurry" : "A bit blurry") : big ? "Out of focus" : "A bit soft",
    why: why.join(" "),
    area: tilesWhere(s, (t) => t.sharpness !== null && t.sharpness < limit),
  };
}

/**
 * The people in a photo have to be sharp even when the rest is. Judges the main faces (the biggest,
 * and any at least half its width) and goes by the sharpest of them: one blurred face in the
 * background of a sharp portrait is fine. `photoBlur` is the photo-wide blur check's verdict.
 */
function faceBlur(s: ImageStats, meta: PhotoMeta | undefined, photoBlur: Issue | undefined): Issue | undefined {
  const faces = (s.faces ?? []).filter((f) => f.score >= FACE.minScore && f.detail !== null);
  if (!faces.length) return photoBlur;
  const widest = Math.max(...faces.map((f) => f.box[2]));
  const main = faces.filter((f) => f.box[2] >= widest / 2);
  const detail = Math.max(...main.map((f) => f.detail ?? 0));
  if (detail >= FACE.small) return photoBlur;
  const big = detail < FACE.big;
  const area = [...new Set(main.flatMap((f) => tilesUnder(s, f.box)))];

  // The whole photo is already blurry: the faces confirm it, and say how badly.
  if (photoBlur) {
    const upgrade = big && photoBlur.severity === "small";
    return {
      ...photoBlur,
      severity: big ? "big" : photoBlur.severity,
      title: upgrade ? (photoBlur.kind === "shake" ? "Blurry" : "Out of focus") : photoBlur.title,
      why: `${photoBlur.why} Faces are blurred too.`,
      area: [...new Set([...photoBlur.area, ...area])],
    };
  }

  const phone = meta?.device?.kind === "phone";
  const t = meta?.exposureTime;
  const moved = phone ? t !== undefined && t >= PHONE_SLOW : slowShutter(meta) === true;
  const shutter = formatShutter(t);
  const nightLong = phone && t !== undefined && t >= NIGHT_MODE;
  const why = [big ? "The face is blurred." : "The face is a little soft."];
  if (moved) {
    if (nightLong) why.push("Night mode keeps taking the photo for a second or more, and the person moved.");
    else if (shutter) why.push(`At ${shutter} the person or the camera moved.`);
  } else if ((s.sharpness ?? 0) >= SHARP.smeared) {
    why.push("Other parts of the photo are sharp, so focus landed on something else.");
  }
  return {
    kind: moved ? "shake" : "focus",
    severity: big ? "big" : "small",
    title: moved ? (big ? "Face blurred" : "Face a bit blurred") : big ? "Face out of focus" : "Face a bit soft",
    why: why.join(" "),
    area,
  };
}

function grain(s: ImageStats, meta?: PhotoMeta): Issue | undefined {
  if (s.noise < GRAIN.small) return undefined;
  // Low ISO photos aren't grainy: busy texture (grass, fur, crowds) is what fooled the estimate.
  if (meta?.iso !== undefined ? meta.iso < GRAIN.minIso : !s.noiseSure) return undefined;

  const why = ["The photo has visible grain, most of all in the dark areas."];
  if (meta?.iso !== undefined) why.push(`${formatIso(meta.iso)} is high, and higher ISO means more grain.`);
  return {
    kind: "grain",
    severity: s.noise >= GRAIN.big ? "big" : "small",
    title: s.noise >= GRAIN.big ? "Grainy" : "A bit grainy",
    why: why.join(" "),
    area: tilesWhere(s, (t) => t.luma > 16 && t.luma < 110),
  };
}

/**
 * Advice for a photo with no problem found: not counted as a problem, so the photo still "Looks
 * good", but shown with its fix. Today only the lower-ISO tip (see isoTip).
 */
export function findTip(stats: ImageStats, meta?: PhotoMeta): Issue | undefined {
  return findIssues(stats, meta).length ? undefined : isoTip(stats, meta);
}

/**
 * Grain the preview can't show. Older sensors (see Model.grainIso) show grain at ISO 400 when you
 * zoom in, but the app measures a shrunk photo, often the 683 to 1536px preview inside a raw file,
 * where it averages away. So go by the settings: grain-prone ISO in good light, where the shutter
 * could have run at least a stop slower and still be hand-held at the lower ISO.
 */
function isoTip(s: ImageStats, meta?: PhotoMeta): Issue | undefined {
  const from = grainIso(meta?.device);
  const iso = meta?.iso;
  const t = meta?.exposureTime;
  if (from === undefined || iso === undefined || t === undefined || iso < from) return undefined;
  // Flash sets its own light, and in S the camera would open the lens instead of slowing down.
  if (meta?.flashFired === true || meta?.mode === "shutter") return undefined;
  // A stop of room: on the 836 Rebel XT photos of the Dec 2026 check (all ISO 400), 353 had it.
  if (t * 2 > handHeldLimit(meta) * 1.01) return undefined;
  return {
    kind: "grain",
    severity: "small",
    title: "Lower ISO next time",
    why: `${formatIso(iso)} shows grain on this camera when you zoom in. There was enough light for a lower ISO.`,
    area: tilesWhere(s, (t) => t.luma > 16 && t.luma < 110),
  };
}

/**
 * The usual hand-held rule: 1 / (35mm-equivalent focal length) seconds. Stabilisation buys about
 * two stops in practice (makers claim more, but that needs good technique).
 */
export function handHeldLimit(meta?: PhotoMeta): number {
  const focal = equivalentFocal(meta);
  return (isStabilized(meta?.device) ? 4 : 1) / Math.max(focal ?? 30, 15);
}

/** The shutter speed a shake fix aims for: hand-holdable, and quick enough for people walking. */
export function steadyShutter(meta?: PhotoMeta): number {
  return Math.min(handHeldLimit(meta), 1 / 125);
}

/** Sharpness below this is "a bit soft". Higher for photos measured from a small preview. */
function smallLimit(s: ImageStats): number {
  const edge = Math.max(s.width, s.height);
  const t = Math.min(1, Math.max(0, (PREVIEW.full - edge) / (PREVIEW.full - PREVIEW.small)));
  return SHARP.small + t * (SHARP.smallPreview - SHARP.small);
}

/** undefined when the shutter speed is unknown. */
function slowShutter(meta?: PhotoMeta): boolean | undefined {
  if (meta?.exposureTime === undefined) return undefined;
  return meta.exposureTime > handHeldLimit(meta) * 1.01;
}

function focalText(meta?: PhotoMeta): string {
  const focal = meta?.focalLength35 ?? (meta?.device?.kind === "camera" ? meta.focalLength : undefined);
  return focal ? ` at ${Math.round(focal)}mm` : "";
}

/** Tiles a box (shares of width and height, see FaceStats) covers. */
function tilesUnder(s: ImageStats, box: [number, number, number, number]): number[] {
  const size = Math.ceil(Math.max(s.width, s.height) / GRID);
  const c0 = Math.floor((box[0] * s.width) / size);
  const r0 = Math.floor((box[1] * s.height) / size);
  const c1 = Math.min(s.cols - 1, Math.floor(((box[0] + box[2]) * s.width) / size));
  const r1 = Math.min(s.rows - 1, Math.floor(((box[1] + box[3]) * s.height) / size));
  const out: number[] = [];
  for (let r = Math.max(0, r0); r <= r1; r++) for (let c = Math.max(0, c0); c <= c1; c++) out.push(r * s.cols + c);
  return out;
}

function tilesWhere(s: ImageStats, test: (t: ImageStats["tiles"][number]) => boolean): number[] {
  const out: number[] = [];
  s.tiles.forEach((t, i) => test(t) && out.push(i));
  return out;
}
