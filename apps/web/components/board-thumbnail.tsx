"use client";

import { CircuitBoard } from "lucide-react";
import { useState } from "react";

/** A small picture of the board of a recorded run; a plain symbol when that run has none. */
export function BoardThumbnail({ runId, label }: Readonly<{ runId?: string | undefined; label: string }>) {
  const [missing, setMissing] = useState(false);
  return (
    <div className="flex aspect-[5/2] items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
      {runId && !missing ? (
        // biome-ignore lint/performance/noImgElement: an authorized, per-run picture that the image optimizer cannot fetch.
        <img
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
