# Newsmana (repo and Vercel project: toolmana)

Single-user news reader. Pulls RSS/Atom feeds into one timeline, floats items that match
favorite keywords to the top, hides items that match negative keywords, and runs on Vercel
with a cron that polls every 12 hours.

Production: https://toolmana.vercel.app (Vercel Authentication on every deployment, sign in
with the Vercel account).

## Features

- Merged timeline across all sources with a source chip filter (collapsed into one pill on
  phones), unread/all toggle, mark read on click, mark-all-read, auto-read (a story is marked read when its ✓ bar
  scrolls off the top; it stays dimmed in place until the next load; Settings switch), an opened story likewise stays dimmed in place instead of leaving the list (only the ✓ bar and mark-all-read remove a story at once), and a full-width ✓ bar under each story that either
  thumb can reach. New stories can no longer be saved; ones saved earlier stay on the Saved
  page with a ★ to unsave. That page has no menu link any more; it is still at `/saved`.
- Each story shows its feed summary in full under the headline (up to the 1,000 characters
  stored per item), so most posts can be judged and marked read without opening them.
- Read state is kept on the device (IndexedDB), so a click costs no database query. Pending
  reads are pushed to the server in one batch when the app opens or returns to the foreground,
  or right away with the "sync N" button, which sits in the pinned menu next to Settings and in the feed header. That button also removes the dimmed (already read) stories from the list; when a background sync got there first it reads "clear N read" and only does the removing. A new browser starts from the
  server's copy; saves are still written to the server immediately.
- Favorite keywords boost: matches float into a "Matched" group with the term highlighted.
  Negative keywords hide; negative always wins. Hidden items collapse into an expandable
  "N hidden" row so a bad rule is easy to audit.
- The feed shows the newest 400 stories, plus every story in the retention window that a
  favorite matches, so an older match is not lost behind a busy day.
- Matching is whole-word, case-insensitive, on title + feed summary, with quoted phrases
  (`"vision pro"`). It runs at read time, so editing a rule applies to items already stored.
- Settings page: sources (add, rename, change URL, enable/disable, fetch now, delete, last
  error per source) and keywords. Pasting a YouTube channel page or a subreddit page resolves
  to its feed URL.
- "fetch all now" at the top of Settings first syncs this device's read stories (so ones read by scrolling past leave the list), then polls every enabled source in one go (the same run as
  the cron) and reports how many sources were fetched, how many stories were new, and how many
  failed.
- Appearance: theme (system/light/dark), text size, thumbnails on/off. Light mode is a cool grey ("Mist", `#eceef1`) with cool-tinted greys, not white or cream; matched stories and highlighted keywords are soft blue there, not yellow. Stored in cookies per
  browser, rendered server-side so there is no flash.
- Touch grass: a button in Settings locks the timeline and Saved pages for 30 minutes behind a
  countdown. No early unlock; it is a cookie, so it applies to the browser you tapped it in.
- Auto-block: opening more than 10 stories in a row (under 10 minutes apart) starts the same
  30-minute block on its own. Only title clicks count, not the ✓ button or mark-all-read. The
  streak is counted in the browser and sets the block cookie itself, so it never hits the
  database. Can be turned off in Settings.
- Installable: web app manifest plus a newspaper icon (`public/icon.svg`, with PNG fallbacks for
  iOS home screens), so "Add to Home Screen" gets a proper name and icon.
