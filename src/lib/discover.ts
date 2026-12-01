/**
 * Find a site's feeds from its domain, the way a feed reader does: read the home page for
 * <link rel="alternate"> feed declarations, then try the addresses most publishing software
 * uses. Every candidate is fetched and parsed; only real feeds come back, each with a short
 * preview so a bad one (empty, stale, too short for the poll interval) is visible before adding.
 */
import { parseFeed, parseFeedTitle } from "./fetchers/rss";
import { USER_AGENT, type RawItem } from "./fetchers/types";

/** How often the cron polls; a feed covering less than this loses stories between runs. */
export const POLL_HOURS = 12;

export const COMMON_FEED_PATHS = ["/feed/", "/rss", "/rss.xml", "/atom.xml", "/feed.xml", "/index.xml"];

const MAX_CANDIDATES = 12;
const MAX_BYTES = 5_000_000;
const TIMEOUT_MS = 8_000;

export type FeedPreview = {
  url: string;
  title: string;
  count: number;
  last24h: number;
  /** ISO time of the newest story, or null when no entry carries a date. */
  newest: string | null;
  /** Hours between the oldest and newest entry, or null with fewer than two dated entries. */
  spanHours: number | null;
  withSummaries: number;
  samples: string[];
  warnings: string[];
};

export type DiscoverResult = { feeds: FeedPreview[]; note?: string };

/** "electrek.co", "www.x.com/news" or a full URL → URL. Null when it is not a public web address. */
export function parseSiteInput(raw: string): URL | null {
  const s = raw.trim();
  if (!s || /\s/.test(s)) return null;
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const host = u.hostname.toLowerCase();
  // A name with a dot and a letter-only ending: rules out localhost, bare words and IP addresses.
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(host)) return null;
  if (u.username || u.password) return null;
  return u;
}

/**
 * Two addresses that reach the same feed compare equal: scheme, "www." and a trailing slash
 * are ignored ("https://x.com/feed" and "http://www.x.com/feed/"). The query string is kept.
 */
export function feedKey(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`;
  } catch {
    return url.trim();
  }
}

const decodeAttr = (s: string) => s.replace(/&amp;/g, "&").replace(/&#38;|&#x26;/gi, "&").trim();

/** Feed addresses a page declares in <link rel="alternate" type="application/rss+xml|atom+xml">. */
export function feedLinksFromHtml(html: string, base: string): string[] {
  const out: string[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const get = (name: string) =>
      new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag)?.slice(1).find((v) => v !== undefined) ?? "";
    if (!/\balternate\b/i.test(get("rel"))) continue;
    if (!/(rss|atom)\+xml/i.test(get("type"))) continue;
    const href = decodeAttr(get("href"));
    if (!href) continue;
    try {
      const u = new URL(href, base);
      if (u.protocol !== "http:" && u.protocol !== "https:") continue;
      // WordPress declares a comments feed next to the real one on every page.
      if (/\/comments\/feed\/?$/.test(u.pathname)) continue;
      if (!out.includes(u.toString())) out.push(u.toString());
    } catch {
      // not a usable address
    }
  }
  return out;
}

/** Addresses worth trying, best first: what was typed (if a page), what the page declares, then the usual paths. */
export function candidateUrls(site: URL, html: string | null): string[] {
  const out: string[] = [];
  const add = (u: string) => {
    if (!out.includes(u) && out.length < MAX_CANDIDATES) out.push(u);
  };
  if (site.pathname !== "/" || site.search) add(site.toString());
  if (html) for (const u of feedLinksFromHtml(html, site.toString())) add(u);
  for (const p of COMMON_FEED_PATHS) add(new URL(p, site.origin).toString());
  return out;
}

/** Numbers and warnings for one parsed feed. */
export function summariseFeed(url: string, title: string, items: RawItem[], now: number): FeedPreview {
  const times = items.map((i) => i.publishedAt?.getTime()).filter((t): t is number => typeof t === "number");
  const newestMs = times.length ? Math.max(...times) : null;
  const spanHours = times.length > 1 ? (newestMs! - Math.min(...times)) / 3_600_000 : null;
  const last24h = times.filter((t) => t > now - 86_400_000).length;
  const withSummaries = items.filter((i) => i.summary).length;

  const warnings: string[] = [];
  if (!items.length) warnings.push("the feed is empty");
  else {
    const ageDays = newestMs === null ? null : (now - newestMs) / 86_400_000;
    if (ageDays !== null && ageDays > 7) warnings.push(`its newest story is ${Math.round(ageDays)} days old`);
    else if (ageDays !== null && last24h === 0) warnings.push("nothing in the last 24 hours, so it will look empty for now");
    if (spanHours !== null && items.length >= 5 && spanHours < POLL_HOURS) {
      const span = spanHours < 1 ? `${Math.max(1, Math.round(spanHours * 60))} minutes` : `${Math.round(spanHours)} hours`;
      const miss = spanHours < POLL_HOURS / 3 ? "most of them" : "some";
      warnings.push(`lists only its newest ${items.length} stories, about ${span}' worth: the ${POLL_HOURS}-hour poll will miss ${miss}`);
    }
    if (withSummaries === 0) warnings.push("headlines only, no summaries");
  }

  return {
    url,
    title: title || hostLabel(url),
    count: items.length,
    last24h,
    newest: newestMs === null ? null : new Date(newestMs).toISOString(),
    spanHours,
    withSummaries,
    samples: items.slice(0, 3).map((i) => i.title),
    warnings,
  };
}

