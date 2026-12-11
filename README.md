# Newsmana

Single-user news reader. Pulls RSS/Atom feeds into one timeline, floats items that match
favorite keywords to the top, hides items that match negative keywords, and runs on Vercel
with a cron that polls every 12 hours.

Production: https://newsmana.vercel.app (the old address `toolmana.vercel.app` redirects there;
Vercel Authentication on every deployment, sign in
with the Vercel account).

<p>
  <a href="docs/screenshots/feed-light.png"><img src="docs/screenshots/feed-light.png" alt="The feed in light mode on an iPhone-sized screen" width="260"></a>
  <a href="docs/screenshots/feed-dark.png"><img src="docs/screenshots/feed-dark.png" alt="The feed in dark mode" width="260"></a>
  <a href="docs/screenshots/settings-light.png"><img src="docs/screenshots/settings-light.png" alt="The settings page" width="260"></a>
</p>

## Run your own

This is built for one reader, with no accounts or sign-up: whoever can open the site can read
and change everything. To run a copy for yourself:

1. Fork the repository and create a Vercel project from it.
2. Add Neon Postgres from the Vercel Marketplace; it sets `DATABASE_URL`. The tables and the
   starting sources are created by the migrations during the first build.
3. Add `CRON_SECRET` (any long random string) in the project's environment variables.
4. Turn on Vercel Authentication (Deployment Protection) for all deployments. This is the only
   lock on the app.
5. Optional: add `ANTHROPIC_API_KEY` to turn on the AI half of "find feeds".
6. Deploy, open `/settings`, and press "fetch all now".

The migrations carry the author's own source list (mostly finance and markets) and keywords.
Delete what you do not want in Settings and add your own with the "find feeds" box. The cron
in `vercel.ts` runs every 12 hours; check that your Vercel plan allows that schedule.

## Features

- Merged timeline across all sources with a source chip filter (collapsed into one pill on
  phones), unread/all toggle, mark read on click, mark-all-read, auto-read (a story is marked read when its ✓ bar
  scrolls off the top; it stays dimmed in place until the next load; Settings switch), an opened story likewise stays dimmed in place instead of leaving the list (only the ✓ bar and mark-all-read remove a story at once), and a full-width ✓ bar under each story that either
  thumb can reach. New stories can no longer be saved; ones saved earlier stay on the Saved
  page with a ★ to unsave. That page has no menu link any more; it is still at `/saved`.
- Each story shows its feed summary in full under the headline (up to the 1,000 characters
  stored per item), so most posts can be judged and marked read without opening them.
- Listen: a "listen 20" button in the feed header hands the next twenty unread stories in the
  current view (matched first; each as its headline, then its summary) to the share sheet as a
  text file named like `newsmana-2026-12-07.txt`, so a read-aloud app such as Speech Central
  can speak them. Twenty at a time because the whole feed is about two hours of speech. Once the
  share goes through, those twenty are marked read and leave the list, so the next tap sends the
  next twenty; closing the share sheet without picking an app marks nothing. Dimmed and hidden
  stories are left out. Where the browser cannot share files it shares plain text, and without
  a share sheet it copies the text to the clipboard.
- Read state is kept on the device (IndexedDB), so a click costs no database query. Pending
  reads are pushed to the server in one batch when the app opens or returns to the foreground,
  or right away with the "sync N" button, which sits in the pinned menu next to Settings and in the feed header. That button also removes the dimmed (already read) stories from the list; when a background sync got there first it reads "clear N read" and only does the removing. Clearing keeps your place: the first unread story on screen stays where it is while the dimmed ones above it go (the scroll is corrected by the height removed, which iPhone Safari does not do by itself). A new browser starts from the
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
- Find feeds by site (Settings, top of Sources): type a domain such as `electrek.co` and the
  app looks for its feeds. It reads the home page for declared feeds (`<link rel="alternate">`),
  then tries the usual addresses (`/feed/`, `/rss`, `/rss.xml`, `/atom.xml`, `/feed.xml`,
  `/index.xml`). Every candidate is fetched and parsed; only real feeds are listed, each with
  its story count, how many are from the last day, three sample headlines and warnings (empty,
  stale, headlines only, or covering less than one 12-hour poll). One tap adds a feed under an
  editable name and fetches it at once. A feed that is already a source is marked as such,
  also when the stored address differs only by `www.` or a trailing slash. Sources added this way live in the database only, not
  in a migration.
