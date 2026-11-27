import { cookies } from "next/headers";
import { BLOCK_COOKIE, BLOCK_MINUTES, blockCookieValue } from "./streak";

/* ---------- theme ---------- */

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_COOKIE = "theme";

export function isTheme(v: unknown): v is Theme {
  return typeof v === "string" && (THEMES as readonly string[]).includes(v);
}

/** The user's explicit choice, or "system" when unset. Read server-side so the first paint is right. */
export async function getTheme(): Promise<Theme> {
  const v = (await cookies()).get(THEME_COOKIE)?.value;
  return isTheme(v) ? v : "system";
}

/* ---------- thumbnails ---------- */

export const THUMBS_COOKIE = "thumbs";

/** Thumbnails are on unless the cookie says "off". */
export async function getShowThumbnails(): Promise<boolean> {
  return (await cookies()).get(THUMBS_COOKIE)?.value !== "off";
}

/* ---------- font size ---------- */

/** Root font size in px. Every Tailwind size is in rem, so this scales the whole app. */
export const FONT_SIZES = [14, 16, 18, 20, 22] as const;
export const DEFAULT_FONT_SIZE = 16;
export const FONT_COOKIE = "fontsize";

export async function getFontSize(): Promise<number> {
  const v = Number((await cookies()).get(FONT_COOKIE)?.value);
  return (FONT_SIZES as readonly number[]).includes(v) ? v : DEFAULT_FONT_SIZE;
}

/** Step the size up or down within FONT_SIZES; delta 0 resets to the default. */
export function stepFontSize(current: number, delta: number): number {
  if (delta === 0) return DEFAULT_FONT_SIZE;
  const i = FONT_SIZES.indexOf(current as (typeof FONT_SIZES)[number]);
  const next = Math.min(
    FONT_SIZES.length - 1,
    Math.max(0, (i === -1 ? 1 : i) + Math.sign(delta)),
  );
  return FONT_SIZES[next];
}

/* ---------- touch-grass block ---------- */

export { BLOCK_COOKIE, BLOCK_MINUTES, STREAK_GAP_MINUTES, STREAK_LIMIT } from "./streak";

/** Cookie value is "<epoch ms>" for a manual block or "<epoch ms>:auto" for one the read streak triggered. */
export type Block = { until: number; minutesLeft: number; auto: boolean };

/** The active reading block, or null. The cookie expires with the block. */
export async function getBlock(): Promise<Block | null> {
  const [raw, flag] = ((await cookies()).get(BLOCK_COOKIE)?.value ?? "").split(
    ":",
  );
  const until = Number(raw);
  const now = Date.now();
  return Number.isFinite(until) && until > now
    ? {
        until,
        minutesLeft: Math.ceil((until - now) / 60_000),
        auto: flag === "auto",
      }
    : null;
}

type Jar = Awaited<ReturnType<typeof cookies>>;

/** Start a BLOCK_MINUTES block now. The cookie's own expiry is the unlock. */
export function setBlockCookie(jar: Jar, auto: boolean) {
  jar.set(BLOCK_COOKIE, blockCookieValue(Date.now(), auto), {
    path: "/",
    maxAge: BLOCK_MINUTES * 60,
    sameSite: "lax",
  });
}

/* ---------- read streak → automatic block ---------- */

/** The streak itself is counted in the browser (see streak.ts); this cookie only turns it off. */
export const AUTOBLOCK_COOKIE = "autoblock";

/** The automatic block is on unless the cookie says "off". */
export async function getAutoBlock(): Promise<boolean> {
  return (await cookies()).get(AUTOBLOCK_COOKIE)?.value !== "off";
}

/* ---------- auto-read on scroll ---------- */

export const AUTOREAD_COOKIE = "autoread";

/** Scrolling a story's ✓ bar off the top marks it read, unless the cookie says "off". */
export async function getAutoRead(): Promise<boolean> {
  return (await cookies()).get(AUTOREAD_COOKIE)?.value !== "off";
}
