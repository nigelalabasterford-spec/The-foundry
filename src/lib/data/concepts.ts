import { and, asc, desc, eq, ilike, ne, or, sql, type SQL } from "drizzle-orm";
import { developmentNotes, gameConcepts, evaluations, statusHistory } from "@/db/schema";
import type { Tx } from "@/db/with-user";
import type { ConceptInput } from "@/lib/validation";

export type ConceptRow = typeof gameConcepts.$inferSelect;
export type ConceptListItem = ConceptRow & { scoredCount: number };

export const LIBRARY_SORTS = {
  updated: "Recently updated",
  created: "Recently created",
  title: "Title (A–Z)",
  status: "Status",
} as const;
export type LibrarySort = keyof typeof LIBRARY_SORTS;

export interface LibraryQuery {
  q: string;
  status: string;
  sort: LibrarySort;
  includeArchived: boolean;
}

/** Escapes LIKE wildcards so user search text is treated literally. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export async function listConcepts(tx: Tx, userId: string, query: LibraryQuery): Promise<ConceptListItem[]> {
  const conditions: SQL[] = [eq(gameConcepts.ownerId, userId)];

  if (query.q) {
    const pattern = `%${escapeLike(query.q)}%`;
    const search = or(
      ilike(gameConcepts.title, pattern),
      ilike(gameConcepts.pitch, pattern),
      ilike(gameConcepts.genre, pattern),
      ilike(gameConcepts.coreHook, pattern),
    );
    if (search) conditions.push(search);
  }
  if (query.status) {
    conditions.push(eq(gameConcepts.status, query.status));
  } else if (!query.includeArchived) {
    conditions.push(ne(gameConcepts.status, "Archived"));
  }

  const orderBy =
    query.sort === "title"
      ? asc(gameConcepts.title)
      : query.sort === "created"
        ? desc(gameConcepts.createdAt)
        : query.sort === "status"
          ? asc(gameConcepts.status)
          : desc(gameConcepts.updatedAt);

  const rows = await tx
    .select()
    .from(gameConcepts)
    .where(and(...conditions))
    .orderBy(orderBy, asc(gameConcepts.title));

  const coverage = await tx
    .select({
      conceptId: evaluations.conceptId,
      scored: sql<number>`count(${evaluations.score})::int`,
    })
    .from(evaluations)
    .where(eq(evaluations.ownerId, userId))
    .groupBy(evaluations.conceptId);
  const scoredById = new Map(coverage.map((c) => [c.conceptId, c.scored]));

  return rows.map((row) => ({ ...row, scoredCount: scoredById.get(row.id) ?? 0 }));
}

export async function getConcept(tx: Tx, userId: string, id: string): Promise<ConceptRow | null> {
  const rows = await tx
    .select()
    .from(gameConcepts)
    .where(and(eq(gameConcepts.id, id), eq(gameConcepts.ownerId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function createConcept(tx: Tx, userId: string, input: ConceptInput): Promise<string> {
  const [created] = await tx
    .insert(gameConcepts)
    .values({ ...input, ownerId: userId, status: "New Idea" })
    .returning({ id: gameConcepts.id });
  if (!created) throw new Error("Concept could not be created.");
  await tx.insert(statusHistory).values({
    ownerId: userId,
    conceptId: created.id,
    fromStatus: null,
    toStatus: "New Idea",
    reason: "Concept created.",
  });
  return created.id;
}

export async function updateConcept(tx: Tx, userId: string, id: string, input: ConceptInput): Promise<boolean> {
  const updated = await tx
    .update(gameConcepts)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(gameConcepts.id, id), eq(gameConcepts.ownerId, userId)))
    .returning({ id: gameConcepts.id });
  return updated.length > 0;
}

/**
 * Copies the concept fields (not evaluations, tracker or research) into a new
 * concept. Duplicates start at "New Idea" so they never inherit a stage.
 */
export async function duplicateConcept(tx: Tx, userId: string, id: string): Promise<string | null> {
  const source = await getConcept(tx, userId, id);
  if (!source) return null;

  const copy: ConceptInput = {
    title: `Copy of ${source.title}`.slice(0, 120),
    pitch: source.pitch,
    coreHook: source.coreHook,
    genre: source.genre,
    targetAudience: source.targetAudience,
    coreLoop: source.coreLoop,
    primaryMechanics: source.primaryMechanics,
    interactingSystems: source.interactingSystems,
    emergentInteractions: source.emergentInteractions,
    playerProgression: source.playerProgression,
    ownershipRewards: source.ownershipRewards,
    visualAudioDirection: source.visualAudioDirection,
    strengths: source.strengths,
    weaknesses: source.weaknesses,
    unprovenAssumptions: source.unprovenAssumptions,
  };
  const newId = await createConcept(tx, userId, copy);
  await tx.insert(developmentNotes).values({
    ownerId: userId,
    conceptId: newId,
    kind: "note",
    body: `Duplicated from "${source.title}". Evaluations, tracker and research were not copied.`,
  });
  return newId;
}

/**
 * Changes status and writes an append-only history row. Archiving remembers the
 * previous status, and restoring returns the concept to it. Nothing is deleted.
 */
export async function changeStatus(
  tx: Tx,
  userId: string,
  id: string,
  toStatus: string,
  reason: string,
  restoreTo?: string,
): Promise<boolean> {
  const current = await getConcept(tx, userId, id);
  if (!current) return false;

  let nextStatus = toStatus;
  let statusBeforeArchive: string | null = current.statusBeforeArchive;

  if (current.status === "Archived" && toStatus === "Archived") return true;

  if (toStatus === "Archived") {
    statusBeforeArchive = current.status;
  } else if (current.status === "Archived") {
    // Restoring from archive.
    nextStatus = restoreTo ?? toStatus;
    statusBeforeArchive = null;
  }

  if (nextStatus === current.status && statusBeforeArchive === current.statusBeforeArchive) return true;

  await tx
    .update(gameConcepts)
    .set({ status: nextStatus, statusBeforeArchive, updatedAt: new Date() })
    .where(and(eq(gameConcepts.id, id), eq(gameConcepts.ownerId, userId)));

  await tx.insert(statusHistory).values({
    ownerId: userId,
    conceptId: id,
    fromStatus: current.status,
    toStatus: nextStatus,
    reason: reason || (toStatus === "Archived" ? "Archived (nothing deleted)." : "Status changed."),
  });
  return true;
}

/** Hard delete. Child records cascade. The UI requires explicit confirmation. */
export async function deleteConcept(tx: Tx, userId: string, id: string): Promise<boolean> {
  const deleted = await tx
    .delete(gameConcepts)
    .where(and(eq(gameConcepts.id, id), eq(gameConcepts.ownerId, userId)))
    .returning({ id: gameConcepts.id });
  return deleted.length > 0;
}

export async function countConcepts(tx: Tx, userId: string): Promise<number> {
  const [row] = await tx
    .select({ value: sql<number>`count(*)::int` })
    .from(gameConcepts)
    .where(eq(gameConcepts.ownerId, userId));
  return row?.value ?? 0;
}
