import { count } from "drizzle-orm";
import { getDb } from "./index";
import { keywords, sources, type NewKeyword, type NewSource } from "./schema";

export const SEED_SOURCES: NewSource[] = [
  { kind: "rss", name: "NYT Top Stories", url: "https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml" },
  { kind: "rss", name: "NYT Technology", url: "https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml" },
  { kind: "rss", name: "Hacker News", url: "https://hnrss.org/frontpage" },
  { kind: "rss", name: "XDA", url: "https://www.xda-developers.com/feed/" },
  { kind: "rss", name: "r/technology", url: "https://www.reddit.com/r/technology/hot/.rss", config: { subreddit: "technology" } },
  { kind: "rss", name: "r/Android", url: "https://www.reddit.com/r/Android/hot/.rss", config: { subreddit: "Android" } },
  { kind: "rss", name: "r/programming", url: "https://www.reddit.com/r/programming/hot/.rss", config: { subreddit: "programming" } },
  { kind: "rss", name: "Fireship", url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCsBjURrPoezykLs9EqgamOA", config: { channelId: "UCsBjURrPoezykLs9EqgamOA" } },
  { kind: "rss", name: "Marques Brownlee", url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCBJycsmduvYEL83R_U4JriQ", config: { channelId: "UCBJycsmduvYEL83R_U4JriQ" } },
  { kind: "rss", name: "Claude Code changelog", url: "https://code.claude.com/docs/en/changelog/rss.xml" },
  { kind: "rss", name: "Codex changelog", url: "https://developers.openai.com/codex/changelog/rss.xml" },
];

export const SEED_KEYWORDS: NewKeyword[] = [
  { term: "Claude Code", kind: "favorite" },
  { term: "Codex", kind: "favorite" },
  { term: "Antigravity", kind: "favorite" },
];

/** Idempotent: only seeds when the sources table is empty. Called from the cron route and settings page. */
export async function ensureSeeded(): Promise<boolean> {
  const db = getDb();
  const [{ n }] = await db.select({ n: count() }).from(sources);
  if (Number(n) > 0) return false;
  await db.insert(sources).values(SEED_SOURCES);
  await db.insert(keywords).values(SEED_KEYWORDS);
  return true;
}

if (process.argv[1]?.endsWith("seed.ts")) {
  ensureSeeded().then((did) => {
    console.log(did ? "seeded" : "already seeded, nothing done");
  });
}
