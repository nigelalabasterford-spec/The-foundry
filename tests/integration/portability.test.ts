import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { pool } from "@/db";
import { withUser } from "@/db/with-user";
import { gameConcepts } from "@/db/schema";
import { buildExport } from "@/lib/portability/export";
import { applyImport, planImport } from "@/lib/portability/import";
import { exportFileSchema } from "@/lib/portability/format";
import { loadStarterLibrary } from "@/lib/seed/starter";
import { createTestUser, deleteTestUsers } from "./helpers";

const countConcepts = (userId: string) =>
  withUser(userId, async (tx) => (await tx.select().from(gameConcepts).where(eq(gameConcepts.ownerId, userId))).length);

describe("export, import and starter library", () => {
  let alice: string;
  let bob: string;

  beforeAll(async () => {
    alice = await createTestUser("export-alice");
    bob = await createTestUser("export-bob");
  });

  afterAll(async () => {
    await deleteTestUsers([alice, bob]);
    await pool.end();
  });

  it("loads the three starter concepts exactly once", async () => {
    const first = await loadStarterLibrary(alice);
    expect(first.tables.find((t) => t.name === "gameConcepts")?.inserted).toBe(3);
    expect(await countConcepts(alice)).toBe(3);

    const second = await loadStarterLibrary(alice);
    expect(second.tables.reduce((n, t) => n + t.inserted, 0)).toBe(0);
    expect(await countConcepts(alice)).toBe(3);
  });

  it("exports the owner's data without passwords or internal owner ids", async () => {
    const payload = await withUser(alice, (tx) => buildExport(tx, alice));
    const json = JSON.stringify(payload);
    expect(payload.format).toBe("the-foundry-export");
    expect(payload.counts.gameConcepts).toBe(3);
    expect(json).not.toContain("password");
    expect(json).not.toContain(alice);
    expect(exportFileSchema.safeParse(JSON.parse(json)).success).toBe(true);
  });

  it("re-importing an export into the same account adds nothing (no duplicates)", async () => {
    const payload = await withUser(alice, (tx) => buildExport(tx, alice));
    const file = exportFileSchema.parse(JSON.parse(JSON.stringify(payload)));
    const summary = await applyImport(alice, file, "merge");
    expect(summary.tables.find((t) => t.name === "gameConcepts")?.inserted).toBe(0);
    expect(summary.tables.find((t) => t.name === "gameConcepts")?.skipped).toBe(3);
    expect(await countConcepts(alice)).toBe(3);
  });

  it("imports into a different account without touching the first one", async () => {
    const payload = await withUser(alice, (tx) => buildExport(tx, alice));
    const file = exportFileSchema.parse(JSON.parse(JSON.stringify(payload)));
    const plan = await planImport(bob, file, "merge");
    expect(plan.summary.tables.find((t) => t.name === "gameConcepts")?.inserted).toBe(3);

    await applyImport(bob, file, "merge");
    expect(await countConcepts(bob)).toBe(3);
    expect(await countConcepts(alice)).toBe(3);

    // Ids clashed with Alice's, so Bob's copies received fresh ids and Alice's rows are unchanged.
    const bobIds = await withUser(bob, async (tx) =>
      (await tx.select({ id: gameConcepts.id }).from(gameConcepts)).map((r) => r.id),
    );
    const aliceIds = await withUser(alice, async (tx) =>
      (await tx.select({ id: gameConcepts.id }).from(gameConcepts)).map((r) => r.id),
    );
    expect(bobIds.filter((id) => aliceIds.includes(id))).toHaveLength(0);
  });

  it("replace mode removes existing data and restores the file's contents", async () => {
    const payload = await withUser(alice, (tx) => buildExport(tx, alice));
    const file = exportFileSchema.parse(JSON.parse(JSON.stringify(payload)));
    // Add an extra concept for Bob, then replace his account with the file.
    await withUser(bob, (tx) =>
      tx.insert(gameConcepts).values({ ownerId: bob, title: "Temporary extra" }),
    );
    expect(await countConcepts(bob)).toBe(4);
    await applyImport(bob, file, "replace");
    expect(await countConcepts(bob)).toBe(3);
    const titles = await withUser(bob, async (tx) =>
      (await tx.select({ title: gameConcepts.title }).from(gameConcepts)).map((r) => r.title),
    );
    expect(titles).not.toContain("Temporary extra");
  });

  it("rejects an import file that references a concept it does not contain", async () => {
    const payload = await withUser(alice, (tx) => buildExport(tx, alice));
    const file = exportFileSchema.parse(JSON.parse(JSON.stringify(payload)));
    file.data.developmentNotes = [
      {
        id: "5e000000-0000-4000-8000-0000000009aa",
        conceptId: "5e000000-0000-4000-8000-0000000009ab",
        kind: "note",
        body: "orphan",
      },
    ];
    const summary = await applyImport(bob, file, "merge");
    expect(summary.tables.find((t) => t.name === "developmentNotes")?.inserted).toBe(0);
    expect(summary.warnings.length).toBeGreaterThan(0);
  });
});
