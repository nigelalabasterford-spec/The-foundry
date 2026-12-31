import Link from "next/link";
import { loadStarterAction } from "@/app/actions/library";
import { ActionForm } from "@/components/action-form";
import { ConceptCard, EmptyState, PageHeader, SortOptions, StatusSelectOptions } from "@/components/ui";
import { withUser } from "@/db/with-user";
import { requireUser } from "@/lib/auth/session";
import { countConcepts, listConcepts, LIBRARY_SORTS, type LibrarySort } from "@/lib/data/concepts";
import { GAME_STATUSES } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Idea Library" };

type SearchParams = Promise<{ q?: string; status?: string; sort?: string; archived?: string }>;

export default async function LibraryPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const sp = await searchParams;

  const q = (sp.q ?? "").trim().slice(0, 120);
  const status = (GAME_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status ?? "") : "";
  const sort: LibrarySort = sp.sort && sp.sort in LIBRARY_SORTS ? (sp.sort as LibrarySort) : "updated";
  const includeArchived = sp.archived === "1";
  const filtersActive = q !== "" || status !== "" || includeArchived || sort !== "updated";

  const { concepts, total } = await withUser(user.id, async (tx) => ({
    concepts: await listConcepts(tx, user.id, { q, status, sort, includeArchived }),
    total: await countConcepts(tx, user.id),
  }));

  return (
    <>
      <PageHeader
        eyebrow="Idea Library"
        title="Your concepts"
        description="Every idea you are holding, at whatever stage it has reached. Nothing here has to be finished to be worth keeping."
        actions={
          <Link className="btn btn-primary" href="/library/new">
            + New concept
          </Link>
        }
      />

      {total === 0 ? (
        <EmptyState title="The workshop is empty">
          <p style={{ marginBottom: "1rem" }}>
            Start with the three original concepts, or add your own from scratch.
          </p>
          <div className="row" style={{ justifyContent: "center" }}>
            <ActionForm action={loadStarterAction} submitLabel="Load the starter concepts" resetOnSuccess={false} submitClassName="btn btn-primary">
              <span />
            </ActionForm>
            <Link className="btn" href="/library/new">
              Start from a blank concept
            </Link>
          </div>
        </EmptyState>
      ) : (
        <>
          <form className="card card-tight toolbar" method="get" action="/library" role="search" style={{ marginBottom: "1.25rem" }}>
            <div className="field">
              <label className="label" htmlFor="q">
                Search
              </label>
              <input id="q" name="q" className="input" defaultValue={q} placeholder="Title, pitch, genre or hook" />
            </div>
            <div className="field">
              <label className="label" htmlFor="status">
                Status
              </label>
              <select id="status" name="status" className="select" defaultValue={status}>
                <option value="">Active stages</option>
                <StatusSelectOptions current={status || undefined} />
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="sort">
                Sort by
              </label>
              <select id="sort" name="sort" className="select">
                <SortOptions current={sort} />
              </select>
            </div>
            <div className="row" style={{ gap: "0.5rem" }}>
              <label className="row small" style={{ gap: "0.4rem" }}>
                <input type="checkbox" name="archived" value="1" defaultChecked={includeArchived} /> Include archived
              </label>
              <button className="btn btn-primary" type="submit">
                Apply
              </button>
              {filtersActive ? (
                <Link className="btn btn-ghost" href="/library">
                  Reset
                </Link>
              ) : null}
            </div>
          </form>

          <p className="small muted" style={{ marginBottom: "1rem" }} aria-live="polite">
            Showing {concepts.length} of {total} concept{total === 1 ? "" : "s"}.
          </p>

          {concepts.length === 0 ? (
            <EmptyState title="No concepts match these filters">
              Try a shorter search, or choose &quot;Active stages&quot; and clear the archive option.
            </EmptyState>
          ) : (
            <div className="grid-cards rise">
              {concepts.map((concept) => (
                <ConceptCard key={concept.id} concept={concept} />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
