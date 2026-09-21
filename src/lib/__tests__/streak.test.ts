import { describe, expect, it } from "vitest";
import { nextStreak, STREAK_GAP_MINUTES } from "../streak";

const GAP = STREAK_GAP_MINUTES * 60_000;

describe("read streak", () => {
  it("starts at 1 with no history or a malformed cookie", () => {
    expect(nextStreak(undefined, 1_000_000)).toBe(1);
    expect(nextStreak("garbage", 1_000_000)).toBe(1);
  });

  it("continues when the previous read was under the gap", () => {
    expect(nextStreak(`4:${1_000_000 - GAP + 1}`, 1_000_000)).toBe(5);
  });

  it("resets when the previous read was at or past the gap", () => {
    expect(nextStreak(`9:${1_000_000 - GAP}`, 1_000_000)).toBe(1);
  });
});

describe("block cookie value", () => {
  it("encodes the unlock time and whether the streak started it", async () => {
    const { blockCookieValue, BLOCK_MINUTES } = await import("../streak");
    const until = 1_000_000 + BLOCK_MINUTES * 60_000;
    expect(blockCookieValue(1_000_000, false)).toBe(String(until));
    expect(blockCookieValue(1_000_000, true)).toBe(`${until}:auto`);
  });
});
