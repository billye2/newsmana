import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { pollAll } from "@/lib/poll";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Invoked by Vercel Cron every 30 minutes. Vercel sends CRON_SECRET as a bearer token. */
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
