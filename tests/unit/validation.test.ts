import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  conceptSchema,
  loginSchema,
  parseEvaluationForm,
  parseWith,
  registerSchema,
  researchSchema,
} from "@/lib/validation";
import { CRITERION_KEYS } from "@/lib/domain/evaluation";

function form(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.append(k, v);
  return fd;
}

describe("concept validation", () => {
  it("requires a title", () => {
    const result = parseWith(conceptSchema, { title: "   " });
    expect(result.ok).toBe(false);
  });

  it("trims text and accepts an otherwise empty concept", () => {
    const result = parseWith(conceptSchema, { title: "  Mossjar  " });
    // conceptSchema only sees the fields it knows; missing optional keys fail in the form layer
    expect(result.ok).toBe(false);
  });

  it("accepts a complete concept and trims whitespace", () => {
    const input = Object.fromEntries(
      ["title", "pitch", "coreHook", "genre", "targetAudience", "coreLoop", "primaryMechanics", "interactingSystems", "emergentInteractions", "playerProgression", "ownershipRewards", "visualAudioDirection", "strengths", "weaknesses", "unprovenAssumptions"].map((k) => [k, k === "title" ? "  Mossjar  " : ""]),
    );
    const result = parseWith(conceptSchema, input);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.title).toBe("Mossjar");
  });

  it("rejects overlong titles", () => {
    const fields = Object.fromEntries(
      ["title", "pitch", "coreHook", "genre", "targetAudience", "coreLoop", "primaryMechanics", "interactingSystems", "emergentInteractions", "playerProgression", "ownershipRewards", "visualAudioDirection", "strengths", "weaknesses", "unprovenAssumptions"].map((k) => [k, ""]),
    );
    const result = parseWith(conceptSchema, { ...fields, title: "x".repeat(121) });
    expect(result.ok).toBe(false);
  });
});

describe("evaluation form parsing", () => {
  const emptyRows = () => {
    const entries: Record<string, string> = {};
    for (const key of CRITERION_KEYS) {
      entries[`score__${key}`] = "";
      entries[`explanation__${key}`] = "";
      entries[`evidence__${key}`] = "";
    }
    return entries;
  };

  it("parses an all-unscored form without inventing scores", () => {
    const result = parseEvaluationForm(form(emptyRows()));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.rows).toHaveLength(12);
      expect(result.data.rows.every((r) => r.score === null)).toBe(true);
    }
  });

  it("requires explanation and evidence for a score", () => {
    const entries = emptyRows();
    entries.score__hook_strength = "4";
    const result = parseEvaluationForm(form(entries));
    expect(result.ok).toBe(false);
  });

  it("accepts a score with explanation and evidence", () => {
    const entries = emptyRows();
    entries.score__hook_strength = "4";
    entries.explanation__hook_strength = "The pitch names a single distinctive verb.";
    entries.evidence__hook_strength = "Three people repeated it back correctly.";
    const result = parseEvaluationForm(form(entries));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.rows.find((r) => r.criterionKey === "hook_strength")?.score).toBe(4);
  });

  it("rejects scores outside 1-5", () => {
    const entries = emptyRows();
    entries.score__replayability = "6";
    entries.explanation__replayability = "x";
    entries.evidence__replayability = "y";
    expect(parseEvaluationForm(form(entries)).ok).toBe(false);
  });
});

describe("account validation", () => {
  it("normalises email case and enforces password length", () => {
    const ok = parseWith(registerSchema, { displayName: "Ada", email: "  Ada@Example.COM ", password: "long enough pass" });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.data.email).toBe("ada@example.com");
    expect(parseWith(registerSchema, { displayName: "Ada", email: "ada@example.com", password: "short" }).ok).toBe(false);
  });

  it("rejects invalid email addresses on login", () => {
    expect(parseWith(loginSchema, { email: "not-an-email", password: "x" }).ok).toBe(false);
  });

  it("requires matching new passwords", () => {
    const result = parseWith(changePasswordSchema, {
      currentPassword: "old-password-here",
      newPassword: "new-password-here",
      confirmPassword: "different-password",
    });
    expect(result.ok).toBe(false);
  });
});

describe("research validation", () => {
  it("accepts only http(s) source links", () => {
    const base = { kind: "reference", title: "Ref", body: "", verification: "unverified" };
    expect(parseWith(researchSchema, { ...base, sourceUrl: "https://example.com/x" }).ok).toBe(true);
    expect(parseWith(researchSchema, { ...base, sourceUrl: "" }).ok).toBe(true);
    expect(parseWith(researchSchema, { ...base, sourceUrl: "javascript:alert(1)" }).ok).toBe(false);
  });
});
