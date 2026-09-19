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
  const until = Date.now() + BLOCK_MINUTES * 60_000;
  jar.set(BLOCK_COOKIE, auto ? `${until}:auto` : String(until), {
    path: "/",
    maxAge: BLOCK_MINUTES * 60,
    sameSite: "lax",
  });
}

/* ---------- read streak → automatic block ---------- */

/** Opening more than STREAK_LIMIT stories with under STREAK_GAP_MINUTES between each triggers the block. */
export const STREAK_COOKIE = "streak";
export const STREAK_LIMIT = 10;
export const STREAK_GAP_MINUTES = 10;
export const AUTOBLOCK_COOKIE = "autoblock";

/** The automatic block is on unless the cookie says "off". */
export async function getAutoBlock(): Promise<boolean> {
  return (await cookies()).get(AUTOBLOCK_COOKIE)?.value !== "off";
}

/** Pure streak arithmetic: the new count after a read at `now`, given the previous cookie value. */
export function nextStreak(previous: string | undefined, now: number): number {
  const [count, last] = (previous ?? "").split(":").map(Number);
  const continues =
    Number.isFinite(count) &&
    Number.isFinite(last) &&
    now - last < STREAK_GAP_MINUTES * 60_000;
  return continues ? count + 1 : 1;
}

/** Count one opened story. Returns true when this read tipped the streak over the limit and started a block. */
export function recordRead(jar: Jar): boolean {
  if (jar.get(AUTOBLOCK_COOKIE)?.value === "off" || jar.get(BLOCK_COOKIE))
    return false;
  const now = Date.now();
  const count = nextStreak(jar.get(STREAK_COOKIE)?.value, now);
  if (count > STREAK_LIMIT) {
    jar.delete(STREAK_COOKIE);
    setBlockCookie(jar, true);
    return true;
  }
  jar.set(STREAK_COOKIE, `${count}:${now}`, {
    path: "/",
    maxAge: STREAK_GAP_MINUTES * 60,
    sameSite: "lax",
  });
  return false;
}
