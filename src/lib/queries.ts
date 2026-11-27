import { and, desc, eq, gt, isNotNull, isNull, notExists, or, sql, type SQL } from "drizzle-orm";
import { alias, type AnyPgColumn } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { items, keywords, sources, type ItemMeta } from "@/db/schema";
import { classify, compileRules, termToLikePattern, type CompiledRules, type MatchStatus } from "./match";
import { dropDuplicateTitles, MIN_TITLE_KEY } from "./dedupe";
import { RETENTION_DAYS } from "./poll";

/** SQL twin of `titleKey` in dedupe.ts. */
const titleKeySql = (col: AnyPgColumn) => sql`btrim(regexp_replace(lower(${col}), '[^a-z0-9]+', ' ', 'g'))`;

export type TitlePart = { text: string; hit: boolean };

export type TimelineItem = {
  id: number;
  url: string;
  title: string;
  titleParts: TitlePart[];
  summary: string | null;
  publishedAt: string | null;
  readAt: string | null;
  savedAt: string | null;
  sourceId: number;
  sourceName: string;
  meta: ItemMeta;
  status: MatchStatus;
  hits: string[];
};

export type Timeline = {
  matched: TimelineItem[];
  plain: TimelineItem[];
  hidden: TimelineItem[];
  sources: { id: number; name: string; count: number }[];
  /**
   * When the least recently fetched enabled source was last fetched: the feed as a whole is
   * at least this fresh. Null before the first fetch.
   */
  fetchedAt: string | null;
};

export async function loadRules(): Promise<CompiledRules> {
  const db = getDb();
  const rows = await db.select().from(keywords).where(eq(keywords.enabled, true));
  return compileRules(rows);
}

/** Split a title into highlighted/plain segments for every favorite that fired. */
export function splitTitle(title: string, rules: CompiledRules, status: MatchStatus): TitlePart[] {
  if (status !== "matched") return [{ text: title, hit: false }];
  const spans: [number, number][] = [];
  for (const { re } of rules.favorites) {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    for (const m of title.matchAll(g)) spans.push([m.index, m.index + m[0].length]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const parts: TitlePart[] = [];
  let cursor = 0;
  for (const [s, e] of spans) {
    if (s < cursor) continue;
    if (s > cursor) parts.push({ text: title.slice(cursor, s), hit: false });
    parts.push({ text: title.slice(s, e), hit: true });
    cursor = e;
  }
  if (cursor < title.length) parts.push({ text: title.slice(cursor), hit: false });
  return parts;
}

export async function loadTimeline(opts: {
  sourceId?: number;
  show: "unread" | "all" | "saved";
  limit?: number;
}): Promise<Timeline> {
  const db = getDb();
  const rules = await loadRules();
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 86_400_000);

  const where: SQL[] = [];
  if (opts.show === "saved") where.push(isNotNull(items.savedAt));
  else {
    where.push(gt(items.publishedAt, cutoff));
    if (opts.show === "unread") {
      where.push(isNull(items.readAt));
      // A story whose headline twin has been read is read too, wherever the twin came from.
      const twin = alias(items, "twin");
      where.push(
        notExists(
          db
            .select({ one: sql`1` })
            .from(twin)
            .where(
              and(
                isNotNull(twin.readAt),
                sql`${titleKeySql(twin.title)} = ${titleKeySql(items.title)}`,
                sql`length(${titleKeySql(items.title)}) >= ${MIN_TITLE_KEY}`,
              ),
            ),
        ),
      );
    }
  }
  if (opts.sourceId) where.push(eq(items.sourceId, opts.sourceId));

  const limit = opts.limit ?? 400;
  const select = (extra?: SQL) =>
    db
      .select({
        id: items.id,
        url: items.url,
        title: items.title,
        summary: items.summary,
        publishedAt: items.publishedAt,
        readAt: items.readAt,
        savedAt: items.savedAt,
        sourceId: items.sourceId,
        sourceName: sources.name,
        meta: items.meta,
      })
      .from(items)
      .innerJoin(sources, eq(sources.id, items.sourceId))
      .where(and(...where, extra))
      .orderBy(desc(items.publishedAt))
      .limit(limit);

  // The newest `limit` stories only reach back a few hours when many sources are busy, so a
  // favorite match from earlier in the retention window would never be seen. A second query
  // pulls every story a favorite could match (loose ILIKE; classify below is the real test).
  const text = sql`(${items.title} || E'\n' || coalesce(${items.summary}, ''))`;
  const likes = rules.favorites
    .map((f) => termToLikePattern(f.term))
    .filter((p): p is string => !!p)
    .map((p) => sql`${text} ILIKE ${p}`);
  const [newest, candidates, [fetched]] = await Promise.all([
    select(),
    opts.show !== "saved" && likes.length ? select(or(...likes)) : Promise.resolve([]),
    db
      .select({ at: sql<string | null>`min(${sources.lastFetchedAt})` })
      .from(sources)
      .where(eq(sources.enabled, true)),
  ]);
  const seen = new Set(newest.map((r) => r.id));
  const merged = [...newest, ...candidates.filter((r) => !seen.has(r.id))].sort(
    (a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0),
  );
  // One story per headline on the feed; the Saved page shows exactly what was saved.
  const rows = opts.show === "saved" ? merged : dropDuplicateTitles(merged);

  const out: Timeline = {
    matched: [],
    plain: [],
    hidden: [],
    sources: [],
    fetchedAt: fetched?.at ? new Date(fetched.at).toISOString() : null,
  };
  const perSource = new Map<number, { id: number; name: string; count: number }>();
  for (const r of rows) {
    const c = classify(r, rules);
    const item: TimelineItem = {
      ...r,
      publishedAt: r.publishedAt?.toISOString() ?? null,
      readAt: r.readAt?.toISOString() ?? null,
      savedAt: r.savedAt?.toISOString() ?? null,
      titleParts: splitTitle(r.title, rules, c.status),
      status: c.status,
      hits: c.hits,
    };
    out[c.status].push(item);
    const s = perSource.get(r.sourceId) ?? { id: r.sourceId, name: r.sourceName, count: 0 };
    if (c.status !== "hidden") s.count++;
    perSource.set(r.sourceId, s);
  }
  out.sources = [...perSource.values()].sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

export async function loadAllSources() {
  const db = getDb();
  return db.select().from(sources).orderBy(sources.name);
}
