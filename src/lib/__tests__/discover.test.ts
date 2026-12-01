import { describe, expect, it } from "vitest";
import { candidateUrls, feedKey, feedLinksFromHtml, parseSiteInput, summariseFeed } from "../discover";

describe("parseSiteInput", () => {
  it("accepts a bare domain, a domain with a path and a full URL", () => {
    expect(parseSiteInput("electrek.co")?.toString()).toBe("https://electrek.co/");
    expect(parseSiteInput(" www.scmp.com/rss ")?.toString()).toBe("https://www.scmp.com/rss");
    expect(parseSiteInput("http://example.org/a?b=1")?.toString()).toBe("http://example.org/a?b=1");
  });

  it("rejects names, local hosts, IP addresses and other schemes", () => {
    for (const bad of ["", "south china morning post", "localhost", "localhost:3000", "10.0.0.1", "ftp://x.com", "javascript:alert(1)", "https://user:pw@x.com"])
      expect(parseSiteInput(bad), bad).toBeNull();
  });
});

describe("feedLinksFromHtml", () => {
  const html = `
    <link rel="stylesheet" href="/a.css">
    <link rel="alternate" type="application/rss+xml" title="Site » Feed" href="/feed/" />
    <link rel='alternate' type='application/rss+xml' title='Site » Comments Feed' href='https://x.com/comments/feed/'>
    <link href="https://x.com/atom.xml?a=1&amp;b=2" type="application/atom+xml" rel="alternate">
    <link rel="alternate" hreflang="de" href="https://x.com/de/">
    <link rel="alternate" type="application/rss+xml" href="/feed/">`;

  it("keeps declared RSS and Atom feeds, resolved against the page, once each", () => {
    expect(feedLinksFromHtml(html, "https://x.com/news")).toEqual(["https://x.com/feed/", "https://x.com/atom.xml?a=1&b=2"]);
  });
});

describe("candidateUrls", () => {
  it("puts declared feeds before the usual paths and does not repeat one", () => {
    const urls = candidateUrls(new URL("https://x.com/"), '<link rel="alternate" type="application/rss+xml" href="/feed/">');
    expect(urls[0]).toBe("https://x.com/feed/");
    expect(urls.filter((u) => u === "https://x.com/feed/")).toHaveLength(1);
    expect(urls).toContain("https://x.com/rss.xml");
  });

  it("tries a typed page address first", () => {
    expect(candidateUrls(new URL("https://x.com/news/authors/rss"), null)[0]).toBe("https://x.com/news/authors/rss");
  });
});

describe("summariseFeed", () => {
  const now = Date.UTC(2026, 10, 30, 12);
  const at = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000);
  const story = (hoursAgo: number, summary?: string) => ({ url: `https://x.com/${hoursAgo}`, title: `Story ${hoursAgo}`, summary, publishedAt: at(hoursAgo) });

  it("counts the last day and raises no warning for a healthy feed", () => {
    const p = summariseFeed("https://x.com/feed/", "X", [1, 5, 30, 60, 90].map((h) => story(h, "s")), now);
    expect(p).toMatchObject({ title: "X", count: 5, last24h: 2, withSummaries: 5, warnings: [] });
    expect(p.samples).toEqual(["Story 1", "Story 5", "Story 30"]);
  });

  it("warns when the whole feed covers less than one poll interval", () => {
    const p = summariseFeed("https://x.com/feed/", "X", [0.1, 0.2, 0.3, 0.4, 0.5].map((h) => story(h, "s")), now);
    expect(p.warnings.join(" ")).toMatch(/newest 5 stories, about 24 minutes' worth/);
    expect(p.warnings.join(" ")).toMatch(/miss most of them/);
    const sevenHours = summariseFeed("u", "X", [0, 2, 4, 6, 7].map((h) => story(h, "s")), now);
    expect(sevenHours.warnings.join(" ")).toMatch(/about 7 hours' worth: the 12-hour poll will miss some/);
  });

  it("warns about headline-only, quiet, stale and empty feeds", () => {
    expect(summariseFeed("u", "X", [story(1), story(40)], now).warnings).toEqual(["headlines only, no summaries"]);
    expect(summariseFeed("u", "X", [story(30, "s"), story(80, "s")], now).warnings[0]).toMatch(/nothing in the last 24 hours/);
    expect(summariseFeed("u", "X", [story(24 * 20, "s")], now).warnings[0]).toBe("its newest story is 20 days old");
    expect(summariseFeed("u", "X", [], now).warnings).toEqual(["the feed is empty"]);
  });

  it("falls back to the host when the feed has no title", () => {
    expect(summariseFeed("https://www.x.com/feed/", "", [], now).title).toBe("x.com");
  });
});

describe("feedKey", () => {
  it("ignores scheme, www and a trailing slash, and keeps the query", () => {
    expect(feedKey("https://stratechery.com/feed")).toBe(feedKey("http://www.Stratechery.com/feed/"));
    expect(feedKey("https://x.com/rss?a=1")).not.toBe(feedKey("https://x.com/rss?a=2"));
    expect(feedKey("https://x.com/feed")).not.toBe(feedKey("https://x.com/news/feed"));
  });
});