- AI lookup: when the plain lookup finds nothing (a misspelled domain, a site name, a name plus
  a topic such as `scmp business`, a feed at an unusual address), Claude Haiku 5.5 is asked
  which site was meant and where its feeds are. Its answer is treated as a guess: each address
  goes through the same fetch-and-parse check, and the line above the results says what it
  assumed. It needs `ANTHROPIC_API_KEY` in Vercel; without the key the plain lookup still
  works and the page says the AI lookup is off.
- "fetch all now" at the top of Settings first syncs this device's read stories (so ones read by scrolling past leave the list), then polls every enabled source in one go (the same run as
  the cron) and reports how many sources were fetched, how many stories were new, and how many
  failed.
- Appearance: theme (system/light/dark), text size (14-22px; headlines, summaries and menus all scale with it), thumbnails on/off. Light mode is a cool grey ("Mist", `#eceef1`) with cool-tinted greys, not white or cream; matched stories and highlighted keywords are soft blue there, not yellow. Stored in cookies per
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
- CarNewsChina and Barchart (migration `0010`): carnewschina.com's feed (Chinese car industry
  and EV news, with summaries) and Barchart's authors feed (its own writers' market stories,
  headlines only; Barchart's `/news/rss` answers an empty 202). Both feeds list only 10-15
  entries, most of them from the last day, so some stories can roll out between two 12-hour
  runs (see Known limits).
- SCMP Business (migration `0011`): the South China Morning Post's Business feed
  (`scmp.com/rss/92/feed`), which carries its markets, banking and finance, companies, China
  business and commodities stories with summaries. SCMP has no separate finance feed. A few
  entries are sponsored pieces (links under `/presented/` or `/native/`).
- SCMP economy feeds (migration `0012`): SCMP Global Economy (`/rss/12/feed`) and SCMP China
  Economy (`/rss/318421/feed`), both with summaries. They barely overlap with SCMP Business
  but about half of each is also in the other. A story carried by more than one SCMP feed is
  stored once (same URL) and stays under whichever source fetched it first, so the per-source
  chips undercount the later one.
- Benzinga (migration `0013`): its Top Stories feed (`benzinga.com/feed`), stock and market
  stories with summaries, 25 entries at a time. The section feeds (`/news/feed`,
  `/markets/feed`) answer 403.
- Investing.com (migration `0014`): its Stock Market News (`/rss/news_25.rss`) and Economy News
  (`/rss/news_14.rss`) feeds, headlines only. Each feed lists only its 10 newest entries, which
  is about 20 minutes of stock stories and about 4 hours of economy ones, so each poll stores a
  sample of what was published since the last one (see Known limits). The All News feed
  (`/rss/news.rss`) turns over in minutes and is left out.
- CnEVPost (migration `0015`): `cnevpost.com/feed/`, China EV industry news with summaries.
  The feed holds 50 entries covering about 11 days, so nothing rolls out between polls.
- Electrek (migration `0016`): `electrek.co/feed/`, EV, Tesla and clean-energy news with
  summaries. The feed holds 150 entries covering about two weeks. It includes a daily "Green
  Deals" shopping post; a negative keyword `"Green Deals"` hides those.
- The Robot Report (migration `0017`): `therobotreport.com/feed/`, robotics industry news with
  summaries, about two stories a day.
- Reddit is off: Reddit stopped serving RSS in November 2026 (every feed answers 404), so
  migration `0001` disabled all Reddit sources and the seed no longer adds any. The fetch code
  (one multireddit request per run, subreddit-page pasting) is still in place but has nothing
  to fetch.

