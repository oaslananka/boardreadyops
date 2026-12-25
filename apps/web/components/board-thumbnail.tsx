"use client";

import { CircuitBoard } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** A small picture of the board of a recorded run; a plain symbol when that run has none. */
export function BoardThumbnail({ runId, label }: Readonly<{ runId?: string | undefined; label: string }>) {
  const [missing, setMissing] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  // A picture that already failed before React attached onError would otherwise stay a broken image.
  useEffect(() => {
    if (image.current?.complete && image.current.naturalWidth === 0) setMissing(true);
  }, []);
  return (
    <div className="flex aspect-[5/2] items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
      {runId && !missing ? (
        // biome-ignore lint/performance/noImgElement: an authorized, per-run picture that the image optimizer cannot fetch.
        <img
          ref={image}
          className="h-full w-full object-contain p-2"
          src={`/api/v1/runs/${encodeURIComponent(runId)}/board-picture`}
          alt={`Board of ${label}`}
          loading="lazy"
          onError={() => {
            setMissing(true);
          }}
        />
      ) : (
        <CircuitBoard className="size-10 text-muted-foreground" aria-hidden="true" />
      )}
    </div>
  );
}
