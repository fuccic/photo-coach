import { put } from "@vercel/blob";
import { BODY_MAX, problemWith } from "@/lib/feedback";

/**
 * Saves one "Not right?" report as a private JSON file in the project's Vercel Blob store
 * (feedback/YYYY-MM-DD/<random>.json). Read them with scripts/pull-feedback.mjs.
 */
export async function POST(request: Request): Promise<Response> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ error: "Feedback isn't set up" }, { status: 503 });

  const text = await request.text();
  if (text.length > BODY_MAX) return Response.json({ error: "Too big" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Not JSON" }, { status: 400 });
  }
  const problem = problemWith(body);
  if (problem) return Response.json({ error: problem }, { status: 400 });

  const receivedAt = new Date().toISOString();
  const record = { ...(body as object), receivedAt, app: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.VERCEL_DEPLOYMENT_ID };
  await put(`feedback/${receivedAt.slice(0, 10)}/${crypto.randomUUID()}.json`, JSON.stringify(record), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
  });
  return Response.json({ ok: true });
}
