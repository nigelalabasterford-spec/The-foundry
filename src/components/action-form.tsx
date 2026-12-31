"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { ActionResult } from "@/lib/action-result";

interface ActionFormProps {
  /** A server action (possibly pre-bound with its id) that returns an ActionResult. */
  action: (formData: FormData) => Promise<ActionResult>;
  submitLabel: string;
  pendingLabel?: string;
  children: ReactNode;
  className?: string;
  /** Clears inputs after a successful save. Turn off for forms with pre-filled values. */
  resetOnSuccess?: boolean;
  /** Renders a secondary, non-submit area (for example, a cancel link) next to the button. */
  footer?: ReactNode;
  submitClassName?: string;
}

/**
 * A form that calls a server action and shows its success or error message.
 * Works with plain HTML fields in `children`.
 */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel = "Saving…",
  children,
  className,
  resetOnSuccess = true,
  footer,
  submitClassName = "btn btn-primary",
}: ActionFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(
    async (_previous: ActionResult | null, formData: FormData) => action(formData),
    null,
  );

  useEffect(() => {
    if (state?.ok && resetOnSuccess) formRef.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form ref={formRef} action={formAction} className={className}>
      {children}
      {state && !state.ok ? (
        <p role="alert" className="notice notice-error">
          {state.error}
        </p>
      ) : null}
      {state && state.ok && state.message ? (
        <p role="status" className="notice notice-ok">
          {state.message}
        </p>
      ) : null}
      <div className="form-actions">
        <button type="submit" className={submitClassName} disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </button>
        {footer}
      </div>
    </form>
  );
}
