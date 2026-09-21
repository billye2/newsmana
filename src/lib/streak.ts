/**
 * Read streak → automatic touch-grass block. Runs in the browser: counting a click here
 * costs no server round trip, and a server action that set a cookie would re-render the
 * feed (two Neon queries) on every click. The block itself is still a cookie the server
 * honours (see prefs.ts getBlock), so the enforcement path is unchanged.
 */

export const BLOCK_COOKIE = "blockuntil";
export const BLOCK_MINUTES = 30;

/** Opening more than STREAK_LIMIT stories with under STREAK_GAP_MINUTES between each triggers the block. */
export const STREAK_LIMIT = 10;
export const STREAK_GAP_MINUTES = 10;
const STREAK_KEY = "streak";

/** Pure streak arithmetic: the new count after a read at `now`, given the previous stored value. */
export function nextStreak(previous: string | undefined | null, now: number): number {
  const [count, last] = (previous ?? "").split(":").map(Number);
  const continues =
    Number.isFinite(count) &&
    Number.isFinite(last) &&
    now - last < STREAK_GAP_MINUTES * 60_000;
  return continues ? count + 1 : 1;
}

/** Cookie value for a block starting at `now`; "<epoch ms>:auto" marks one the streak triggered. */
export function blockCookieValue(now: number, auto: boolean): string {
  const until = now + BLOCK_MINUTES * 60_000;
  return auto ? `${until}:auto` : String(until);
}

/**
 * Count one opened story on this device. Returns true when this read tipped the streak over
 * the limit and the block cookie was set; the caller should then refresh the route.
 * Browser only.
 */
export function recordOpen(now = Date.now()): boolean {
  let previous: string | null = null;
  try {
    previous = localStorage.getItem(STREAK_KEY);
  } catch {}
  const count = nextStreak(previous, now);
  if (count > STREAK_LIMIT) {
    try {
      localStorage.removeItem(STREAK_KEY);
    } catch {}
    document.cookie = `${BLOCK_COOKIE}=${blockCookieValue(now, true)}; path=/; max-age=${BLOCK_MINUTES * 60}; samesite=lax`;
    return true;
  }
  try {
    localStorage.setItem(STREAK_KEY, `${count}:${now}`);
  } catch {}
  return false;
}
