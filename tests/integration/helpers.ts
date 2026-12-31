import { randomBytes } from "node:crypto";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

/** Creates a throwaway account for an integration test. Returns its id. */
export async function createTestUser(label: string): Promise<string> {
  const email = `${label}-${Date.now()}-${randomBytes(4).toString("hex")}@test.invalid`;
  const [row] = await db.insert(users).values({ email, passwordHash: "test-only" }).returning({ id: users.id });
  if (!row) throw new Error("Could not create test user");
  return row.id;
}

/** Deletes test accounts. Everything they own is removed by cascade. */
export async function deleteTestUsers(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.delete(users).where(inArray(users.id, ids));
}
