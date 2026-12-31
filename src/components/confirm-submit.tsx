"use client";

import type { ReactNode } from "react";

/**
 * Submit button that asks for confirmation first. Use inside a <form action={...}>.
 * Destructive actions in The Foundry always use this, and archiving is preferred.
 */
export function ConfirmSubmit({
  message,
  children,
  className = "btn btn-danger btn-sm",
}: {
  message: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
