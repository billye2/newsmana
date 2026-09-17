import type { VercelConfig } from "@vercel/config/v1";

export const config: VercelConfig = {
  framework: "nextjs",
  // Apply Drizzle migrations against the Vercel-provisioned DATABASE_URL before building.
  buildCommand: "npm run db:migrate && next build",
  crons: [{ path: "/api/cron/poll", schedule: "*/30 * * * *" }],
};
