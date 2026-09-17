import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { items, sources, type Source } from "@/db/schema";
import { canonicalUrl } from "./canonical";
import { fetchers } from "./fetchers";

export const RETENTION_DAYS = 30;

export type SourceResult = {
  sourceId: number;
  name: string;
  fetched: number;
  inserted: number;
  error?: string;
};

/** Fetch one source and upsert its items. Never throws: errors land in sources.last_error. */
export async function pollSource(source: Source): Promise<SourceResult> {
  const db = getDb();
  const result: SourceResult = { sourceId: source.id, name: source.name, fetched: 0, inserted: 0 };
  try {
    const raw = await fetchers[source.kind](source);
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
    [...byHost.values()].map(async (group) => {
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
