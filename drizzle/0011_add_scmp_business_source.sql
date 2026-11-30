-- South China Morning Post's Business feed: its markets, banking and finance, companies, China
-- business and commodities coverage in one feed, with summaries and thumbnails. SCMP has no
-- separate finance feed, and its "Money & Wealth" feed is weeks stale. Skips the URL if present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('SCMP Business', 'https://www.scmp.com/rss/92/feed')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
