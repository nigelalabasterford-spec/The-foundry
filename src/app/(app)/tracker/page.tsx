import Link from "next/link";
import { withUser } from "@/db/with-user";
import { EmptyState, PageHeader, ProgressBar, StatusBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { listConcepts } from "@/lib/data/concepts";
import { loadMilestoneCounts } from "@/lib/data/workshop";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development Tracker" };

const STAGES = [
  {
    title: "In development or prototyping",
    statuses: ["Prototype Candidate", "Prototyping", "In Development"],
  },
  {
    title: "Being explored or evaluated",
    statuses: ["Under Evaluation", "Exploring", "New Idea"],
  },
  {
    title: "Completed",
    statuses: ["Completed"],
  },
];

export default async function TrackerOverviewPage() {
  const user = await requireUser();
  const { concepts, milestones } = await withUser(user.id, async (tx) => {
    const list = await listConcepts(tx, user.id, { q: "", status: "", sort: "status", includeArchived: false });
    const counts = await loadMilestoneCounts(tx, user.id, list.map((c) => c.id));
    return { concepts: list, milestones: counts };
  });

  return (
    <>
      <PageHeader
        eyebrow="Development Tracker"
        title="Where each project stands"
        description="Milestones, next actions and blockers for every concept that is not archived. Open a concept to log progress, playtests and decisions."
      />

      {concepts.length === 0 ? (
        <EmptyState title="Nothing to track yet">
          <Link href="/library">Open the Idea Library</Link> to add a concept.
        </EmptyState>
      ) : (
        STAGES.map((stage) => {
          const items = concepts.filter((c) => stage.statuses.includes(c.status));
          if (items.length === 0) return null;
          return (
            <section key={stage.title} className="stack" style={{ marginBottom: "2rem" }}>
              <div className="section-title">
                <h2>{stage.title}</h2>
                <p>
                  {items.length} concept{items.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="grid-cards">
                {items.map((c) => {
                  const m = milestones.get(c.id) ?? { total: 0, done: 0 };
                  return (
                    <Link key={c.id} href={`/library/${c.id}/tracker`} className="card card-link stack-sm">
                      <div className="row-between">
                        <h3>{c.title}</h3>
                        <StatusBadge status={c.status} />
                      </div>
                      <div className="stack-sm">
                        <div className="row-between tiny faint">
                          <span>Milestones</span>
                          <span>
                            {m.done} of {m.total} done
                          </span>
                        </div>
                        <ProgressBar value={m.done} max={Math.max(m.total, 1)} />
                      </div>
                      <div className="small">
                        <span className="faint">Next: </span>
                        {c.nextAction || <span className="faint">not defined yet</span>}
                      </div>
                      {c.blockers.trim() ? (
                        <div className="badge" data-tone="bad" style={{ whiteSpace: "normal", alignSelf: "flex-start" }}>
                          Blocked: {c.blockers.length > 80 ? `${c.blockers.slice(0, 79)}…` : c.blockers}
                        </div>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </>
  );
}
