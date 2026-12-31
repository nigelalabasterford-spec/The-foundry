import { z } from "zod";
import {
  CRITERION_KEYS,
  MAX_SCORE,
  MIN_SCORE,
  type CriterionKey,
} from "@/lib/domain/evaluation";
import {
  GAME_STATUSES,
  MILESTONE_STATUSES,
  NOTE_KINDS,
  RESEARCH_KINDS,
  VERIFICATION_STATES,
} from "@/lib/constants";

/** Form values arrive as strings. Pull out only string entries. */
export function formObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

export type ParseResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Parses input with a schema and returns a plain, user-friendly error on failure. */
export function parseWith<T>(
  schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false; error: z.ZodError } },
  input: unknown,
): ParseResult<T> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };
  const first = result.error.issues[0];
  return { ok: false, error: first?.message ?? "Please check the form and try again." };
}

// ---------------------------------------------------------------------------
// Concepts
// ---------------------------------------------------------------------------

export interface ConceptFieldDef {
  name:
    | "title"
    | "pitch"
    | "coreHook"
    | "genre"
    | "targetAudience"
    | "coreLoop"
    | "primaryMechanics"
    | "interactingSystems"
    | "emergentInteractions"
    | "playerProgression"
    | "ownershipRewards"
    | "visualAudioDirection"
    | "strengths"
    | "weaknesses"
    | "unprovenAssumptions";
  label: string;
  group: "Identity" | "Design" | "Systems" | "Evaluation notes";
  multiline: boolean;
  max: number;
  help: string;
}

export const CONCEPT_FIELDS: readonly ConceptFieldDef[] = [
  { name: "title", label: "Title", group: "Identity", multiline: false, max: 120, help: "The working name of the concept." },
  { name: "pitch", label: "Short pitch", group: "Identity", multiline: true, max: 1000, help: "One to three sentences describing the game." },
  { name: "coreHook", label: "Core hook", group: "Identity", multiline: true, max: 1000, help: "Why would someone stop scrolling for this?" },
  { name: "genre", label: "Genre", group: "Identity", multiline: false, max: 200, help: "For example: spatial puzzle, life simulation." },
  { name: "targetAudience", label: "Target audience", group: "Identity", multiline: true, max: 1000, help: "Who is this for? Mark guesses as guesses." },
  { name: "coreLoop", label: "Core gameplay loop", group: "Design", multiline: true, max: 4000, help: "What does the player repeat? Describe the cycle step by step." },
  { name: "primaryMechanics", label: "Primary mechanics", group: "Design", multiline: true, max: 4000, help: "The verbs and rules the player uses." },
  { name: "playerProgression", label: "Player progression", group: "Design", multiline: true, max: 4000, help: "How the player grows, unlocks or advances." },
  { name: "ownershipRewards", label: "Ownership and rewards", group: "Design", multiline: true, max: 4000, help: "What the player keeps, collects or is recognised for." },
  { name: "interactingSystems", label: "Interacting systems", group: "Systems", multiline: true, max: 4000, help: "Which systems affect each other, and how." },
  { name: "emergentInteractions", label: "Emergent interactions", group: "Systems", multiline: true, max: 4000, help: "Surprising combinations you expect (or hope) players will find." },
  { name: "visualAudioDirection", label: "Visual and audio direction", group: "Design", multiline: true, max: 4000, help: "Mood, palette, sound, references." },
  { name: "strengths", label: "Strengths", group: "Evaluation notes", multiline: true, max: 4000, help: "What currently looks promising." },
  { name: "weaknesses", label: "Weaknesses", group: "Evaluation notes", multiline: true, max: 4000, help: "What currently looks weak or risky." },
  { name: "unprovenAssumptions", label: "Unproven assumptions", group: "Evaluation notes", multiline: true, max: 4000, help: "Things believed but not yet tested. Do not write them as facts." },
];

export type ConceptFieldName = ConceptFieldDef["name"];
export type ConceptInput = Record<ConceptFieldName, string>;

const conceptShape = Object.fromEntries(
  CONCEPT_FIELDS.map((f) => [
    f.name,
    f.name === "title"
      ? z.string().trim().min(1, "Give the concept a title.").max(f.max, `Title must be ${f.max} characters or fewer.`)
      : z.string().trim().max(f.max, `${f.label} must be ${f.max} characters or fewer.`),
  ]),
) as Record<ConceptFieldName, z.ZodString>;

export const conceptSchema = z.object(conceptShape);

export const emptyConceptInput = (): ConceptInput =>
  Object.fromEntries(CONCEPT_FIELDS.map((f) => [f.name, ""])) as ConceptInput;

export const statusSchema = z.enum(GAME_STATUSES, { message: "Choose a valid status." });

export const changeStatusSchema = z.object({
  toStatus: statusSchema,
  reason: z.string().trim().max(1000, "Keep the reason under 1000 characters.").default(""),
});

