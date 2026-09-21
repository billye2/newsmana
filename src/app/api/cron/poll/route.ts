import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { pollAll } from "@/lib/poll";

export const dynamic = "force-dynamic";
// Retries with backoff can take a while per source; Pro allows up to 300s.
export const maxDuration = 300;

/** Invoked by Vercel Cron every 12 hours. Vercel sends CRON_SECRET as a bearer token. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const seeded = await ensureSeeded();
  const { results, pruned } = await pollAll();
  return NextResponse.json({ seeded, pruned, results });
}
