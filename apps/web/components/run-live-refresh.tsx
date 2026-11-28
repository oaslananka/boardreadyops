"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import {
  type RunLiveRefreshEnvironment,
  type RunLiveRefreshEvent,
  startRunLiveRefresh,
} from "../lib/run-live-refresh.js";

const refreshIntervalMilliseconds = 5_000;

type BrowserEventTarget = {
  addEventListener(event: string, callback: () => void): void;
  removeEventListener(event: string, callback: () => void): void;
};

type BrowserWindow = BrowserEventTarget & {
  setInterval(callback: () => void, intervalMilliseconds: number): number;
  clearInterval(handle: number): void;
};

type BrowserDocument = BrowserEventTarget & { visibilityState: string };
type BrowserNavigator = { onLine: boolean };

type BrowserGlobals = typeof globalThis & {
  window: BrowserWindow;
  document: BrowserDocument;
  navigator: BrowserNavigator;
};

function browserEnvironment(): RunLiveRefreshEnvironment {
  const browser = globalThis as BrowserGlobals;
  return {
    scheduleRepeating(callback, intervalMilliseconds) {
      return browser.window.setInterval(callback, intervalMilliseconds);
    },
    cancelRepeating(handle) {
      browser.window.clearInterval(handle as number);
    },
    subscribe(event: RunLiveRefreshEvent, callback) {
      const target = event === "online" ? browser.window : browser.document;
      target.addEventListener(event, callback);
      return () => target.removeEventListener(event, callback);
    },
    isOnline: () => browser.navigator.onLine,
    isVisible: () => browser.document.visibilityState === "visible",
  };
}

function subscribeConnection(callback: () => void): () => void {
  const { window } = globalThis as BrowserGlobals;
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function connectionSnapshot(): boolean | null {
  return (globalThis as BrowserGlobals).navigator.onLine;
}

function serverConnectionSnapshot(): boolean | null {
  return null;
}

export function RunLiveRefresh({ enabled }: Readonly<{ enabled: boolean }>) {
  return enabled ? <ActiveRunLiveRefresh /> : null;
}

function ActiveRunLiveRefresh() {
  const router = useRouter();
  const online = useSyncExternalStore(subscribeConnection, connectionSnapshot, serverConnectionSnapshot);

  useEffect(() => {
    return startRunLiveRefresh({
      refresh: () => router.refresh(),
      intervalMilliseconds: refreshIntervalMilliseconds,
      environment: browserEnvironment(),
    });
  }, [router]);
  return (
    <output className="live-refresh-status flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
      <span
        className={
          online === true
            ? "size-2 shrink-0 animate-pulse rounded-full bg-success motion-reduce:animate-none"
            : "size-2 shrink-0 rounded-full bg-muted-foreground"
        }
        aria-hidden="true"
      />
      {online === false ? (
        <span>
          <strong className="text-foreground">Live updates paused</strong> ? browser offline. Last loaded status may be
          out of date. Updates resume automatically after reconnect.
        </span>
      ) : (
        <span>
          <strong className="text-foreground">Live status updates</strong> refresh every five seconds and resume
          automatically after reconnect.
        </span>
      )}
    </output>
  );
}
