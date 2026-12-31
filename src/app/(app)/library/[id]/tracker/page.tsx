import { notFound } from "next/navigation";
import { changeStatusAction, updateNextActionAction } from "@/app/actions/library";
import {
  addDecisionAction,
  addMilestoneAction,
  addNoteAction,
  addPlaytestAction,
  deleteMilestoneAction,
  deleteNoteAction,
  deletePlaytestAction,
  setMilestoneStatusAction,
} from "@/app/actions/workshop";
import { ActionForm } from "@/components/action-form";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { EmptyState, Field, StatusBadge, StatusSelectOptions, formatDate, formatDateTime } from "@/components/ui";
import { withUser } from "@/db/with-user";
import { requireUser } from "@/lib/auth/session";
import { getConcept } from "@/lib/data/concepts";
import { getTrackerDetail } from "@/lib/data/workshop";
import { MILESTONE_LABELS, MILESTONE_STATUSES, NOTE_KINDS, NOTE_LABELS, STATUS_GUIDANCE, type GameStatus } from "@/lib/constants";

export const metadata = { title: "Development Tracker" };

export default async function TrackerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  const data = await withUser(user.id, async (tx) => {
    const concept = await getConcept(tx, user.id, id);
    if (!concept) return null;
    const detail = await getTrackerDetail(tx, user.id, id);
    return { concept, ...detail };
  });
  if (!data) notFound();

  const { concept, milestones, notes, playtests, decisions, history } = data;
  const done = milestones.filter((m) => m.status === "done").length;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="stack">
      <div className="grid-2 wide-left">
        <div className="stack">
          {/* Next action and blockers */}
          <section className="card stack">
            <h2>Next action and blockers</h2>
            <ActionForm action={updateNextActionAction.bind(null, id)} submitLabel="Save next action" resetOnSuccess={false}>
              <div className="form-grid">
                <Field label="Next action" htmlFor="nextAction" hint="The single most useful thing to do next.">
                  <textarea id="nextAction" name="nextAction" className="textarea short" maxLength={1000} defaultValue={concept.nextAction} />
                </Field>
                <Field label="Blockers" htmlFor="blockers" hint="Anything stopping progress. Leave empty when clear.">
                  <textarea id="blockers" name="blockers" className="textarea short" maxLength={2000} defaultValue={concept.blockers} />
                </Field>
              </div>
            </ActionForm>
          </section>

          {/* Milestones */}
          <section className="card stack">
            <div className="section-title">
              <h2>Milestones</h2>
              <p>
                {done} of {milestones.length} done
              </p>
            </div>
            {milestones.length === 0 ? (
              <p className="small muted">No milestones yet. Add the first one below.</p>
            ) : (
              <ul className="timeline" style={{ paddingLeft: 0, border: 0, gap: "0.6rem" }}>
                {milestones.map((m) => (
                  <li key={m.id} className="card card-tight" style={{ listStyle: "none" }}>
                    <div className="entry-head">
                      <strong>{m.title}</strong>
                      <StatusBadge status={MILESTONE_LABELS[m.status as keyof typeof MILESTONE_LABELS] ?? m.status} />
                    </div>
                    {m.description ? <p className="small muted" style={{ marginTop: "0.25rem" }}>{m.description}</p> : null}
                    <div className="row" style={{ marginTop: "0.6rem" }}>
                      <ActionForm
                        action={setMilestoneStatusAction.bind(null, id, m.id)}
                        submitLabel="Update"
                        pendingLabel="…"
                        resetOnSuccess={false}
                        submitClassName="btn btn-sm"
                        className="row"
                      >
                        <select name="status" className="select" style={{ width: "auto", minWidth: 150 }} defaultValue={m.status} aria-label="Milestone status">
                          {MILESTONE_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {MILESTONE_LABELS[s]}
                            </option>
                          ))}
                        </select>
                      </ActionForm>
                      <form action={deleteMilestoneAction.bind(null, id, m.id)}>
                        <ConfirmSubmit message="Remove this milestone?">Remove</ConfirmSubmit>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <details>
              <summary style={{ cursor: "pointer", color: "var(--gold)" }}>Add a milestone</summary>
              <div style={{ marginTop: "0.9rem" }}>
                <ActionForm action={addMilestoneAction.bind(null, id)} submitLabel="Add milestone">
                  <div className="form-grid">
                    <Field label="Title" htmlFor="ms-title">
                      <input id="ms-title" name="title" className="input" maxLength={160} required />
                    </Field>
                    <Field label="Description (optional)" htmlFor="ms-desc">
                      <textarea id="ms-desc" name="description" className="textarea short" maxLength={2000} />
                    </Field>
                    <Field label="Status" htmlFor="ms-status">
                      <select id="ms-status" name="status" className="select" defaultValue="planned">
                        {MILESTONE_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {MILESTONE_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </ActionForm>
              </div>
            </details>
          </section>

          {/* Progress log */}
          <section className="card stack">
            <h2>Progress log</h2>
            <ActionForm action={addNoteAction.bind(null, id)} submitLabel="Add to log">
              <div className="form-grid two">
                <Field label="Type" htmlFor="note-kind">
                  <select id="note-kind" name="kind" className="select" defaultValue="note">
                    {NOTE_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {NOTE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Entry" htmlFor="note-body" className="span-2">
                  <textarea id="note-body" name="body" className="textarea short" maxLength={4000} required />
                </Field>
              </div>
            </ActionForm>
            {notes.length === 0 ? (
              <p className="small muted">Nothing logged yet.</p>
            ) : (
              <div>
                {notes.map((n) => (
                  <article key={n.id} className="entry">
                    <div className="entry-head">
                      <span className="badge" data-tone="neutral">{NOTE_LABELS[n.kind as keyof typeof NOTE_LABELS] ?? n.kind}</span>
                      <span className="when tiny faint">{formatDateTime(n.createdAt)}</span>
                    </div>
                    <p className="entry-body">{n.body}</p>
                    <form action={deleteNoteAction.bind(null, id, n.id)}>
                      <ConfirmSubmit message="Delete this log entry?">Delete</ConfirmSubmit>
                    </form>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Playtests */}
          <section className="card stack">
            <h2>Playtest observations</h2>
            <p className="small muted">Record what people did and said. Separate observations from your interpretation.</p>
            <ActionForm action={addPlaytestAction.bind(null, id)} submitLabel="Record playtest">
              <div className="form-grid two">
                <Field label="Session date" htmlFor="pt-date">
                  <input id="pt-date" name="sessionDate" type="date" className="input" defaultValue={today} required />
                </Field>
                <Field label="Build or version" htmlFor="pt-build">
                  <input id="pt-build" name="buildLabel" className="input" maxLength={120} placeholder="e.g. paper prototype v2" />
                </Field>
                <Field label="Participant (anonymous label)" htmlFor="pt-part">
                  <input id="pt-part" name="participant" className="input" maxLength={120} placeholder="e.g. P3, friend A" />
                </Field>
                <Field label="Observations" htmlFor="pt-obs" className="span-2">
                  <textarea id="pt-obs" name="observations" className="textarea short" maxLength={4000} required />
                </Field>
                <Field label="Confusion points" htmlFor="pt-conf">
                  <textarea id="pt-conf" name="confusionPoints" className="textarea short" maxLength={4000} />
                </Field>
                <Field label="Moments of delight" htmlFor="pt-delight">
                  <textarea id="pt-delight" name="delightPoints" className="textarea short" maxLength={4000} />
                </Field>
                <Field label="Follow-up" htmlFor="pt-follow" className="span-2">
                  <textarea id="pt-follow" name="followUp" className="textarea short" maxLength={4000} />
                </Field>
              </div>
            </ActionForm>
            {playtests.length === 0 ? (
              <p className="small muted">No playtests recorded.</p>
            ) : (
              playtests.map((p) => (
                <article key={p.id} className="entry">
                  <div className="entry-head">
                    <strong>{formatDate(p.sessionDate)}</strong>
                    <span className="small muted">
                      {[p.buildLabel, p.participant].filter(Boolean).join(" · ") || "—"}
                    </span>
                  </div>
                  <p className="entry-body">{p.observations}</p>
                  {p.confusionPoints ? <p className="small"><span className="faint">Confusion: </span>{p.confusionPoints}</p> : null}
                  {p.delightPoints ? <p className="small"><span className="faint">Delight: </span>{p.delightPoints}</p> : null}
                  {p.followUp ? <p className="small"><span className="faint">Follow-up: </span>{p.followUp}</p> : null}
                  <form action={deletePlaytestAction.bind(null, id, p.id)}>
                    <ConfirmSubmit message="Delete this playtest record?">Delete</ConfirmSubmit>
                  </form>
                </article>
              ))
            )}
          </section>

          {/* Decisions */}
          <section className="card stack">
            <h2>Decisions and rationale</h2>
            <p className="small muted">Decisions are kept as a record. Record a new decision when your thinking changes rather than editing the old one.</p>
            <ActionForm action={addDecisionAction.bind(null, id)} submitLabel="Record decision">
              <div className="form-grid">
                <Field label="Decision" htmlFor="dec-what" hint="For example: Cut the trading system from the first prototype.">
                  <input id="dec-what" name="decision" className="input" maxLength={300} required />
                </Field>
                <Field label="Rationale" htmlFor="dec-why">
                  <textarea id="dec-why" name="rationale" className="textarea short" maxLength={4000} required />
                </Field>
                <Field label="Alternatives considered (optional)" htmlFor="dec-alt">
                  <textarea id="dec-alt" name="alternatives" className="textarea short" maxLength={4000} />
                </Field>
              </div>
            </ActionForm>
            {decisions.length === 0 ? (
              <p className="small muted">No decisions recorded.</p>
            ) : (
              decisions.map((d) => (
                <article key={d.id} className="entry">
                  <div className="entry-head">
                    <strong>{d.decision}</strong>
                    <span className="tiny faint">{formatDate(d.decidedAt)}</span>
                  </div>
                  <p className="entry-body">{d.rationale}</p>
                  {d.alternatives ? <p className="small muted">Alternatives: {d.alternatives}</p> : null}
                </article>
              ))
            )}
          </section>
        </div>

        <aside className="stack" style={{ position: "sticky", top: "5rem", alignSelf: "start" }}>
          <section className="card stack">
            <h2>Stage</h2>
            <p className="small muted">{STATUS_GUIDANCE[concept.status as GameStatus] ?? ""}</p>
            <ActionForm action={changeStatusAction.bind(null, id)} submitLabel="Record stage change" resetOnSuccess={false}>
              <div className="form-grid">
                <Field label="Move to" htmlFor="toStatus">
                  <select id="toStatus" name="toStatus" className="select" defaultValue={concept.status}>
                    <StatusSelectOptions current={concept.status} />
                  </select>
                </Field>
                <Field label="Why?" htmlFor="reason" hint="Recorded permanently in the history below.">
                  <textarea id="reason" name="reason" className="textarea short" maxLength={1000} />
                </Field>
              </div>
            </ActionForm>
          </section>

          <section className="card stack">
            <h2>Progress history</h2>
            {history.length === 0 ? (
              <EmptyState title="No history yet" />
            ) : (
              <ol className="timeline">
                {history.map((h) => (
                  <li key={h.id}>
                    <div className="small">
                      {h.fromStatus ? <span className="muted">{h.fromStatus} → </span> : null}
                      <strong>{h.toStatus}</strong>
                    </div>
                    <div className="when">{formatDateTime(h.changedAt)}</div>
                    {h.reason ? <div className="small muted">{h.reason}</div> : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
