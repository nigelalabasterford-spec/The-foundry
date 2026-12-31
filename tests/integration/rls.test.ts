import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { withUser } from "@/db/with-user";
import { gameConcepts, evaluationCriteria, milestones } from "@/db/schema";
import { createConcept, getConcept } from "@/lib/data/concepts";
import { createTestUser, deleteTestUsers } from "./helpers";
import { eq } from "drizzle-orm";
import type { ConceptInput } from "@/lib/validation";

const input = (title: string): ConceptInput => ({
  title,
  pitch: "",
  coreHook: "",
  genre: "",
  targetAudience: "",
  coreLoop: "",
  primaryMechanics: "",
  interactingSystems: "",
  emergentInteractions: "",
  playerProgression: "",
  ownershipRewards: "",
  visualAudioDirection: "",
  strengths: "",
  weaknesses: "",
  unprovenAssumptions: "",
});

describe("Row Level Security", () => {
  let alice: string;
  let bob: string;
  let aliceConcept: string;

  beforeAll(async () => {
    alice = await createTestUser("alice");
    bob = await createTestUser("bob");
    aliceConcept = await withUser(alice, (tx) => createConcept(tx, alice, input("Alice's secret concept")));
  });

  afterAll(async () => {
    await deleteTestUsers([alice, bob]);
    await pool.end();
  });

  it("lets the owner read their own concept", async () => {
    const found = await withUser(alice, (tx) => getConcept(tx, alice, aliceConcept));
    expect(found?.title).toBe("Alice's secret concept");
  });

  it("hides another user's concept from reads", async () => {
    const found = await withUser(bob, (tx) => getConcept(tx, bob, aliceConcept));
    expect(found).toBeNull();
    const rows = await withUser(bob, (tx) => tx.select().from(gameConcepts));
    expect(rows.find((r) => r.id === aliceConcept)).toBeUndefined();
  });

  it("prevents another user from updating a concept, even when they know its id", async () => {
    const updated = await withUser(bob, (tx) =>
      tx.update(gameConcepts).set({ title: "hacked" }).where(eq(gameConcepts.id, aliceConcept)).returning({ id: gameConcepts.id }),
    );
    expect(updated).toHaveLength(0);
    const still = await withUser(alice, (tx) => getConcept(tx, alice, aliceConcept));
    expect(still?.title).toBe("Alice's secret concept");
  });

  it("prevents another user from deleting a concept", async () => {
    const deleted = await withUser(bob, (tx) =>
      tx.delete(gameConcepts).where(eq(gameConcepts.id, aliceConcept)).returning({ id: gameConcepts.id }),
    );
    expect(deleted).toHaveLength(0);
  });

  it("prevents inserting a concept owned by someone else", async () => {
    await expect(
      withUser(bob, (tx) => tx.insert(gameConcepts).values({ ownerId: alice, title: "Forged" })),
    ).rejects.toThrow();
  });

  it("prevents attaching child records to another user's concept", async () => {
    await expect(
      withUser(bob, (tx) =>
        tx.insert(milestones).values({ ownerId: bob, conceptId: aliceConcept, title: "Sneaky milestone" }),
      ),
    ).rejects.toThrow();
  });

  it("returns no user data when no user context is set", async () => {
    const count = await db.transaction(async (tx) => {
      await tx.execute(sql`set local role foundry_app`);
      const result = await tx.execute<{ c: number }>(sql`select count(*)::int as c from game_concepts`);
      return result.rows[0]?.c ?? -1;
    });
    expect(count).toBe(0);
  });

  it("gives every signed-in user the shared criteria catalogue (read only)", async () => {
    const criteria = await withUser(bob, (tx) => tx.select().from(evaluationCriteria));
    expect(criteria).toHaveLength(12);
    await expect(
      withUser(bob, (tx) => tx.insert(evaluationCriteria).values({ key: "x", name: "x", sortOrder: 99 })),
    ).rejects.toThrow();
  });

  it("rejects a session context that is not a valid user id", async () => {
    await expect(withUser("not-a-uuid", (tx) => tx.select().from(gameConcepts))).rejects.toThrow(/valid user id/);
  });
});
