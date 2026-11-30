-- Electrek: EV, Tesla and clean-energy news with summaries. The feed holds 150 entries covering
-- about two weeks, so nothing rolls out between polls. Skips the URL if already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('Electrek', 'https://electrek.co/feed/')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
