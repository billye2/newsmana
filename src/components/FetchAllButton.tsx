"use client";

import { useActionState } from "react";
import { fetchAllNow } from "@/app/actions";
import * as readStore from "@/lib/readStore";

/**
 * Sends this device's pending reads (including stories read by scrolling past) to the server,
 * lets go of the ones held on screen, then polls every enabled source. Shows the outcome inline.
 */
async function syncThenFetch(): Promise<string> {
  let synced = 0;
  let syncFailed = false;
  try {
    synced = await readStore.flush();
  } catch {
    syncFailed = true;
  }
  readStore.clearKept();
  const fetched = await fetchAllNow();
  if (syncFailed) return `read stories could not be synced (they stay on this device), ${fetched}`;
  return synced ? `${synced} read ${synced === 1 ? "story" : "stories"} synced, ${fetched}` : fetched;
}

export function FetchAllButton({ className }: { className: string }) {
  const [summary, action, pending] = useActionState(syncThenFetch, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <button className={className} disabled={pending}>
        {pending ? "syncing and fetching…" : "fetch all now"}
      </button>
      <span className="text-xs text-zinc-500" aria-live="polite">
        {pending
          ? "this can take up to a minute"
          : (summary ?? "syncs read stories, then pulls every enabled source")}
      </span>
    </form>
  );
}
