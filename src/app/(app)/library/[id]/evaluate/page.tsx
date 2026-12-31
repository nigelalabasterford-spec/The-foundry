import { notFound } from "next/navigation";
import { saveEvaluationAction } from "@/app/actions/library";
import { ActionForm } from "@/components/action-form";
import { Field, Notice, ReadinessPanel } from "@/components/ui";
import { withUser } from "@/db/with-user";
import { requireUser } from "@/lib/auth/session";
import { getConcept } from "@/lib/data/concepts";
import { getEvaluationBench, loadEvaluationData, loadMilestoneCounts, readinessFromData } from "@/lib/data/workshop";
import { EVALUATION_SUMMARY_FIELDS } from "@/lib/validation";
import { MAX_SCORE, MIN_SCORE, scoredCount } from "@/lib/domain/evaluation";

export const metadata = { title: "Evaluation Bench" };

export default async function EvaluatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  const data = await withUser(user.id, async (tx) => {
    const concept = await getConcept(tx, user.id, id);
    if (!concept) return null;
    const bench = await getEvaluationBench(tx, user.id, id);
    const evaluation = await loadEvaluationData(tx, user.id, [id]);
    const milestones = await loadMilestoneCounts(tx, user.id, [id]);
    return { concept, bench, evaluation: evaluation.get(id), milestoneTotal: milestones.get(id)?.total ?? 0 };
  });
  if (!data) notFound();

  const readiness = readinessFromData(data.concept, data.evaluation, data.milestoneTotal);
  const scored = scoredCount(data.evaluation?.scores ?? {});

  return (
    <div className="grid-2 wide-left">
      <div className="stack">
        <Notice tone="info">
          Score only what you can explain. <strong>Unevaluated</strong> is a legitimate answer and is never counted as zero.
          Every score needs an explanation and evidence: what you played, observed, researched, or reasoned from.
          Nothing here is set automatically.
        </Notice>

        <ActionForm
          action={saveEvaluationAction.bind(null, id)}
          submitLabel="Save evaluation"
          pendingLabel="Saving evaluation…"
          resetOnSuccess={false}
          className="stack"
        >
          <section className="card stack">
            <div className="row-between">
              <h2>Criteria</h2>
              <span className="small muted">{scored} of 12 scored</span>
            </div>
            {data.bench.rows.map((row, index) => {
              const scoreId = `score-${row.key}`;
              return (
                <div key={row.key} className="criterion">
                  <div className="criterion-head">
                    <div>
                      <h3>
                        <span className="faint small">{String(index + 1).padStart(2, "0")} · </span>
                        {row.name}
                      </h3>
                      <p>{row.description}</p>
                    </div>
                  </div>
                  <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                    <legend className="label" style={{ marginBottom: "0.45rem" }}>
                      Score
                    </legend>
                    <div className="score-picker" role="radiogroup" aria-labelledby={scoreId}>
                      <label>
                        <input type="radio" name={`score__${row.key}`} value="" defaultChecked={row.score === null} />
                        Unscored
                      </label>
                      {Array.from({ length: MAX_SCORE - MIN_SCORE + 1 }, (_, i) => i + MIN_SCORE).map((n) => (
                        <label key={n}>
                          <input type="radio" name={`score__${row.key}`} value={String(n)} defaultChecked={row.score === n} />
                          {n}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="evidence-grid">
                    <Field label="Explanation" htmlFor={`explanation-${row.key}`} hint="Why this score, in your words.">
                      <textarea id={`explanation-${row.key}`} name={`explanation__${row.key}`} className="textarea short" maxLength={2000} defaultValue={row.explanation} />
                    </Field>
                    <Field label="Supporting evidence" htmlFor={`evidence-${row.key}`} hint="What you observed, played, read or tested.">
                      <textarea id={`evidence-${row.key}`} name={`evidence__${row.key}`} className="textarea short" maxLength={2000} defaultValue={row.evidence} />
                    </Field>
                  </div>
                </div>
              );
            })}
          </section>

          <section className="card stack">
            <h2>Summary</h2>
            <p className="small muted">These answers are your current judgement. Leave blank if you do not know yet.</p>
            <div className="form-grid two">
              {EVALUATION_SUMMARY_FIELDS.map((f) => (
                <Field key={f.name} label={f.label} htmlFor={`summary-${f.name}`} className={f.name === "nextRecommendedAction" ? "span-2" : undefined}>
                  <textarea id={`summary-${f.name}`} name={f.name} className="textarea short" maxLength={2000} defaultValue={data.bench.summary[f.name]} />
                </Field>
              ))}
            </div>
          </section>
        </ActionForm>
      </div>

      <aside className="stack" style={{ position: "sticky", top: "5rem", alignSelf: "start" }}>
        <ReadinessPanel result={readiness} />
      </aside>
    </div>
  );
}