export const nextActionSchema = z.object({
  nextAction: z.string().trim().max(1000, "Keep the next action under 1000 characters."),
  blockers: z.string().trim().max(2000, "Keep blockers under 2000 characters."),
});

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

export const EVALUATION_SUMMARY_FIELDS = [
  { name: "strongestFeature", label: "Strongest demonstrated feature" },
  { name: "weakestArea", label: "Weakest area" },
  { name: "biggestAssumption", label: "Biggest unproven assumption" },
  { name: "mostImportantExperiment", label: "Most important experiment" },
  { name: "evidenceNeeded", label: "Evidence needed to validate the concept" },
  { name: "nextRecommendedAction", label: "Next recommended action" },
] as const;

export type EvaluationSummaryField = (typeof EVALUATION_SUMMARY_FIELDS)[number]["name"];
export type EvaluationSummaryInput = Record<EvaluationSummaryField, string>;

export interface EvaluationRowInput {
  criterionKey: CriterionKey;
  score: number | null;
  explanation: string;
  evidence: string;
}

export interface EvaluationFormInput {
  rows: EvaluationRowInput[];
  summary: EvaluationSummaryInput;
}

/**
 * Reads the evaluation bench form. Field names look like `score__hook_strength`,
 * `explanation__hook_strength`, `evidence__hook_strength`, and summary fields use
 * their camelCase names.
 */
export function parseEvaluationForm(formData: FormData): ParseResult<EvaluationFormInput> {
  const values = formObject(formData);
  const rows: EvaluationRowInput[] = [];
  const errors: string[] = [];

  for (const key of CRITERION_KEYS) {
    const raw = (values[`score__${key}`] ?? "").trim();
    let score: number | null = null;
    if (raw !== "") {
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < MIN_SCORE || parsed > MAX_SCORE) {
        errors.push(`Score for ${key.replaceAll("_", " ")} must be ${MIN_SCORE}-${MAX_SCORE} or unevaluated.`);
        continue;
      }
      score = parsed;
    }
    const explanation = (values[`explanation__${key}`] ?? "").trim();
    const evidence = (values[`evidence__${key}`] ?? "").trim();
    if (explanation.length > 2000 || evidence.length > 2000) {
      errors.push("Explanations and evidence must be 2000 characters or fewer.");
    }
    if (score !== null && (explanation === "" || evidence === "")) {
      errors.push(`Score ${score} needs both an explanation and evidence (${key.replaceAll("_", " ")}).`);
    }
    rows.push({ criterionKey: key, score, explanation, evidence });
  }

  const summary = {} as EvaluationSummaryInput;
  for (const field of EVALUATION_SUMMARY_FIELDS) {
    const value = (values[field.name] ?? "").trim();
    if (value.length > 2000) errors.push(`${field.label} must be 2000 characters or fewer.`);
    summary[field.name] = value;
  }

  if (errors.length > 0) return { ok: false, error: errors[0] };
  return { ok: true, data: { rows, summary } };
}

// ---------------------------------------------------------------------------
// Development tracker
// ---------------------------------------------------------------------------

export const milestoneSchema = z.object({
  title: z.string().trim().min(1, "Give the milestone a title.").max(160),
  description: z.string().trim().max(2000),
  status: z.enum(MILESTONE_STATUSES, { message: "Choose a valid milestone status." }),
});

export const noteSchema = z.object({
  kind: z.enum(NOTE_KINDS, { message: "Choose a note type." }),
  body: z.string().trim().min(1, "Write something before saving.").max(4000),
});

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD.")
  .refine((d) => !Number.isNaN(Date.parse(d)), "That date does not exist.");

export const playtestSchema = z.object({
  sessionDate: isoDate,
  buildLabel: z.string().trim().max(120),
  participant: z.string().trim().max(120),
  observations: z.string().trim().min(1, "Record at least one observation.").max(4000),
  confusionPoints: z.string().trim().max(4000),
  delightPoints: z.string().trim().max(4000),
  followUp: z.string().trim().max(4000),
});

export const decisionSchema = z.object({
  decision: z.string().trim().min(1, "State the decision.").max(300),
  rationale: z.string().trim().min(1, "Explain why you decided this.").max(4000),
  alternatives: z.string().trim().max(4000),
});

export const researchSchema = z.object({
  kind: z.enum(RESEARCH_KINDS, { message: "Choose a research type." }),
  title: z.string().trim().min(1, "Give the note a title.").max(200),
  body: z.string().trim().max(4000),
  sourceUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^https?:\/\//i.test(v), "Source links must start with http:// or https://."),
  verification: z.enum(VERIFICATION_STATES, { message: "Choose a verification state." }),
});

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.")
  .max(254);

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters for your password.")
  .max(200, "Password is too long.");

export const registerSchema = z.object({
  displayName: z.string().trim().min(1, "Enter a name you want to be called.").max(60),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "The new passwords do not match.",
    path: ["confirmPassword"],
  });
