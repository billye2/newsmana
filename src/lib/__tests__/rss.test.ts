import { describe, expect, it } from "vitest";
import { parseFeed } from "../fetchers/rss";

describe("parseFeed titles", () => {
  it("decodes character references in RSS titles (Dow Jones feeds send &#x2019;)", () => {
    const xml = `<?xml version="1.0"?><rss version="2.0"><channel><item>
      <title>Nvidia&#x2019;s stock and the S&amp;P 500&#8217;s losers</title>
      <link>https://example.com/a</link>
    </item></channel></rss>`;
    expect(parseFeed(xml)[0].title).toBe("Nvidia’s stock and the S&P 500’s losers");
  });

  it("decodes character references in Atom titles", () => {
    const xml = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry>
      <title>Huang&#x2019;s return</title>
      <link href="https://example.com/b"/>
    </entry></feed>`;
    expect(parseFeed(xml)[0].title).toBe("Huang’s return");
  });
});
