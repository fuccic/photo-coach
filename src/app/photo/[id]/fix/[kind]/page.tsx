"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { DeviceLabel } from "@/components/DeviceLabel";
import { ChangeLines, DeviceDiagram, useFix } from "@/components/Fix";
import { BackIcon, NextIcon } from "@/components/icons";
import { IssueBadge, usePhotoIssues, usePhotoTip } from "@/components/Issues";
import { usePhotos } from "@/components/PhotosProvider";
import { PhotoThumb } from "@/components/PhotoThumb";
import { TopBar } from "@/components/TopBar";
import { stepsFor } from "@/lib/fixes/steps";

export default function ShowMeHow() {
  const { id, kind } = useParams<{ id: string; kind: string }>();
  return <FixSteps key={`${id}/${kind}`} id={id} kind={kind} />;
}

function FixSteps({ id, kind }: { id: string; kind: string }) {
  const { photos, ready } = usePhotos();
  const photo = photos.find((p) => p.id === id);
  const issues = usePhotoIssues(photo);
  const tip = usePhotoTip(photo);
  const issue = issues?.find((i) => i.kind === kind) ?? (tip?.kind === kind ? tip : undefined);
  const solved = useFix(photo, issue, issues);
  // One step at a time; steps.length means every step is done.
  const [at, setAt] = useState(0);
  const back = `/photo/${id}`;

  if (!photo || !solved) {
    // Saved photos are still loading, or this photo is still being checked.
    if (!ready || (photo && photo.stats === undefined)) return <main className="grow" />;
    return (
      <>
        <TopBar back={photo ? back : "/"} />
        <main className="flex grow flex-col items-center justify-center gap-4 px-6 pb-24 text-center">
          <p className="text-lg font-medium">{photo ? "Nothing to fix here" : "This photo is gone"}</p>
          <Link href={photo ? back : "/"} className="flex min-h-12 items-center rounded-2xl bg-accent px-6 font-bold text-on-accent">
            {photo ? "Back to the photo" : "Add a photo"}
          </Link>
        </main>
      </>
    );
  }

  const { fix, guide } = solved;
  const device = photo.meta?.device;
  const steps = stepsFor(fix, guide, photo.meta?.mode);
  const allDone = at >= steps.length;
  const step = allDone ? undefined : steps[at];
  const assumed = steps.some((s) => s.assumed);
  const last = at === steps.length - 1;

  return (
    <main className="flex grow flex-col pb-8 md:pt-6 md:pb-12">
      <header className="sunset-soft relative flex flex-col gap-2 overflow-hidden px-3 pt-10 pb-5 md:min-h-56 md:rounded-[32px] md:px-8 md:pt-6 md:pb-8 md:pr-[min(40%,420px)]">
        <Link
          href={back}
          aria-label="Back to the photo"
          className="absolute top-6 right-6 bottom-6 hidden w-[min(34%,360px)] overflow-hidden rounded-[22px] shadow-[0_8px_24px_rgba(120,40,0,0.25)] md:block"
        >
          <PhotoThumb photo={photo} className="size-full" />
        </Link>
        <div className="flex items-center gap-1">
          <Link href={back} aria-label="Back" className="flex size-11 items-center justify-center">
            <BackIcon />
          </Link>
          <DeviceLabel device={device} className="text-[15px] font-medium" />
        </div>
        <div className="px-3">
          <ChangeLines fix={fix} size="xl" onSun />
        </div>
      </header>

      <div className="flex grow flex-col gap-5 px-4 pt-4 md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(360px,1fr)] md:items-stretch md:gap-10 md:px-0 md:pt-8">
        {guide.diagram && (
          <div className="flex items-center justify-center rounded-[20px] border border-card-line bg-card px-3 pt-4 pb-3 md:rounded-[28px] md:p-10">
            <DeviceDiagram
              diagram={guide.diagram}
              active={step?.control}
              label={`${device?.name ?? "Device"} with the control for the current step highlighted`}
            />
          </div>
        )}

        <div className="flex grow flex-col gap-4 md:justify-center md:gap-6">
          {steps.length > 1 && (
            <ol aria-label="Steps" className="flex gap-1.5">
              {steps.map((s, i) => (
                <li key={i} className="flex-1">
                  <button
                    type="button"
                    onClick={() => setAt(i)}
                    aria-label={`Step ${i + 1}: ${s.text}`}
                    aria-current={i === at ? "step" : undefined}
                    className="flex h-6 w-full items-center"
                  >
                    <span className={`h-1.5 w-full rounded-full ${i <= at ? "bg-accent" : "bg-line"}`} />
                  </button>
                </li>
              ))}
            </ol>
          )}

          {step ? (
            <div aria-live="polite" className="flex flex-col gap-1.5 px-1">
              <p className="text-[26px] leading-tight font-extrabold tracking-tight md:text-4xl xl:text-5xl">
                {step.text}
                {step.assumed && (
                  <span aria-label="not yet checked on this model" className="text-muted">
                    *
                  </span>
                )}
              </p>
              <p className="text-sm text-muted md:text-lg">
                Step {at + 1} of {steps.length}
                {!last && ` · Next: ${steps[at + 1].text}`}
              </p>
            </div>
          ) : (
            <div aria-live="polite" className="flex items-center gap-3 px-1">
              <IssueBadge kind="good" tone="good" size={44} />
              <p className="text-[26px] leading-tight font-extrabold tracking-tight">All set. Take it again.</p>
            </div>
          )}

          {fix.tradeOff && <p className="rounded-2xl bg-info/30 px-4 py-3 text-[15px]">{fix.tradeOff}</p>}

          <div className="mt-auto flex gap-2 pt-2 md:mt-2">
            {at > 0 && (
              <button
                type="button"
                onClick={() => setAt(at - 1)}
                className="flex min-h-14 items-center justify-center gap-1 rounded-2xl border border-card-line bg-card px-4 text-lg font-medium"
              >
                <BackIcon size={20} />
                Back
              </button>
            )}
            {allDone ? (
              <Link href="/" className="flex min-h-14 grow items-center justify-center rounded-2xl bg-accent text-lg font-bold text-on-accent hover:bg-accent-ink">
                Take a new photo
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setAt(at + 1)}
                className="flex min-h-14 grow items-center justify-center gap-1 rounded-2xl bg-accent text-lg font-bold text-on-accent hover:bg-accent-ink"
              >
                {last ? "Done" : "Next step"}
                {!last && <NextIcon size={20} />}
              </button>
            )}
          </div>

          <p className="px-1 text-xs text-muted">
            {assumed ? `* ${guide.assumedNote ?? `From older models, not yet checked on the ${device?.name}.`} ` : ""}
            {guide.source}
          </p>
        </div>
      </div>
    </main>
  );
}
