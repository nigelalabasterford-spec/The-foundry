import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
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
import type { CriterionKey, ReadinessResult } from "@/lib/domain/evaluation";
import { computeReadiness, scoredCount, type ScoreMap } from "@/lib/domain/evaluation";
import type { EvaluationFormInput, EvaluationSummaryInput } from "@/lib/validation";
import { EVALUATION_SUMMARY_FIELDS } from "@/lib/validation";

// ---------------------------------------------------------------------------
// Evaluation Bench
// ---------------------------------------------------------------------------

export interface BenchRow {
  criterionId: string;
  key: CriterionKey;
  name: string;
  description: string;
  score: number | null;
  explanation: string;
  evidence: string;
}

export interface EvaluationBench {
  rows: BenchRow[];
  summary: EvaluationSummaryInput;
}

export async function getEvaluationBench(tx: Tx, userId: string, conceptId: string): Promise<EvaluationBench> {
  const criteria = await tx.select().from(evaluationCriteria).orderBy(asc(evaluationCriteria.sortOrder));
  const existing = await tx
    .select()
    .from(evaluations)
    .where(and(eq(evaluations.ownerId, userId), eq(evaluations.conceptId, conceptId)));
  const [summary] = await tx
    .select()
    .from(evaluationSummaries)
    .where(and(eq(evaluationSummaries.ownerId, userId), eq(evaluationSummaries.conceptId, conceptId)))
    .limit(1);

  const rows: BenchRow[] = criteria.map((c) => {
    const row = existing.find((e) => e.criterionId === c.id);
    return {
      criterionId: c.id,
      key: c.key as CriterionKey,
      name: c.name,
      description: c.description,
      score: row?.score ?? null,
      explanation: row?.explanation ?? "",
      evidence: row?.evidence ?? "",
    };
  });

  const summaryValues = Object.fromEntries(
    EVALUATION_SUMMARY_FIELDS.map((f) => [f.name, summary ? summary[f.name] : ""]),
  ) as EvaluationSummaryInput;

  return { rows, summary: summaryValues };
}

export async function saveEvaluation(
  tx: Tx,
  userId: string,
  conceptId: string,
  input: EvaluationFormInput,
): Promise<void> {
  const criteria = await tx.select().from(evaluationCriteria);
  const idByKey = new Map(criteria.map((c) => [c.key, c.id]));
  const now = new Date();

  for (const row of input.rows) {
    const criterionId = idByKey.get(row.criterionKey);
    if (!criterionId) throw new Error(`Unknown criterion: ${row.criterionKey}`);
    await tx
      .insert(evaluations)
      .values({
        ownerId: userId,
        conceptId,
        criterionId,
        score: row.score,
        explanation: row.explanation,
        evidence: row.evidence,
      })
      .onConflictDoUpdate({
        target: [evaluations.conceptId, evaluations.criterionId],
        set: { score: row.score, explanation: row.explanation, evidence: row.evidence, updatedAt: now },
      });
  }

  await tx
    .insert(evaluationSummaries)
    .values({ conceptId, ownerId: userId, ...input.summary })
    .onConflictDoUpdate({
      target: evaluationSummaries.conceptId,
      set: { ...input.summary, updatedAt: now },
    });

  await tx
    .update(gameConcepts)
    .set({ updatedAt: now })
    .where(and(eq(gameConcepts.id, conceptId), eq(gameConcepts.ownerId, userId)));
}

// ---------------------------------------------------------------------------
// Shared read model used by comparison, tracker and detail pages
// ---------------------------------------------------------------------------

export interface ConceptEvaluationData {
  scores: ScoreMap;
  evidencePresent: Partial<Record<CriterionKey, boolean>>;
  summaryComplete: boolean;
}

