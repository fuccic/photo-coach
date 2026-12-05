// Downloads every "Not right?" report from the Vercel Blob store into feedback/all.json.
// Run on a computer with the project linked to Vercel:
//   vercel env pull .env.local   (once, to get BLOB_READ_WRITE_TOKEN)
//   node --env-file=.env.local scripts/pull-feedback.mjs
import { get, list } from "@vercel/blob";
import { mkdir, writeFile } from "node:fs/promises";

if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error("BLOB_READ_WRITE_TOKEN is missing. Run: vercel env pull .env.local");
  process.exit(1);
}

const reports = [];
let cursor;
do {
  const page = await list({ prefix: "feedback/", cursor, limit: 1000 });
  for (const blob of page.blobs) {
    const got = await get(blob.pathname, { access: "private" });
    if (!got) continue;
    const text = await new Response(got.stream).text();
    reports.push({ id: blob.pathname, ...JSON.parse(text) });
  }
  cursor = page.hasMore ? page.cursor : undefined;
} while (cursor);

reports.sort((a, b) => String(a.receivedAt).localeCompare(String(b.receivedAt)));
await mkdir("feedback", { recursive: true });
await writeFile("feedback/all.json", JSON.stringify(reports, null, 2));
console.log(`${reports.length} reports saved to feedback/all.json`);
