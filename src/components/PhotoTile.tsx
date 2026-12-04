import Link from "next/link";
import { IssueBadge, usePhotoIssues, verdictOf } from "./Issues";
import type { Photo } from "./PhotosProvider";
import { PhotoThumb } from "./PhotoThumb";

/** A photo with its verdict written along the bottom, linking to its review. */
export function PhotoTile({ photo, className = "", small = false }: { photo: Photo; className?: string; small?: boolean }) {
  const issues = usePhotoIssues(photo);
  const worst = issues?.[0];
  return (
    <Link href={`/photo/${photo.id}`} aria-label={photo.fileName} className={`relative block overflow-hidden ${className}`}>
      <PhotoThumb photo={photo} className="size-full" />
      {issues && (
        <span
          className={`absolute inset-x-0 bottom-0 flex items-center gap-1.5 ${worst ? "bg-linear-to-t from-black/70 to-transparent" : ""} font-bold text-white ${
            small ? "px-1.5 pt-5 pb-1.5 text-[11px]" : "px-2.5 pt-8 pb-2.5 text-[13px]"
          }`}
        >
          <IssueBadge kind={worst?.kind ?? "good"} tone={worst?.severity ?? "good"} size={small ? 16 : 20} />
          {/* A tick is enough for good photos; problems are named. */}
          {worst ? <span className="truncate">{verdictOf(issues)}</span> : <span className="sr-only">Looks good</span>}
        </span>
      )}
    </Link>
  );
}