export async function loadEvaluationData(
  tx: Tx,
  userId: string,
  conceptIds: string[],
): Promise<Map<string, ConceptEvaluationData>> {
  const result = new Map<string, ConceptEvaluationData>();
  if (conceptIds.length === 0) return result;

  const criteria = await tx.select().from(evaluationCriteria);
  const keyById = new Map(criteria.map((c) => [c.id, c.key as CriterionKey]));
  const rows = await tx
    .select()
    .from(evaluations)
    .where(and(eq(evaluations.ownerId, userId), inArray(evaluations.conceptId, conceptIds)));
  const summaries = await tx
    .select()
    .from(evaluationSummaries)
    .where(and(eq(evaluationSummaries.ownerId, userId), inArray(evaluationSummaries.conceptId, conceptIds)));

  for (const id of conceptIds) {
    result.set(id, { scores: {}, evidencePresent: {}, summaryComplete: false });
  }
  for (const row of rows) {
    const key = keyById.get(row.criterionId);
    const entry = result.get(row.conceptId);
    if (!key || !entry) continue;
    entry.scores[key] = row.score;
    entry.evidencePresent[key] = row.evidence.trim() !== "";
  }
  for (const s of summaries) {
    const entry = result.get(s.conceptId);
    if (!entry) continue;
    entry.summaryComplete = EVALUATION_SUMMARY_FIELDS.every((f) => s[f.name].trim() !== "");
  }
  return result;
}

export async function loadMilestoneCounts(
  tx: Tx,
  userId: string,
  conceptIds: string[],
): Promise<Map<string, { total: number; done: number }>> {
  const map = new Map<string, { total: number; done: number }>();
  if (conceptIds.length === 0) return map;
  const rows = await tx
    .select({
      conceptId: milestones.conceptId,
      total: sql<number>`count(*)::int`,
      done: sql<number>`count(*) filter (where ${milestones.status} = 'done')::int`,
    })
    .from(milestones)
    .where(and(eq(milestones.ownerId, userId), inArray(milestones.conceptId, conceptIds)))
    .groupBy(milestones.conceptId);
  for (const r of rows) map.set(r.conceptId, { total: r.total, done: r.done });
  return map;
}

export function readinessFromData(
  concept: { nextAction: string; blockers: string },
  data: ConceptEvaluationData | undefined,
  milestoneCount: number,
): ReadinessResult {
  return computeReadiness({
    scores: data?.scores ?? {},
    evidencePresent: data?.evidencePresent ?? {},
    summaryComplete: data?.summaryComplete ?? false,
    nextAction: concept.nextAction,
    blockers: concept.blockers,
    milestoneCount,
  });
}

export { scoredCount };

// ---------------------------------------------------------------------------
// Development tracker
// ---------------------------------------------------------------------------

export async function getTrackerDetail(tx: Tx, userId: string, conceptId: string) {
  const [ms, notes, playtests, decisions, history] = await Promise.all([
    tx
      .select()
      .from(milestones)
      .where(and(eq(milestones.ownerId, userId), eq(milestones.conceptId, conceptId)))
      .orderBy(asc(milestones.sortOrder), asc(milestones.createdAt)),
    tx
      .select()
      .from(developmentNotes)
      .where(and(eq(developmentNotes.ownerId, userId), eq(developmentNotes.conceptId, conceptId)))
      .orderBy(desc(developmentNotes.createdAt)),
    tx
      .select()
      .from(playtestRecords)
      .where(and(eq(playtestRecords.ownerId, userId), eq(playtestRecords.conceptId, conceptId)))
      .orderBy(desc(playtestRecords.sessionDate), desc(playtestRecords.createdAt)),
    tx
      .select()
      .from(projectDecisions)
      .where(and(eq(projectDecisions.ownerId, userId), eq(projectDecisions.conceptId, conceptId)))
      .orderBy(desc(projectDecisions.decidedAt)),
    tx
      .select()
      .from(statusHistory)
      .where(and(eq(statusHistory.ownerId, userId), eq(statusHistory.conceptId, conceptId)))
      .orderBy(desc(statusHistory.changedAt)),
  ]);
  return { milestones: ms, notes, playtests, decisions, history };
}

export async function addMilestone(
  tx: Tx,
  userId: string,
  conceptId: string,
  input: { title: string; description: string; status: string },
): Promise<void> {
  const [{ maxOrder }] = await tx
    .select({ maxOrder: sql<number>`coalesce(max(${milestones.sortOrder}), 0)::int` })
    .from(milestones)
    .where(and(eq(milestones.ownerId, userId), eq(milestones.conceptId, conceptId)));
  await tx.insert(milestones).values({
    ownerId: userId,
    conceptId,
    title: input.title,
    description: input.description,
    status: input.status,
    sortOrder: maxOrder + 1,
    completedAt: input.status === "done" ? new Date() : null,
  });
}

