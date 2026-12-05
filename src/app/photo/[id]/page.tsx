"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { DeviceIcon } from "@/components/DeviceLabel";
import { Feedback } from "@/components/Feedback";
import { ChangeLines, useFix } from "@/components/Fix";
import { AreaIcon, BackIcon, NextIcon, TrashIcon } from "@/components/icons";
import { AreaOverlay, IssueBadge, usePhotoIssues, usePhotoTip } from "@/components/Issues";
import { PhotoThumb } from "@/components/PhotoThumb";
import { PhotoTile } from "@/components/PhotoTile";
import { usePhotos, type Photo } from "@/components/PhotosProvider";
import { SettingChips } from "@/components/SettingChips";
import { TopBar } from "@/components/TopBar";
import type { PhotoMeta } from "@/lib/exif";
import { isRaw } from "@/lib/fileTypes";
import { formatExposureComp, formatFocal } from "@/lib/format";
import { guideFor } from "@/lib/instructions";

// What the photo screen calls each mode when the camera's own names aren't known.
const MODE_NAMES: Record<NonNullable<PhotoMeta["mode"]>, string> = {
  manual: "M",
  program: "P",
  aperture: "A",
  shutter: "S",
  other: "Scene",
};

/** The mode as the camera's dial names it: "Av" on a Canon, "A" on a Sony. */
function modeName(meta: PhotoMeta): string | undefined {
  if (!meta.mode) return undefined;
  const guide = guideFor(meta.device);
  if (guide.kind === "camera" && !guide.generic && meta.mode !== "other") return guide.modeNames[meta.mode];
  return MODE_NAMES[meta.mode];
}

export default function PhotoReview() {
  const { id } = useParams<{ id: string }>();
  // Remount per photo so the picked problem and toggles start fresh.
  return <Review key={id} id={id} />;
}

