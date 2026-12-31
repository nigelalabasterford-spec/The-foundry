import { getCurrentUser } from "@/lib/auth/session";
import { applyImport, planImport, type ImportMode } from "@/lib/portability/import";
import { exportFileSchema, MAX_IMPORT_BYTES } from "@/lib/portability/format";

export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

/**
 * POST /api/import?mode=merge|replace&dryRun=1&confirm=REPLACE
 *
 * - dryRun=1 validates the file and returns what would change, writing nothing.
 * - mode=replace requires confirm=REPLACE, which the UI asks for explicitly.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return json({ error: "Sign in to import data." }, 401);

  // Basic cross-site protection: reject requests whose Origin is another site.
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host && new URL(origin).host !== host) {
    return json({ error: "Cross-site import requests are not allowed." }, 403);
  }

  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dryRun") === "1";
  const mode: ImportMode = url.searchParams.get("mode") === "replace" ? "replace" : "merge";

  if (mode === "replace" && !dryRun && url.searchParams.get("confirm") !== "REPLACE") {
    return json({ error: "Replacing data requires typing REPLACE to confirm." }, 400);
  }

  const text = await request.text();
  if (text.length > MAX_IMPORT_BYTES) {
    return json({ error: "This file is larger than 10 MB. Split it or remove unused data." }, 413);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return json({ error: "The file is not valid JSON. Use an unmodified Foundry backup file." }, 400);
  }

  const parsed = exportFileSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? ` (at ${issue.path.join(" > ")})` : "";
    return json({ error: `${issue?.message ?? "The file failed validation."}${where}` }, 400);
  }

  try {
    if (dryRun) {
      const plan = await planImport(user.id, parsed.data, mode);
      return json({ ok: true, dryRun: true, summary: plan.summary });
    }
    const summary = await applyImport(user.id, parsed.data, mode);
    return json({ ok: true, dryRun: false, summary });
  } catch (error) {
    console.error("Import failed", error);
    return json({ error: "The import could not be completed. Nothing was changed." }, 500);
  }
}
