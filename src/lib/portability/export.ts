import { asc, eq } from "drizzle-orm";
import {
  developmentNotes,
  evaluationCriteria,
  evaluationSummaries,
  evaluations,
  gameConcepts,
  milestones,
  playtestRecords,
  projectDecisions,
  researchNotes,
  statusHistory,
} from "@/db/schema";
import type { Tx } from "@/db/with-user";
import { EXPORT_FORMAT, EXPORT_VERSION } from "@/lib/portability/format";

type WithOwner = { ownerId: string };
const withoutOwner = <T extends WithOwner>(rows: T[]): Omit<T, "ownerId">[] =>
  rows.map(({ ownerId: _ownerId, ...rest }) => rest);

/**
 * Builds the full JSON export for one user. Password hashes and session
 * tokens are never included.
 */
export async function buildExport(tx: Tx, userId: string) {
  const criteria = await tx.select({ id: evaluationCriteria.id, key: evaluationCriteria.key }).from(evaluationCriteria);
  const keyById = new Map(criteria.map((c) => [c.id, c.key]));

  const [concepts, evalRows, summaries, ms, notes, history, playtests, decisions, research] = await Promise.all([
    tx.select().from(gameConcepts).where(eq(gameConcepts.ownerId, userId)).orderBy(asc(gameConcepts.createdAt)),
    tx.select().from(evaluations).where(eq(evaluations.ownerId, userId)),
    tx.select().from(evaluationSummaries).where(eq(evaluationSummaries.ownerId, userId)),
    tx.select().from(milestones).where(eq(milestones.ownerId, userId)).orderBy(asc(milestones.sortOrder)),
    tx.select().from(developmentNotes).where(eq(developmentNotes.ownerId, userId)).orderBy(asc(developmentNotes.createdAt)),
    tx.select().from(statusHistory).where(eq(statusHistory.ownerId, userId)).orderBy(asc(statusHistory.changedAt)),
    tx.select().from(playtestRecords).where(eq(playtestRecords.ownerId, userId)).orderBy(asc(playtestRecords.sessionDate)),
    tx.select().from(projectDecisions).where(eq(projectDecisions.ownerId, userId)).orderBy(asc(projectDecisions.decidedAt)),
    tx.select().from(researchNotes).where(eq(researchNotes.ownerId, userId)).orderBy(asc(researchNotes.createdAt)),
  ]);

  const evaluationsOut = evalRows.map(({ ownerId: _o, criterionId, ...rest }) => ({
    ...rest,
    criterionKey: keyById.get(criterionId) ?? "",
  }));

  const data = {
    gameConcepts: withoutOwner(concepts),
    evaluations: evaluationsOut,
    evaluationSummaries: withoutOwner(summaries),
    milestones: withoutOwner(ms),
    developmentNotes: withoutOwner(notes),
    statusHistory: withoutOwner(history),
    playtestRecords: withoutOwner(playtests),
    projectDecisions: withoutOwner(decisions),
    researchNotes: withoutOwner(research),
  };

  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])),
    data,
  };
}
