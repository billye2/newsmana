import type { ItemMeta, Source } from "@/db/schema";

export type RawItem = {
  url: string;
  title: string;
  summary?: string;
  publishedAt?: Date;
  meta?: ItemMeta;
};

/** The seam: every source kind implements this. Adding a scraper means adding one Fetcher. */
export type Fetcher = (source: Source) => Promise<RawItem[]>;

export const USER_AGENT = "toolmana/0.1 (+personal news reader; contact via repo)";

export async function fetchText(url: string, accept = "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.5, */*;q=0.1"): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: accept },
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.text();
}
