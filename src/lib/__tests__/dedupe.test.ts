import { describe, expect, it } from "vitest";
import { dropDuplicateTitles, titleKey } from "../dedupe";

const row = (id: number, title: string, iso: string | null) => ({
  id,
  title,
  publishedAt: iso ? new Date(iso) : null,
});

describe("titleKey", () => {
  it("ignores case, punctuation and spacing", () => {
    expect(titleKey("Global stocks move upward — despite ‘shock’ warning!")).toBe(
      titleKey("global stocks move upward despite shock warning"),
    );
  });
});

describe("dropDuplicateTitles", () => {
  it("keeps the earliest published copy and leaves the order alone", () => {
    const rows = [
      row(3, "Global stocks move upward despite shock warning", "2026-11-26T10:00:00Z"),
      row(2, "A different story about copper prices", "2026-11-26T09:30:00Z"),
      row(1, "Global Stocks Move Upward Despite Shock Warning", "2026-11-26T09:00:00Z"),
    ];
    expect(dropDuplicateTitles(rows).map((r) => r.id)).toEqual([2, 1]);
  });

  it("does not merge short generic headlines", () => {
    const rows = [row(1, "Wrap-up", "2026-11-26T10:00:00Z"), row(2, "Wrap up", "2026-11-26T09:00:00Z")];
    expect(dropDuplicateTitles(rows)).toHaveLength(2);
  });
});
