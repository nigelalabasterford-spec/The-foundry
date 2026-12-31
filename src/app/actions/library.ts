"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { withUser } from "@/db/with-user";
import { requireUser } from "@/lib/auth/session";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import {
  changeStatus,
  createConcept,
  deleteConcept,
  duplicateConcept,
  getConcept,
  updateConcept,
} from "@/lib/data/concepts";
import { saveEvaluation, updateNextAction } from "@/lib/data/workshop";
import { loadStarterLibrary } from "@/lib/seed/starter";
import {
  changeStatusSchema,
  conceptSchema,
  formObject,
  nextActionSchema,
  parseEvaluationForm,
  parseWith,
} from "@/lib/validation";

const refresh = () => revalidatePath("/", "layout");

export async function createConceptAction(formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(conceptSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  const id = await withUser(user.id, (tx) => createConcept(tx, user.id, parsed.data));
  refresh();
  redirect(`/library/${id}`);
}

export async function updateConceptAction(id: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(conceptSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  const updated = await withUser(user.id, (tx) => updateConcept(tx, user.id, id, parsed.data));
  if (!updated) return fail("That concept no longer exists.");
  refresh();
  redirect(`/library/${id}`);
}

export async function duplicateConceptAction(id: string): Promise<void> {
  const user = await requireUser();
  const newId = await withUser(user.id, (tx) => duplicateConcept(tx, user.id, id));
  refresh();
  if (newId) redirect(`/library/${newId}`);
  redirect("/library");
}

export async function changeStatusAction(id: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(changeStatusSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  const changed = await withUser(user.id, (tx) =>
    changeStatus(tx, user.id, id, parsed.data.toStatus, parsed.data.reason),
  );
  if (!changed) return fail("That concept no longer exists.");
  refresh();
  return ok(`Status changed to ${parsed.data.toStatus}. The change is recorded in the history.`);
}

export async function archiveConceptAction(id: string): Promise<void> {
  const user = await requireUser();
  await withUser(user.id, (tx) =>
    changeStatus(tx, user.id, id, "Archived", "Archived. Nothing was deleted."),
  );
  refresh();
  redirect(`/library/${id}`);
}

export async function restoreConceptAction(id: string): Promise<void> {
  const user = await requireUser();
  await withUser(user.id, async (tx) => {
    const concept = await getConcept(tx, user.id, id);
    if (!concept) return;
    const target = concept.statusBeforeArchive ?? "Exploring";
    await changeStatus(tx, user.id, id, target, "Restored from the archive.");
  });
  refresh();
  redirect(`/library/${id}`);
}

export async function deleteConceptAction(id: string): Promise<void> {
  const user = await requireUser();
  await withUser(user.id, (tx) => deleteConcept(tx, user.id, id));
  refresh();
  redirect("/library");
}

export async function loadStarterAction(): Promise<ActionResult> {
  const user = await requireUser();
  const summary = await loadStarterLibrary(user.id);
  refresh();
  const inserted = summary.tables.reduce((n, t) => n + t.inserted, 0);
  return ok(
    inserted > 0
      ? "The three starter concepts were added to your library."
      : "The starter concepts are already in your library.",
  );
}

export async function saveEvaluationAction(conceptId: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseEvaluationForm(formData);
  if (!parsed.ok) return fail(parsed.error);
  const exists = await withUser(user.id, (tx) => getConcept(tx, user.id, conceptId));
  if (!exists) return fail("That concept no longer exists.");
  await withUser(user.id, (tx) => saveEvaluation(tx, user.id, conceptId, parsed.data));
  refresh();
  return ok("Evaluation saved. Scores are exactly what you entered; nothing was inferred.");
}

export async function updateNextActionAction(conceptId: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseWith(nextActionSchema, formObject(formData));
  if (!parsed.ok) return fail(parsed.error);
  await withUser(user.id, (tx) => updateNextAction(tx, user.id, conceptId, parsed.data));
  refresh();
  return ok("Next action and blockers saved.");
}
