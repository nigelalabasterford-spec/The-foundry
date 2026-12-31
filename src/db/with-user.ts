import { sql } from "drizzle-orm";
import { db } from "@/db";

/** A Drizzle transaction handle. */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Runs `fn` inside a transaction that is restricted to one user's data.
 *
 * It switches the connection to the `foundry_app` role (which is subject to
 * Row Level Security) and records the user id in `app.user_id`. Both settings
 * are LOCAL to the transaction, so they cannot leak into other requests that
 * share the connection pool.
 *
 * Every function that reads or writes user-owned data must go through here.
 */
export async function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    throw new Error("withUser() requires a valid user id");
  }
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('role', 'foundry_app', true), set_config('app.user_id', ${userId}, true)`,
    );
    return fn(tx);
  });
}
