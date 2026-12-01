import { getDb } from "@/db";
import { keywords } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { loadAllSources } from "@/lib/queries";
import {
  BLOCK_MINUTES,
  DEFAULT_FONT_SIZE,
  STREAK_GAP_MINUTES,
  STREAK_LIMIT,
  FONT_SIZES,
  getAutoBlock,
  getAutoRead,
  getBlock,
  getFontSize,
  getShowThumbnails,
  getTheme,
  THEMES,
} from "@/lib/prefs";
import { AddByDomain } from "@/components/AddByDomain";
import { FetchAllButton } from "@/components/FetchAllButton";
import { timeAgo } from "@/lib/time";
import { APP_VERSION } from "@/lib/version";
import {
  addKeyword,
  addSource,
  adjustFontSize,
  deleteKeyword,
  deleteSource,
  fetchNow,
  setTheme,
  startBlock,
  toggleAutoBlock,
  toggleAutoRead,
  toggleKeyword,
  toggleThumbnails,
  toggleSource,
  updateSource,
} from "../actions";

export const dynamic = "force-dynamic";
// Server Actions on this page inherit this; "fetch all now" polls every source in one call.
export const maxDuration = 300;

const btn =
  "rounded border border-zinc-300 px-2 py-0.5 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800";
const btnActive =
  "rounded border border-zinc-900 bg-zinc-900 px-2 py-0.5 text-xs text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900";
const input =
  "rounded border border-zinc-300 bg-transparent px-2 py-1 text-sm dark:border-zinc-700";

