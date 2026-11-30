-- CnEVPost: China EV industry news (deliveries, launches, battery makers) with summaries. The
-- feed holds 50 entries covering about 11 days, so nothing rolls out between polls.
-- Skips the URL if already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('CnEVPost', 'https://cnevpost.com/feed/')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