function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/* ---------- network ---------- */

type Fetched = { text: string; finalUrl: string };

/** One attempt, short timeout, capped size: this runs while the user waits. Null on any failure. */
async function fetchQuick(url: string): Promise<Fetched | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8, */*;q=0.1",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok || !res.body) return null;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return { text: Buffer.concat(chunks).toString("utf8"), finalUrl: res.url || url };
  } catch {
    return null;
  }
}

function tryPreview(f: Fetched, now: number): FeedPreview | null {
  try {
    return summariseFeed(f.finalUrl, parseFeedTitle(f.text), parseFeed(f.text), now);
  } catch {
    return null;
  }
}

/** Fetch and parse each address; keep the real feeds, one per distinct content. */
export async function previewFeeds(urls: string[], now = Date.now()): Promise<FeedPreview[]> {
  const found = await Promise.all(
    urls.map(async (u) => {
      const f = await fetchQuick(u);
      return f ? tryPreview(f, now) : null;
    }),
  );
  const seen = new Set<string>();
  const out: FeedPreview[] = [];
  for (const p of found) {
    if (!p) continue;
    // WordPress pages also declare a per-page comments feed.
    if (/^comments (on|for)\b/i.test(p.title)) continue;
    // /feed/ and /rss often answer with the same document under two addresses.
    const key = `${p.title}|${p.count}|${p.samples.join("|")}`;
    if (seen.has(p.url) || seen.has(key)) continue;
    seen.add(p.url);
    seen.add(key);
    out.push(p);
  }
  // Feeds with something to read today first; an empty feed is only worth showing alone.
  const live = out.filter((p) => p.count > 0);
  return (live.length ? live : out).sort((a, b) => Number(b.last24h > 0) - Number(a.last24h > 0));
}

export async function discoverFeeds(input: string): Promise<DiscoverResult> {
  const site = parseSiteInput(input);
  if (!site) return { feeds: [], note: "That is not a web address. Type a domain such as electrek.co." };
  const now = Date.now();

  let home = await fetchQuick(site.toString());
  let base = site;
  if (!home && !site.hostname.startsWith("www.")) {
    const www = new URL(site.toString());
    www.hostname = `www.${site.hostname}`;
    home = await fetchQuick(www.toString());
    if (home) base = www;
  }
  // The address typed may already be a feed.
  const direct = home ? tryPreview(home, now) : null;
  if (direct) return { feeds: [direct] };

  if (home) {
    try {
      // Follow a redirect to the site's real home (apex → www, http → https).
      const landed = new URL(home.finalUrl);
      if (parseSiteInput(landed.toString())) base = landed;
    } catch {
      // keep the typed address
    }
  }
  let urls = candidateUrls(base, home?.text ?? null);
  if (!home && !site.hostname.startsWith("www.")) {
    // Some sites refuse their home page to a feed reader but still serve the feed; try both hosts.
    const www = new URL(site.toString());
    www.hostname = `www.${site.hostname}`;
    urls = [...new Set([...urls, ...candidateUrls(www, null)])];
  }
  const feeds = await previewFeeds(urls, now);
  if (feeds.length) return { feeds };
  return {
    feeds: [],
    note: home
      ? `No feed found on ${site.hostname}: the home page declares none and the usual addresses do not answer with one.`
      : `No feed found on ${site.hostname}: the site did not answer or refused the request. Check the spelling, or paste the feed address itself.`,
  };
}
