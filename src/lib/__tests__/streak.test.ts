import { describe, expect, it } from "vitest";
import { nextStreak, STREAK_GAP_MINUTES } from "../prefs";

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
