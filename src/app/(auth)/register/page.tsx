import Link from "next/link";
import { redirect } from "next/navigation";
import { registerAction } from "@/app/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create account" };

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/library");

  return (
    <main className="auth-wrap">
      <div className="card auth-card rise">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          The Foundry
        </div>
        <p className="eyebrow">Open the workshop</p>
        <h1 style={{ marginTop: "0.35rem" }}>Create your account</h1>
        <p className="muted" style={{ margin: "0.5rem 0 1.25rem" }}>
          Your data is private to your account. You will start with three original concepts you can edit or delete.
        </p>

        <ActionForm action={registerAction} submitLabel="Create account" submitClassName="btn btn-primary btn-block" resetOnSuccess={false}>
          <div className="form-grid">
            <Field label="Name you'd like to be called" htmlFor="displayName">
              <input id="displayName" name="displayName" className="input" autoComplete="nickname" maxLength={60} required />
            </Field>
            <Field label="Email" htmlFor="email">
              <input id="email" name="email" type="email" className="input" autoComplete="email" required />
            </Field>
            <Field label="Password" htmlFor="password" hint="At least 10 characters. A passphrase of several words works well.">
              <input
                id="password"
                name="password"
                type="password"
                className="input"
                autoComplete="new-password"
                minLength={10}
                required
              />
            </Field>
          </div>
        </ActionForm>

        <p className="small muted" style={{ marginTop: "1.25rem" }}>
          Already have an account? <Link href="/login">Sign in</Link>.
        </p>
      </div>
    </main>
  );
}
