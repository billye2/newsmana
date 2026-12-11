"use client";

import Link from "next/link";
import type { Timeline as TimelineData } from "@/lib/queries";
import type { TimelineItem } from "@/lib/queries";
import { applyLocalReads, countBySource, splitByDay } from "@/lib/reads";
import { olderThan, timeAgo } from "@/lib/time";
import * as readStore from "@/lib/readStore";
import { ItemCard } from "./ItemCard";
import { ListenButton } from "./ListenButton";
import { SyncButton } from "./SyncButton";

export function Timeline({
  data,
  basePath,
  sourceId,
  show,
  showThumbnails = true,
  autoBlock,
  autoRead = false,
}: {
  data: TimelineData;
  basePath: string;
  sourceId?: number;
  show: "unread" | "all" | "saved";
  showThumbnails?: boolean;
  autoBlock: boolean;
  /** Mark a story read when its ✓ bar scrolls off the top (Settings toggle; feed only). */
  autoRead?: boolean;
}) {
  const { loaded, reads, kept } = readStore.useReads();
  // The server filters reads it knows about; reads still only on this device are dropped here,
  // except stories read by scrolling past, which stay in place (dimmed) until the next load.
  const matched = applyLocalReads(data.matched, reads, show, kept);
  const plain = applyLocalReads(data.plain, reads, show, kept);
  const hidden = applyLocalReads(data.hidden, reads, show);
  // Counts and "mark all read" are about what is still unread, not the dimmed leftovers.
  const fresh = (list: TimelineItem[]) => (show === "unread" ? list.filter((i) => !reads.has(i.id)) : list);
  const matchedFresh = fresh(matched);
  const plainFresh = fresh(plain);
  const visibleIds = [...matchedFresh, ...plainFresh].map((i) => i.id);
  const sourcesWithCounts = countBySource(data.sources, [...matchedFresh, ...plainFresh]);
  const scrollReads = autoRead && basePath === "/";

  const q = (over: { source?: number; show?: string }) => {
    const p = new URLSearchParams();
    const s = over.source === undefined ? sourceId : over.source;
    if (s) p.set("source", String(s));
    const sh = over.show ?? show;
    if (sh && sh !== "unread" && basePath === "/") p.set("show", sh);
    const qs = p.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const markReadNow = (ids: number[]) => {
    for (const id of ids) readStore.markRead(id);
    void readStore.flush().catch(() => {});
  };
  const markAllRead = () => markReadNow(visibleIds);

  /** Cards split at local midnight on the feed; the Saved page spans months, so no split there. */
  const cards = (list: TimelineItem[]) => {
    const card = (i: TimelineItem) => (
      <ItemCard
        key={i.id}
        item={i}
        showThumbnails={showThumbnails}
        autoBlock={autoBlock}
        autoRead={scrollReads}
      />
    );
    if (basePath !== "/") return list.map(card);
    const { today, earlier } = splitByDay(list);
    return (
      <>
        {today.length > 0 && <DayHeading label="Today" count={fresh(today).length} />}
        {today.map(card)}
        {earlier.length > 0 && <DayHeading label="Yesterday" count={fresh(earlier).length} old />}
        {earlier.map(card)}
      </>
    );
  };
  const fetchStale = olderThan(data.fetchedAt, STALE_FETCH_MS);

  const total = sourcesWithCounts.reduce((n, s) => n + s.count, 0);
  const current = sourcesWithCounts.find((s) => s.id === sourceId);
  const chips = (
    <>
      <Link href={q({ source: 0 })} className={chip(!sourceId)}>
        All <span className="opacity-60">{total}</span>
      </Link>
      {sourcesWithCounts.map((s) => (
        <Link
          key={s.id}
          href={q({ source: s.id })}
          className={chip(sourceId === s.id)}
        >
          {s.name} <span className="opacity-60">{s.count}</span>
        </Link>
      ))}
    </>
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-start gap-2 text-sm">
        {/* Phones: one pill naming the current filter; tap to unfold the source list. */}
        <details className="group min-w-0 max-w-full sm:hidden">
          <summary
            className={`inline-flex max-w-full cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden ${chip(true)}`}
          >
            <span className="truncate">
              {current ? current.name : "All sources"}
            </span>
            <span className="opacity-60">
              {current ? current.count : total}
            </span>
            <span
              aria-hidden
              className="transition-transform group-open:rotate-180"
            >
              ▾
            </span>
          </summary>
          <div className="mt-2 flex flex-wrap gap-2">{chips}</div>
        </details>
        {/* Wider screens: the full row as before. */}
        <div className="hidden flex-wrap items-center gap-2 sm:flex">
          {chips}
        </div>
        {basePath === "/" && (
          <span className="ml-auto flex items-center gap-2">
            <Link
              href={q({ show: show === "all" ? "unread" : "all" })}
              className="text-zinc-500 hover:underline"
            >
              {show === "all" ? "unread only" : "show read"}
            </Link>
            <SyncButton />
            {visibleIds.length > 0 && <ListenButton stories={[...matchedFresh, ...plainFresh]} onSent={markReadNow} />}
            {visibleIds.length > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="rounded border border-zinc-300 px-2 py-0.5 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                mark all read
              </button>
            )}
          </span>
        )}
      </div>

      {/* Lists wait for the device's read set so stories read last session never flash before hiding. */}
      {!loaded ? null : (
        <>
          {basePath === "/" && data.fetchedAt && (
            <p
              className={`mb-3 px-3 text-xs ${
                fetchStale ? "font-semibold text-red-700 dark:text-amber-400" : "text-zinc-500"
              }`}
            >
              {timeAgo(data.fetchedAt) === "now"
                ? "last fetched just now"
                : `last fetched ${timeAgo(data.fetchedAt)} ago`}
              {fetchStale && " · headlines may be behind the market"}
            </p>
          )}
          {matched.length > 0 && (
            <section className="mb-4">
              <h2 className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                Matched · {matchedFresh.length}
              </h2>
              <ul className="rounded-lg border border-amber-200 dark:border-amber-900">
                {cards(matched)}
              </ul>
            </section>
          )}

          <section>
            {matched.length > 0 && (
              <h2 className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Everything else · {plainFresh.length}
              </h2>
            )}
            {plain.length === 0 && matched.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-zinc-500">
                Nothing here.
              </p>
            ) : (
              <ul className="rounded-lg border border-zinc-200 dark:border-zinc-800">
                {cards(plain)}
              </ul>
            )}
          </section>

          {/* Room for the last stories' ✓ bars to scroll off the top. */}
          {scrollReads && matched.length + plain.length > 0 && (
            <div aria-hidden className="h-[85vh] pt-6 text-center text-xs text-zinc-400 dark:text-zinc-600">
              end of the feed
            </div>
          )}

          {hidden.length > 0 && (
            <details className="mt-4 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700">
              <summary className="cursor-pointer px-3 py-2 text-sm text-zinc-500">
                {hidden.length} hidden by negative keywords
              </summary>
              <ul>
                {hidden.map((i) => (
                  <ItemCard key={i.id} item={i} showThumbnails={showThumbnails} autoBlock={autoBlock} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}

/** Longer than this since the last fetch and the feed says so in amber. */
const STALE_FETCH_MS = 6 * 3_600_000;

function DayHeading({ label, count, old }: { label: string; count: number; old?: boolean }) {
  return (
    <li
      className={`border-b border-zinc-200 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide dark:border-zinc-800 ${
        old
          ? "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          : "bg-zinc-50 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400"
      }`}
    >
      {label} · {count}
    </li>
  );
}

function chip(active: boolean) {
  return `rounded-full border px-2.5 py-0.5 ${
    active
      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
      : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
  }`;
}
