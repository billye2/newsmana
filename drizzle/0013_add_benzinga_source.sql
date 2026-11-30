-- Benzinga's Top Stories feed: stock and market stories with summaries. Its section feeds
-- (/news/feed, /markets/feed) answer 403 to feed requests, so this is the one feed that works.
-- Skips the URL if already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('Benzinga', 'https://www.benzinga.com/feed')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
