"use server";

import { revalidatePath } from "next/cache";
import { withUser } from "@/db/with-user";
import { requireUser } from "@/lib/auth/session";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import {
  addDecision,
  addDevelopmentNote,
  addMilestone,
  addPlaytest,
  addResearch,
  deleteDevelopmentNote,
  deleteMilestone,
  deletePlaytest,
  deleteResearch,
  setMilestoneStatus,
  setResearchVerification,
} from "@/lib/data/workshop";
import {
  decisionSchema,
  formObject,
  milestoneSchema,
  noteSchema,
  parseWith,
  playtestSchema,
  researchSchema,
} from "@/lib/validation";
import { VERIFICATION_STATES } from "@/lib/constants";
import { z } from "zod";

const refresh = () => revalidatePath("/", "layout");

export async function addMilestoneAction(conceptId: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(milestoneSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  await withUser(user.id, (tx) => addMilestone(tx, user.id, conceptId, parsed.data));
  refresh();
  return ok("Milestone added.");
}

export async function setMilestoneStatusAction(conceptId: string, id: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(milestoneSchema.pick({ status: true }), formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  const changed = await withUser(user.id, (tx) => setMilestoneStatus(tx, user.id, id, parsed.data.status));
  if (!changed) return fail("That milestone no longer exists.");
  refresh();
  return ok("Milestone updated.");
}

export async function deleteMilestoneAction(conceptId: string, id: string): Promise<void> {
  const user = await requireUser();
  await withUser(user.id, (tx) => deleteMilestone(tx, user.id, id));
  refresh();
}

export async function addNoteAction(conceptId: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(noteSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  await withUser(user.id, (tx) => addDevelopmentNote(tx, user.id, conceptId, parsed.data));
  refresh();
  return ok("Note added to the progress log.");
}

export async function deleteNoteAction(conceptId: string, id: string): Promise<void> {
  const user = await requireUser();
  await withUser(user.id, (tx) => deleteDevelopmentNote(tx, user.id, id));
  refresh();
}

export async function addPlaytestAction(conceptId: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(playtestSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  await withUser(user.id, (tx) => addPlaytest(tx, user.id, conceptId, parsed.data));
  refresh();
  return ok("Playtest recorded.");
}

export async function deletePlaytestAction(conceptId: string, id: string): Promise<void> {
  const user = await requireUser();
  await withUser(user.id, (tx) => deletePlaytest(tx, user.id, id));
  refresh();
}

export async function addDecisionAction(conceptId: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(decisionSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  await withUser(user.id, (tx) => addDecision(tx, user.id, conceptId, parsed.data));
  refresh();
  return ok("Decision recorded with its rationale.");
}

export async function addResearchAction(conceptId: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(researchSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  await withUser(user.id, (tx) => addResearch(tx, user.id, conceptId, parsed.data));
  refresh();
  return ok("Research note saved.");
}

export async function setResearchVerificationAction(
  conceptId: string,
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(
    z.object({ verification: z.enum(VERIFICATION_STATES) }),
    formObject(formData),
  );
  if (!parsed.ok) return fail(parsed.error);
  await withUser(user.id, (tx) => setResearchVerification(tx, user.id, id, parsed.data.verification));
  refresh();
  return ok("Verification state updated.");
}

export async function deleteResearchAction(conceptId: string, id: string): Promise<void> {
  const user = await requireUser();
  await withUser(user.id, (tx) => deleteResearch(tx, user.id, id));
  refresh();
}
