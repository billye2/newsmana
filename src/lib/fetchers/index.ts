import type { Source } from "@/db/schema";
import { fetchRss } from "./rss";
import { fetchScrape } from "./scrape";
import type { Fetcher } from "./types";

export const fetchers: Record<Source["kind"], Fetcher> = {
  rss: fetchRss,
  scrape: fetchScrape,
};

export type { Fetcher, RawItem } from "./types";
