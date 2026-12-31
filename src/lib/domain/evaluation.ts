/**
 * Pure evaluation logic: no database, no framework imports.
 * Everything here is unit-tested in tests/unit/evaluation.test.ts.
 *
 * Design rules (from the product brief):
 * - Scores are 1-5 or unevaluated (null). Unevaluated is never treated as zero
 *   and is never silently averaged in.
 * - Nothing here declares a final winner. Category leaders are *provisional*
 *   readings of the scores you have entered. The UI labels them that way.
 * - Category formulas are simple, equal-weighted averages of named criteria.
 *   They are documented here so you can change them deliberately.
 */

export const CRITERION_KEYS = [
  "hook_strength",
  "core_clarity",
  "mechanical_emergence",
  "strategic_depth",
  "player_agency",
  "player_ownership",
  "emotional_appeal",
  "replayability",
  "accessibility",
  "originality",
  "production_feasibility",
  "prototypeability",
] as const;

export type CriterionKey = (typeof CRITERION_KEYS)[number];
export type ScoreMap = Partial<Record<CriterionKey, number | null>>;

export const MIN_SCORE = 1;
export const MAX_SCORE = 5;

/** Scores at or above this value count as "adequate" in readiness checks. */
export const ADEQUATE_SCORE = 3;

export interface CategoryDefinition {
  key: CategoryKey;
  label: string;
  /** Plain-English explanation shown next to the result. */
  description: string;
  criteria: readonly CriterionKey[];
}

export const CATEGORY_KEYS = [
  "overall",
  "mechanical",
  "prototype",
  "commercial",
  "next_dev",
] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export const CATEGORIES: readonly CategoryDefinition[] = [
  {
    key: "overall",
    label: "Best overall concept",
    description: "Equal-weighted average of all twelve criteria. Requires every criterion to be scored.",
    criteria: CRITERION_KEYS,
  },
  {
    key: "mechanical",
    label: "Most interesting mechanical system",
    description: "Average of mechanical emergence, strategic depth and originality.",
    criteria: ["mechanical_emergence", "strategic_depth", "originality"],
  },
  {
    key: "prototype",
    label: "Easiest concept to prototype",
    description: "Average of prototypeability, production feasibility and clarity of core gameplay.",
    criteria: ["prototypeability", "production_feasibility", "core_clarity"],
  },
  {
    key: "commercial",
    label: "Strongest commercial potential",
    description:
      "A proxy from your own scores only (hook, accessibility, originality, replayability). It is not market data: validate it with research notes.",
    criteria: ["hook_strength", "accessibility", "originality", "replayability"],
  },
  {
    key: "next_dev",
    label: "Best candidate for the next project",
    description:
      "Average of hook, clarity, prototypeability and production feasibility. Check readiness before committing.",
    criteria: ["hook_strength", "core_clarity", "prototypeability", "production_feasibility"],
  },
];

export interface CandidateScores {
  id: string;
  scores: ScoreMap;
}

export interface CategoryCandidateResult {
  id: string;
  /** Mean of the category criteria, rounded to two decimals, or null when incomplete. */
  value: number | null;
  missing: CriterionKey[];
}

export type CategoryStatus =
  /** One candidate has the highest eligible value. */
  | "leader"
  /** Two or more candidates share the highest eligible value. */
  | "tie"
  /** No candidate has a complete set of scores for this category. */
  | "insufficient";

