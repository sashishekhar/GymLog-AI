/**
 * Runs one demo cleanup pass by hand (the same code the daily cron runs).
 *
 *   npm run demo:cleanup
 *
 * Uses DATABASE_URL from the environment / .env — i.e. whichever database
 * that points at. Only finished demo sessions are touched; see
 * src/lib/demo/cleanup.ts and docs/DEMO.md.
 */
import "dotenv/config";

import { runDemoCleanup } from "@/lib/demo/cleanup";
import { db } from "@/lib/db";

async function main() {
  let total = 0;
  // Keep going until a pass claims nothing (bounded, in case of failures).
  for (let pass = 0; pass < 20; pass++) {
    const report = await runDemoCleanup({ batchSize: 100 });
    total += report.deleted;
    if (report.claimed === 0) {
      console.log(JSON.stringify({ ...report, totalDeleted: total }, null, 2));
      return;
    }
  }
}

main()
  .catch((error) => {
    console.error("Demo cleanup failed:", error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
