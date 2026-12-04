import Link from "next/link";
import { IssueBadge, usePhotoIssues, verdictOf } from "./Issues";
import type { Photo } from "./PhotosProvider";
import { PhotoThumb } from "./PhotoThumb";

const CAPTION = {
  small: "px-1.5 pt-5 pb-1.5 text-[11px]",
  phone: "px-1.5 pt-5 pb-1.5 text-[11px] md:px-3 md:pt-8 md:pb-2.5 md:text-[14px]",
  normal: "px-2.5 pt-8 pb-2.5 text-[13px] md:px-3.5 md:pb-3 md:text-[15px]",
};

/** A photo with its verdict written along the bottom, linking to its review. */
/** `small` shrinks the caption for tiny tiles; "phone" shrinks it on phones only. */
export function PhotoTile({ photo, className = "", small = false }: { photo: Photo; className?: string; small?: boolean | "phone" }) {
  const issues = usePhotoIssues(photo);
  const worst = issues?.[0];
  return (
    <Link href={`/photo/${photo.id}`} aria-label={photo.fileName} className={`relative block overflow-hidden ${className}`}>
      <PhotoThumb photo={photo} className="size-full" />
      {issues && (
        <span
          className={`absolute inset-x-0 bottom-0 flex items-center gap-1.5 ${worst ? "bg-linear-to-t from-black/70 to-transparent" : ""} font-bold text-white ${
            CAPTION[small === "phone" ? "phone" : small ? "small" : "normal"]
          }`}
        >
          <IssueBadge kind={worst?.kind ?? "good"} tone={worst?.severity ?? "good"} size={small === true ? 16 : 20} />
          {/* A tick is enough for good photos; problems are named. */}
          {worst ? <span className="truncate">{verdictOf(issues)}</span> : <span className="sr-only">Looks good</span>}
        </span>
      )}
    </Link>
  );
}
