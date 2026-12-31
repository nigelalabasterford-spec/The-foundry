import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  CRITERION_KEYS,
  categoryValue,
  computeAllCategories,
  computeCategory,
  computeReadiness,
  scoreRowErrors,
  scoredCount,
  type ReadinessInput,
  type ScoreMap,
} from "@/lib/domain/evaluation";

const fullScores = (value: number): ScoreMap =>
  Object.fromEntries(CRITERION_KEYS.map((k) => [k, value])) as ScoreMap;

const prototypeCategory = CATEGORIES.find((c) => c.key === "prototype")!;
const overallCategory = CATEGORIES.find((c) => c.key === "overall")!;
const mechanicalCategory = CATEGORIES.find((c) => c.key === "mechanical")!;

describe("categoryValue", () => {
  it("averages the named criteria to two decimals", () => {
    const scores: ScoreMap = { prototypeability: 4, production_feasibility: 3, core_clarity: 4 };
    expect(categoryValue(scores, prototypeCategory.criteria)).toEqual({ value: 3.67, missing: [] });
  });

  it("returns null and lists missing criteria instead of treating unscored as zero", () => {
    const scores: ScoreMap = { prototypeability: 5, production_feasibility: null };
    const result = categoryValue(scores, prototypeCategory.criteria);
    expect(result.value).toBeNull();
    expect(result.missing).toEqual(["production_feasibility", "core_clarity"]);
  });

  it("rejects out-of-range values as missing", () => {
    const result = categoryValue({ prototypeability: 9, production_feasibility: 3, core_clarity: 3 }, prototypeCategory.criteria);
    expect(result.value).toBeNull();
    expect(result.missing).toContain("prototypeability");
  });
});

describe("computeCategory", () => {
  it("names a single leader when one candidate scores highest", () => {
    const result = computeCategory(prototypeCategory, [
      { id: "a", scores: { prototypeability: 5, production_feasibility: 5, core_clarity: 5 } },
      { id: "b", scores: { prototypeability: 2, production_feasibility: 3, core_clarity: 3 } },
    ]);
    expect(result.status).toBe("leader");
    expect(result.leaderIds).toEqual(["a"]);
    expect(result.leaderValue).toBe(5);
  });

  it("reports a tie rather than picking a winner arbitrarily", () => {
    const result = computeCategory(prototypeCategory, [
      { id: "a", scores: { prototypeability: 4, production_feasibility: 4, core_clarity: 4 } },
      { id: "b", scores: { prototypeability: 4, production_feasibility: 4, core_clarity: 4 } },
    ]);
    expect(result.status).toBe("tie");
    expect(result.leaderIds.sort()).toEqual(["a", "b"]);
  });

  it("declares insufficient evidence when no candidate has a complete set", () => {
    const result = computeCategory(prototypeCategory, [
      { id: "a", scores: { prototypeability: 5 } },
      { id: "b", scores: {} },
    ]);
    expect(result.status).toBe("insufficient");
    expect(result.leaderIds).toEqual([]);
  });

  it("ignores incomplete candidates when a complete one exists", () => {
    const result = computeCategory(prototypeCategory, [
      { id: "partial", scores: { prototypeability: 5 } },
      { id: "complete", scores: { prototypeability: 2, production_feasibility: 2, core_clarity: 2 } },
    ]);
    expect(result.status).toBe("leader");
    expect(result.leaderIds).toEqual(["complete"]);
  });

  it("requires all twelve criteria for the overall category", () => {
    const almost = { ...fullScores(5), prototypeability: null };
    const result = computeCategory(overallCategory, [
      { id: "a", scores: almost },
      { id: "b", scores: fullScores(3) },
    ]);
    expect(result.leaderIds).toEqual(["b"]);
    expect(result.candidates[0]?.value).toBeNull();
  });

  it("uses the mechanical emergence criteria for the mechanical category", () => {
    expect(mechanicalCategory.criteria).toEqual(["mechanical_emergence", "strategic_depth", "originality"]);
  });
});