- Dedupe by canonical URL (tracking params stripped, meaningful fragments kept). On top of
  that the feed shows one story per headline (case and punctuation ignored, earliest published
  copy kept), and a story whose headline twin has been read counts as read. Nothing is
  deleted for this; the Saved page is not collapsed. 1-day
  retention (so a stale headline cannot pass for today's market news): unsaved stories
  published more than 24 hours ago leave the timeline, are skipped on
  ingest and are deleted from the database by every full poll, and the on-device read set
  forgets them on the same window. Saved items are kept. The feed says when it was last
  fetched (red past 6 hours, amber in dark mode) and splits each list into Today and Yesterday at local midnight.
- Finance sources (migration `0002`): the outlets in the News column of finviz.com/news.ashx,
  one feed each — Bloomberg Markets, MarketWatch, WSJ Markets, CNBC Finance, Fox Business, NYT
  Business, BBC Business, Yahoo Finance (its S&P 500 headline feed; the general one is gone).
  Reuters is on that page but publishes no feed (see Reuters Business below).
- Finance blogs (migration `0003`): 25 blogs from the Blogs column of the same Finviz page (Zero
  Hedge, Seeking Alpha, Mish Talk, The Big Picture, Stratechery and others; the full list is in
  the migration). Angry Bear is listed there but answers 403 to feed requests.
- Gap fillers (migration `0004`): Federal Reserve press releases, BEA releases, FT Markets, The
  Economist's finance section and Matt Levine's Money Stuff. No crypto sources, by choice.
- Paywalled outlets (migration `0005`), kept for headlines and feed summaries only: WSJ US
  Business and Economy, FT Companies, Lex and Alphaville, Bloomberg Economics and Industries,
  The Economist Business, NYT DealBook, Fortune, Investor's Business Daily.
- AP Business (migration `0007`): AP's own feeds answer with a bot check, so this is a Google
  News search feed of apnews.com headlines with market and economy words in the title.
  Headlines only, no summaries; links pass through news.google.com.
- Reuters Business (migration `0009`): Reuters publishes no feed, so this is a Google News
  search feed of the last day's stories under reuters.com/markets and reuters.com/business,
  with stock quote pages excluded. Headlines only; links pass through news.google.com.
- Reddit is off: Reddit stopped serving RSS in November 2026 (every feed answers 404), so
  migration `0001` disabled all Reddit sources and the seed no longer adds any. The fetch code
  (one multireddit request per run, subreddit-page pasting) is still in place but has nothing
  to fetch.

## Stack

Next.js 16 (App Router, Server Actions), Tailwind 4, Drizzle ORM on Neon Postgres (Vercel
Marketplace), `fast-xml-parser`, Vitest. Configured through `vercel.ts` (`@vercel/config`).

## Layout

- `src/lib/fetchers/` — the fetcher seam. `rss.ts` handles RSS 2.0 and Atom including
  hnrss, Reddit and YouTube extensions. `scrape.ts` is a v2 stub for sites with no feed
  (first target: antigravity.google/changelog).
- `src/lib/match.ts` — keyword compile + classify. `src/lib/canonical.ts` — URL dedupe key.
- `src/lib/poll.ts` — fetch all enabled sources, upsert, prune. `src/lib/queries.ts` — timeline.
- `src/lib/prefs.ts` — cookie-backed appearance preferences.
- `src/app/api/cron/poll` — cron entry point, bearer-authenticated with `CRON_SECRET`.
- `src/db/schema.ts` — `sources`, `items`, `keywords`. `src/db/seed.ts` — idempotent seed.

## Environment

Secrets live only in Vercel env (never in local files):

- `DATABASE_URL` — provisioned by the Neon integration.
- `CRON_SECRET` — Vercel sends it as a bearer token to the cron route.

## Develop

```bash
npm install
DATABASE_URL='<from the Vercel dashboard>' npm run dev   # inline for this command only
npm test            # vitest
npm run lint
npx tsc --noEmit
npm run db:generate # after editing src/db/schema.ts → new SQL in drizzle/
```

Migrations are applied during the Vercel build (`npm run db:migrate && next build`, see
`vercel.ts`). The seed runs automatically when the sources table is empty.

## Versioning

Same scheme as scanmana and taskmana-mobile: each segment counts 0-9 (`1.0.9` → `1.1.0`).
`npm run bump` advances `package.json` and the version line at the bottom of `/settings`
(`src/lib/version.ts`) together, and a test fails if they ever disagree. The release commit
title carries `(x.y.z)`. No git tags. The settings footer is how you check what a device runs.
Baseline `1.0.0` stamped 2026-09-17.

## Ship

The Vercel project is not git-connected; a push does not deploy.

```bash
git push origin main
vercel deploy --prod --yes
```

Verify with `vercel curl /settings` (bypasses deployment protection) and check every source
shows "fetched … ago" with no red error line.