export async function setMilestoneStatus(tx: Tx, userId: string, id: string, status: string): Promise<boolean> {
  const updated = await tx
    .update(milestones)
    .set({
      status,
      completedAt: status === "done" ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(and(eq(milestones.id, id), eq(milestones.ownerId, userId)))
    .returning({ id: milestones.id });
  return updated.length > 0;
}

export async function deleteMilestone(tx: Tx, userId: string, id: string): Promise<boolean> {
  const deleted = await tx
    .delete(milestones)
    .where(and(eq(milestones.id, id), eq(milestones.ownerId, userId)))
    .returning({ id: milestones.id });
  return deleted.length > 0;
}

export async function addDevelopmentNote(
  tx: Tx,
  userId: string,
  conceptId: string,
  input: { kind: string; body: string },
): Promise<void> {
  await tx.insert(developmentNotes).values({ ownerId: userId, conceptId, kind: input.kind, body: input.body });
}

export async function deleteDevelopmentNote(tx: Tx, userId: string, id: string): Promise<boolean> {
  const deleted = await tx
    .delete(developmentNotes)
    .where(and(eq(developmentNotes.id, id), eq(developmentNotes.ownerId, userId)))
    .returning({ id: developmentNotes.id });
  return deleted.length > 0;
}

export async function addPlaytest(
  tx: Tx,
  userId: string,
  conceptId: string,
  input: {
    sessionDate: string;
    buildLabel: string;
    participant: string;
    observations: string;
    confusionPoints: string;
    delightPoints: string;
    followUp: string;
  },
): Promise<void> {
  await tx.insert(playtestRecords).values({ ownerId: userId, conceptId, ...input });
}

export async function deletePlaytest(tx: Tx, userId: string, id: string): Promise<boolean> {
  const deleted = await tx
    .delete(playtestRecords)
    .where(and(eq(playtestRecords.id, id), eq(playtestRecords.ownerId, userId)))
    .returning({ id: playtestRecords.id });
  return deleted.length > 0;
}

export async function addDecision(
  tx: Tx,
  userId: string,
  conceptId: string,
  input: { decision: string; rationale: string; alternatives: string },
): Promise<void> {
  await tx.insert(projectDecisions).values({ ownerId: userId, conceptId, ...input });
}

export async function updateNextAction(
  tx: Tx,
  userId: string,
  conceptId: string,
  input: { nextAction: string; blockers: string },
): Promise<void> {
  await tx
    .update(gameConcepts)
    .set({ nextAction: input.nextAction, blockers: input.blockers, updatedAt: new Date() })
    .where(and(eq(gameConcepts.id, conceptId), eq(gameConcepts.ownerId, userId)));
}

// ---------------------------------------------------------------------------
// Research
// ---------------------------------------------------------------------------

export async function listResearch(tx: Tx, userId: string, conceptId: string) {
  return tx
    .select()
    .from(researchNotes)
    .where(and(eq(researchNotes.ownerId, userId), eq(researchNotes.conceptId, conceptId)))
    .orderBy(desc(researchNotes.updatedAt));
}

export async function addResearch(
  tx: Tx,
  userId: string,
  conceptId: string,
  input: { kind: string; title: string; body: string; sourceUrl: string; verification: string },
): Promise<void> {
  await tx.insert(researchNotes).values({ ownerId: userId, conceptId, ...input });
}

export async function setResearchVerification(
  tx: Tx,
  userId: string,
  id: string,
  verification: string,
): Promise<boolean> {
  const updated = await tx
    .update(researchNotes)
    .set({ verification, updatedAt: new Date() })
    .where(and(eq(researchNotes.id, id), eq(researchNotes.ownerId, userId)))
    .returning({ id: researchNotes.id });
  return updated.length > 0;
}

export async function deleteResearch(tx: Tx, userId: string, id: string): Promise<boolean> {
  const deleted = await tx
    .delete(researchNotes)
    .where(and(eq(researchNotes.id, id), eq(researchNotes.ownerId, userId)))
    .returning({ id: researchNotes.id });
  return deleted.length > 0;
}
