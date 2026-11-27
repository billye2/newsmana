-- Dow Jones feeds tag links with ?mod=<feed name>, so one article fetched from two WSJ feeds
-- was stored twice. The canonicaliser now drops that tag; bring stored rows in line so the
-- next fetch does not store every current WSJ and MarketWatch story a second time.
-- First remove the later copy wherever two rows would end up with the same address.
DELETE FROM "items" a
USING "items" b
WHERE a."id" <> b."id"
  AND a."canonical_url" ~ '^https://([a-z0-9-]+\.)*(wsj|marketwatch|barrons)\.com/[^?#]*\?mod=[^&#]*$'
  AND regexp_replace(a."canonical_url", '\?mod=[^&#]*$', '') = regexp_replace(b."canonical_url", '\?mod=[^&#]*$', '')
  -- keep the untagged row if there is one, otherwise the earliest tagged row
  AND (b."canonical_url" !~ '\?mod=[^&#]*$' OR b."id" < a."id");
--> statement-breakpoint
UPDATE "items"
SET "canonical_url" = regexp_replace("canonical_url", '\?mod=[^&#]*$', '')
WHERE "canonical_url" ~ '^https://([a-z0-9-]+\.)*(wsj|marketwatch|barrons)\.com/[^?#]*\?mod=[^&#]*$';
