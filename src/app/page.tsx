"use client";

import Link from "next/link";
import { AddPhotosButton } from "@/components/AddPhotosButton";
import { BottomNav } from "@/components/BottomNav";
import { DeviceIcon } from "@/components/DeviceLabel";
import { AddPhotoIcon } from "@/components/icons";
import { IssueBadge } from "@/components/Issues";
import { Logo } from "@/components/Logo";
import { PhotoTile } from "@/components/PhotoTile";
import { usePhotos, type Photo } from "@/components/PhotosProvider";
import { findIssues, type Issue } from "@/lib/analysis/checks";
import { KNOWN_DEVICES } from "@/lib/devices";

export default function Home() {
  const { photos } = usePhotos();
  const recent = photos.slice(0, 8);

  return (
    <>
      <main className="flex grow flex-col gap-6 pb-6 md:grid md:grid-cols-2 md:content-start md:gap-x-8 md:gap-y-8 md:pt-8 md:pb-12">
        <section
          className={`sunset relative flex flex-col overflow-hidden px-6 pt-14 pb-7 md:col-span-2 md:justify-end md:rounded-[32px] md:p-12 lg:px-16 ${
            recent.length > 0 ? "md:min-h-[42dvh]" : "md:min-h-[calc(100dvh-12rem)]"
          }`}
        >
          <SettingSun />
          <Logo size={40} className="relative" />
          <h1 className="relative mt-5 text-[32px] leading-[1.05] font-extrabold tracking-tight md:text-6xl xl:text-7xl">What should I change?</h1>
          <p className="relative mt-2 text-[15px] text-ink/80 md:text-xl">Add a photo and see what to fix on your camera.</p>
          <AddPhotosButton className="relative mt-6 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-card text-lg font-bold text-accent-ink shadow-[0_8px_20px_rgba(120,40,0,0.25)] hover:bg-bg md:min-h-16 md:max-w-md md:text-xl">
            <AddPhotoIcon size={24} />
            Add a photo
          </AddPhotosButton>
          <span className="relative mt-3 hidden text-sm text-ink/75 md:block">or drop photos anywhere on the page</span>
        </section>

        {recent.length > 0 && (
          <section className="flex flex-col gap-2.5 md:col-span-2 md:gap-4">
            <Heading href="/library">Recent</Heading>
            <ul className="no-scrollbar flex snap-x gap-2.5 overflow-x-auto px-6 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0 xl:grid-cols-8">
              {recent.map((p) => (
                <li key={p.id} className="shrink-0 snap-start scroll-ml-6">
                  <PhotoTile photo={p} className="aspect-[3/4] w-32 rounded-2xl md:aspect-[4/5] md:w-full md:rounded-[20px]" />
                </li>
              ))}
            </ul>
          </section>
        )}

        <CommonFix photos={photos} />

        <section className="flex flex-col gap-2.5">
          <Heading>My cameras</Heading>
          <ul className="flex flex-wrap gap-2 px-6 md:px-0">
            {KNOWN_DEVICES.map((d) => (
              <li key={d.id} className="flex min-h-10 items-center gap-2 rounded-full border border-card-line bg-card px-3.5 text-[15px] md:min-h-14 md:px-5 md:text-lg">
                <DeviceIcon device={{ ...d, supported: true }} size={18} />
                {d.name}
              </li>
            ))}
          </ul>
        </section>
      </main>
      <BottomNav current="/" />
    </>
  );
}

/** A big low sun sinking behind the horizon, drawn faintly behind the Home band's top right. */
function SettingSun() {
  return (
    <svg aria-hidden="true" viewBox="0 0 200 120" className="pointer-events-none absolute -top-2 -right-10 w-56 opacity-60 md:top-8 md:right-[6%] md:w-[38%] md:max-w-[560px]">
      <g stroke="#fff6e8" strokeWidth="3" strokeLinecap="round" opacity="0.7">
        {[-60, -35, -12, 12, 35, 60].map((a) => {
          const r = (a * Math.PI) / 180;
          return <line key={a} x1={100 + Math.sin(r) * 62} y1={100 - Math.cos(r) * 62} x2={100 + Math.sin(r) * 84} y2={100 - Math.cos(r) * 84} />;
        })}
      </g>
      <path d="M48 100a52 52 0 0 1 104 0z" fill="#fff6e8" opacity="0.85" />
      <path d="M20 100h160M44 110h112M70 118h60" stroke="#fff6e8" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
    </svg>
  );
}

function Heading({ children, href }: { children: React.ReactNode; href?: string }) {
  return (
    <div className="flex items-baseline justify-between px-6 md:px-0">
      <h2 className="text-sm font-bold text-muted md:text-lg md:text-ink">{children}</h2>
      {href && (
        <Link href={href} className="text-sm font-medium text-accent-ink md:text-base">
          See all
        </Link>
      )}
    </div>
  );
}

const STRIP = 10;

/** The problem that comes up most in recent photos, with a dot per photo showing where it came up. */
function CommonFix({ photos }: { photos: Photo[] }) {
  const checked = photos.filter((p) => p.stats).slice(0, STRIP);
  const found = checked.map((p) => (p.stats ? findIssues(p.stats, p.meta) : []));
  const counts = new Map<Issue["kind"], { n: number; issue: Issue }>();
  for (const issues of found) {
    for (const issue of issues) {
      const c = counts.get(issue.kind);
      counts.set(issue.kind, { n: (c?.n ?? 0) + 1, issue: c?.issue ?? issue });
    }
  }
  const top = [...counts.values()].sort((a, b) => b.n - a.n)[0];
  if (!top || checked.length < 2) return null;

  return (
    <section className="flex flex-col gap-2.5">
      <Heading>Your most common fix</Heading>
      <div className="mx-6 flex items-center gap-3 rounded-[20px] bg-surface p-3.5 md:mx-0 md:gap-4 md:p-5">
        <IssueBadge kind={top.issue.kind} tone="big" size={40} />
        <div className="flex min-w-0 grow flex-col">
          <span className="font-bold md:text-xl">{top.issue.title}</span>
          <span className="text-sm text-muted md:text-base">
            {top.n} of your last {checked.length} photos
          </span>
        </div>
        <ul aria-hidden="true" className="hidden shrink-0 gap-1 min-[400px]:flex">
          {found.map((issues, i) => (
            <li key={i} className={`size-2 rounded-full md:size-3 ${issues.some((x) => x.kind === top.issue.kind) ? "bg-warn" : "bg-line"}`} />
          ))}
        </ul>
      </div>
    </section>
  );
}

