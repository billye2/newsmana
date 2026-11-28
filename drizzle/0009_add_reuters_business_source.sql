-- Reuters publishes no feed, so its business coverage comes through a Google News search feed
-- of the last day's stories under reuters.com/markets and reuters.com/business. The "Latest
-- News" exclusion drops stock quote pages. Headlines only; links pass through news.google.com.
-- Skips the URL if already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('Reuters Business', 'https://news.google.com/rss/search?q=site%3Areuters.com%2Fmarkets+OR+site%3Areuters.com%2Fbusiness+-%22Latest+News%22+when%3A1d&hl=en-US&gl=US&ceid=US%3Aen')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
