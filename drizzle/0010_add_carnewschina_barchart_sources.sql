-- CarNewsChina (Chinese car industry and EV news, with feed summaries) and Barchart (its own
-- writers' market stories; the feed carries headlines only, no summaries). Barchart's
-- /news/rss answers an empty 202, so this is the authors feed. Skips any URL already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('CarNewsChina', 'https://carnewschina.com/feed/'),
  ('Barchart', 'https://www.barchart.com/news/authors/rss')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
