import Link from "next/link";
import { withUser } from "@/db/with-user";
import { evaluationCriteria } from "@/db/schema";
import { EmptyState, Notice, PageHeader, ReadinessPanel, StatusBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { listConcepts } from "@/lib/data/concepts";
import {
  loadEvaluationData,
  loadMilestoneCounts,
  readinessFromData,
} from "@/lib/data/workshop";
import { CATEGORIES, computeAllCategories, type CategoryResult } from "@/lib/domain/evaluation";
import type { CriterionKey } from "@/lib/domain/evaluation";
import { asc } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Comparison Board" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_COMPARE = 4;

type SearchParams = Promise<{ ids?: string | string[] }>;

function truncate(text: string, length = 160) {
  if (!text) return "";
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

function categoryResultText(result: CategoryResult, titles: Map<string, string>) {
  const names = (ids: string[]) => ids.map((id) => titles.get(id) ?? "Unknown").join(" and ");
  if (result.status === "leader") {
    const leader = result.leaderIds[0];
    if (result.candidates.length === 1) {
      return `Only one concept in this comparison has a complete set of scores: ${names([leader])} (${result.leaderValue?.toFixed(2)}).`;
    }
    return `Provisional leader: ${names([leader])} at ${result.leaderValue?.toFixed(2)}. Confirm before relying on it.`;
  }
  if (result.status === "tie") {
    return `Tie between ${names(result.leaderIds)} at ${result.leaderValue?.toFixed(2)}. The scores do not separate them.`;
  }
  return "Not enough evidence yet. Every criterion in this category must be scored for at least one concept.";
}

export default async function ComparePage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const raw = Array.isArray(sp.ids) ? sp.ids : sp.ids ? [sp.ids] : [];
  const requested = [...new Set(raw)].filter((id) => UUID.test(id)).slice(0, MAX_COMPARE);

  const data = await withUser(user.id, async (tx) => {
    const all = await listConcepts(tx, user.id, { q: "", status: "", sort: "title", includeArchived: false });
    const picked = requested
      .map((id) => all.find((c) => c.id === id))
      .filter((c): c is (typeof all)[number] => Boolean(c));
    const ids = picked.map((c) => c.id);
    const criteria = await tx.select().from(evaluationCriteria).orderBy(asc(evaluationCriteria.sortOrder));
    const evaluation = await loadEvaluationData(tx, user.id, ids);
    const milestones = await loadMilestoneCounts(tx, user.id, ids);
    return { all, picked, criteria, evaluation, milestones };
  });

  const { all, picked, criteria, evaluation, milestones } = data;
  const candidates = picked.map((c) => ({ id: c.id, scores: evaluation.get(c.id)?.scores ?? {} }));
  const categories = picked.length >= 2 ? computeAllCategories(candidates) : [];
  const titles = new Map(picked.map((c) => [c.id, c.title]));
  const selectedSet = new Set(picked.map((c) => c.id));

  return (
    <>
      <PageHeader
        eyebrow="Comparison Board"
        title="Compare concepts"
        description="Put up to four concepts side by side. The board shows what your scores support and where evidence is missing. It does not declare a winner."
      />

      <form className="card card-tight stack-sm" method="get" action="/compare" style={{ marginBottom: "1.5rem" }}>
        <strong>Choose concepts to compare (2–{MAX_COMPARE})</strong>
        <div className="row">
          {all.map((c) => (
            <label key={c.id} className="badge" style={{ cursor: "pointer", padding: "0.45rem 0.75rem", color: "var(--ink)" }}>
              <input
                type="checkbox"
                name="ids"
                value={c.id}
                defaultChecked={selectedSet.has(c.id)}
                style={{ accentColor: "var(--amber)" }}
              />
              {c.title}
            </label>
          ))}
        </div>
        <div className="row-between">
          <span className="tiny faint">Selections beyond {MAX_COMPARE} are ignored. Archived concepts are not listed.</span>
          <button className="btn btn-primary btn-sm" type="submit">
            Compare selected
          </button>
        </div>
      </form>

      {all.length < 2 ? (
        <EmptyState title="Add at least two concepts to compare">
          <Link href="/library">Go to the Idea Library</Link>
        </EmptyState>
      ) : picked.length < 2 ? (
        <Notice tone="info">Select at least two concepts above to see the comparison.</Notice>
      ) : (
        <div className="stack">
          <section className="stack">
            <div className="section-title">
              <h2>Category readings</h2>
              <p>Provisional. Based only on the scores you entered.</p>
            </div>
            <div className="category-grid">
              {categories.map((result) => {
                const def = CATEGORIES.find((c) => c.key === result.key);
                const tone = result.status === "leader" ? "warn" : result.status === "tie" ? "neutral" : "bad";
                return (
                  <article key={result.key} className="card category">
                    <div className="row-between">
                      <h3>{result.label}</h3>
                      <span className="badge" data-tone={tone}>
                        {result.status === "leader" ? "Provisional leader" : result.status === "tie" ? "Tie" : "Insufficient evidence"}
                      </span>
                    </div>
                    <p className="small muted">{def?.description}</p>
                    <p className="result">{categoryResultText(result, titles)}</p>
                    {result.status === "insufficient" ? (
                      <ul className="small muted" style={{ margin: "0.6rem 0 0", paddingLeft: "1.1rem" }}>
                        {result.candidates.map((cand) => (
                          <li key={cand.id}>
                            {titles.get(cand.id)}: {cand.missing.length} criteria unscored
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </article>
                );
              })}
            </div>
            <p className="tiny faint">
              The commercial reading uses your own scores as a proxy. It is not market data. Validate assumptions with
              research notes before making decisions.
            </p>
          </section>

          <section className="table-scroll" aria-label="Side by side comparison">
            <table className="compare">
              <thead>
                <tr>
                  <th scope="col">Dimension</th>
                  {picked.map((c) => (
                    <th key={c.id} scope="col">
                      <Link href={`/library/${c.id}`}>{c.title}</Link>
                      <div style={{ marginTop: "0.3rem" }}>
                        <StatusBadge status={c.status} />
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Criteria scored</th>
                  {picked.map((c) => (
                    <td key={c.id} className="num">
                      {c.scoredCount ?? 0} / 12
                    </td>
                  ))}
                </tr>
                {(criteria as { key: string; name: string }[]).map((crit) => (
                  <tr key={crit.key}>
                    <th scope="row">{crit.name}</th>
                    {picked.map((c) => {
                      const score = evaluation.get(c.id)?.scores[crit.key as CriterionKey];
                      const evidence = evaluation.get(c.id)?.evidencePresent[crit.key as CriterionKey];
                      return (
                        <td key={c.id} className="num" title={score && !evidence ? "No evidence recorded" : undefined}>
                          {typeof score === "number" ? score : <span className="faint">—</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr>
                  <th scope="row">Development readiness</th>
                  {picked.map((c) => {
                    const r = readinessFromData(c, evaluation.get(c.id), milestones.get(c.id)?.total ?? 0);
                    return (
                      <td key={c.id}>
                        {r.label}
                        <div className="tiny faint">{r.checks.filter((k) => k.passed).length} of {r.checks.length} checks</div>
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th scope="row">Milestones</th>
                  {picked.map((c) => {
                    const m = milestones.get(c.id);
                    return <td key={c.id}>{m ? `${m.done} of ${m.total} done` : <span className="faint">None</span>}</td>;
                  })}
                </tr>
                <tr>
                  <th scope="row">Strengths</th>
                  {picked.map((c) => (
                    <td key={c.id} className="small">{truncate(c.strengths) || <span className="faint">—</span>}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Weaknesses</th>
                  {picked.map((c) => (
                    <td key={c.id} className="small">{truncate(c.weaknesses) || <span className="faint">—</span>}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Unproven assumptions</th>
                  {picked.map((c) => (
                    <td key={c.id} className="small">{truncate(c.unprovenAssumptions) || <span className="faint">—</span>}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Blockers</th>
                  {picked.map((c) => (
                    <td key={c.id} className="small">{truncate(c.blockers) || <span className="faint">None recorded</span>}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Next action</th>
                  {picked.map((c) => (
                    <td key={c.id} className="small">{truncate(c.nextAction) || <span className="faint">Not defined</span>}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </section>

          <section className="grid-cards">
            {picked.map((c) => (
              <ReadinessPanel
                key={c.id}
                result={readinessFromData(c, evaluation.get(c.id), milestones.get(c.id)?.total ?? 0)}
              />
            ))}
          </section>
        </div>
      )}
    </>
  );
}
