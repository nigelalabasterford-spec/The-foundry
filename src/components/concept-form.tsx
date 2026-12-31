import type { ActionResult } from "@/lib/action-result";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { CONCEPT_FIELDS, type ConceptInput } from "@/lib/validation";

/**
 * The concept editor. Rendered on the server; only the submit handling is client-side.
 * Fields are grouped so long concepts stay scannable on phones.
 */
export function ConceptForm({
  action,
  defaults,
  submitLabel,
  cancelHref,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  defaults: ConceptInput;
  submitLabel: string;
  cancelHref: string;
}) {
  const groups = ["Identity", "Design", "Systems", "Evaluation notes"] as const;

  return (
    <ActionForm
      action={action}
      submitLabel={submitLabel}
      pendingLabel="Saving…"
      resetOnSuccess={false}
      footer={
        <a className="btn btn-ghost" href={cancelHref}>
          Cancel
        </a>
      }
    >
      <div className="stack">
        {groups.map((group) => (
          <fieldset key={group} className="fieldset">
            <legend>{group}</legend>
            <div className="form-grid two">
              {CONCEPT_FIELDS.filter((f) => f.group === group).map((f) => {
                const fieldId = `concept-${f.name}`;
                const wide = f.multiline || f.name === "title";
                return (
                  <Field
                    key={f.name}
                    label={f.label}
                    htmlFor={fieldId}
                    hint={f.help}
                    className={wide ? "span-2" : undefined}
                  >
                    {f.multiline ? (
                      <textarea
                        id={fieldId}
                        name={f.name}
                        className="textarea"
                        maxLength={f.max}
                        defaultValue={defaults[f.name]}
                      />
                    ) : (
                      <input
                        id={fieldId}
                        name={f.name}
                        className="input"
                        maxLength={f.max}
                        required={f.name === "title"}
                        defaultValue={defaults[f.name]}
                        autoComplete="off"
                      />
                    )}
                  </Field>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
    </ActionForm>
  );
}
