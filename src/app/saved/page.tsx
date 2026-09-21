import { Blocked } from "@/components/Blocked";
import { Timeline } from "@/components/Timeline";
import { getAutoBlock, getBlock, getShowThumbnails } from "@/lib/prefs";
import { loadTimeline } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function Saved({
  searchParams,
}: {
  searchParams: Promise<{ source?: string }>;
}) {
  const block = await getBlock();
  if (block) return <Blocked until={block.until} auto={block.auto} />;
  const sp = await searchParams;
  const sourceId = Number(sp.source) || undefined;
  const [data, showThumbnails, autoBlock] = await Promise.all([
    loadTimeline({ sourceId, show: "saved" }),
    getShowThumbnails(),
    getAutoBlock(),
  ]);
  return (
    <Timeline
      data={data}
      basePath="/saved"
      sourceId={sourceId}
      show="saved"
      showThumbnails={showThumbnails}
      autoBlock={autoBlock}
    />
  );
}
