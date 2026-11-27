const NOISE_FRAGMENTS = /^#?(|top|comments|respond|more-\d+|main|content|_)$/i;
const TRACKING_PARAMS = /^(utm_\w+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|_hsenc|_hsmi|ref_src|smid|smtyp)$/i;

/** Dow Jones sites tag each feed's links with ?mod=<feed name>; the article is the same. */
const DOW_JONES_HOST = /(^|\.)(wsj|marketwatch|barrons)\.com$/;

/**
 * Normalise a URL so the same article fetched from two feeds collapses to one row.
 * Deliberately conservative: strips tracking params, fragments, "www.", trailing slash.
 * Keeps every other query param (YouTube's ?v= matters).
 */
export function canonicalUrl(input: string): string {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return input.trim();
  }
  u.protocol = u.protocol === "http:" ? "https:" : u.protocol;
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
  // Fragments usually are noise, but changelog-style feeds (Claude Code, Codex) identify
  // every entry by fragment on one page, so only strip the well-known junk ones.
  if (NOISE_FRAGMENTS.test(u.hash)) u.hash = "";
  const keep = [...u.searchParams.entries()]
    .filter(([k]) => !TRACKING_PARAMS.test(k) && !(k === "mod" && DOW_JONES_HOST.test(u.hostname)))
    .sort(([a], [b]) => a.localeCompare(b));
  u.search = "";
  for (const [k, v] of keep) u.searchParams.append(k, v);
  let out = u.toString();
  if (u.pathname !== "/" && u.pathname.endsWith("/") && !u.search) {
    out = out.replace(/\/$/, "");
  }
  return out;
}
