"use client";

import { useRef, useState } from "react";

/**
 * The board report inside a page. The report zooms with the mouse wheel, so until the reader
 * clicks into it a cover keeps the wheel scrolling the page, and it returns when the pointer leaves.
 */
export function BoardReportFrame({ url }: Readonly<{ url: string }>) {
  const [active, setActive] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: leaving the frame only restores page scrolling.
    <div
      className="relative hidden md:block"
      onMouseLeave={() => {
        setActive(false);
      }}
    >
      <iframe
        ref={frame}
        className="block h-[70vh] min-h-[30rem] w-full rounded-md border border-border bg-card"
        src={url}
        title="Board report"
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
        loading="lazy"
      />
      {active ? null : (
        <button
          type="button"
          className="absolute inset-0 flex cursor-pointer items-end justify-center rounded-md pb-24 focus-visible:outline-2 focus-visible:outline-ring"
          onClick={() => {
            setActive(true);
            frame.current?.focus();
          }}
        >
          <span className="rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-md">
            Click to explore the board
          </span>
        </button>
      )}
    </div>
  );
}
