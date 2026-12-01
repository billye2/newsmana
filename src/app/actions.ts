"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { items, keywords, sources } from "@/db/schema";
import { discoverFeeds, feedKey, parseSiteInput, previewFeeds, type DiscoverResult, type FeedPreview } from "@/lib/discover";
import { suggestFeeds, SuggestError } from "@/lib/suggest";
import { fetchText } from "@/lib/fetchers/types";
import { normaliseTerm } from "@/lib/match";
import { pollAll, pollSource } from "@/lib/poll";
import {
  AUTOBLOCK_COOKIE,
  AUTOREAD_COOKIE,
  DEFAULT_FONT_SIZE,
  FONT_COOKIE,
  getFontSize,
  isTheme,
  setBlockCookie,
  stepFontSize,
  THEME_COOKIE,
  THUMBS_COOKIE,
} from "@/lib/prefs";

function revalidateAll() {
  revalidatePath("/");
  revalidatePath("/saved");
  revalidatePath("/settings");
}

/* ---------- appearance ---------- */

export async function setTheme(formData: FormData) {
  const theme = formData.get("theme");
  if (!isTheme(theme)) return;
  const jar = await cookies();
  if (theme === "system") jar.delete(THEME_COOKIE);
  else
    jar.set(THEME_COOKIE, theme, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  revalidatePath("/", "layout");
}

export async function adjustFontSize(formData: FormData) {
  const delta = Number(formData.get("delta"));
  if (!Number.isFinite(delta)) return;
  const jar = await cookies();
  const next = stepFontSize(await getFontSize(), delta);
  if (next === DEFAULT_FONT_SIZE) jar.delete(FONT_COOKIE);
  else
    jar.set(FONT_COOKIE, String(next), {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  revalidatePath("/", "layout");
}

export async function toggleThumbnails(formData: FormData) {
  const jar = await cookies();
  if (formData.get("show") === "true") jar.delete(THUMBS_COOKIE);
  else
    jar.set(THUMBS_COOKIE, "off", {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  revalidatePath("/", "layout");
}

/* ---------- touch-grass block ---------- */

/** Lock the timeline and Saved pages for BLOCK_MINUTES. No early unlock on purpose; the cookie expires with the block. */
export async function startBlock() {
  setBlockCookie(await cookies(), false);
  revalidatePath("/", "layout");
  redirect("/");
}

/** Turn the read-streak automatic block on or off. */
export async function toggleAutoBlock(formData: FormData) {
  const jar = await cookies();
  if (formData.get("on") === "true") jar.delete(AUTOBLOCK_COOKIE);
  else
    jar.set(AUTOBLOCK_COOKIE, "off", {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  revalidatePath("/settings");
}

/** Turn marking stories read by scrolling past them on or off. */
export async function toggleAutoRead(formData: FormData) {
  const jar = await cookies();
  if (formData.get("on") === "true") jar.delete(AUTOREAD_COOKIE);
  else
    jar.set(AUTOREAD_COOKIE, "off", {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  revalidatePath("/", "layout");
}

/**
 * Read state is kept on the device (see lib/readStore.ts) and pushed here in one batch
 * when the app opens or the sync button is tapped. No revalidation: the client already
 * shows these as read, and a re-render would cost the feed's queries for nothing.
 */
export async function syncReads(ids: number[]) {
  const clean = [...new Set(ids)].filter((n) => Number.isInteger(n) && n > 0);
  if (!clean.length) return 0;
  const db = getDb();
  let n = 0;
  for (let i = 0; i < clean.length; i += 500) {
    const rows = await db
      .update(items)
      .set({ readAt: new Date() })
      .where(and(inArray(items.id, clean.slice(i, i + 500)), isNull(items.readAt)))
      .returning({ id: items.id });
    n += rows.length;
  }
  return n;
}

/**
 * Only called for items the server already knows as read; the device forgets its copy first.
 * The re-render is needed here: the server-rendered card carries readAt, so without it the
 * item would stay dimmed. Rare enough that the extra feed query is fine.
 */
export async function markUnread(id: number) {
  await getDb().update(items).set({ readAt: null }).where(eq(items.id, id));
  revalidatePath("/", "layout");
}

export async function toggleSave(id: number) {
  const db = getDb();
  const [row] = await db
    .select({ savedAt: items.savedAt })
    .from(items)
    .where(eq(items.id, id));
  if (!row) return;
  await db
    .update(items)
    .set({ savedAt: row.savedAt ? null : new Date() })
    .where(eq(items.id, id));
  revalidateAll();
}

/* ---------- keywords ---------- */

export async function addKeyword(formData: FormData) {
  const term = normaliseTerm(String(formData.get("term") ?? ""));
  const kind = formData.get("kind") === "negative" ? "negative" : "favorite";
  if (!term) return;
  await getDb().insert(keywords).values({ term, kind });
  revalidateAll();
}

export async function deleteKeyword(formData: FormData) {
  const id = Number(formData.get("id"));
  if (!id) return;
  await getDb().delete(keywords).where(eq(keywords.id, id));
  revalidateAll();
}

export async function toggleKeyword(formData: FormData) {
  const id = Number(formData.get("id"));
  const enabled = formData.get("enabled") === "true";
  if (!id) return;
  await getDb().update(keywords).set({ enabled }).where(eq(keywords.id, id));
  revalidateAll();
}

/* ---------- sources ---------- */

/** Turn a pasted YouTube channel / Reddit subreddit page into its feed URL. Anything else passes through. */
export async function resolveFeedUrl(input: string): Promise<string> {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return input.trim();
  }
  const host = u.hostname.replace(/^www\./, "");

  if (host === "youtube.com" || host === "m.youtube.com") {
    if (u.pathname.startsWith("/feeds/")) return u.toString();
    const direct = /^\/channel\/(UC[\w-]{20,})/.exec(u.pathname);
    if (direct)
      return `https://www.youtube.com/feeds/videos.xml?channel_id=${direct[1]}`;
    const html = await fetchText(u.toString());
    const id =
      /"channelId":"(UC[\w-]{20,})"/.exec(html)?.[1] ??
      /channel_id=(UC[\w-]{20,})/.exec(html)?.[1];
    if (!id)
      throw new Error("Could not find a channel id on that YouTube page");
    return `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`;
  }

  if (host === "reddit.com" || host === "old.reddit.com") {
    if (u.pathname.endsWith(".rss")) return u.toString();
    const sub = /^\/r\/([\w]+)/.exec(u.pathname)?.[1];
    if (sub) return `https://www.reddit.com/r/${sub}/hot/.rss`;
  }

  return u.toString();
}

export async function addSource(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const rawUrl = String(formData.get("url") ?? "").trim();
  const kind = formData.get("kind") === "scrape" ? "scrape" : "rss";
  if (!name || !rawUrl) return;
  const url = kind === "rss" ? await resolveFeedUrl(rawUrl) : rawUrl;
  const [row] = await getDb()
    .insert(sources)
    .values({ name, url, kind })
    .returning();
  await pollSource(row);
  revalidateAll();
}

export type FoundFeeds = DiscoverResult & {
  /** Feed addresses that are already sources. */
  existing: string[];
  /** True when the model was asked; its one-sentence assumption is in `note`. */
  viaModel?: boolean;
};

/**
 * The fallback when code finds nothing: ask the model which site was meant and where its feeds
 * are, then check its answer the same way as any other candidate. Never throws.
 */
async function findWithModel(input: string, codeNote: string): Promise<DiscoverResult & { viaModel?: boolean }> {
  let suggestion;
  try {
    suggestion = await suggestFeeds(input, codeNote);
  } catch (err) {
    if (!(err instanceof SuggestError)) console.error("suggestFeeds failed", err);
    const why = err instanceof SuggestError ? err.message : "The AI lookup failed.";
    return { feeds: [], note: `${codeNote} ${why}` };
  }
  const feeds: FeedPreview[] = [];
  const seen = new Set<string>();
  const keep = (list: FeedPreview[]) => {
    for (const f of list) {
      if (seen.has(f.url)) continue;
      seen.add(f.url);
      feeds.push(f);
    }
  };
  // The model's addresses first: they answer a named topic. Then whatever the corrected site declares.
  keep(await previewFeeds(suggestion.feeds.filter((u) => parseSiteInput(u))));
  const typed = parseSiteInput(input)?.hostname.replace(/^www\./, "");
  const site = parseSiteInput(suggestion.site);
  if (site && site.hostname.replace(/^www\./, "") !== typed) keep((await discoverFeeds(suggestion.site)).feeds);
  const reason = suggestion.reason || "The AI lookup had no suggestion.";
  return {
    feeds,
    note: feeds.length ? reason : `${reason} None of the suggested addresses turned out to be a working feed.`,
    viaModel: true,
  };
}

/**
 * "Find feeds" on Settings: look a site up by its domain, by code first and with the model
 * only when code finds nothing. Reads only; nothing is stored.
 */
export async function findFeeds(input: string): Promise<FoundFeeds> {
  if (!input.trim()) return { feeds: [], existing: [] };
  let found: DiscoverResult & { viaModel?: boolean } = await discoverFeeds(input);
  if (!found.feeds.length) found = await findWithModel(input, found.note ?? "Nothing found.");
  if (!found.feeds.length) return { ...found, existing: [] };
  // Compared loosely: a source stored as ".../feed" is the same feed as ".../feed/".
  const rows = await getDb().select({ url: sources.url }).from(sources);
  const have = new Set(rows.map((r) => feedKey(r.url)));
  return { ...found, existing: found.feeds.filter((f) => have.has(feedKey(f.url))).map((f) => f.url) };
}

/** Add one feed picked from `findFeeds` and fetch it at once. Returns a one-line outcome. */
export async function addFoundSource(url: string, name: string): Promise<string> {
  const clean = name.trim().slice(0, 80);
  if (!clean || !parseSiteInput(url)) return "That feed could not be added.";
  const db = getDb();
  const all = await db.select({ name: sources.name, url: sources.url }).from(sources);
  const dupe = all.find((r) => feedKey(r.url) === feedKey(url));
  if (dupe) return `Already a source, as "${dupe.name}".`;
  const [row] = await db.insert(sources).values({ name: clean, url, kind: "rss" }).returning();
  const result = await pollSource(row);
  revalidateAll();
  if (result.error) return `Added "${clean}", but the first fetch failed: ${result.error}`;
  return `Added "${clean}": ${result.inserted} ${result.inserted === 1 ? "story" : "stories"} from the last day.`;
}

/** Rename a source and/or change its URL. A changed URL is resolved like addSource and re-fetched at once. */
export async function updateSource(formData: FormData) {
  const id = Number(formData.get("id"));
  const name = String(formData.get("name") ?? "").trim();
  const rawUrl = String(formData.get("url") ?? "").trim();
  if (!id || !name || !rawUrl) return;
  const db = getDb();
  const [current] = await db.select().from(sources).where(eq(sources.id, id));
  if (!current) return;
  const url =
    current.kind === "rss" && rawUrl !== current.url
      ? await resolveFeedUrl(rawUrl)
      : rawUrl;
  const [row] = await db
    .update(sources)
    .set({ name, url })
    .where(eq(sources.id, id))
    .returning();
  if (row && url !== current.url) await pollSource(row);
  revalidateAll();
}

export async function deleteSource(formData: FormData) {
  const id = Number(formData.get("id"));
  if (!id) return;
  await getDb().delete(sources).where(eq(sources.id, id));
  revalidateAll();
}

export async function toggleSource(formData: FormData) {
  const id = Number(formData.get("id"));
  const enabled = formData.get("enabled") === "true";
  if (!id) return;
  await getDb().update(sources).set({ enabled }).where(eq(sources.id, id));
  revalidateAll();
}

export async function fetchNow(formData: FormData) {
  const id = Number(formData.get("id"));
  if (!id) return;
  const [row] = await getDb().select().from(sources).where(eq(sources.id, id));
  if (row) await pollSource(row);
  revalidateAll();
}

/** "fetch all now" on Settings: the same run as the cron. Returns a one-line summary for the button. */
export async function fetchAllNow(): Promise<string> {
  const { results } = await pollAll();
  revalidateAll();
  const inserted = results.reduce((n, r) => n + r.inserted, 0);
  const failed = results.filter((r) => r.error).length;
  return [
    `${results.length} ${results.length === 1 ? "source" : "sources"} fetched`,
    `${inserted} new ${inserted === 1 ? "story" : "stories"}`,
    ...(failed ? [`${failed} failed (see the red lines below)`] : []),
  ].join(", ");
}
