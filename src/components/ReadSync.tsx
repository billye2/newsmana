"use client";

import { useEffect } from "react";
import * as readStore from "@/lib/readStore";

/** Push pending reads at most this often on open/foreground; the sync button ignores it. */
const MIN_GAP_MS = 5 * 60_000;
let lastFlush = 0;

function flushIfDue() {
  const now = Date.now();
  if (now - lastFlush < MIN_GAP_MS) return;
  lastFlush = now;
  readStore.flush().catch(() => {
    lastFlush = 0; // let the next open retry
  });
}

/** No UI. Flushes on app open and whenever the PWA comes back to the foreground. */
export function ReadSync() {
  useEffect(() => {
    flushIfDue();
    const onVisible = () => {
      if (document.visibilityState === "visible") flushIfDue();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  return null;
}
