import { cookies } from "next/headers";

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

export const BLOCK_COOKIE = "blockuntil";
export const BLOCK_MINUTES = 30;

export type Block = { until: number; minutesLeft: number };

/** The active reading block (epoch ms + rounded-up minutes left), or null. The cookie expires with the block. */
export async function getBlock(): Promise<Block | null> {
  const until = Number((await cookies()).get(BLOCK_COOKIE)?.value);
  const now = Date.now();
  return Number.isFinite(until) && until > now
    ? { until, minutesLeft: Math.ceil((until - now) / 60_000) }
    : null;
}
