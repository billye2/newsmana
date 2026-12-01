/**
 * The model half of "find feeds": when a site cannot be looked up by code (a misspelled
 * domain, a name instead of a domain, a feed at an unusual address, a request for one section
 * of a big site), a small model proposes the real domain and candidate feed addresses.
 *
 * Its answer is never trusted: it recalls addresses from memory and can invent them, so the
 * caller fetches every candidate and only shows the ones that parse as feeds.
 *
 * Calls the Claude API directly. The key is `ANTHROPIC_API_KEY` in Vercel's environment and
 * nowhere else; without it the lookup is simply off and `suggestFeeds` throws `SuggestError`.
 */
import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";

export const SUGGEST_MODEL = "claude-haiku-5-5";

export type FeedSuggestion = {
  /** The site's real hostname, e.g. "cnevpost.com". Empty when the model cannot tell. */
  site: string;
  /** Candidate feed addresses, most likely first. */
  feeds: string[];
  /** One sentence for the reader: what was assumed, or why there is no feed. */
  reason: string;
};

/** A failure with a sentence that is safe and useful to show on the Settings page. */
export class SuggestError extends Error {}

const format = jsonSchemaOutputFormat({
  type: "object",
  properties: {
    site: { type: "string", description: "Hostname of the site meant, without scheme or path. Empty string if unknown." },
    feeds: {
      type: "array",
      items: { type: "string" },
      description: "Up to 8 absolute https URLs of RSS or Atom feeds, most likely first.",
    },
    reason: { type: "string", description: "One short sentence for the person reading the result." },
  },
  required: ["site", "feeds", "reason"],
  additionalProperties: false,
});

const SYSTEM = `You help a personal news reader find RSS or Atom feeds.

The person typed something to identify a news site: it may be a misspelled domain, the site's name, or a name plus a topic ("scmp business", "investing.com stocks"). A lookup by code has already failed or could not start: the page did not declare a feed and /feed/, /rss, /rss.xml, /atom.xml, /feed.xml and /index.xml did not answer with one.

Work out which site is meant and list the feed addresses you believe it publishes, most likely first. If a topic was named, list the feeds for that section first. For a site with many section feeds and no topic named, list the main news feed and the business or markets ones.

Every address you give is fetched and checked before the person sees it, so a plausible address you are not certain of is worth listing, but do not pad the list with variations of one guess. If you know the site publishes no public feed (a paid wire, an app-only service), return an empty list and say so. If you cannot tell which site is meant, return an empty site and an empty list.

In "reason", say what you assumed in one plain sentence, for example: Assumed you meant cnevpost.com, the China EV news site.`;

export async function suggestFeeds(input: string, alreadyTried: string): Promise<FeedSuggestion> {
  if (!process.env.ANTHROPIC_API_KEY)
    throw new SuggestError("The AI lookup is off: ANTHROPIC_API_KEY is not set in Vercel.");
  const client = new Anthropic({ maxRetries: 1, timeout: 30_000 });
  let response;
  try {
    response = await client.messages.parse({
      model: SUGGEST_MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `Typed: ${JSON.stringify(input.trim().slice(0, 200))}\nLookup by code said: ${alreadyTried}`,
        },
      ],
      // A lookup, not a reasoning task: low effort keeps it quick and cheap.
      output_config: { effort: "low", format },
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError)
      throw new SuggestError("The AI lookup was refused: the ANTHROPIC_API_KEY in Vercel is not valid for this model.");
    if (err instanceof Anthropic.RateLimitError)
      throw new SuggestError("The AI lookup is rate-limited right now. Try again in a minute.");
    if (err instanceof Anthropic.APIConnectionError)
      throw new SuggestError("The AI lookup could not reach the Claude API. Try again.");
    if (err instanceof Anthropic.APIError)
      throw new SuggestError(`The AI lookup failed (Claude API error ${err.status ?? "unknown"}).`);
    throw err;
  }
  const out = response.parsed_output;
  if (response.stop_reason === "refusal" || !out) throw new SuggestError("The AI lookup gave no usable answer.");
  return {
    site: out.site.trim(),
    feeds: out.feeds.slice(0, 8),
    reason: out.reason.trim().slice(0, 300),
  };
}
