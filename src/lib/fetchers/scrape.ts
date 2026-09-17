import type { Fetcher } from "./types";

/**
 * v2: homepage/changelog scraper. First target is antigravity.google/changelog
 * (Astro, server-rendered, one <h3> and one "Month D, YYYY" date per entry).
 */
export const fetchScrape: Fetcher = async (source) => {
  throw new Error(`Scraping is not implemented yet (source "${source.name}")`);
};
