import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db";
import * as s from "@/db/schema";
import { withUser, type Tx } from "@/db/with-user";
import type { ExportFile } from "@/lib/portability/format";

/**
 * Import rules
 * - "merge" (default): records whose id already belongs to this account are
 *   skipped, so re-importing the same file never duplicates anything. New
 *   records are added. If an id is already used by another account, the record
 *   receives a fresh id and its links are rewired automatically.
 * - "replace": deletes every record in this account first (after the user has
 *   typed REPLACE in the UI), then imports the file with its original ids.
 * Everything is written in one transaction: it either fully succeeds or leaves
 * the account untouched.
 */

export type ImportMode = "merge" | "replace";

export interface ImportTableSummary {
  name: string;
  inserted: number;
  skipped: number;
}

export interface ImportSummary {
  mode: ImportMode;
  tables: ImportTableSummary[];
  warnings: string[];
}

type Row = Record<string, unknown>;

interface PlanStep {
  name: string;
  table: PgTable;
  rows: Row[];
}

interface ImportPlan {
  summary: ImportSummary;
  steps: PlanStep[];
}

/** Table name in the database for each owned table. Used for raw id lookups. */
const SQL_NAME = {
  gameConcepts: "game_concepts",
  evaluations: "evaluations",
  evaluationSummaries: "evaluation_summaries",
  milestones: "milestones",
  developmentNotes: "development_notes",
  statusHistory: "status_history",
  playtestRecords: "playtest_records",
  projectDecisions: "project_decisions",
  researchNotes: "research_notes",
} as const;

const TABLE_FOR = {
  gameConcepts: s.gameConcepts,
  evaluations: s.evaluations,
  evaluationSummaries: s.evaluationSummaries,
  milestones: s.milestones,
  developmentNotes: s.developmentNotes,
  statusHistory: s.statusHistory,
  playtestRecords: s.playtestRecords,
  projectDecisions: s.projectDecisions,
  researchNotes: s.researchNotes,
} as const;

const CHILD_SECTIONS = [
  "milestones",
  "developmentNotes",
  "statusHistory",
  "playtestRecords",
  "projectDecisions",
  "researchNotes",
] as const;

const DATE_KEYS = ["createdAt", "updatedAt", "completedAt", "decidedAt", "changedAt"];
const BATCH_SIZE = 500;

function prepareRow(row: Row, userId: string): Row {
  const out: Row = { ...row, ownerId: userId };
  for (const key of DATE_KEYS) {
    const value = out[key];
    if (typeof value === "string") out[key] = new Date(value);
  }
  // Remove undefined so database defaults apply.
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key];
  return out;
}

async function ownedIds(tx: Tx, sqlName: string, userId: string): Promise<Set<string>> {
  const result = await tx.execute<{ id: string }>(
    sql`select id::text as id from ${sql.identifier(sqlName)} where owner_id = ${userId}::uuid`,
  );
  return new Set(result.rows.map((r) => r.id));
}

/** Ids that already exist but belong to a different account. */
async function idsOwnedByOthers(sqlName: string, ids: string[], userId: string): Promise<Set<string>> {
  // Ids were validated as UUIDs by the import schema, so this literal is safe to build.
  const valid = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (valid.length === 0) return new Set();
  const arrayLiteral = `{${valid.join(",")}}`;
  const result = await db.execute<{ id: string }>(
    sql`select id::text as id from ${sql.identifier(sqlName)} where id = any(${arrayLiteral}::uuid[]) and owner_id <> ${userId}::uuid`,
  );
  return new Set(result.rows.map((r) => r.id));
}

