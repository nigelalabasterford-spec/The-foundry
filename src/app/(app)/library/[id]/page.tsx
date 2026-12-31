import { archiveConceptAction, deleteConceptAction, duplicateConceptAction, restoreConceptAction } from "@/app/actions/library";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { Notice, ReadinessPanel, formatDateTime } from "@/components/ui";
import { withUser } from "@/db/with-user";
import { requireUser } from "@/lib/auth/session";
import { getConcept } from "@/lib/data/concepts";
import { getTrackerDetail, loadEvaluationData, loadMilestoneCounts, readinessFromData } from "@/lib/data/workshop";
import { CONCEPT_FIELDS } from "@/lib/validation";
import { STATUS_GUIDANCE, type GameStatus } from "@/lib/constants";
import { notFound } from "next/navigation";

export const metadata = { title: "Concept overview" };

export default async function ConceptOverviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  const data = await withUser(user.id, async (tx) => {
    const concept = await getConcept(tx, user.id, id);
    if (!concept) return null;
    const evaluation = await loadEvaluationData(tx, user.id, [id]);
    const milestoneCounts = await loadMilestoneCounts(tx, user.id, [id]);
    const tracker = await getTrackerDetail(tx, user.id, id);
    return {
      concept,
      evaluation: evaluation.get(id),
      milestoneTotal: milestoneCounts.get(id)?.total ?? 0,
      history: tracker.history.slice(0, 6),
    };
  });
  if (!data) notFound();

  const { concept } = data;
  const readiness = readinessFromData(concept, data.evaluation, data.milestoneTotal);
  const groups = ["Identity", "Design", "Systems", "Evaluation notes"] as const;
  const status = concept.status as GameStatus;

  return (
    <div className="stack">
      {concept.status === "Archived" ? (
        <Notice tone="info">
          This concept is archived. Nothing was deleted. It was {concept.statusBeforeArchive ? `"${concept.statusBeforeArchive}" before archiving` : "archived"}.
        </Notice>
      ) : null}

      <div className="grid-2 wide-left">
        <div className="stack">
          {groups.map((group) => (
            <section key={group} className="card rise">
              <h2 style={{ marginBottom: "1rem" }}>{group}</h2>
              <dl className="facts" style={{ margin: 0 }}>
                {CONCEPT_FIELDS.filter((f) => f.group === group && f.name !== "title").map((f) => {
                  const value = concept[f.name];
                  return (
                    <div key={f.name}>
                      <dt>{f.label}</dt>
                      <dd className={value ? undefined : "empty-value"}>{value || "Not written yet."}</dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ))}
        </div>

        <aside className="stack">
          <ReadinessPanel result={readiness} />

          <section className="card card-tight stack-sm">
            <strong>Current stage</strong>
            <p className="small muted">{STATUS_GUIDANCE[status] ?? ""}</p>
            <p className="tiny faint">Change the stage from the Tracker tab, where every change is recorded.</p>
          </section>

          <section className="card card-tight stack-sm">
            <strong>Recent history</strong>
            {data.history.length === 0 ? (
              <p className="small muted">No status changes recorded yet.</p>
            ) : (
              <ol className="timeline">
                {data.history.map((h) => (
                  <li key={h.id}>
                    <div className="small">
                      {h.fromStatus ? `${h.fromStatus} → ` : ""}
                      <strong>{h.toStatus}</strong>
                    </div>
                    <div className="when">{formatDateTime(h.changedAt)}</div>
                    {h.reason ? <div className="small muted">{h.reason}</div> : null}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="card card-tight stack-sm">
            <strong>Manage</strong>
            <div className="row">
              <form action={duplicateConceptAction.bind(null, id)}>
                <button className="btn btn-sm" type="submit">
                  Duplicate
                </button>
              </form>
              {concept.status === "Archived" ? (
                <form action={restoreConceptAction.bind(null, id)}>
                  <button className="btn btn-sm btn-primary" type="submit">
                    Restore
                  </button>
                </form>
              ) : (
                <form action={archiveConceptAction.bind(null, id)}>
                  <button className="btn btn-sm" type="submit">
                    Archive
                  </button>
                </form>
              )}
            </div>
            <p className="tiny faint">Archiving keeps everything. Deleting is permanent.</p>
          </section>

          <section className="card card-tight stack-sm" style={{ borderColor: "rgb(216 99 79 / 0.3)" }}>
            <strong>Danger zone</strong>
            <p className="small muted">
              Permanently deletes this concept with its evaluations, milestones, notes, playtests, decisions and research.
              Export a backup first from the Data page if you might want it back.
            </p>
            <form action={deleteConceptAction.bind(null, id)}>
              <ConfirmSubmit message={`Permanently delete "${concept.title}" and all its records? This cannot be undone.`}>
                Delete concept permanently
              </ConfirmSubmit>
            </form>
          </section>
        </aside>
      </div>
    </div>
  );
}
