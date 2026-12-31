import { createConceptAction } from "@/app/actions/library";
import { ConceptForm } from "@/components/concept-form";
import { PageHeader } from "@/components/ui";
import { emptyConceptInput } from "@/lib/validation";

export const metadata = { title: "New concept" };

export default function NewConceptPage() {
  return (
    <>
      <PageHeader
        eyebrow="New concept"
        title="Capture an idea"
        description="Only the title is required. Write what you know, leave the rest blank, and come back when you learn more."
      />
      <ConceptForm
        action={createConceptAction}
        defaults={emptyConceptInput()}
        submitLabel="Save concept"
        cancelHref="/library"
      />
    </>
  );
}