## Known limits

- The cron runs every 12 hours but the feed calls itself stale after 6, so the "headlines may
  be behind the market" line shows for about half of each cycle unless "fetch all now" is
  pressed. The 12-hour cadence was chosen to keep Neon compute wakeups down.
- A feed that lists only its latest few dozen entries can roll over between two runs; a story
  published and pushed out inside that gap is never stored. Not measured per source.
- Only identical headlines collapse. The same event reported under different wording by
  several outlets shows once per outlet (fuzzy matching was declined: it can hide different
  stories).
- The AI lookup recalls feed addresses from memory; it has no web search. It fixes typos and
  picks sections well, but for a site whose feed sits at an obscure address it may suggest
  nothing that works. Pasting the feed address into the same box always works.
- Tests cover the pure helpers in `src/lib/` (50 tests). Polling, the timeline query, the
  server actions and the components are untested, and there is no CI: the gates are run by
  hand before a ship.
- No service worker: the app is installable but does not work offline.

## Stack

Next.js 16 (App Router, Server Actions), Tailwind 4, Drizzle ORM on Neon Postgres (Vercel
Marketplace), `fast-xml-parser`, `@anthropic-ai/sdk`, Vitest. Configured through `vercel.ts` (`@vercel/config`).

## Layout

- `src/lib/fetchers/` — the fetcher seam. `rss.ts` handles RSS 2.0 and Atom including
  hnrss, Reddit and YouTube extensions. `scrape.ts` is a v2 stub for sites with no feed
  (first target: antigravity.google/changelog).
- `src/lib/discover.ts` — find a site's feeds from its domain and preview each one.
  `src/lib/suggest.ts` — the Claude Haiku fallback that proposes a domain and feed addresses.
- `src/lib/match.ts` — keyword compile + classify. `src/lib/canonical.ts` — URL dedupe key.
- `src/lib/poll.ts` — fetch all enabled sources, upsert, prune. `src/lib/queries.ts` — timeline.
- `src/lib/dedupe.ts` — one story per headline at read time (its SQL twin is `titleKeySql` in
  `queries.ts`; change both together).
- `src/lib/reads.ts` — pure read-state helpers and `RETENTION_DAYS`, the one constant behind
  the timeline cutoff, the ingest skip, the prune and the on-device read window.
  `src/lib/readStore.ts` — the IndexedDB store behind them and the batched sync.
- `src/lib/listen.ts` — the text handed to a read-aloud app (headline, then summary) and the batch of twenty.
- `src/lib/streak.ts` — the opened-stories streak that triggers the auto-block.
- `src/lib/prefs.ts` — cookie-backed preferences (theme, text size, thumbnails, auto-read,
  auto-block, the block itself).
- `src/components/` — `Timeline` and `ItemCard` (the feed), `SyncButton` (pinned menu and feed
  header), `ListenButton` (shares the next twenty unread stories to a read-aloud app), `ReadSync` (background sync on open and on return to the foreground),
  `FetchAllButton`, `AddByDomain` (find feeds by site), `Blocked` (the countdown screen).
- `src/app/api/cron/poll` — cron entry point, bearer-authenticated with `CRON_SECRET`.
- `src/db/schema.ts` — `sources`, `items`, `keywords`. `src/db/seed.ts` — idempotent seed.

## Environment

Secrets live only in Vercel env (never in local files):

- `DATABASE_URL` — provisioned by the Neon integration.
- `CRON_SECRET` — Vercel sends it as a bearer token to the cron route.
- `ANTHROPIC_API_KEY` — optional; turns on the AI half of "find feeds". Add it with
  `vercel env add ANTHROPIC_API_KEY production` and redeploy. The app calls the Claude API
  directly (official SDK), not Vercel AI Gateway.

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

## License

MIT, see `LICENSE`.
