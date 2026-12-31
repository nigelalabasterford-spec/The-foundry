/**
 * Shared constants. Kept free of database and framework imports so that both
 * server code and client components can use them.
 */

export const GAME_STATUSES = [
  "New Idea",
  "Exploring",
  "Under Evaluation",
  "Prototype Candidate",
  "Prototyping",
  "In Development",
  "Completed",
  "Archived",
] as const;
export type GameStatus = (typeof GAME_STATUSES)[number];

export const MILESTONE_STATUSES = ["planned", "in_progress", "done"] as const;
export const MILESTONE_LABELS: Record<(typeof MILESTONE_STATUSES)[number], string> = {
  planned: "Planned",
  in_progress: "In progress",
  done: "Done",
};

export const NOTE_KINDS = ["note", "progress"] as const;
export const NOTE_LABELS: Record<(typeof NOTE_KINDS)[number], string> = {
  note: "Development note",
  progress: "Progress update",
};

export const RESEARCH_KINDS = [
  "reference",
  "comparable",
  "market",
  "inspiration",
  "finding",
  "question",
] as const;
export const RESEARCH_LABELS: Record<(typeof RESEARCH_KINDS)[number], string> = {
  reference: "Game reference",
  comparable: "Comparable game",
  market: "Market observation",
  inspiration: "Design inspiration",
  finding: "Research finding",
  question: "Question to investigate",
};

export const VERIFICATION_STATES = ["unverified", "verified", "disputed"] as const;
export const VERIFICATION_LABELS: Record<(typeof VERIFICATION_STATES)[number], string> = {
  unverified: "Unverified (assumption or guess)",
  verified: "Verified (with source)",
  disputed: "Disputed",
};

/** Plain-English guidance shown beside each stage. Nothing here is enforced. */
export const STATUS_GUIDANCE: Record<GameStatus, string> = {
  "New Idea": "Just captured. Keep it cheap and fast.",
  Exploring: "Worth thinking about. Gather questions and references.",
  "Under Evaluation": "Being scored on the Evaluation Bench.",
  "Prototype Candidate": "Strong enough to test with a small prototype.",
  Prototyping: "A rough test is underway.",
  "In Development": "Actively being built.",
  Completed: "Finished. Keep the history.",
  Archived: "Set aside. Nothing is deleted; restore at any time.",
};
