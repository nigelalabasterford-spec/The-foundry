import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { withUser } from "@/db/with-user";
import { ConceptTabs } from "@/components/concept-tabs";
import { PageHeader, StatusBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { getConcept } from "@/lib/data/concepts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ConceptLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requireUser();
  const concept = await withUser(user.id, (tx) => getConcept(tx, user.id, id));
  if (!concept) notFound();

  const base = `/library/${id}`;
  return (
    <>
      <PageHeader
        eyebrow={concept.genre ? `Concept · ${concept.genre}` : "Concept"}
        title={concept.title}
        description={concept.pitch || "No pitch yet. Add one from Edit when you are ready."}
        actions={
          <>
            <StatusBadge status={concept.status} />
            <Link className="btn btn-sm" href={`${base}/edit`}>
              Edit
            </Link>
            <Link className="btn btn-sm btn-ghost" href="/library">
              ← Library
            </Link>
          </>
        }
      />
      <ConceptTabs base={base} />
      {children}
    </>
  );
}
