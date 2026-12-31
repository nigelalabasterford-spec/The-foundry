import Link from "next/link";
import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/library");

  return (
    <main className="auth-wrap">
      <div className="card auth-card rise">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          The Foundry
        </div>
        <p className="eyebrow">Welcome back</p>
        <h1 style={{ marginTop: "0.35rem" }}>Sign in</h1>
        <p className="muted" style={{ margin: "0.5rem 0 1.25rem" }}>
          Your concepts, evaluations and notes are waiting in the workshop.
        </p>

        <ActionForm action={loginAction} submitLabel="Sign in" submitClassName="btn btn-primary btn-block" resetOnSuccess={false}>
          <div className="form-grid">
            <Field label="Email" htmlFor="email">
              <input id="email" name="email" type="email" className="input" autoComplete="email" required />
            </Field>
            <Field label="Password" htmlFor="password">
              <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
            </Field>
          </div>
        </ActionForm>

        <div className="stack-sm small muted" style={{ marginTop: "1.25rem" }}>
          <p>
            New here? <Link href="/register">Create an account</Link>.
          </p>
          <p className="faint tiny">
            Forgot your password? Email-based password reset is not included in this version. Keep a recent backup from
            the Data page, and see the README for how the owner can reset access.
          </p>
        </div>
      </div>
    </main>
  );
}
