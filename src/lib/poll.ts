import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { items, sources, type Source } from "@/db/schema";
import { canonicalUrl } from "./canonical";
import { fetchers, type RawItem } from "./fetchers";
import { parseFeed } from "./fetchers/rss";
import { fetchText } from "./fetchers/types";
import { RETENTION_DAYS } from "./reads";

export { RETENTION_DAYS };


export type SourceResult = {
  sourceId: number;
  name: string;
  fetched: number;
  inserted: number;
  error?: string;
};

/**
 * Fetch one source and upsert its items. Never throws: errors land in sources.last_error.
 * `load` defaults to the source's fetcher; the Reddit multireddit path passes pre-fetched items.
 */
export async function pollSource(
  source: Source,
  load: () => Promise<RawItem[]> = () => fetchers[source.kind](source),
): Promise<SourceResult> {
  const db = getDb();
  const result: SourceResult = { sourceId: source.id, name: source.name, fetched: 0, inserted: 0 };
  try {
    // Stories already past the retention window are not stored: the prune would delete them anyway.
    const cutoff = Date.now() - RETENTION_DAYS * 86_400_000;
    const raw = (await load()).filter((r) => !r.publishedAt || r.publishedAt.getTime() > cutoff);
    result.fetched = raw.length;

    // Dedupe within the batch: ON CONFLICT DO UPDATE cannot touch the same row twice.
    const byCanonical = new Map<string, (typeof raw)[number]>();
    for (const r of raw) {
      const c = canonicalUrl(r.url);
      if (!byCanonical.has(c)) byCanonical.set(c, r);
    }
    const canonicals = [...byCanonical.keys()];

    if (canonicals.length) {
      const existing = await db
        .select({ canonicalUrl: items.canonicalUrl })
        .from(items)
        .where(inArray(items.canonicalUrl, canonicals));
      const existingSet = new Set(existing.map((e) => e.canonicalUrl));
      result.inserted = canonicals.filter((c) => !existingSet.has(c)).length;

      await db
        .insert(items)
        .values(
          [...byCanonical.entries()].map(([canonical, r]) => ({
            sourceId: source.id,
            canonicalUrl: canonical,
            url: r.url,
            title: r.title.slice(0, 500),
            summary: r.summary ?? null,
            publishedAt: r.publishedAt ?? new Date(),
            meta: r.meta ?? {},
          })),
        )
        .onConflictDoUpdate({
          target: items.canonicalUrl,
          // Refresh volatile fields (HN points, view counts); never touch read/saved state or the owning source.
          set: {
            title: sql`excluded.title`,
            summary: sql`excluded.summary`,
            meta: sql`excluded.meta`,
          },
        });
    }

    await db
      .update(sources)
      .set({ lastFetchedAt: new Date(), lastError: null })
      .where(eq(sources.id, source.id));
  } catch (err) {
    result.error = err instanceof Error ? err.message : String(err);
    await db
      .update(sources)
      .set({ lastFetchedAt: new Date(), lastError: result.error.slice(0, 500) })
      .where(eq(sources.id, source.id));
  }
  return result;
}

const PER_HOST_GAP_MS = 2000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function subredditOf(source: Source): string | null {
  const fromConfig = source.config.subreddit;
  if (typeof fromConfig === "string" && fromConfig) return fromConfig;
  return /\/r\/(\w+)/.exec(source.url)?.[1] ?? null;
}

/**
 * Reddit rate-limits unauthenticated requests per IP, and Vercel's egress IPs are shared,
 * so three subreddit fetches per run failed one at a time. A multireddit URL fetches all of
 * them in ONE request; entries carry their subreddit as a category, so they split back cleanly.
 */
async function pollRedditCombined(group: Source[]): Promise<SourceResult[]> {
  const subs = group.map(subredditOf);
  if (subs.some((s) => !s)) {
    // Something in the group isn't a plain subreddit; fall back to one-at-a-time.
    const out: SourceResult[] = [];
    for (const [i, s] of group.entries()) {
      if (i > 0) await sleep(PER_HOST_GAP_MS);
      out.push(await pollSource(s));
    }
    return out;
  }
  const url = `https://www.reddit.com/r/${subs.join("+")}/hot/.rss?limit=${Math.min(100, 25 * subs.length)}`;
  const combined = fetchText(url).then(parseFeed);
  return Promise.all(
    group.map((s, i) =>
      pollSource(s, async () => {
        const sub = subs[i]!.toLowerCase();
        return (await combined).filter((r) => r.meta?.categories?.some((c) => c.toLowerCase() === sub));
      }),
    ),
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * Poll every enabled source, then prune. Hosts run in parallel, but sources on the same host
 * run one at a time with a gap: Reddit 429s when three subreddits are hit at once from one IP.
 */
export async function pollAll(): Promise<{ results: SourceResult[]; pruned: number }> {
  const db = getDb();
  const enabled = await db.select().from(sources).where(eq(sources.enabled, true));
  const byHost = new Map<string, Source[]>();
  for (const s of enabled) {
    const h = hostOf(s.url);
    byHost.set(h, [...(byHost.get(h) ?? []), s]);
  }
  const perHost = await Promise.all(
    [...byHost.entries()].map(async ([host, group]) => {
      if (host === "reddit.com" && group.length > 1) return pollRedditCombined(group);
      const out: SourceResult[] = [];
      for (const [i, s] of group.entries()) {
        if (i > 0) await sleep(PER_HOST_GAP_MS);
        out.push(await pollSource(s));
      }
      return out;
    }),
  );
  const results = perHost.flat().sort((a, b) => a.sourceId - b.sourceId);
  const pruned = await pruneOld();
  return { results, pruned };
}

/** Delete unsaved items older than the retention window. */
export async function pruneOld(): Promise<number> {
  const db = getDb();
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 86_400_000);
  const deleted = await db
    .delete(items)
    .where(and(isNull(items.savedAt), lt(items.publishedAt, cutoff)))
    .returning({ id: items.id });
  return deleted.length;
}
