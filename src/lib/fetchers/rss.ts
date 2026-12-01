import { XMLParser } from "fast-xml-parser";
import type { ItemMeta } from "@/db/schema";
import { stripHtml } from "@/lib/match";
import { fetchText, type Fetcher, type RawItem } from "./types";

const ARRAY_PATHS = new Set([
  "rss.channel.item",
  "rss.channel.item.category",
  "feed.entry",
  "feed.entry.link",
  "feed.entry.category",
]);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  isArray: (_name, jpath) => ARRAY_PATHS.has(String(jpath)),
});

type Node = Record<string, unknown>;

function text(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v).trim();
  if (Array.isArray(v)) return text(v[0]);
  if (typeof v === "object" && "#text" in (v as Node)) return text((v as Node)["#text"]);
  return "";
}

function attr(v: unknown, name: string): string {
  if (v && typeof v === "object" && !Array.isArray(v)) return text((v as Node)[`@_${name}`]);
  return "";
}

function date(v: unknown): Date | undefined {
  const s = text(v);
  if (!s) return undefined;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function num(s: string | undefined): number | undefined {
  if (!s) return undefined;
  const n = Number(s.replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : undefined;
}

function isReddit(url: string): boolean {
  return /(^|\.)reddit\.com$|(^|\.)redd\.it$/.test(safeHost(url));
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** RSS 2.0 item → RawItem. Knows about hnrss.org's boilerplate description. */
function fromRssItem(it: Node): RawItem | null {
  const title = stripHtml(text(it.title));
  const url = text(it.link) || attr(it.link, "href") || text(it.guid);
  if (!title || !url) return null;
  const description = text(it.description);
  const encoded = text(it["content:encoded"]);
  const meta: ItemMeta = {};
  const author = text(it["dc:creator"]) || text(it.author);
  if (author) meta.author = author;
  const cats = (Array.isArray(it.category) ? it.category : []).map(text).filter(Boolean);
  if (cats.length) meta.categories = cats;
  const thumb = attr(it["media:content"], "url") || attr(it["media:thumbnail"], "url") || attr(it.enclosure, "url");
  if (thumb && /image|\.(jpe?g|png|webp|gif)(\?|$)/i.test(attr(it.enclosure, "type") + thumb)) meta.thumbnail = thumb;

  let summary: string | undefined = stripHtml(description || encoded).slice(0, 1000);

  // hnrss.org: description is "Article URL / Comments URL / Points / # Comments" boilerplate.
  const hnPoints = /Points:\s*(\d+)/.exec(description);
  if (hnPoints) {
    meta.points = num(hnPoints[1]);
    meta.comments = num(/#\s*Comments:\s*(\d+)/.exec(description)?.[1]);
    const c = /Comments URL:\s*<a href="([^"]+)"/.exec(description);
    if (c) meta.commentsUrl = c[1];
    summary = undefined;
  }

  // Google News search feeds: the title ends in " - <outlet>" and the description is only the
  // headline again as a link, so there is no summary to keep.
  let cleanTitle = title;
  if (safeHost(url) === "news.google.com") {
    const outlet = text(it.source);
    if (outlet && cleanTitle.endsWith(` - ${outlet}`)) cleanTitle = cleanTitle.slice(0, -(outlet.length + 3));
    summary = undefined;
  }

  return {
    url,
    title: cleanTitle,
    summary: summary || undefined,
    publishedAt: date(it.pubDate) ?? date(it["dc:date"]),
    meta,
  };
}

/** Atom entry → RawItem. Knows about Reddit and YouTube extensions. */
function fromAtomEntry(e: Node): RawItem | null {
  const title = stripHtml(text(e.title));
  const links = Array.isArray(e.link) ? (e.link as unknown[]) : [];
  const alt = links.find((l) => !attr(l, "rel") || attr(l, "rel") === "alternate") ?? links[0];
  let url = attr(alt, "href");
  if (!title || !url) return null;
  const meta: ItemMeta = {};
  const author = text((e.author as Node | undefined)?.name);
  if (author) meta.author = author;
  const cats = (Array.isArray(e.category) ? e.category : []).map((c) => attr(c, "term") || attr(c, "label")).filter(Boolean);
  if (cats.length) meta.categories = cats;

  const contentHtml = text(e.content) || text(e.summary);
  let summary = stripHtml(contentHtml);

  // YouTube: media:group carries description, thumbnail and view count.
  const mg = e["media:group"] as Node | undefined;
  if (mg) {
    summary = stripHtml(text(mg["media:description"])).slice(0, 1000);
    const thumb = attr(mg["media:thumbnail"], "url");
    if (thumb) meta.thumbnail = thumb;
    const views = attr((mg["media:community"] as Node | undefined)?.["media:statistics"], "views");
    if (views) meta.views = num(views);
  }

  // Reddit: link posts point at an external URL via "[link]"; keep the thread as commentsUrl.
  if (isReddit(url)) {
    meta.commentsUrl = url;
    const ext = /<a href="([^"]+)">\[link\]<\/a>/.exec(contentHtml)?.[1];
    if (ext && !isReddit(ext)) url = ext.replace(/&amp;/g, "&");
    summary = summary
      .replace(/submitted by[\s\S]*$/, "")
      .replace(/\[link\]|\[comments\]/g, "")
      .trim();
    const thumb = attr(e["media:thumbnail"], "url");
    if (thumb) meta.thumbnail = thumb;
  }

  return {
    url,
    title,
    summary: summary ? summary.slice(0, 1000) : undefined,
    publishedAt: date(e.published) ?? date(e.updated),
    meta,
  };
}

export function parseFeed(xml: string): RawItem[] {
  const doc = parser.parse(xml) as Node;
  const rss = doc.rss as Node | undefined;
  const feed = doc.feed as Node | undefined;
  if (rss) {
    const channel = rss.channel as Node;
    const items = (channel?.item as Node[] | undefined) ?? [];
    return items.map(fromRssItem).filter((x): x is RawItem => !!x);
  }
  if (feed) {
    const entries = (feed.entry as Node[] | undefined) ?? [];
    return entries.map(fromAtomEntry).filter((x): x is RawItem => !!x);
  }
  throw new Error("Not an RSS or Atom document");
}

/** The feed's own name (RSS channel title or Atom feed title), or "" when it has none. */
export function parseFeedTitle(xml: string): string {
  const doc = parser.parse(xml) as Node;
  const channel = (doc.rss as Node | undefined)?.channel as Node | undefined;
  const feed = doc.feed as Node | undefined;
  return stripHtml(text(channel?.title) || text(feed?.title));
}

export const fetchRss: Fetcher = async (source) => parseFeed(await fetchText(source.url));
