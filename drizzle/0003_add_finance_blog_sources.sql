-- Blogs from the Blogs column of finviz.com/news.ashx (as listed 2026-11-23), one feed each.
-- Angry Bear is on that page too but answers 403 to feed requests. Skips any URL already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('Zero Hedge', 'https://cms.zerohedge.com/fullrss2.xml'),
  ('Seeking Alpha', 'https://seekingalpha.com/feed.xml'),
  ('Mish Talk', 'https://mishtalk.com/feed/'),
  ('The Big Picture', 'https://ritholtz.com/feed'),
  ('Abnormal Returns', 'https://abnormalreturns.com/feed/'),
  ('Real Investment Advice', 'https://realinvestmentadvice.com/feed'),
  ('The Capital Spectator', 'https://www.capitalspectator.com/feed/'),
  ('Capital Flows', 'https://www.capitalflowsresearch.com/feed'),
  ('TKer', 'https://www.tker.co/feed'),
  ('MBI Deep Dives', 'https://mbideepdives.substack.com/feed'),
  ('Klement on Investing', 'https://klementoninvesting.substack.com/feed'),
  ('Howard Lindzon', 'https://rss.beehiiv.com/feeds/pcI9VICftZ.xml'),
  ('Hermit Research', 'https://www.hermitresearch.com/feed'),
  ('Exponential View', 'https://www.exponentialview.co/feed'),
  ('Daily Reckoning', 'https://dailyreckoning.com/feed'),
  ('ChartStorm', 'https://www.chartstorm.info/feed'),
  ('App Economy Insights', 'https://www.appeconomyinsights.com/feed'),
  ('The Transcript', 'https://thetranscript.substack.com/feed'),
  ('The Bear Cave', 'https://thebearcave.substack.com/feed'),
  ('Stratechery', 'https://stratechery.com/feed'),
  ('Doomberg', 'https://newsletter.doomberg.com/feed'),
  ('Behavioral Value Investor', 'https://newsletter.behavioralvalueinvestor.com/feed'),
  ('Net Interest', 'https://www.netinterest.co/feed'),
  ('Fallond Picks', 'https://www.markets.fallondpicks.com/feeds/posts/default'),
  ('Commodity Context', 'https://www.commoditycontext.com/feed')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
