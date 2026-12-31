import { notFound } from "next/navigation";
import { addResearchAction, deleteResearchAction, setResearchVerificationAction } from "@/app/actions/workshop";
import { ActionForm } from "@/components/action-form";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { EmptyState, Field, Notice, formatDate } from "@/components/ui";
import { withUser } from "@/db/with-user";
import { requireUser } from "@/lib/auth/session";
import { getConcept } from "@/lib/data/concepts";
import { listResearch } from "@/lib/data/workshop";
import { RESEARCH_KINDS, RESEARCH_LABELS, VERIFICATION_LABELS, VERIFICATION_STATES } from "@/lib/constants";

export const metadata = { title: "Research and discovery" };

export default async function ResearchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  const data = await withUser(user.id, async (tx) => {
    const concept = await getConcept(tx, user.id, id);
    if (!concept) return null;
    return { concept, notes: await listResearch(tx, user.id, id) };
  });
  if (!data) notFound();

  const { notes } = data;
  const counts = RESEARCH_KINDS.map((k) => ({ kind: k, count: notes.filter((n) => n.kind === k).length }));

  return (
    <div className="grid-2 wide-left">
      <div className="stack">
        <Notice tone="info">
          Anything you have not checked against a source stays <strong>unverified</strong>. Market observations are
          assumptions until you can point to evidence. Nothing here is imported from the internet automatically.
        </Notice>

        {notes.length === 0 ? (
          <EmptyState title="No research yet">
            Add game references, comparable titles, or questions you want to investigate.
          </EmptyState>
        ) : (
          notes.map((n) => (
            <article key={n.id} className="card card-tight stack-sm">
              <div className="entry-head">
                <span className="badge" data-tone="neutral">{RESEARCH_LABELS[n.kind as keyof typeof RESEARCH_LABELS]}</span>
                <span className="badge" data-tone={n.verification === "verified" ? "ok" : n.verification === "disputed" ? "bad" : "warn"}>
                  {n.verification}
                </span>
              </div>
              <h3>{n.title}</h3>
              {n.body ? <p className="entry-body small">{n.body}</p> : null}
              {n.sourceUrl ? (
                <p className="small">
                  Source:{" "}
                  <a href={n.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">
                    {n.sourceUrl}
                  </a>
                </p>
              ) : null}
              <div className="row-between">
                <span className="tiny faint">Added {formatDate(n.createdAt)}</span>
                <form action={deleteResearchAction.bind(null, id, n.id)}>
                  <ConfirmSubmit message="Delete this research note?">Delete</ConfirmSubmit>
                </form>
              </div>
              <ActionForm
                action={setResearchVerificationAction.bind(null, id, n.id)}
                submitLabel="Update status"
                pendingLabel="…"
                resetOnSuccess={false}
                submitClassName="btn btn-sm"
                className="row"
              >
                <select name="verification" className="select" defaultValue={n.verification} style={{ width: "auto", minWidth: 220 }} aria-label="Verification state">
                  {VERIFICATION_STATES.map((v) => (
                    <option key={v} value={v}>
                      {VERIFICATION_LABELS[v]}
                    </option>
                  ))}
                </select>
              </ActionForm>
            </article>
          ))
        )}
      </div>

      <aside className="stack" style={{ position: "sticky", top: "5rem", alignSelf: "start" }}>
        <section className="card stack">
          <h2>Add a research note</h2>
          <ActionForm action={addResearchAction.bind(null, id)} submitLabel="Save research note">
            <div className="form-grid">
              <Field label="Type" htmlFor="rs-kind">
                <select id="rs-kind" name="kind" className="select" defaultValue="question">
                  {RESEARCH_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {RESEARCH_LABELS[k]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Title" htmlFor="rs-title">
                <input id="rs-title" name="title" className="input" maxLength={200} required />
              </Field>
              <Field label="Notes" htmlFor="rs-body">
                <textarea id="rs-body" name="body" className="textarea short" maxLength={4000} />
              </Field>
              <Field label="Source link (optional)" htmlFor="rs-url" hint="Must start with https://">
                <input id="rs-url" name="sourceUrl" type="url" className="input" maxLength={500} placeholder="https://" />
              </Field>
              <Field label="Verification" htmlFor="rs-ver">
                <select id="rs-ver" name="verification" className="select" defaultValue="unverified">
                  {VERIFICATION_STATES.map((v) => (
                    <option key={v} value={v}>
                      {VERIFICATION_LABELS[v]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </ActionForm>
        </section>

        <section className="card card-tight stack-sm">
          <strong>Summary by type</strong>
          <ul className="checklist">
            {counts.map((c) => (
              <li key={c.kind}>
                <span className="muted-item">{RESEARCH_LABELS[c.kind]}</span>
                <span style={{ marginLeft: "auto" }}>{c.count}</span>
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  );
}
