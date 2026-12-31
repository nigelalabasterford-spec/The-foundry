import Link from "next/link";
import type { ReactNode } from "react";
import { LIBRARY_SORTS } from "@/lib/data/concepts";
import type { ConceptListItem } from "@/lib/data/concepts";
import { CRITERION_KEYS } from "@/lib/domain/evaluation";
import type { ReadinessResult } from "@/lib/domain/evaluation";
import { GAME_STATUSES } from "@/lib/constants";

/** Presentational building blocks shared across pages. Server-safe (no hooks). */

export function StatusBadge({ status }: { status: string }) {
  return <span className="badge" data-status={status}>{status}</span>;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="page-head rise">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 style={{ marginTop: eyebrow ? "0.35rem" : 0 }}>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="row">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty rise">
      <h3>{title}</h3>
      {children ? <div className="muted">{children}</div> : null}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "ok"; children: ReactNode }) {
  return <div className={`notice notice-${tone}`}>{children}</div>;
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  const pct = max === 0 ? 0 : Math.round((value / max) * 100);
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ConceptCard({ concept }: { concept: ConceptListItem }) {
  const total = CRITERION_KEYS.length;
  return (
    <Link href={`/library/${concept.id}`} className="card card-link concept-card">
      <div className="row-between" style={{ alignItems: "flex-start" }}>
        <h3>{concept.title}</h3>
      </div>
      <StatusBadge status={concept.status} />
      <p className="pitch">{concept.pitch || "No pitch yet."}</p>
      <div className="stack-sm">
        <ProgressBar value={concept.scoredCount} max={total} />
        <div className="meta">
          <span>
            {concept.scoredCount}/{total} criteria scored
          </span>
          {concept.genre ? <span>{concept.genre}</span> : null}
          <span>Updated {formatDate(concept.updatedAt)}</span>
        </div>
      </div>
    </Link>
  );
}

export function ReadinessPanel({ result }: { result: ReadinessResult }) {
  const tone = result.level === "development_ready" ? "ok" : result.level === "prototype_ready" ? "warn" : "neutral";
  return (
    <div className="card card-tight stack-sm">
      <div className="row-between">
        <strong>Development readiness</strong>
        <span className="badge" data-tone={tone}>
          {result.label}
        </span>
      </div>
      <p className="tiny faint">
        A checklist, not a verdict. It shows what is missing, not what you should choose.
      </p>
      <ul className="checklist">
        {result.checks.map((check) => (
          <li key={check.key}>
            <span className={`mark${check.passed ? " yes" : ""}`} aria-hidden="true">
              {check.passed ? "✓" : ""}
            </span>
            <span className={check.passed ? "" : "muted-item"}>
              {check.label}
              {check.forPrototype ? null : <span className="faint"> · for development</span>}
              <span className="sr-only">{check.passed ? " (done)" : " (missing)"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StatusSelectOptions({ current }: { current?: string }) {
  return (
    <>
      {GAME_STATUSES.map((status) => (
        <option key={status} value={status} selected={status === current}>
          {status}
        </option>
      ))}
    </>
  );
}

export function SortOptions({ current }: { current: string }) {
  return (
    <>
      {Object.entries(LIBRARY_SORTS).map(([value, label]) => (
        <option key={value} value={value} selected={value === current}>
          {label}
        </option>
      ))}
    </>
  );
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`field ${className ?? ""}`.trim()}>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}
