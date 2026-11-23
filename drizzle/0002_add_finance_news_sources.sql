-- Finance outlets from the News column of finviz.com/news.ashx, one feed each.
-- Reuters is on that page too but publishes no RSS feed. Skips any URL already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('Bloomberg Markets', 'https://feeds.bloomberg.com/markets/news.rss'),
  ('MarketWatch', 'https://feeds.content.dowjones.io/public/rss/mw_topstories'),
  ('WSJ Markets', 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain'),
  ('CNBC Finance', 'https://www.cnbc.com/id/10000664/device/rss/rss.html'),
  ('Fox Business', 'https://moxie.foxbusiness.com/google-publisher/latest.xml'),
  ('NYT Business', 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml'),
  ('BBC Business', 'https://feeds.bbci.co.uk/news/business/rss.xml'),
  ('Yahoo Finance', 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=%5EGSPC&region=US&lang=en-US')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
