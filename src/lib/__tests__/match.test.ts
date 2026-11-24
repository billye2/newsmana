import { describe, expect, it } from "vitest";
import { classify, compileRules, termToLikePattern, termToRegex } from "../match";

const rules = compileRules([
  { term: "apple", kind: "favorite" },
  { term: '"vision pro"', kind: "favorite" },
  { term: "C++", kind: "favorite" },
  { term: "crypto", kind: "negative" },
]);

describe("termToRegex", () => {
  it("is whole-word and case-insensitive", () => {
    const re = termToRegex("apple")!;
    expect(re.test("Apple ships new Mac")).toBe(true);
    expect(re.test("pineapple")).toBe(false);
    expect(re.test("apples")).toBe(false);
    expect(re.test("(apple)")).toBe(true);
  });
  it("handles phrases with flexible whitespace and quotes stripped", () => {
    const re = termToRegex('"vision pro"')!;
    expect(re.test("The Vision  Pro is back")).toBe(true);
    expect(re.test("vision provider")).toBe(false);
  });
  it("handles terms with punctuation", () => {
    const re = termToRegex("C++")!;
    expect(re.test("Learning C++ in 2026")).toBe(true);
    expect(re.test("C+ +")).toBe(false);
  });
  it("returns null for empty", () => {
    expect(termToRegex('""')).toBeNull();
  });
});

describe("classify", () => {
  it("matches favorites in title", () => {
    expect(classify({ title: "Apple event recap" }, rules)).toEqual({
      status: "matched",
      hits: ["apple"],
    });
  });
  it("matches favorites in summary with html stripped", () => {
    expect(
      classify({ title: "Headset news", summary: "<p>The <b>Vision Pro</b> gets cheaper</p>" }, rules)
        .status,
    ).toBe("matched");
  });
  it("negative wins over favorite", () => {
    expect(classify({ title: "Apple launches crypto wallet" }, rules)).toEqual({
      status: "hidden",
      hits: ["crypto"],
    });
  });
  it("plain when nothing fires", () => {
    expect(classify({ title: "Weather today" }, rules).status).toBe("plain");
  });
});

describe("termToLikePattern", () => {
  it("wraps a word and lets any whitespace sit between the words of a phrase", () => {
    expect(termToLikePattern("nvidia")).toBe("%nvidia%");
    expect(termToLikePattern('"vision  pro"')).toBe("%vision%pro%");
  });
  it("escapes LIKE wildcards in the term", () => {
    expect(termToLikePattern("100%_x")).toBe("%100\\%\\_x%");
  });
  it("is null for an empty term", () => {
    expect(termToLikePattern('""')).toBeNull();
  });
});
