import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { pool } from "@/db";
import { withUser } from "@/db/with-user";
import { developmentNotes, evaluationCriteria, evaluationSummaries, milestones, statusHistory } from "@/db/schema";
import {
  changeStatus,
  createConcept,
  deleteConcept,
  duplicateConcept,
  getConcept,
  listConcepts,
  updateConcept,
} from "@/lib/data/concepts";
import { addMilestone, getEvaluationBench, saveEvaluation, getTrackerDetail } from "@/lib/data/workshop";
import { parseEvaluationForm, type ConceptInput } from "@/lib/validation";
import { createTestUser, deleteTestUsers } from "./helpers";

const base: ConceptInput = {
  title: "Lantern test",
  pitch: "Tilt lanterns.",
  coreHook: "",
  genre: "Cozy puzzle",
  targetAudience: "",
  coreLoop: "",
  primaryMechanics: "",
  interactingSystems: "",
  emergentInteractions: "",
  playerProgression: "",
  ownershipRewards: "",
  visualAudioDirection: "",
  strengths: "",
  weaknesses: "",
  unprovenAssumptions: "",
};

const defaultQuery = { q: "", status: "", sort: "updated" as const, includeArchived: false };

describe("concept lifecycle (database)", () => {
  let owner: string;

  beforeAll(async () => {
    owner = await createTestUser("owner");
  });

  afterAll(async () => {
    await deleteTestUsers([owner]);
    await pool.end();
  });

  it("creates a concept with an initial history entry", async () => {
    const id = await withUser(owner, (tx) => createConcept(tx, owner, base));
    const concept = await withUser(owner, (tx) => getConcept(tx, owner, id));
    expect(concept?.status).toBe("New Idea");
    const history = await withUser(owner, (tx) =>
      tx.select().from(statusHistory).where(eq(statusHistory.conceptId, id)),
    );
    expect(history).toHaveLength(1);
    expect(history[0]?.fromStatus).toBeNull();
  });

  it("edits a concept and keeps its id", async () => {
    const id = await withUser(owner, (tx) => createConcept(tx, owner, base));
    const ok = await withUser(owner, (tx) => updateConcept(tx, owner, id, { ...base, title: "Renamed", genre: "Puzzle" }));
    expect(ok).toBe(true);
    const concept = await withUser(owner, (tx) => getConcept(tx, owner, id));
    expect(concept?.title).toBe("Renamed");
    expect(concept?.id).toBe(id);
  });

  it("archives without deleting and restores to the previous stage", async () => {
    const id = await withUser(owner, (tx) => createConcept(tx, owner, base));
    await withUser(owner, (tx) => changeStatus(tx, owner, id, "Exploring", "Starting"));
    await withUser(owner, (tx) => changeStatus(tx, owner, id, "Archived", "Parked"));

    const archived = await withUser(owner, (tx) => getConcept(tx, owner, id));
    expect(archived?.status).toBe("Archived");
    expect(archived?.statusBeforeArchive).toBe("Exploring");
    expect(archived?.title).toBe(base.title);

    await withUser(owner, (tx) => changeStatus(tx, owner, id, "Exploring", "", "Exploring"));
    const restored = await withUser(owner, (tx) => getConcept(tx, owner, id));
    expect(restored?.status).toBe("Exploring");
    expect(restored?.statusBeforeArchive).toBeNull();
  });

  it("keeps every status change in the history, in order", async () => {
    const id = await withUser(owner, (tx) => createConcept(tx, owner, base));
    await withUser(owner, (tx) => changeStatus(tx, owner, id, "Under Evaluation", "Scoring"));
    await withUser(owner, (tx) => changeStatus(tx, owner, id, "Prototype Candidate", "Looks strong"));
    const history = await withUser(owner, (tx) =>
      tx.select().from(statusHistory).where(eq(statusHistory.conceptId, id)),
    );
    expect(history.map((h) => h.toStatus)).toEqual(["New Idea", "Under Evaluation", "Prototype Candidate"]);
  });

  it("duplicates fields only, starting at New Idea", async () => {
    const id = await withUser(owner, (tx) => createConcept(tx, owner, { ...base, pitch: "Original pitch" }));
    await withUser(owner, (tx) => changeStatus(tx, owner, id, "Prototyping", ""));
    const copyId = await withUser(owner, (tx) => duplicateConcept(tx, owner, id));
    expect(copyId).toBeTruthy();
    const copy = await withUser(owner, (tx) => getConcept(tx, owner, copyId!));
    expect(copy?.title.startsWith("Copy of")).toBe(true);
    expect(copy?.pitch).toBe("Original pitch");
    expect(copy?.status).toBe("New Idea");
  });

  it("filters and searches only the owner's active concepts", async () => {
    const other = await createTestUser("other");
    try {
      const mine = await withUser(owner, (tx) => createConcept(tx, owner, { ...base, title: "Searchable zebra" }));
      await withUser(other, (tx) => createConcept(tx, other, { ...base, title: "Searchable zebra" }));
      const results = await withUser(owner, (tx) => listConcepts(tx, owner, { ...defaultQuery, q: "zebra" }));
      expect(results.some((r) => r.id === mine)).toBe(true);
      expect(results.every((r) => r.ownerId === owner)).toBe(true);
    } finally {
      await deleteTestUsers([other]);
    }
  });

  it("treats LIKE wildcards in search as plain text", async () => {
    const results = await withUser(owner, (tx) => listConcepts(tx, owner, { ...defaultQuery, q: "%" }));
    expect(results).toHaveLength(0);
  });

  it("saves evaluations, stores unscored criteria as null, and summarises", async () => {
    const id = await withUser(owner, (tx) => createConcept(tx, owner, base));
    const entries: Record<string, string> = {};
    for (const key of ["hook_strength", "core_clarity", "mechanical_emergence", "strategic_depth", "player_agency", "player_ownership", "emotional_appeal", "replayability", "accessibility", "originality", "production_feasibility", "prototypeability"]) {
      entries[`score__${key}`] = "";
      entries[`explanation__${key}`] = "";
      entries[`evidence__${key}`] = "";
    }
    entries.score__hook_strength = "4";
    entries.explanation__hook_strength = "One clear verb in the pitch.";
    entries.evidence__hook_strength = "Read by three people in a quick poll.";
    const fd = new FormData();
    for (const [k, v] of Object.entries(entries)) fd.append(k, v);
    fd.append("nextRecommendedAction", "Paper prototype the lantern tilt");
    const parsed = parseEvaluationForm(fd);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    await withUser(owner, (tx) => saveEvaluation(tx, owner, id, parsed.data));
    const bench = await withUser(owner, (tx) => getEvaluationBench(tx, owner, id));
    expect(bench.rows).toHaveLength(12);
    expect(bench.rows.find((r) => r.key === "hook_strength")?.score).toBe(4);
    expect(bench.rows.find((r) => r.key === "core_clarity")?.score).toBeNull();
    expect(bench.summary.nextRecommendedAction).toBe("Paper prototype the lantern tilt");

    // Saving again updates the same row rather than adding one.
    await withUser(owner, (tx) => saveEvaluation(tx, owner, id, parsed.data));
    const again = await withUser(owner, (tx) => getEvaluationBench(tx, owner, id));
    expect(again.rows.filter((r) => r.score !== null)).toHaveLength(1);
  });

  it("enforces the rule that a score needs evidence, even when bypassing the app", async () => {
    const id = await withUser(owner, (tx) => createConcept(tx, owner, base));
    const [criterion] = await withUser(owner, (tx) => tx.select().from(evaluationCriteria).limit(1));
    expect(criterion).toBeDefined();
    // Raw SQL proves the database itself refuses a score without evidence.
    await expect(
      withUser(owner, (tx) =>
        tx.execute(sql`insert into evaluations (owner_id, concept_id, criterion_id, score, explanation, evidence)
          values (${owner}::uuid, ${id}::uuid, ${criterion!.id}::uuid, 5, 'x', '')`),
      ),
    ).rejects.toThrow();
  });

  it("deletes a concept and every child record with it", async () => {
    const id = await withUser(owner, (tx) => createConcept(tx, owner, base));
    await withUser(owner, (tx) => addMilestone(tx, owner, id, { title: "Prototype", description: "", status: "planned" }));
    await withUser(owner, (tx) => tx.insert(developmentNotes).values({ ownerId: owner, conceptId: id, kind: "note", body: "x" }));
    await withUser(owner, (tx) => deleteConcept(tx, owner, id));

    const left = await withUser(owner, (tx) => tx.select().from(milestones).where(eq(milestones.conceptId, id)));
    const notes = await withUser(owner, (tx) => tx.select().from(developmentNotes).where(eq(developmentNotes.conceptId, id)));
    const summaries = await withUser(owner, (tx) => tx.select().from(evaluationSummaries).where(eq(evaluationSummaries.conceptId, id)));
    expect(left).toHaveLength(0);
    expect(notes).toHaveLength(0);
    expect(summaries).toHaveLength(0);
  });

  it("returns tracker data in the order the owner created it", async () => {
    const id = await withUser(owner, (tx) => createConcept(tx, owner, base));
    await withUser(owner, (tx) => addMilestone(tx, owner, id, { title: "First", description: "", status: "done" }));
    await withUser(owner, (tx) => addMilestone(tx, owner, id, { title: "Second", description: "", status: "planned" }));
    const detail = await withUser(owner, (tx) => getTrackerDetail(tx, owner, id));
    expect(detail.milestones.map((m) => m.title)).toEqual(["First", "Second"]);
    expect(detail.milestones[0]?.completedAt).toBeInstanceOf(Date);
    expect(detail.history.length).toBeGreaterThan(0);
  });
});
