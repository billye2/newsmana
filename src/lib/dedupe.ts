/**
 * Same-headline deduplication for the feed. Stories are stored once per address; the same
 * article often arrives under several (a republisher's copy, a second posting), so the feed
 * shows one story per headline. Nothing is deleted: this runs when the feed is read.
 */

/** Shorter keys than this are too generic to call two stories the same ("Markets wrap"). */
export const MIN_TITLE_KEY = 12;

/**
 * Headline reduced to lowercase ASCII letters and digits, single-spaced. The SQL twin of this
 * lives in queries.ts (`titleKeySql`); keep the two in step.
 */
export function titleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * One row per headline, keeping the earliest published (usually the original outlet rather
 * than the copy). Order of the survivors is unchanged.
 */
export function dropDuplicateTitles<T extends { id: number; title: string; publishedAt: Date | null }>(
  rows: T[],
): T[] {
  const winner = new Map<string, T>();
  for (const r of rows) {
    const k = titleKey(r.title);
    if (k.length < MIN_TITLE_KEY) continue;
    const w = winner.get(k);
    const t = r.publishedAt?.getTime() ?? Infinity;
    const wt = w?.publishedAt?.getTime() ?? Infinity;
    if (!w || t < wt || (t === wt && r.id < w.id)) winner.set(k, r);
  }
  return rows.filter((r) => {
    const k = titleKey(r.title);
    return k.length < MIN_TITLE_KEY || winner.get(k) === r;
  });
}
