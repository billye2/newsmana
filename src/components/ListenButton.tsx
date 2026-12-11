"use client";

import { useEffect, useState } from "react";
import { listenBatch, listenFileName, listenScript } from "@/lib/listen";

type Status = "idle" | "copied" | "error";

/**
 * Hands the next twenty unread stories (headline, then summary) to the share sheet so a read-aloud
 * app can speak them, then reports them through `onSent` so the feed can mark them read. Twenty at
 * a time because the whole feed is about two hours of speech. Sent as a .txt file where the
 * browser can share files, otherwise as text, otherwise to the clipboard.
 */
export function ListenButton({
  stories,
  onSent,
}: {
  stories: { id: number; title: string; summary: string | null }[];
  /** Called with the ids handed over, only once the share or copy went through. */
  onSent: (ids: number[]) => void;
}) {
  const [status, setStatus] = useState<Status>("idle");
  const batch = listenBatch(stories);

  useEffect(() => {
    if (status === "idle") return;
    const t = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(t);
  }, [status]);

  const run = async () => {
    const text = listenScript(batch);
    try {
      const file = new File([text], listenFileName(), { type: "text/plain" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setStatus("copied");
      }
      onSent(batch.map((s) => s.id));
    } catch (e) {
      // Closing the share sheet without picking an app is not a failure, and nothing was sent.
      if (e instanceof DOMException && e.name === "AbortError") return;
      setStatus("error");
    }
  };

  return (
    <button
      type="button"
      onClick={run}
      title={`Send the next ${batch.length} of ${stories.length} unread ${stories.length === 1 ? "story" : "stories"} to a read-aloud app and mark them read`}
      className={`rounded border px-2 py-0.5 ${
        status === "error"
          ? "border-red-300 text-red-600"
          : "border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
      }`}
    >
      {status === "copied" ? "copied" : status === "error" ? "share failed" : `listen ${batch.length}`}
    </button>
  );
}
