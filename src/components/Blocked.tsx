"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** A once-a-second clock, rounded to the second so consecutive snapshots are stable. Null on the server. */
function subscribe(onTick: () => void) {
  const t = setInterval(onTick, 1000);
  return () => clearInterval(t);
}
const clientNow = () => Math.floor(Date.now() / 1000) * 1000;
const serverNow = () => null;

/** Full-page stand-in for the timeline while a touch-grass block is active. Counts down, then reloads. */
export function Blocked({ until, auto }: { until: number; auto: boolean }) {
  const router = useRouter();
  const now = useSyncExternalStore(subscribe, clientNow, serverNow);

  useEffect(() => {
    if (now !== null && now >= until) router.refresh();
  }, [now, until, router]);

  const left = now === null ? null : Math.max(0, until - now);
  const clock =
    left === null
      ? "--:--"
      : `${pad(Math.floor(left / 60_000))}:${pad(Math.floor((left % 60_000) / 1000))}`;
  const backAt =
    now === null
      ? "…"
      : new Date(until).toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        });

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 text-center">
      <div className="text-6xl" aria-hidden>
        🌱
      </div>
      <h1 className="text-2xl font-semibold">Go touch grass</h1>
      <p className="text-zinc-500">
        {auto
          ? "That was more than 10 stories in a row."
          : "You blocked the feed."}{" "}
        It comes back at{" "}
        <span className="font-medium text-zinc-700 dark:text-zinc-300">
          {backAt}
        </span>
        .
      </p>
      <p className="font-mono text-4xl tabular-nums">{clock}</p>
      <p className="text-xs text-zinc-400">The news will still be there.</p>
    </div>
  );
}
