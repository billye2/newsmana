-- Fills gaps left by the Finviz set: primary sources (Fed, BEA), market coverage in place of
-- Reuters (FT, The Economist) and daily commentary (Money Stuff). Skips any URL already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('Federal Reserve', 'https://www.federalreserve.gov/feeds/press_all.xml'),
  ('BEA', 'https://www.bea.gov/rss/rss.xml'),
  ('FT Markets', 'https://www.ft.com/markets?format=rss'),
  ('The Economist Finance', 'https://www.economist.com/finance-and-economics/rss.xml'),
  ('Money Stuff', 'https://www.bloomberg.com/opinion/authors/ARbTQlRLRjE/matthew-s-levine.rss')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
