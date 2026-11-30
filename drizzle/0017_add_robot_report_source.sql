-- The Robot Report: robotics industry news (industrial, warehouse, humanoid) with summaries.
-- About two stories a day; the feed holds 15 entries covering about nine days.
-- Skips the URL if already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('The Robot Report', 'https://www.therobotreport.com/feed/')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
