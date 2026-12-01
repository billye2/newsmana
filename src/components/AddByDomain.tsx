"use client";

import { useState, useTransition } from "react";
import { addFoundSource, findFeeds, type FoundFeeds } from "@/app/actions";
import type { FeedPreview } from "@/lib/discover";
import { timeAgo } from "@/lib/time";

/**
 * Type a site's domain; the server looks for its feeds and this lists the ones that really
 * parse, each with a preview and its warnings. One tap adds a feed and fetches it.
 */
export function AddByDomain({ btn, input }: { btn: string; input: string }) {
  const [site, setSite] = useState("");
  const [found, setFound] = useState<FoundFeeds | null>(null);
  const [failed, setFailed] = useState(false);
  const [searching, startSearch] = useTransition();

  const search = () => {
    if (!site.trim()) return;
    setFailed(false);
    startSearch(async () => {
      try {
        setFound(await findFeeds(site));
      } catch {
        setFound(null);
        setFailed(true);
      }
    });
  };

  return (
    <div className="mb-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <input
          value={site}
          onChange={(e) => setSite(e.target.value)}
          placeholder="Site, e.g. electrek.co or scmp business"
          aria-label="Site to find feeds on"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={`${input} min-w-0 flex-1`}
        />
        <button className={btn} disabled={searching || !site.trim()}>
          {searching ? "looking…" : "find feeds"}
        </button>
      </form>
      <div aria-live="polite">
        {failed && <p className="mt-2 text-xs text-red-600">The lookup failed. Try again.</p>}
        {!searching && found?.note && (
          <p className="mt-2 text-xs text-zinc-500">
            {found.viaModel && <span className="font-medium">AI lookup: </span>}
            {found.note}
          </p>
        )}
        {!searching && found && found.feeds.length > 0 && (
          <ul className="mt-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {found.feeds.map((f) => (
              <FoundFeed key={f.url} feed={f} existing={found.existing.includes(f.url)} btn={btn} input={input} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function FoundFeed({ feed, existing, btn, input }: { feed: FeedPreview; existing: boolean; btn: string; input: string }) {
  const [name, setName] = useState(feed.title.slice(0, 80));
  const [outcome, setOutcome] = useState<string | null>(existing ? "Already a source." : null);
  const [adding, startAdd] = useTransition();
  const done = outcome !== null;

  const add = () =>
    startAdd(async () => {
      try {
        setOutcome(await addFoundSource(feed.url, name));
      } catch {
        setOutcome("Adding failed. Try again.");
      }
    });

  const facts = [
    `${feed.count} ${feed.count === 1 ? "story" : "stories"}`,
    `${feed.last24h} in the last day`,
    feed.newest ? (timeAgo(feed.newest) === "now" ? "newest just now" : `newest ${timeAgo(feed.newest)} ago`) : null,
  ].filter(Boolean);

  return (
    <li className="px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Name for this source"
          disabled={done || adding}
          className={`${input} min-w-0 flex-1 font-medium`}
        />
        <button type="button" onClick={add} disabled={done || adding || !name.trim()} className={`${btn} disabled:opacity-50`}>
          {adding ? "adding…" : "add"}
        </button>
      </div>
      <p className="mt-1 break-all text-xs text-zinc-500">{feed.url}</p>
      <p className="mt-1 text-xs text-zinc-500">{facts.join(" · ")}</p>
      {feed.warnings.map((w) => (
        <p key={w} className="mt-1 text-xs font-medium text-red-700 dark:text-amber-400">
          Heads up: {w}.
        </p>
      ))}
      {feed.samples.length > 0 && (
        <ul className="mt-1 list-disc pl-5 text-xs text-zinc-600 dark:text-zinc-400">
          {feed.samples.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      )}
      {outcome && <p className="mt-1 text-xs font-medium">{outcome}</p>}
    </li>
  );
}
