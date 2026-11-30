-- Investing.com's Stock Market News and Economy News feeds. Headlines only, and each feed lists
-- just its 10 newest entries (about 20 minutes of stock stories, about 4 hours of economy ones),
-- so a 12-hour poll stores a sample, not the full run. The All News feed turns over in minutes
-- and is mostly "hits 52-week high" and transcript lines, so it is left out.
-- Skips any URL already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('Investing.com Stocks', 'https://www.investing.com/rss/news_25.rss'),
  ('Investing.com Economy', 'https://www.investing.com/rss/news_14.rss')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
