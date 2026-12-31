import type { ReactNode } from "react";
import { logoutAction } from "@/app/actions/auth";
import { AppNav } from "@/components/app-nav";
import { requireUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Every route in this group requires a signed-in user. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <AppNav email={user.email} displayName={user.displayName} logout={logoutAction} />
      <main className="main">
        <div className="container">{children}</div>
      </main>
    </>
  );
}
