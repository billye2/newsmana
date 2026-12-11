import { describe, expect, it } from "vitest";
import { LISTEN_BATCH, listenBatch, listenFileName, listenScript } from "../listen";

describe("read-aloud script", () => {
  it("puts each headline before its summary, stories apart by a blank line", () => {
    expect(
      listenScript([
        { title: "Fed holds rates", summary: "The committee voted 9-3." },
        { title: "Oil slips", summary: "Brent fell 2%." },
      ]),
    ).toBe("Fed holds rates.\nThe committee voted 9-3.\n\nOil slips.\nBrent fell 2%.");
  });

  it("keeps a headline's own closing punctuation", () => {
    expect(listenScript([{ title: "Is the rally over?", summary: null }])).toBe("Is the rally over?");
  });

  it("leaves out a missing summary or one that only repeats the headline", () => {
    expect(
      listenScript([
        { title: "Oil slips", summary: null },
        { title: "Gold up", summary: "  gold UP " },
      ]),
    ).toBe("Oil slips.\n\nGold up.");
  });

  it("flattens line breaks and skips stories without a headline", () => {
    expect(
      listenScript([
        { title: "  ", summary: "orphan" },
        { title: "Two\nlines", summary: "a\n\n b" },
      ]),
    ).toBe("Two lines.\na b");
  });

  it("hands over ten stories at a time, from the top of the list", () => {
    const ids = Array.from({ length: 25 }, (_, i) => i);
    expect(LISTEN_BATCH).toBe(10);
    expect(listenBatch(ids)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(listenBatch(ids.slice(20))).toEqual([20, 21, 22, 23, 24]);
    expect(listenBatch([])).toEqual([]);
  });

  it("names the file by local date", () => {
    expect(listenFileName(new Date(2026, 11, 7))).toBe("newsmana-2026-12-07.txt");
  });
});
