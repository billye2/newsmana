import { describe, expect, it } from "vitest";
import { canonicalUrl } from "../canonical";

describe("canonicalUrl", () => {
  it("strips tracking params, fragment, www and trailing slash", () => {
    expect(
      canonicalUrl("http://www.Example.com/a/b/?utm_source=x&fbclid=y#top"),
    ).toBe("https://example.com/a/b");
  });
  it("keeps meaningful params and sorts them", () => {
    expect(canonicalUrl("https://www.youtube.com/watch?v=abc&t=10")).toBe(
      "https://youtube.com/watch?t=10&v=abc",
    );
  });
  it("keeps meaningful fragments so changelog entries stay distinct", () => {
    expect(canonicalUrl("https://code.claude.com/docs/en/changelog#2-1-274")).toBe(
      "https://code.claude.com/docs/en/changelog#2-1-274",
    );
    expect(canonicalUrl("https://example.com/post#comments")).toBe("https://example.com/post");
  });
  it("returns input for garbage", () => {
    expect(canonicalUrl("not a url")).toBe("not a url");
  });
});
