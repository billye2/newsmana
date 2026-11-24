export type KeywordRule = { term: string; kind: "favorite" | "negative" };

export type MatchStatus = "matched" | "plain" | "hidden";

export type Classification = {
  status: MatchStatus;
  /** Terms that fired. For "hidden" these are the negative terms, for "matched" the favorites. */
  hits: string[];
};

const BOUNDARY_START = "(?<![\\p{L}\\p{N}])";
const BOUNDARY_END = "(?![\\p{L}\\p{N}])";

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Strip surrounding quotes; a keyword is a phrase when it contains whitespace either way. */
export function normaliseTerm(raw: string): string {
  return raw.trim().replace(/^["'“”‘’](.*)["'“”‘’]$/u, "$1").trim();
}

/**
 * Whole-word, case-insensitive, unicode-aware. Works for terms that start or end with
 * non-letters ("C++", ".NET") where \b would fail. Runs of whitespace match any whitespace.
 */
export function termToRegex(raw: string): RegExp | null {
  const term = normaliseTerm(raw);
  if (!term) return null;
  const body = term.split(/\s+/).map(escapeRegex).join("\\s+");
  return new RegExp(`${BOUNDARY_START}${body}${BOUNDARY_END}`, "iu");
}

export function stripHtml(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * A SQL ILIKE pattern that finds every text the term's regex could match (and some it would
 * not: no word boundaries). Used to pull candidate rows; `classify` then decides exactly.
 */
export function termToLikePattern(raw: string): string | null {
  const term = normaliseTerm(raw);
  if (!term) return null;
  const body = term
    .split(/\s+/)
    .map((w) => w.replace(/[\\%_]/g, "\\$&"))
    .join("%");
  return `%${body}%`;
}

export type CompiledRules = {
  favorites: { term: string; re: RegExp }[];
  negatives: { term: string; re: RegExp }[];
};

export function compileRules(rules: KeywordRule[]): CompiledRules {
  const out: CompiledRules = { favorites: [], negatives: [] };
  for (const r of rules) {
    const re = termToRegex(r.term);
    if (!re) continue;
    const entry = { term: normaliseTerm(r.term), re };
    (r.kind === "negative" ? out.negatives : out.favorites).push(entry);
  }
  return out;
}

/** Negative wins over favorite. Matched against title plus summary only. */
export function classify(
  item: { title: string; summary?: string | null },
  rules: CompiledRules,
): Classification {
  const text = `${item.title}\n${stripHtml(item.summary)}`;
  const neg = rules.negatives.filter((r) => r.re.test(text)).map((r) => r.term);
  if (neg.length) return { status: "hidden", hits: neg };
  const fav = rules.favorites.filter((r) => r.re.test(text)).map((r) => r.term);
  if (fav.length) return { status: "matched", hits: fav };
  return { status: "plain", hits: [] };
}
