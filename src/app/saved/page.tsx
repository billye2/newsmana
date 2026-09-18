import { Timeline } from "@/components/Timeline";
import { getShowThumbnails } from "@/lib/prefs";
import { loadTimeline } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function Saved({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  const sp = await searchParams;
  const sourceId = Number(sp.source) || undefined;
  const [data, showThumbnails] = await Promise.all([loadTimeline({ sourceId, show: "saved" }), getShowThumbnails()]);
  return <Timeline data={data} basePath="/saved" sourceId={sourceId} show="saved" showThumbnails={showThumbnails} />;
}
