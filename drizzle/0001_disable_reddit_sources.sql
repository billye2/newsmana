-- Reddit stopped serving RSS in November 2026 (every feed now answers 404), so
-- every Reddit source is switched off and its stale error line cleared.
-- The rows are kept, so names and URLs survive if a replacement ever appears.
UPDATE "sources"
SET "enabled" = false, "last_error" = NULL
WHERE "url" ~* '^https?://([a-z0-9-]+\.)?reddit\.com/';
