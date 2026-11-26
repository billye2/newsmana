-- AP's own feeds sit behind a bot check, so AP business coverage comes through a Google News
-- search feed limited to apnews.com headlines with market and economy words in the title.
-- Headlines only; links pass through news.google.com. Skips the URL if already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('AP Business', 'https://news.google.com/rss/search?q=site%3Aapnews.com+%28intitle%3Astocks+OR+intitle%3A%22Wall+Street%22+OR+intitle%3Amarkets+OR+intitle%3Aeconomy+OR+intitle%3Aeconomic+OR+intitle%3Ainflation+OR+intitle%3AFed+OR+intitle%3A%22Federal+Reserve%22+OR+intitle%3Atariffs+OR+intitle%3Aearnings+OR+intitle%3Ajobs+OR+intitle%3Aprices+OR+intitle%3Arates+OR+intitle%3Aoil+OR+intitle%3Adollar+OR+intitle%3Amerger+OR+intitle%3ACEO+OR+intitle%3Acompany%29+when%3A1d&hl=en-US&gl=US&ceid=US%3Aen')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
