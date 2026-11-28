"use client";

import { useEffect, useState } from "react";
import { pendingIds } from "@/lib/reads";
import * as readStore from "@/lib/readStore";

type Status = "idle" | "syncing" | "done" | "error";

/**
 * Pushes reads this device has not told the server about yet, then drops the dimmed stories
 * (read by scrolling past or opening) from the unread view. Shows how many are waiting. A
 * background sync may already have sent them; the button then only clears the dimmed ones.
 */
export function SyncButton() {
  const { loaded, reads, kept } = readStore.useReads();
  const [status, setStatus] = useState<Status>("idle");
  const pending = loaded ? pendingIds(reads).length : 0;

  useEffect(() => {
    if (status !== "done" && status !== "error") return;
    const t = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(t);
  }, [status]);

  const run = async () => {
    setStatus("syncing");
    try {
      await readStore.flush();
      readStore.clearKept();
      setStatus("done");
    } catch {
      setStatus("error");
    }
  };

  const label =
    status === "syncing"
      ? "syncing…"
      : status === "done"
        ? "synced"
        : status === "error"
          ? "sync failed"
          : pending > 0
            ? `sync ${pending}`
            : kept.size > 0
              ? `clear ${kept.size} read`
              : "synced";
  const disabled = status === "syncing" || (status === "idle" && pending === 0 && kept.size === 0);

  return (
    <button
      type="button"
      onClick={run}
      disabled={disabled}
      title={
        pending > 0
          ? `${pending} read${pending === 1 ? "" : "s"} not yet on the server`
          : kept.size > 0
            ? "Already synced; removes the dimmed stories from the list"
            : "Nothing to sync"
      }
      className={`rounded border px-2 py-0.5 ${
        status === "error"
          ? "border-red-300 text-red-600"
          : "border-zinc-300 hover:bg-zinc-100 disabled:opacity-50 disabled:hover:bg-transparent dark:border-zinc-700 dark:hover:bg-zinc-800"
      }`}
    >
      {label}
    </button>
  );
}
