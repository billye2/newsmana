-- Keyword tune-up after measuring the rules against 400 live stories (2026-11-24).
-- Favorites that were too broad to rank anything: "jensen" (67 of its 74 matches also matched
-- "nvidia"), "technology" (incidental matches only) and "trump" (mostly politics).
DELETE FROM "keywords"
WHERE "kind" = 'favorite' AND lower("term") IN ('jensen', 'technology', 'trump');
--> statement-breakpoint
-- "tariffs" stands in for "trump"; crypto is unwanted; the last two hide Seeking Alpha's
-- transcript and slide-deck posts. Skips any term already present for that kind.
INSERT INTO "keywords" ("term", "kind")
SELECT v.term, v.kind::keyword_kind
FROM (VALUES
  ('tariffs', 'favorite'),
  ('bitcoin', 'negative'),
  ('crypto', 'negative'),
  ('earnings call', 'negative'),
  ('slideshow', 'negative')
) AS v(term, kind)
WHERE NOT EXISTS (
  SELECT 1 FROM "keywords" k WHERE lower(k."term") = v.term AND k."kind" = v.kind::keyword_kind
);