export interface CategoryResult {
  key: CategoryKey;
  label: string;
  description: string;
  status: CategoryStatus;
  leaderIds: string[];
  leaderValue: number | null;
  candidates: CategoryCandidateResult[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Mean of the scored values for the given criteria, or null when any is unscored. */
export function categoryValue(scores: ScoreMap, criteria: readonly CriterionKey[]): {
  value: number | null;
  missing: CriterionKey[];
} {
  const missing: CriterionKey[] = [];
  let total = 0;
  for (const key of criteria) {
    const score = scores[key];
    if (typeof score !== "number" || !Number.isInteger(score) || score < MIN_SCORE || score > MAX_SCORE) {
      missing.push(key);
    } else {
      total += score;
    }
  }
  if (missing.length > 0) return { value: null, missing };
  return { value: round2(total / criteria.length), missing };
}

/** Computes one category's provisional leader across a set of candidates. */
export function computeCategory(
  definition: CategoryDefinition,
  candidates: readonly CandidateScores[],
): CategoryResult {
  const results: CategoryCandidateResult[] = candidates.map((c) => {
    const { value, missing } = categoryValue(c.scores, definition.criteria);
    return { id: c.id, value, missing };
  });

  const eligible = results.filter((r): r is CategoryCandidateResult & { value: number } => r.value !== null);
  if (eligible.length === 0) {
    return {
      key: definition.key,
      label: definition.label,
      description: definition.description,
      status: "insufficient",
      leaderIds: [],
      leaderValue: null,
      candidates: results,
    };
  }

  const best = Math.max(...eligible.map((r) => r.value));
  const leaderIds = eligible.filter((r) => r.value === best).map((r) => r.id);

  return {
    key: definition.key,
    label: definition.label,
    description: definition.description,
    status: leaderIds.length > 1 ? "tie" : "leader",
    leaderIds,
    leaderValue: best,
    candidates: results,
  };
}

/** Computes every category for a comparison set. */
export function computeAllCategories(candidates: readonly CandidateScores[]): CategoryResult[] {
  return CATEGORIES.map((def) => computeCategory(def, candidates));
}

/** Number of criteria with a score (1-5). Unscored criteria are ignored. */
export function scoredCount(scores: ScoreMap): number {
  return CRITERION_KEYS.filter((k) => {
    const s = scores[k];
    return typeof s === "number" && s >= MIN_SCORE && s <= MAX_SCORE;
  }).length;
}

// ---------------------------------------------------------------------------
// Development readiness
// ---------------------------------------------------------------------------

export type ReadinessLevel = "unassessed" | "exploring" | "prototype_ready" | "development_ready";

export const READINESS_LABELS: Record<ReadinessLevel, string> = {
  unassessed: "Not yet assessed",
  exploring: "Still exploring",
  prototype_ready: "Ready to prototype",
  development_ready: "Ready for development",
};

export interface ReadinessInput {
  scores: ScoreMap;
  /** criterion key -> true when the score's evidence text is non-blank */
  evidencePresent: Partial<Record<CriterionKey, boolean>>;
  summaryComplete: boolean;
  nextAction: string;
  blockers: string;
  milestoneCount: number;
}

export interface ReadinessCheck {
  key: string;
  label: string;
  passed: boolean;
  /** Whether this check is required for "prototype ready" (otherwise only for "development ready"). */
  forPrototype: boolean;
}

export interface ReadinessResult {
  level: ReadinessLevel;
  label: string;
  scoredCount: number;
  checks: ReadinessCheck[];
}

/**
 * Readiness is a checklist, not a verdict. A concept can be "ready to prototype"
 * while still missing development-only items such as milestones.
 */
export function computeReadiness(input: ReadinessInput): ReadinessResult {
  const scored = scoredCount(input.scores);
  const scoredKeys = CRITERION_KEYS.filter((k) => {
    const s = input.scores[k];
    return typeof s === "number" && s >= MIN_SCORE && s <= MAX_SCORE;
  });
  const everyScoreHasEvidence = scoredKeys.every((k) => input.evidencePresent[k] === true);

  const checks: ReadinessCheck[] = [
    { key: "all_scored", label: "All twelve criteria scored", passed: scored === CRITERION_KEYS.length, forPrototype: true },
    { key: "evidence", label: "Every score has supporting evidence", passed: scored > 0 && everyScoreHasEvidence, forPrototype: true },
    { key: "summary", label: "Evaluation summary completed", passed: input.summaryComplete, forPrototype: true },
    { key: "next_action", label: "Next action defined", passed: input.nextAction.trim() !== "", forPrototype: true },
    {
      key: "prototypeability",
      label: `Prototypeability is at least ${ADEQUATE_SCORE}`,
      passed: (input.scores.prototypeability ?? 0) >= ADEQUATE_SCORE,
      forPrototype: true,
    },
    {
      key: "no_blockers",
      label: "No open blockers",
      passed: input.blockers.trim() === "",
      forPrototype: false,
    },
    {
      key: "feasibility",
      label: `Production feasibility is at least ${ADEQUATE_SCORE}`,
      passed: (input.scores.production_feasibility ?? 0) >= ADEQUATE_SCORE,
      forPrototype: false,
    },
    {
      key: "milestones",
      label: "At least one milestone planned",
      passed: input.milestoneCount >= 1,
      forPrototype: false,
    },
  ];

  let level: ReadinessLevel;
  const prototypeChecks = checks.filter((c) => c.forPrototype);
  if (scored < 6) {
    level = "unassessed";
  } else if (!prototypeChecks.every((c) => c.passed)) {
    level = "exploring";
  } else if (!checks.every((c) => c.passed)) {
    level = "prototype_ready";
  } else {
    level = "development_ready";
  }

  return { level, label: READINESS_LABELS[level], scoredCount: scored, checks };
}

/** Validation for a single score row: a score needs an explanation and evidence. */
export function scoreRowErrors(row: { score: number | null; explanation: string; evidence: string }): string[] {
  const errors: string[] = [];
  if (row.score === null) return errors;
  if (row.explanation.trim() === "") errors.push("Explain the score.");
  if (row.evidence.trim() === "") errors.push("Add supporting evidence for the score.");
  return errors;
}
