"use client";

import { useActionState } from "react";
import { fetchAllNow } from "@/app/actions";

/** Polls every enabled source at once (the same run the cron does) and reports what came back. */
export function FetchAllButton({ className }: { className: string }) {
  const [summary, action, pending] = useActionState(fetchAllNow, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <button className={className} disabled={pending}>
        {pending ? "fetching all…" : "fetch all now"}
      </button>
      <span className="text-xs text-zinc-500" aria-live="polite">
        {pending ? "this can take up to a minute" : (summary ?? "pulls every enabled source right away")}
      </span>
    </form>
  );
}
