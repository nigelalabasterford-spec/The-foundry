"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles, sessions, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, destroyCurrentSession, requireUser } from "@/lib/auth/session";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { loadStarterLibrary } from "@/lib/seed/starter";
import { changePasswordSchema, formObject, loginSchema, parseWith, registerSchema } from "@/lib/validation";

const UNIQUE_VIOLATION = "23505";

export async function registerAction(formData: FormData): Promise<ActionResult> {
  const parsed = parseWith(registerSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  const { displayName, email, password } = parsed.data;

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length > 0) {
    return fail("An account with that email already exists. Try signing in instead.");
  }

  const passwordHash = await hashPassword(password);
  let userId: string;
  try {
    const [created] = await db.insert(users).values({ email, passwordHash }).returning({ id: users.id });
    if (!created) return fail("Your account could not be created. Please try again.");
    userId = created.id;
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === UNIQUE_VIOLATION) {
      return fail("An account with that email already exists. Try signing in instead.");
    }
    throw error;
  }

  await db.insert(profiles).values({ id: userId, displayName });
  await loadStarterLibrary(userId);
  await createSession(userId);
  redirect("/library");
}

export async function loginAction(formData: FormData): Promise<ActionResult> {
  const parsed = parseWith(loginSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  const { email, password } = parsed.data;

  const [user] = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  // Same message for unknown email and wrong password, so accounts are not enumerated by login.
  const valid = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !valid) return fail("Email or password is not correct.");

  await createSession(user.id);
  redirect("/library");
}

export async function logoutAction(): Promise<void> {
  await destroyCurrentSession();
  redirect("/login");
}

export async function changePasswordAction(formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(changePasswordSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);

  const [row] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
  if (!row || !(await verifyPassword(parsed.data.currentPassword, row.passwordHash))) {
    return fail("Your current password is not correct.");
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, user.id));
  // Sign out every other session. Then issue a fresh session for this device.
  await db.delete(sessions).where(eq(sessions.userId, user.id));
  await createSession(user.id);
  return ok("Password changed. Other devices have been signed out.");
}

export async function updateDisplayNameAction(formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const name = (formObject(formData).displayName ?? "").trim();
  if (name.length === 0 || name.length > 60) return fail("Display name must be between 1 and 60 characters.");
  await db.update(profiles).set({ displayName: name, updatedAt: new Date() }).where(eq(profiles.id, user.id));
  return ok("Display name saved.");
}