export async function planImport(userId: string, file: ExportFile, mode: ImportMode): Promise<ImportPlan> {
  const data = file.data;
  const replace = mode === "replace";
  const warnings: string[] = [];

  const criteria = await db.select({ id: s.evaluationCriteria.id, key: s.evaluationCriteria.key }).from(s.evaluationCriteria);
  const criterionIdByKey = new Map(criteria.map((c) => [c.key, c.id]));

  // Ids already owned by this account (ignored in replace mode because they will be deleted).
  const owned = new Map<string, Set<string>>();
  let ownedPairs = new Set<string>();
  let ownedSummaries = new Set<string>();
  if (!replace) {
    await withUser(userId, async (tx) => {
      for (const [name, sqlName] of Object.entries(SQL_NAME)) {
        // evaluation_summaries is keyed by concept_id, so it is handled separately below.
        if (name === "evaluationSummaries") continue;
        owned.set(name, await ownedIds(tx, sqlName, userId));
      }
      const pairs = await tx.execute<{ concept_id: string; criterion_id: string }>(
        sql`select concept_id::text, criterion_id::text from evaluations where owner_id = ${userId}::uuid`,
      );
      ownedPairs = new Set(pairs.rows.map((p) => `${p.concept_id}:${p.criterion_id}`));
      const summaries = await tx.execute<{ concept_id: string }>(
        sql`select concept_id::text from evaluation_summaries where owner_id = ${userId}::uuid`,
      );
      ownedSummaries = new Set(summaries.rows.map((r) => r.concept_id));
    });
  }
  const ownedSet = (name: keyof typeof SQL_NAME) => owned.get(name) ?? new Set<string>();

  // Ids that exist for other accounts (we must not reuse them).
  const takenByOthers = new Map<string, Set<string>>();
  for (const [name, sqlName] of Object.entries(SQL_NAME)) {
    if (name === "evaluationSummaries") continue;
    const sectionRows = data[name as keyof typeof data] as { id: string }[];
    const ids = sectionRows.map((r) => r.id);
    takenByOthers.set(name, await idsOwnedByOthers(sqlName, ids, userId));
  }

  const steps: PlanStep[] = [];
  const counts = new Map<string, ImportTableSummary>();
  const countFor = (name: string) => {
    let c = counts.get(name);
    if (!c) {
      c = { name, inserted: 0, skipped: 0 };
      counts.set(name, c);
    }
    return c;
  };
  const stepRows = new Map<string, Row[]>();
  const rowsFor = (name: string) => {
    let r = stepRows.get(name);
    if (!r) {
      r = [];
      stepRows.set(name, r);
    }
    return r;
  };

  // 1. Concepts
  const conceptMap = new Map<string, string>();
  const seenInFile = new Map<string, Set<string>>();
  const markSeen = (name: string, id: string) => {
    let set = seenInFile.get(name);
    if (!set) seenInFile.set(name, (set = new Set()));
    if (set.has(id)) return false;
    set.add(id);
    return true;
  };

  for (const concept of data.gameConcepts) {
    if (!markSeen("gameConcepts", concept.id)) {
      warnings.push(`The file contains concept "${concept.title}" twice; the second copy was ignored.`);
      continue;
    }
    if (ownedSet("gameConcepts").has(concept.id)) {
      conceptMap.set(concept.id, concept.id);
      countFor("gameConcepts").skipped++;
      continue;
    }
    const finalId = takenByOthers.get("gameConcepts")?.has(concept.id) ? randomUUID() : concept.id;
    conceptMap.set(concept.id, finalId);
    rowsFor("gameConcepts").push(prepareRow({ ...concept, id: finalId }, userId));
    countFor("gameConcepts").inserted++;
  }

  // 2. Evaluations (one per concept and criterion)
  for (const e of data.evaluations) {
    const conceptId = conceptMap.get(e.conceptId);
    if (!conceptId) {
      warnings.push("An evaluation refers to a concept that is not in the file; it was skipped.");
      countFor("evaluations").skipped++;
      continue;
    }
    const criterionId = criterionIdByKey.get(e.criterionKey);
    if (!criterionId) {
      warnings.push(`An evaluation uses unknown criterion "${e.criterionKey}"; it was skipped.`);
      countFor("evaluations").skipped++;
      continue;
    }
    const pair = `${conceptId}:${criterionId}`;
    if (ownedPairs.has(pair) || !markSeen("evaluations", pair) || ownedSet("evaluations").has(e.id)) {
      countFor("evaluations").skipped++;
      continue;
    }
    const finalId = takenByOthers.get("evaluations")?.has(e.id) ? randomUUID() : e.id;
    rowsFor("evaluations").push(
      prepareRow(
        {
          id: finalId,
          conceptId,
          criterionId,
          score: e.score,
          explanation: e.explanation,
          evidence: e.evidence,
          createdAt: e.createdAt,
          updatedAt: e.updatedAt,
        },
        userId,
      ),
    );
    countFor("evaluations").inserted++;
  }

  // 3. Evaluation summaries (one per concept)
  for (const summary of data.evaluationSummaries) {
    const conceptId = conceptMap.get(summary.conceptId);
    if (!conceptId) {
      countFor("evaluationSummaries").skipped++;
      warnings.push("A summary refers to a concept that is not in the file; it was skipped.");
      continue;
    }
    if (ownedSummaries.has(conceptId) || !markSeen("evaluationSummaries", conceptId)) {
      countFor("evaluationSummaries").skipped++;
      continue;
    }
    rowsFor("evaluationSummaries").push(prepareRow({ ...summary, conceptId }, userId));
    countFor("evaluationSummaries").inserted++;
  }

  // 4. Child records
  for (const section of CHILD_SECTIONS) {
    const list = data[section] as { id: string; conceptId: string }[];
    for (const row of list) {
      const conceptId = conceptMap.get(row.conceptId);
      if (!conceptId) {
        countFor(section).skipped++;
        warnings.push(`Some ${section} refer to concepts that are not in the file; they were skipped.`);
        continue;
      }
      if (ownedSet(section).has(row.id) || !markSeen(section, row.id)) {
        countFor(section).skipped++;
        continue;
      }
      const finalId = takenByOthers.get(section)?.has(row.id) ? randomUUID() : row.id;
      rowsFor(section).push(prepareRow({ ...row, id: finalId, conceptId }, userId));
      countFor(section).inserted++;
    }
  }

  const order: (keyof typeof TABLE_FOR)[] = [
    "gameConcepts",
    "evaluations",
    "evaluationSummaries",
    ...CHILD_SECTIONS,
  ];
  for (const name of order) {
    const rows = stepRows.get(name) ?? [];
    countFor(name);
    steps.push({ name, table: TABLE_FOR[name], rows });
  }

  const tables = order.map((name) => countFor(name));
  return {
    summary: { mode, tables, warnings: [...new Set(warnings)].slice(0, 20) },
    steps,
  };
}

/** Writes the planned rows. Use `planImport` first to preview the result. */
export async function applyImport(userId: string, file: ExportFile, mode: ImportMode): Promise<ImportSummary> {
  const plan = await planImport(userId, file, mode);

  await withUser(userId, async (tx) => {
    if (mode === "replace") {
      await tx.delete(s.gameConcepts).where(eq(s.gameConcepts.ownerId, userId));
    }
    for (const step of plan.steps) {
      for (let i = 0; i < step.rows.length; i += BATCH_SIZE) {
        const batch = step.rows.slice(i, i + BATCH_SIZE);
        // The table union is erased here because each batch is validated by the schema above.
        await tx.insert(step.table).values(batch as never).onConflictDoNothing();
      }
    }
  });

  return plan.summary;
}