export default async function Settings() {
  await ensureSeeded();
  const [srcs, kws, theme, fontSize, showThumbnails, block, autoBlock, autoRead] =
    await Promise.all([
      loadAllSources(),
      getDb().select().from(keywords).orderBy(keywords.term),
      getTheme(),
      getFontSize(),
      getShowThumbnails(),
      getBlock(),
      getAutoBlock(),
      getAutoRead(),
    ]);
  const favorites = kws.filter((k) => k.kind === "favorite");
  const negatives = kws.filter((k) => k.kind === "negative");

  return (
    <div className="space-y-8">
      <section>
        <h1 className="mb-2 text-lg font-semibold">Feeds</h1>
        <FetchAllButton className={btnActive} />
      </section>

      <section>
        <h1 className="mb-2 text-lg font-semibold">Appearance</h1>
        <form action={setTheme} className="flex items-center gap-2">
          {THEMES.map((t) => (
            <button
              key={t}
              name="theme"
              value={t}
              className={t === theme ? btnActive : btn}
              aria-pressed={t === theme}
            >
              {t}
            </button>
          ))}
          <span className="text-xs text-zinc-500">
            {theme === "system"
              ? "following your OS setting"
              : `always ${theme}`}
          </span>
        </form>
        <form action={adjustFontSize} className="mt-2 flex items-center gap-2">
          <button
            name="delta"
            value="-1"
            className={btn}
            disabled={fontSize === FONT_SIZES[0]}
            aria-label="Smaller text"
          >
            A−
          </button>
          <button
            name="delta"
            value="1"
            className={btn}
            disabled={fontSize === FONT_SIZES[FONT_SIZES.length - 1]}
            aria-label="Larger text"
          >
            A+
          </button>
          <span className="text-xs text-zinc-500">
            text size {fontSize}px{fontSize !== DEFAULT_FONT_SIZE && " · "}
            {fontSize !== DEFAULT_FONT_SIZE && (
              <button name="delta" value="0" className="underline">
                reset
              </button>
            )}
          </span>
        </form>
        <form
          action={toggleThumbnails}
          className="mt-2 flex items-center gap-2"
        >
          <input type="hidden" name="show" value={String(!showThumbnails)} />
          <button className={btn}>
            {showThumbnails ? "hide thumbnails" : "show thumbnails"}
          </button>
          <span className="text-xs text-zinc-500">
            thumbnails {showThumbnails ? "on" : "off"}
          </span>
        </form>
      </section>

      <section>
        <h1 className="mb-2 text-lg font-semibold">Reading</h1>
        <form action={toggleAutoRead} className="flex items-center gap-2">
          <input type="hidden" name="on" value={String(!autoRead)} />
          <button className={btn}>
            {autoRead ? "turn off auto-read" : "turn on auto-read"}
          </button>
          <span className="text-xs text-zinc-500">
            auto-read {autoRead ? "on" : "off"}: a story is marked read when
            its ✓ bar scrolls off the top of the feed
          </span>
        </form>
      </section>

      <section>
        <h1 className="mb-2 text-lg font-semibold">Touch grass</h1>
        <p className="mb-3 text-sm text-zinc-500">
          Doomscrolling? Tap once and the timeline and Saved pages are locked
          for {BLOCK_MINUTES} minutes. There is no early unlock.
        </p>
        <form action={startBlock} className="flex items-center gap-2">
          <button className={btnActive} disabled={!!block}>
            block for {BLOCK_MINUTES} minutes
          </button>
          {block && (
            <span className="text-xs text-zinc-500">
              blocked for another {block.minutesLeft} min
            </span>
          )}
        </form>
        <form action={toggleAutoBlock} className="mt-2 flex items-center gap-2">
          <input type="hidden" name="on" value={String(!autoBlock)} />
          <button className={btn}>
            {autoBlock ? "turn off auto-block" : "turn on auto-block"}
          </button>
          <span className="text-xs text-zinc-500">
            auto-block {autoBlock ? "on" : "off"}: opening more than{" "}
            {STREAK_LIMIT} stories in a row (under {STREAK_GAP_MINUTES} min
            apart) starts the same block
          </span>
        </form>
      </section>

      <section>
        <h1 className="mb-2 text-lg font-semibold">Keywords</h1>
        <p className="mb-3 text-sm text-zinc-500">
          Favorites float matching items to the top. Negatives hide them.
          Negative wins. Whole-word, case-insensitive, quote a phrase like{" "}
          <code>&quot;vision pro&quot;</code>.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <KeywordList title="Favorites" rows={favorites} kind="favorite" />
          <KeywordList title="Negatives" rows={negatives} kind="negative" />
        </div>
      </section>

      <section>
        <h1 className="mb-2 text-lg font-semibold">Sources</h1>
        <AddByDomain btn={btn} input={input} />
        <p className="mb-1 text-xs text-zinc-500">
          Or add a feed address you already know:
        </p>
        <form
          action={addSource}
          className="mb-3 flex flex-wrap items-center gap-2"
        >
          <input name="name" placeholder="Name" required className={input} />
          <input
            name="url"
            placeholder="Feed URL, or a YouTube channel / subreddit page"
            required
            className={`${input} min-w-0 flex-1`}
          />
          <select name="kind" className={input} defaultValue="rss">
            <option value="rss">rss</option>
            <option value="scrape" disabled>
              scrape (v2)
            </option>
          </select>
          <button className={btn}>Add</button>
        </form>
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {srcs.map((s) => (
            <li
              key={s.id}
              className={`px-3 py-2 text-sm ${s.enabled ? "" : "opacity-50"}`}
            >
              <form
                action={updateSource}
                className="flex flex-wrap items-center gap-2"
              >
                <input type="hidden" name="id" value={s.id} />
                <input
                  name="name"
                  defaultValue={s.name}
                  required
                  aria-label="Source name"
                  className={`${input} w-40 font-medium`}
                />
                <input
                  name="url"
                  defaultValue={s.url}
                  required
                  aria-label="Feed URL"
                  className={`${input} min-w-0 flex-1 text-xs`}
                />
                <button className={btn}>save</button>
              </form>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="rounded bg-zinc-100 px-1.5 text-xs dark:bg-zinc-800">
                  {s.kind}
                </span>
                <span className="text-xs text-zinc-500">
                  {s.lastFetchedAt
                    ? `fetched ${timeAgo(s.lastFetchedAt)} ago`
                    : "never fetched"}
                </span>
                <span className="ml-auto flex gap-1">
                  <form action={fetchNow}>
                    <input type="hidden" name="id" value={s.id} />
                    <button className={btn}>fetch now</button>
                  </form>
                  <form action={toggleSource}>
                    <input type="hidden" name="id" value={s.id} />
                    <input
                      type="hidden"
                      name="enabled"
                      value={String(!s.enabled)}
                    />
                    <button className={btn}>
                      {s.enabled ? "disable" : "enable"}
                    </button>
                  </form>
                  <form action={deleteSource}>
                    <input type="hidden" name="id" value={s.id} />
                    <button className={`${btn} text-red-600`}>delete</button>
                  </form>
                </span>
              </div>
              {s.lastError && (
                <div className="mt-1 text-xs text-red-600">{s.lastError}</div>
              )}
            </li>
          ))}
        </ul>
      </section>
      <p className="text-xs text-zinc-400">Newsmana v{APP_VERSION}</p>
    </div>
  );
}

function KeywordList({
  title,
  rows,
  kind,
}: {
  title: string;
  rows: (typeof keywords.$inferSelect)[];
  kind: "favorite" | "negative";
}) {
  return (
    <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      <form action={addKeyword} className="mb-2 flex gap-2">
        <input type="hidden" name="kind" value={kind} />
        <input
          name="term"
          placeholder='term or "phrase"'
          required
          className={`${input} min-w-0 flex-1`}
        />
        <button className={btn}>Add</button>
      </form>
      <ul className="space-y-1">
        {rows.length === 0 && <li className="text-xs text-zinc-500">none</li>}
        {rows.map((k) => (
          <li
            key={k.id}
            className={`flex items-center gap-2 text-sm ${k.enabled ? "" : "line-through opacity-50"}`}
          >
            <span className="flex-1">{k.term}</span>
            <form action={toggleKeyword}>
              <input type="hidden" name="id" value={k.id} />
              <input type="hidden" name="enabled" value={String(!k.enabled)} />
              <button className={btn}>{k.enabled ? "off" : "on"}</button>
            </form>
            <form action={deleteKeyword}>
              <input type="hidden" name="id" value={k.id} />
              <button className={`${btn} text-red-600`}>×</button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
