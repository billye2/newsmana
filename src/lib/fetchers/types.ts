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

export const USER_AGENT = "newsmana/1.0 (+personal news reader; contact via repo)";

const ACCEPT = "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.5, */*;q=0.1";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET with a real User-Agent, a 20s timeout, and three retries on 429/5xx honouring Retry-After (10s, 20s, 30s otherwise). */
export async function fetchText(url: string, attempt = 0): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: ACCEPT },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch (err) {
    // DNS/TLS/reset/timeout: "fetch failed" from undici. Retry these the same way as a 5xx.
    if (attempt < 3) {
      await sleep(10_000 * (attempt + 1));
      return fetchText(url, attempt + 1);
    }
    throw new Error(`${err instanceof Error ? err.message : String(err)} (${url})`);
  }
  if ((res.status === 429 || res.status >= 500) && attempt < 3) {
    const retryAfter = Number(res.headers.get("retry-after"));
    const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 10_000 * (attempt + 1);
    await sleep(Math.min(wait, 30_000));
    return fetchText(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.text();
}
