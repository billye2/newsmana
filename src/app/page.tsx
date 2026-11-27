import { Blocked } from "@/components/Blocked";
import { Timeline } from "@/components/Timeline";
import { getAutoBlock, getAutoRead, getBlock, getShowThumbnails } from "@/lib/prefs";
import { loadTimeline } from "@/lib/queries";

export const dynamic = "force-dynamic";

type Search = { source?: string; show?: string };

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const block = await getBlock();
  if (block) return <Blocked until={block.until} auto={block.auto} />;
  const sp = await searchParams;
  const sourceId = Number(sp.source) || undefined;
  const show = sp.show === "all" ? "all" : "unread";
  const [data, showThumbnails, autoBlock, autoRead] = await Promise.all([
    loadTimeline({ sourceId, show }),
    getShowThumbnails(),
    getAutoBlock(),
    getAutoRead(),
  ]);
  return (
    <Timeline
      data={data}
      basePath="/"
      sourceId={sourceId}
      show={show}
      showThumbnails={showThumbnails}
      autoBlock={autoBlock}
      autoRead={autoRead}
    />
  );
}
