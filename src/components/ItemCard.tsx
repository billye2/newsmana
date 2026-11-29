"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { markUnread, toggleSave } from "@/app/actions";
import type { TimelineItem } from "@/lib/queries";
import * as readStore from "@/lib/readStore";
import { isRead as computeIsRead } from "@/lib/reads";
import { recordOpen } from "@/lib/streak";
import { timeAgo } from "@/lib/time";

export function ItemCard({
  item,
  showThumbnails = true,
  autoBlock,
  autoRead = false,
}: {
  item: TimelineItem;
  showThumbnails?: boolean;
  /** Whether opening too many stories in a row should start a block (Settings toggle). */
  autoBlock: boolean;
  /** Mark this story read when its ✓ bar scrolls off the top of the feed. */
  autoRead?: boolean;
}) {
  const [, start] = useTransition();
  const router = useRouter();
  const { reads } = readStore.useReads();
  const m = item.meta;
  const isRead = computeIsRead(item, reads);

  // Auto-read: the bar must leave past the pinned menu. A bar that is already above the screen
  // when first observed (restored scroll position) or that leaves at the bottom is ignored.
  const barRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const bar = barRef.current;
    if (!autoRead || isRead || !bar || typeof IntersectionObserver === "undefined") return;
    const menu = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
    // A fast flick can carry a bar from below the screen to above it between two reports,
    // so "was on screen or below it" counts, not only "was on screen".
    let wasBelow = false;
    const io = new IntersectionObserver(
      ([e]) => {
        const above = !e.isIntersecting && e.boundingClientRect.bottom <= menu + 1;
        if (!above) wasBelow = true;
        else if (wasBelow) readStore.markRead(item.id, true);
      },
      { rootMargin: `-${Math.ceil(menu)}px 0px 0px 0px` },
    );
    io.observe(bar);
    return () => io.disconnect();
  }, [autoRead, isRead, item.id]);

  /**
   * Title click: remember locally, count toward the streak. No server call. The story stays
   * dimmed in place (like one read by scrolling) so the list is unchanged on the way back.
   */
  const onOpen = () => {
    if (isRead) return;
    readStore.markRead(item.id, true);
    if (autoBlock && recordOpen()) router.refresh();
  };

  const onToggleRead = () => {
    if (!isRead) {
      readStore.markRead(item.id);
      return;
    }
    const serverKnows = readStore.markUnread(item.id) || !!item.readAt;
    if (serverKnows) start(() => markUnread(item.id));
  };

  return (
    <li
      data-story={isRead ? "read" : "unread"}
      className={`group flex gap-3 border-b border-zinc-200 px-3 py-3 dark:border-zinc-800 ${
        item.status === "matched" ? "bg-amber-50/60 dark:bg-amber-950/20" : ""
      } ${isRead ? "opacity-60" : ""}`}
    >
      {showThumbnails && m.thumbnail && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={m.thumbnail} alt="" className="mt-1 h-14 w-20 shrink-0 rounded object-cover" loading="lazy" />
      )}
      <div className="min-w-0 flex-1">
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onOpen}
          className="block text-[0.9375rem] font-medium leading-snug text-zinc-900 hover:underline dark:text-zinc-100"
        >
          {item.titleParts.map((p, i) =>
            p.hit ? (
              <mark key={i} className="rounded bg-amber-200 px-0.5 text-inherit dark:bg-amber-700/60">
                {p.text}
              </mark>
            ) : (
              <span key={i}>{p.text}</span>
            ),
          )}
        </a>
        {item.summary && item.status !== "hidden" && (
          <p className="mt-0.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{item.summary}</p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
          <span>{timeAgo(item.publishedAt)}</span>
          {m.points != null && <span>{m.points} pts</span>}
          {m.views != null && <span>{Intl.NumberFormat().format(m.views)} views</span>}
          {m.commentsUrl && (
            <a href={m.commentsUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {m.comments != null ? `${m.comments} comments` : "comments"}
            </a>
          )}
          {item.status === "hidden" && <span className="text-red-600">muted: {item.hits.join(", ")}</span>}
          {/* Saving is no longer offered; stories saved earlier keep a way out. */}
          {item.savedAt && (
            <button
              type="button"
              onClick={() => start(() => toggleSave(item.id))}
              className="ml-auto px-2 text-2xl leading-none text-amber-500 hover:text-amber-600"
              title="Unsave"
            >
              ★
            </button>
          )}
        </div>
        {/* Full-width so either thumb reaches it. */}
        <button
          ref={barRef}
          type="button"
          onClick={onToggleRead}
          className="mt-2 block w-full rounded border border-zinc-200 py-2 text-xl leading-none text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 active:bg-zinc-200 dark:border-zinc-800 dark:hover:bg-zinc-900 dark:hover:text-zinc-100 dark:active:bg-zinc-800"
          title={isRead ? "Mark unread" : "Mark read"}
          aria-label={isRead ? "Mark unread" : "Mark read"}
        >
          {isRead ? "↺" : "✓"}
        </button>
      </div>
    </li>
  );
}
