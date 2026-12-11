/**
 * Builds the text handed to a read-aloud app: each story as its headline, then its feed
 * summary, in the order given. Pure, so vitest can cover it.
 */

type Story = { title: string; summary: string | null };

/** Stories per hand-off. A full feed runs to about two hours of speech; twenty is one sitting. */
export const LISTEN_BATCH = 20;

/** The next stories to hand over: the first `size` in the order given. */
export function listenBatch<T>(stories: T[], size = LISTEN_BATCH): T[] {
  return stories.slice(0, size);
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** A headline without closing punctuation runs into the summary when spoken. */
const closed = (s: string) => (/[.!?…:;"”’)\]]$/.test(s) ? s : `${s}.`);

export function listenScript(stories: Story[]): string {
  const blocks: string[] = [];
  for (const s of stories) {
    const title = clean(s.title);
    if (!title) continue;
    const summary = clean(s.summary ?? "");
    // Some feeds repeat the headline as the summary; saying it twice helps nobody.
    const repeat = summary.toLowerCase() === title.toLowerCase();
    blocks.push(summary && !repeat ? `${closed(title)}\n${summary}` : closed(title));
  }
  return blocks.join("\n\n");
}

/** `newsmana-2026-12-07.txt`, in local time: the name a reader app shows for the import. */
export function listenFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `newsmana-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.txt`;
}