function Review({ id }: { id: string }) {
  const { photos, ready, lastBatch, removePhoto } = usePhotos();
  const router = useRouter();
  const inBatch = lastBatch.includes(id);
  const sequence = inBatch ? lastBatch : photos.map((p) => p.id);
  const index = sequence.indexOf(id);
  const photo = photos.find((p) => p.id === id);
  const issues = usePhotoIssues(photo);
  const tip = usePhotoTip(photo);
  const [picked, setPicked] = useState(0);
  const [showArea, setShowArea] = useState(false);

  if (!photo) {
    if (!ready) return <Loading />;
    return (
      <>
        <TopBar back="/" />
        <main className="flex grow flex-col items-center justify-center gap-4 px-6 pb-24 text-center">
          <p className="text-lg font-medium">This photo is gone</p>
          <p className="text-muted">It was deleted, or it was saved in a different browser.</p>
          <Link href="/" className="flex min-h-12 items-center rounded-2xl bg-accent px-6 font-bold text-on-accent">
            Add a photo
          </Link>
        </main>
      </>
    );
  }

  const meta = photo.meta;
  const selected = issues?.[picked];
  const prev = index > 0 ? sequence[index - 1] : undefined;
  const next = index >= 0 && index < sequence.length - 1 ? sequence[index + 1] : undefined;
  const back = inBatch ? "/upload" : "/library";

  const remove = () => {
    const neighbour = next ?? prev;
    removePhoto(id);
    router.replace(neighbour ? `/photo/${neighbour}` : back);
  };

  const details = meta
    ? [
        { label: "Focal length", value: formatFocal(meta.focalLength35 ?? meta.focalLength) },
        { label: "Mode", value: modeName(meta) },
        { label: "Exposure", value: formatExposureComp(meta.exposureComp) },
        { label: "Flash", value: meta.flashFired === undefined ? undefined : meta.flashFired ? "Flash on" : "Flash off" },
      ].filter((d) => d.value)
    : [];

  const facts = [meta?.device?.name ?? (meta ? "Unknown camera" : undefined), ...details.map((d) => d.value)].filter(Boolean);

  return (
    <main className="flex grow flex-col md:grid md:grid-cols-[minmax(0,1fr)_minmax(360px,440px)] md:items-start md:gap-8 md:pt-6 md:pb-8 xl:gap-10">
      <div className="md:@container">
      <div
        // On phones the photo box takes the photo's own shape (plus room for the bar and chips), up to 58% of the screen.
        // On wider screens it fills the column's width, unless that would run past the bottom of the screen.
        style={
          photo.stats
            ? ({
                "--fit-h": `calc(min(100vw, 480px) * ${(photo.stats.height / photo.stats.width).toFixed(3)} + 6.25rem)`,
                "--ratio": (photo.stats.height / photo.stats.width).toFixed(3),
              } as React.CSSProperties)
            : undefined
        }
        className="relative h-[min(58dvh,var(--fit-h,58dvh))] min-h-[300px] overflow-hidden bg-[#1a1916] md:h-[min(calc(100dvh-7rem),calc(100cqw*var(--ratio,0.75)))] md:min-h-[420px] md:rounded-[28px]">
        {/* The same photo, blurred, fills the space around it instead of black bars. */}
        {photo.previewUrl && <PhotoThumb photo={photo} className="absolute inset-0 size-full scale-110 opacity-60 blur-2xl" />}
        <div className="absolute inset-x-0 top-11 bottom-14 md:inset-0">
          <PhotoThumb photo={photo} fit="contain" className="size-full" />
          {showArea && selected && photo.stats && <AreaOverlay stats={photo.stats} area={selected.area} />}
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/50 via-transparent via-25% to-black/40" />

        <header className="absolute inset-x-0 top-0 flex items-center gap-1 px-2 pt-10 text-white md:pt-3">
          <Link href={back} aria-label="Back" className="flex size-11 items-center justify-center">
            <BackIcon />
          </Link>
          {sequence.length > 1 && (
            <span className="text-[15px] font-medium">
              {index + 1} of {sequence.length}
            </span>
          )}
          <div className="ml-auto flex items-center">
            {sequence.length > 1 && (
              <>
                <PagerLink id={prev} label="Previous photo">
                  <BackIcon />
                </PagerLink>
                <PagerLink id={next} label="Next photo">
                  <NextIcon />
                </PagerLink>
              </>
            )}
            <DeleteButton onDelete={remove} />
          </div>
        </header>

        <div className="absolute inset-x-3 bottom-8 flex items-end justify-between gap-2 md:bottom-3">
          {meta?.hasSettings ? <SettingChips meta={meta} tone="overlay" /> : <span />}
          {selected && selected.area.length > 0 && (
            <button
              type="button"
              onClick={() => setShowArea(!showArea)}
              aria-label="Show problem area"
              aria-pressed={showArea}
              className={`flex size-11 shrink-0 items-center justify-center rounded-full text-white backdrop-blur ${showArea ? "bg-accent" : "bg-black/55"}`}
            >
              <AreaIcon />
            </button>
          )}
        </div>
      </div>

      </div>

      <div className="relative -mt-5 flex grow flex-col gap-4 rounded-t-[24px] bg-bg px-4 pt-2.5 pb-8 md:sticky md:top-22 md:mt-0 md:grow-0 md:rounded-[28px] md:border md:border-card-line md:bg-card md:p-6">
        <span aria-hidden="true" className="mx-auto h-1 w-9 rounded-full bg-line md:hidden" />
        <Problems
          photo={photo}
          issues={issues}
          picked={picked}
          onPick={(i) => {
            setPicked(i);
            setShowArea(false);
          }}
        />
        {issues && <Feedback photo={photo} issues={issues} tip={tip} />}

        {photo.unsaved && (
          <p className="rounded-[18px] bg-warn/25 p-4 text-[15px]">Not saved: this browser is out of space. It will be gone when you close the tab.</p>
        )}

        {meta && !meta.hasSettings && (
          <p className="rounded-[18px] bg-warn/25 p-4 text-[15px]">
            No camera settings in this file. Messaging apps often remove them, so try the original photo.
          </p>
        )}

        {facts.length > 0 && (
          <div className="flex flex-col gap-1 border-t border-card-line px-1 pt-3 text-sm text-muted">
            <span className="flex items-center gap-1.5 text-[15px] font-medium text-ink">
              <DeviceIcon device={meta?.device} size={16} />
              {facts.join(" · ")}
            </span>
            {meta?.lens && <span className="truncate">{meta.lens}</span>}
          </div>
        )}

        {sequence.length > 1 && (
          <nav aria-label={inBatch ? "Photos you just added" : "Your photos"} className="hidden flex-col gap-2 border-t border-card-line pt-4 md:flex">
            <span className="text-sm font-bold text-muted">{inBatch ? "Just added" : "Library"}</span>
            <ul className="grid grid-cols-4 gap-2">
              {sequence.slice(0, 12).map((sid) => {
                const p = photos.find((x) => x.id === sid);
                if (!p) return null;
                return (
                  <li key={sid}>
                    <PhotoTile
                      photo={p}
                      small
                      className={`aspect-square w-full rounded-xl ${sid === id ? "ring-3 ring-accent ring-offset-2 ring-offset-card" : "opacity-85 hover:opacity-100"}`}
                    />
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>
    </main>
  );
}

function Loading() {
  return (
    <main className="flex grow items-center justify-center" role="status" aria-label="Loading">
      <span className="size-8 animate-spin rounded-full border-3 border-line border-t-accent" aria-hidden="true" />
    </main>
  );
}

/** Two taps: the first asks, the second deletes. */
function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <button
        type="button"
        onClick={onDelete}
        onBlur={() => setAsking(false)}
        autoFocus
        className="ml-1 flex min-h-11 items-center gap-1.5 rounded-full bg-warn px-3.5 text-[15px] font-bold text-[#121826]"
      >
        <TrashIcon size={18} />
        Delete
      </button>
    );
  }
  return (
    <button type="button" onClick={() => setAsking(true)} aria-label="Delete photo" className="flex size-11 items-center justify-center">
      <TrashIcon />
    </button>
  );
}

function PagerLink({ id, label, children }: { id?: string; label: string; children: React.ReactNode }) {
  if (!id) {
    return (
      <span aria-hidden="true" className="flex size-11 items-center justify-center opacity-35">
        {children}
      </span>
    );
  }
  return (
    <Link href={`/photo/${id}`} aria-label={label} className="flex size-11 items-center justify-center">
      {children}
    </Link>
  );
}

function Problems({
  photo,
  issues,
  picked,
  onPick,
}: {
  photo: Photo;
  issues: ReturnType<typeof usePhotoIssues>;
  picked: number;
  onPick: (i: number) => void;
}) {
  const selected = issues ? (issues[picked] ?? issues[0]) : undefined;
  const solved = useFix(photo, selected, issues);
  const tip = usePhotoTip(photo);

  if (issues === undefined) {
    return (
      <div className="flex items-center gap-3 py-2" role="status">
        <span className="size-8 animate-spin rounded-full border-3 border-line border-t-accent" aria-hidden="true" />
        <span className="text-lg font-bold">Checking…</span>
      </div>
    );
  }
  if (issues === null) {
    return (
      <p className="rounded-[18px] bg-surface p-4 text-[15px] text-muted">
        {photo.previewUrl !== null
          ? "This photo couldn't be checked."
          : isRaw(photo.format)
            ? "This RAW file has no preview the app can read, so it can't be checked. Save it as a JPEG (in Lightroom or your camera's software) and add that."
            : "This browser can't open this file, so it can't be checked."}
      </p>
    );
  }
  if (!selected) {
    const good = (
      <div className="flex items-center gap-3 py-1">
        <IssueBadge kind="good" tone="good" size={44} />
        <div className="flex flex-col">
          <span className="text-2xl font-extrabold tracking-tight">Looks good</span>
          <span className="text-[15px] text-muted">{tip ? "One tip for next time." : "Nothing to change on this one."}</span>
        </div>
      </div>
    );
    if (!tip) return good;
    return (
      <section aria-label="Tip" className="flex flex-col gap-3">
        {good}
        <div className="flex flex-col gap-1.5 rounded-2xl bg-surface p-3.5">
          <span className="flex items-center gap-2 text-[15px] font-bold">
            <IssueBadge kind={tip.kind} tone="small" size={26} />
            {tip.title}
          </span>
          <p className="text-[15px] leading-snug text-muted">{tip.why}</p>
        </div>
        <Link
          href={`/photo/${photo.id}/fix/${tip.kind}`}
          className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-card-line bg-card text-lg font-bold hover:bg-surface"
        >
          Show me how
          <NextIcon size={20} />
        </Link>
      </section>
    );
  }

  return (
    <section aria-label="Problems" className="flex flex-col gap-3">
      <div className="flex gap-2">
        {issues.map((issue, i) => {
          const on = issue === selected;
          return (
            <button
              key={issue.kind}
              type="button"
              onClick={() => onPick(i)}
              aria-pressed={on}
              className={`flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-2xl px-2.5 text-left text-[15px] leading-tight font-bold ${
                on ? "bg-ink text-bg" : "bg-surface text-ink"
              }`}
            >
              <IssueBadge kind={issue.kind} tone={issue.severity} size={26} />
              <span className="min-w-0">{issue.title}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-1.5 px-1 pt-1">
        {solved && <ChangeLines fix={solved.fix} size="lg" />}
        <p className="text-[15px] leading-snug text-muted">
          <span className="font-medium text-ink">{selected.severity === "big" ? "Big problem. " : "Small problem. "}</span>
          {selected.why}
        </p>
      </div>
      <Link
        href={`/photo/${photo.id}/fix/${selected.kind}`}
        className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-accent text-lg font-bold text-on-accent hover:bg-accent-ink"
      >
        Show me how
        <NextIcon size={20} />
      </Link>
    </section>
  );
}