describe("computeAllCategories", () => {
  it("returns five distinct categories and never a single global winner", () => {
    const results = computeAllCategories([
      { id: "a", scores: fullScores(5) },
      { id: "b", scores: fullScores(2) },
    ]);
    expect(results.map((r) => r.key)).toEqual(["overall", "mechanical", "prototype", "commercial", "next_dev"]);
    expect(new Set(results.map((r) => r.label)).size).toBe(5);
  });

  it("can give different leaders for different categories", () => {
    const shape = (over: Partial<ScoreMap>) => ({ ...fullScores(3), ...over });
    const results = computeAllCategories([
      { id: "mechanical-heavy", scores: shape({ mechanical_emergence: 5, strategic_depth: 5, originality: 5, prototypeability: 1, production_feasibility: 1, core_clarity: 1 }) },
      { id: "easy-to-build", scores: shape({ mechanical_emergence: 2, strategic_depth: 2, originality: 2, prototypeability: 5, production_feasibility: 5, core_clarity: 5 }) },
    ]);
    const byKey = Object.fromEntries(results.map((r) => [r.key, r]));
    expect(byKey.mechanical?.leaderIds).toEqual(["mechanical-heavy"]);
    expect(byKey.prototype?.leaderIds).toEqual(["easy-to-build"]);
  });
});

describe("scoredCount", () => {
  it("counts only valid scores", () => {
    expect(scoredCount({ hook_strength: 3, core_clarity: null, accessibility: 0 as number })).toBe(1);
    expect(scoredCount(fullScores(4))).toBe(12);
  });
});

describe("computeReadiness", () => {
  const complete: ReadinessInput = {
    scores: fullScores(4),
    evidencePresent: Object.fromEntries(CRITERION_KEYS.map((k) => [k, true])),
    summaryComplete: true,
    nextAction: "Build a paper prototype of the routing loop",
    blockers: "",
    milestoneCount: 2,
  };

  it("is unassessed with fewer than six scores", () => {
    const result = computeReadiness({ ...complete, scores: { hook_strength: 4 } });
    expect(result.level).toBe("unassessed");
  });

  it("is development ready only when every check passes", () => {
    expect(computeReadiness(complete).level).toBe("development_ready");
  });

  it("is prototype ready when development-only checks are missing", () => {
    const result = computeReadiness({ ...complete, milestoneCount: 0 });
    expect(result.level).toBe("prototype_ready");
    expect(result.checks.find((c) => c.key === "milestones")?.passed).toBe(false);
  });

  it("is exploring when a blocker-free prototype path is not yet defined", () => {
    expect(computeReadiness({ ...complete, nextAction: "   " }).level).toBe("exploring");
  });

  it("requires evidence for every scored criterion", () => {
    const result = computeReadiness({ ...complete, evidencePresent: { hook_strength: true } });
    expect(result.checks.find((c) => c.key === "evidence")?.passed).toBe(false);
    expect(result.level).toBe("exploring");
  });

  it("treats open blockers as blocking development readiness", () => {
    const result = computeReadiness({ ...complete, blockers: "Waiting on art direction" });
    expect(result.level).toBe("prototype_ready");
  });
});

describe("scoreRowErrors", () => {
  it("allows unscored rows with no explanation", () => {
    expect(scoreRowErrors({ score: null, explanation: "", evidence: "" })).toEqual([]);
  });

  it("requires explanation and evidence for any score", () => {
    expect(scoreRowErrors({ score: 3, explanation: "", evidence: "" })).toHaveLength(2);
    expect(scoreRowErrors({ score: 3, explanation: "Clear loop", evidence: "   " })).toHaveLength(1);
    expect(scoreRowErrors({ score: 3, explanation: "Clear loop", evidence: "Playtest P2" })).toEqual([]);
  });
});
