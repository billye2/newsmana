-- South China Morning Post's two economy feeds, added at the user's request. They barely overlap
-- with SCMP Business (3 and 6 shared stories out of 50 when checked) but do overlap with each
-- other; the canonical-URL dedupe keeps one copy. Skips any URL already present.
INSERT INTO "sources" ("kind", "name", "url")
SELECT 'rss', v.name, v.url
FROM (VALUES
  ('SCMP Global Economy', 'https://www.scmp.com/rss/12/feed'),
  ('SCMP China Economy', 'https://www.scmp.com/rss/318421/feed')
) AS v(name, url)
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v.url);
