import Link from "next/link";
import { markAllRead } from "@/app/actions";
import type { Timeline as TimelineData } from "@/lib/queries";
import { ItemCard } from "./ItemCard";

export function Timeline({
  data,
  basePath,
  sourceId,
  show,
  showThumbnails = true,
}: {
  data: TimelineData;
  basePath: string;
  sourceId?: number;
  show: "unread" | "all" | "saved";
  showThumbnails?: boolean;
}) {
  const visibleIds = [...data.matched, ...data.plain].map((i) => i.id);
  const q = (over: { source?: number; show?: string }) => {
    const p = new URLSearchParams();
    const s = over.source === undefined ? sourceId : over.source;
    if (s) p.set("source", String(s));
    const sh = over.show ?? show;
    if (sh && sh !== "unread" && basePath === "/") p.set("show", sh);
    const qs = p.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const total = data.sources.reduce((n, s) => n + s.count, 0);
  const current = data.sources.find((s) => s.id === sourceId);
  const chips = (
    <>
      <Link href={q({ source: 0 })} className={chip(!sourceId)}>
        All <span className="opacity-60">{total}</span>
      </Link>
      {data.sources.map((s) => (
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
            {visibleIds.length > 0 && (
              <form action={markAllRead.bind(null, visibleIds)}>
                <button className="rounded border border-zinc-300 px-2 py-0.5 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
                  mark all read
                </button>
              </form>
            )}
          </span>
        )}
      </div>

      {data.matched.length > 0 && (
        <section className="mb-4">
          <h2 className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
            Matched · {data.matched.length}
          </h2>
          <ul className="rounded-lg border border-amber-200 dark:border-amber-900">
            {data.matched.map((i) => (
              <ItemCard key={i.id} item={i} showThumbnails={showThumbnails} />
            ))}
          </ul>
        </section>
      )}

      <section>
        {data.matched.length > 0 && (
          <h2 className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Everything else · {data.plain.length}
          </h2>
        )}
        {data.plain.length === 0 && data.matched.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-zinc-500">
            Nothing here.
          </p>
        ) : (
          <ul className="rounded-lg border border-zinc-200 dark:border-zinc-800">
            {data.plain.map((i) => (
              <ItemCard key={i.id} item={i} showThumbnails={showThumbnails} />
            ))}
          </ul>
        )}
      </section>

      {data.hidden.length > 0 && (
        <details className="mt-4 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700">
          <summary className="cursor-pointer px-3 py-2 text-sm text-zinc-500">
            {data.hidden.length} hidden by negative keywords
          </summary>
          <ul>
            {data.hidden.map((i) => (
              <ItemCard key={i.id} item={i} showThumbnails={showThumbnails} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function chip(active: boolean) {
  return `rounded-full border px-2.5 py-0.5 ${
    active
      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
      : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
  }`;
}
