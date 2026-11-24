-- Paywalled finance and business outlets, wanted for their headlines and feed summaries:
-- company news, deals and economy coverage. Skips any URL already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('WSJ US Business', 'https://feeds.content.dowjones.io/public/rss/WSJcomUSBusiness'),
  ('WSJ Economy', 'https://feeds.content.dowjones.io/public/rss/socialeconomyfeed'),
  ('FT Companies', 'https://www.ft.com/companies?format=rss'),
  ('FT Lex', 'https://www.ft.com/lex?format=rss'),
  ('FT Alphaville', 'https://www.ft.com/alphaville?format=rss'),
  ('Bloomberg Economics', 'https://feeds.bloomberg.com/economics/news.rss'),
  ('Bloomberg Industries', 'https://feeds.bloomberg.com/industries/news.rss'),
  ('The Economist Business', 'https://www.economist.com/business/rss.xml'),
  ('NYT DealBook', 'https://rss.nytimes.com/services/xml/rss/nyt/Dealbook.xml'),
  ('Fortune', 'https://fortune.com/feed/'),
  ('Investor''s Business Daily', 'https://www.investors.com/feed/')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
