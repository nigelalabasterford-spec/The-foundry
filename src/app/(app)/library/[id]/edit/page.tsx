import { notFound } from "next/navigation";
import { updateConceptAction } from "@/app/actions/library";
import { ConceptForm } from "@/components/concept-form";
import { withUser } from "@/db/with-user";
import { requireUser } from "@/lib/auth/session";
import { getConcept } from "@/lib/data/concepts";
import { CONCEPT_FIELDS, type ConceptInput } from "@/lib/validation";

export const metadata = { title: "Edit concept" };

export default async function EditConceptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const concept = await withUser(user.id, (tx) => getConcept(tx, user.id, id));
  if (!concept) notFound();

  const defaults = Object.fromEntries(CONCEPT_FIELDS.map((f) => [f.name, concept[f.name] ?? ""])) as ConceptInput;

  return (
    <ConceptForm
      action={updateConceptAction.bind(null, id)}
      defaults={defaults}
      submitLabel="Save changes"
      cancelHref={`/library/${id}`}
    />
  );
}
