import { withUser } from "@/db/with-user";
import { getCurrentUser } from "@/lib/auth/session";
import { buildExport } from "@/lib/portability/export";

export const dynamic = "force-dynamic";

/** Downloads every record the signed-in user owns as a JSON backup file. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Sign in to export your data." }, { status: 401 });
  }

  const payload = await withUser(user.id, (tx) => buildExport(tx, user.id));
  const date = new Date().toISOString().slice(0, 10);

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="the-foundry-backup-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
