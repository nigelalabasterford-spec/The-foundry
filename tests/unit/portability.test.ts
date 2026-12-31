import { describe, expect, it } from "vitest";
import starter from "@/lib/seed/starter-library.json";
import { exportFileSchema, EXPORT_FORMAT, EXPORT_VERSION } from "@/lib/portability/format";

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe("export file format", () => {
  it("accepts the bundled starter library", () => {
    const result = exportFileSchema.safeParse(starter);
    expect(result.success).toBe(true);
  });

  it("contains the three original concepts with their descriptions preserved", () => {
    const parsed = exportFileSchema.parse(starter);
    const byTitle = Object.fromEntries(
      parsed.data.gameConcepts.map((c) => [c.title, (c as Record<string, unknown>).pitch]),
    );
    expect(byTitle["POSTMARK: THE LOST ROUTE"]).toBe(
      "A tactile spatial puzzle about routing letters across a forgotten archipelago using wooden stamps, flowing inks, wax seals and parcel twine. These systems interact through directional values, flow, absorption and circuits. Players create letters and build a scrapbook of discoveries.",
    );
    expect(byTitle.MOSSJAR).toBe(
      "A miniature ecosystem simulation in which players grow weather and life inside jars. Terrain, weather, flora and fauna interact to create unexpected discoveries. Players name discoveries, maintain a journal and collect jars.",
    );
    expect(byTitle["LANTERN MARKET"]).toBe(
      "A cozy puzzle game in which players tilt lanterns containing tiny interactive worlds. Pieces slide, react and transform according to simple rules. Visitors request particular outcomes, and completed lanterns illuminate a growing night market.",
    );
  });

  it("rejects files that are not Foundry exports", () => {
    const bad = clone(starter) as Record<string, unknown>;
    bad.format = "something-else";
    expect(exportFileSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects unsupported versions", () => {
    const bad = clone(starter) as Record<string, unknown>;
    bad.version = EXPORT_VERSION + 1;
    expect(exportFileSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects malformed ids", () => {
    const bad = clone(starter);
    bad.data.gameConcepts[0].id = "not-a-uuid";
    expect(exportFileSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects scored evaluations that lack evidence", () => {
    const bad = clone(starter) as unknown as { data: { evaluations: unknown[] } };
    bad.data.evaluations = [
      {
        id: "5e000000-0000-4000-8000-000000000999",
        conceptId: "5e000000-0000-4000-8000-000000000001",
        criterionKey: "hook_strength",
        score: 4,
        explanation: "Looks good",
        evidence: "",
      },
    ];
    expect(exportFileSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects unknown statuses", () => {
    const bad = clone(starter);
    bad.data.gameConcepts[0].status = "Maybe Someday";
    expect(exportFileSchema.safeParse(bad).success).toBe(false);
  });

  it("strips unknown keys such as an injected owner id", () => {
    const withOwner = clone(starter) as unknown as { data: { gameConcepts: Record<string, unknown>[] } };
    withOwner.data.gameConcepts[0] = { ...withOwner.data.gameConcepts[0], ownerId: "11111111-1111-4111-8111-111111111111" };
    const parsed = exportFileSchema.parse(withOwner);
    expect(parsed.data.gameConcepts[0]).not.toHaveProperty("ownerId");
    expect(EXPORT_FORMAT).toBe("the-foundry-export");
  });
});
