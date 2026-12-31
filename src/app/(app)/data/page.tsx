import { changePasswordAction, updateDisplayNameAction } from "@/app/actions/auth";
import { ActionForm } from "@/components/action-form";
import { ImportPanel } from "@/components/import-panel";
import { Field, PageHeader } from "@/components/ui";
import { withUser } from "@/db/with-user";
import { requireUser } from "@/lib/auth/session";
import { countConcepts } from "@/lib/data/concepts";
import { EXPORT_VERSION } from "@/lib/portability/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Data and account" };

export default async function DataPage() {
  const user = await requireUser();
  const conceptCount = await withUser(user.id, (tx) => countConcepts(tx, user.id));

  return (
    <>
      <PageHeader
        eyebrow="Your data"
        title="Backup, restore and account"
        description="Your work belongs to you. Download everything as a readable JSON file at any time, and restore it into any Foundry account."
      />

      <div className="grid-2">
        <section className="card stack">
          <h2>Back up everything</h2>
          <p className="muted small">
            The backup contains every concept, evaluation, milestone, note, playtest, decision, research entry and the
            full status history ({conceptCount} concept{conceptCount === 1 ? "" : "s"} right now). It does not contain
            passwords or login sessions. Format version {EXPORT_VERSION}.
          </p>
          <div className="row">
            <a className="btn btn-primary" href="/api/export" download>
              Download backup (.json)
            </a>
          </div>
          <div className="notice notice-info small">
            Good habit: download a backup before you import, and once a month after big sessions of work.
          </div>
        </section>

        <section className="card stack">
          <h2>Restore from a backup</h2>
          <ImportPanel />
        </section>
      </div>

      <div className="grid-2" style={{ marginTop: "1.25rem" }}>
        <section className="card stack">
          <h2>Profile</h2>
          <ActionForm action={updateDisplayNameAction} submitLabel="Save name" resetOnSuccess={false}>
            <Field label="Display name" htmlFor="displayName">
              <input id="displayName" name="displayName" className="input" defaultValue={user.displayName} maxLength={60} required />
            </Field>
          </ActionForm>
          <p className="small muted">
            Signed in as <span className="mono">{user.email}</span>
          </p>
        </section>

        <section className="card stack">
          <h2>Change password</h2>
          <ActionForm action={changePasswordAction} submitLabel="Change password" resetOnSuccess>
            <div className="form-grid">
              <Field label="Current password" htmlFor="currentPassword">
                <input id="currentPassword" name="currentPassword" type="password" className="input" autoComplete="current-password" required />
              </Field>
              <Field label="New password" htmlFor="newPassword" hint="At least 10 characters.">
                <input id="newPassword" name="newPassword" type="password" className="input" autoComplete="new-password" minLength={10} required />
              </Field>
              <Field label="Repeat new password" htmlFor="confirmPassword">
                <input id="confirmPassword" name="confirmPassword" type="password" className="input" autoComplete="new-password" minLength={10} required />
              </Field>
            </div>
          </ActionForm>
          <p className="tiny faint">Changing your password signs out every other device.</p>
        </section>
      </div>
    </>
  );
}
