import { z } from "zod";
import {
  GAME_STATUSES,
  MILESTONE_STATUSES,
  NOTE_KINDS,
  RESEARCH_KINDS,
  VERIFICATION_STATES,
} from "@/lib/constants";
import { CRITERION_KEYS } from "@/lib/domain/evaluation";
import { CONCEPT_FIELDS, EVALUATION_SUMMARY_FIELDS } from "@/lib/validation";

/**
 * The portable file format for "Export my data" and "Import".
 * Bump EXPORT_VERSION and add a migration path when the shape changes.
 * Field names are camelCase and mirror the database columns; criteria are
 * referenced by their stable key ("hook_strength") rather than by database id.
 */

export const EXPORT_FORMAT = "the-foundry-export" as const;
export const EXPORT_VERSION = 1 as const;
export const MAX_ROWS_PER_TABLE = 5000;
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

const uuid = z.uuid({ message: "Every record needs a valid id." });
const timestamp = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Dates must be valid ISO timestamps.");
const optionalTimestamp = timestamp.optional();
const boundedText = (max: number) => z.string().max(max).default("");
const rows = <T extends z.ZodType>(schema: T) => z.array(schema).max(MAX_ROWS_PER_TABLE).default([]);

const conceptTextShape = Object.fromEntries(
  CONCEPT_FIELDS.filter((f) => f.name !== "title").map((f) => [f.name, boundedText(f.max)]),
);

const conceptRow = z.object({
  id: uuid,
  title: z.string().trim().min(1, "A concept is missing its title.").max(120),
  ...conceptTextShape,
  status: z.enum(GAME_STATUSES, { message: "A concept has an unknown status." }),
  statusBeforeArchive: z.enum(GAME_STATUSES).nullable().optional(),
  nextAction: boundedText(1000),
  blockers: boundedText(2000),
  createdAt: optionalTimestamp,
  updatedAt: optionalTimestamp,
});

const evaluationRow = z
  .object({
    id: uuid,
    conceptId: uuid,
    criterionKey: z.enum(CRITERION_KEYS, { message: "An evaluation references an unknown criterion." }),
    score: z.number().int().min(1).max(5).nullable(),
    explanation: boundedText(2000),
    evidence: boundedText(2000),
    createdAt: optionalTimestamp,
    updatedAt: optionalTimestamp,
  })
  .refine(
    (r) => r.score === null || (r.explanation.trim() !== "" && r.evidence.trim() !== ""),
    "A scored evaluation needs both an explanation and evidence.",
  );

const summaryShape = Object.fromEntries(EVALUATION_SUMMARY_FIELDS.map((f) => [f.name, boundedText(2000)]));
const evaluationSummaryRow = z.object({
  conceptId: uuid,
  ...summaryShape,
  createdAt: optionalTimestamp,
  updatedAt: optionalTimestamp,
});

const milestoneRow = z.object({
  id: uuid,
  conceptId: uuid,
  title: z.string().trim().min(1).max(160),
  description: boundedText(2000),
  status: z.enum(MILESTONE_STATUSES),
  sortOrder: z.number().int().min(0).max(100000).default(0),
  completedAt: timestamp.nullable().optional(),
  createdAt: optionalTimestamp,
  updatedAt: optionalTimestamp,
});

const developmentNoteRow = z.object({
  id: uuid,
  conceptId: uuid,
  kind: z.enum(NOTE_KINDS),
  body: z.string().trim().min(1).max(4000),
  createdAt: optionalTimestamp,
  updatedAt: optionalTimestamp,
});

const statusHistoryRow = z.object({
  id: uuid,
  conceptId: uuid,
  fromStatus: z.enum(GAME_STATUSES).nullable().optional(),
  toStatus: z.enum(GAME_STATUSES),
  reason: boundedText(1000),
  changedAt: optionalTimestamp,
});

const playtestRow = z.object({
  id: uuid,
  conceptId: uuid,
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Playtest dates must be YYYY-MM-DD."),
  buildLabel: boundedText(120),
  participant: boundedText(120),
  observations: z.string().trim().min(1).max(4000),
  confusionPoints: boundedText(4000),
  delightPoints: boundedText(4000),
  followUp: boundedText(4000),
  createdAt: optionalTimestamp,
  updatedAt: optionalTimestamp,
});

const decisionRow = z.object({
  id: uuid,
  conceptId: uuid,
  decision: z.string().trim().min(1).max(300),
  rationale: z.string().trim().min(1).max(4000),
  alternatives: boundedText(4000),
  decidedAt: optionalTimestamp,
  createdAt: optionalTimestamp,
});

const researchRow = z.object({
  id: uuid,
  conceptId: uuid,
  kind: z.enum(RESEARCH_KINDS),
  title: z.string().trim().min(1).max(200),
  body: boundedText(4000),
  sourceUrl: boundedText(500),
  verification: z.enum(VERIFICATION_STATES).default("unverified"),
  createdAt: optionalTimestamp,
  updatedAt: optionalTimestamp,
});

export const exportFileSchema = z.object({
  format: z.literal(EXPORT_FORMAT, { message: "This file is not a Foundry export." }),
  version: z.literal(EXPORT_VERSION, {
    message: `This file uses an unsupported export version. This app reads version ${EXPORT_VERSION}.`,
  }),
  exportedAt: optionalTimestamp,
  data: z.object({
    gameConcepts: rows(conceptRow),
    evaluations: rows(evaluationRow),
    evaluationSummaries: rows(evaluationSummaryRow),
    milestones: rows(milestoneRow),
    developmentNotes: rows(developmentNoteRow),
    statusHistory: rows(statusHistoryRow),
    playtestRecords: rows(playtestRow),
    projectDecisions: rows(decisionRow),
    researchNotes: rows(researchRow),
  }),
});

export type ExportFile = z.infer<typeof exportFileSchema>;

export const DATA_SECTIONS = [
  "gameConcepts",
  "evaluations",
  "evaluationSummaries",
  "milestones",
  "developmentNotes",
  "statusHistory",
  "playtestRecords",
  "projectDecisions",
  "researchNotes",
] as const;
