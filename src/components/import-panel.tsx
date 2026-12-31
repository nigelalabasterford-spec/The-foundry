"use client";

import { useState } from "react";
import type { ImportSummary } from "@/lib/portability/import";

type Mode = "merge" | "replace";

/**
 * Import flow: choose a file, preview what will change (nothing is written),
 * then apply. Replacing data requires typing REPLACE and a browser confirmation.
 */
export function ImportPanel() {
  const [fileName, setFileName] = useState("");
  const [text, setText] = useState("");
  const [mode, setMode] = useState<Mode>("merge");
  const [confirmText, setConfirmText] = useState("");
  const [preview, setPreview] = useState<ImportSummary | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function callImport(dryRun: boolean) {
    const params = new URLSearchParams({ mode });
    if (dryRun) params.set("dryRun", "1");
    if (!dryRun && mode === "replace") params.set("confirm", confirmText);

    const response = await fetch(`/api/import?${params.toString()}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: text,
    });
    const body = (await response.json().catch(() => ({}))) as { error?: string; summary?: ImportSummary };
    if (!response.ok || !body.summary) {
      throw new Error(body.error ?? "The import failed.");
    }
    return body.summary;
  }

  async function onFile(file: File | undefined) {
    setPreview(null);
    setNotice(null);
    if (!file) {
      setFileName("");
      setText("");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setNotice({ tone: "error", text: "This file is larger than 10 MB." });
      return;
    }
    setFileName(file.name);
    setText(await file.text());
  }

  async function onPreview() {
    setBusy(true);
    setNotice(null);
    try {
      const summary = await callImport(true);
      setPreview(summary);
      setNotice({ tone: "info", text: "Preview ready. Nothing has been changed yet." });
    } catch (error) {
      setPreview(null);
      setNotice({ tone: "error", text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function onApply() {
    if (mode === "replace") {
      if (confirmText !== "REPLACE") {
        setNotice({ tone: "error", text: "Type REPLACE in the box to confirm replacing your data." });
        return;
      }
      const sure = window.confirm(
        "Replace ALL of your current Foundry data with this file? Your existing concepts, evaluations, notes and history will be deleted first. Download a backup first if you are unsure.",
      );
      if (!sure) return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const summary = await callImport(false);
      const inserted = summary.tables.reduce((n, t) => n + t.inserted, 0);
      const skipped = summary.tables.reduce((n, t) => n + t.skipped, 0);
      setNotice({
        tone: "ok",
        text: `Import complete: ${inserted} record${inserted === 1 ? "" : "s"} added, ${skipped} already present and skipped.`,
      });
      setPreview(null);
      setConfirmText("");
    } catch (error) {
      setNotice({ tone: "error", text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="field">
        <label className="label" htmlFor="import-file">
          Backup file (.json)
        </label>
        <input
          id="import-file"
          type="file"
          accept="application/json,.json"
          className="input"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <span className="hint">{fileName ? `Selected: ${fileName}` : "Choose a file exported from The Foundry."}</span>
      </div>

      <fieldset className="fieldset" style={{ padding: "0.9rem" }}>
        <legend className="small">How should the import behave?</legend>
        <label className="row small" style={{ alignItems: "flex-start" }}>
          <input type="radio" name="mode" value="merge" checked={mode === "merge"} onChange={() => setMode("merge")} />
          <span>
            <strong>Merge (safe).</strong> Adds records that are not already here. Anything with the same id is skipped, so
            re-importing never duplicates.
          </span>
        </label>
        <label className="row small" style={{ alignItems: "flex-start" }}>
          <input type="radio" name="mode" value="replace" checked={mode === "replace"} onChange={() => setMode("replace")} />
          <span>
            <strong style={{ color: "#f7b8ab" }}>Replace (destructive).</strong> Deletes all of your current data first, then
            imports the file.
          </span>
        </label>
        {mode === "replace" ? (
          <div className="field">
            <label className="label" htmlFor="confirm-replace">
              Type REPLACE to confirm
            </label>
            <input
              id="confirm-replace"
              className="input"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoComplete="off"
            />
          </div>
        ) : null}
      </fieldset>

      <div className="row">
        <button className="btn" type="button" onClick={onPreview} disabled={!text || busy}>
          {busy ? "Working…" : "Preview import"}
        </button>
        <button
          className={mode === "replace" ? "btn btn-danger" : "btn btn-primary"}
          type="button"
          onClick={onApply}
          disabled={!preview || busy}
        >
          {mode === "replace" ? "Replace my data" : "Import into my account"}
        </button>
      </div>

      {notice ? (
        <p role="status" className={`notice notice-${notice.tone === "ok" ? "ok" : notice.tone === "error" ? "error" : "info"}`}>
          {notice.text}
        </p>
      ) : null}

      {preview ? (
        <div className="card card-tight stack-sm" aria-live="polite">
          <strong>Preview ({preview.mode === "replace" ? "replace" : "merge"})</strong>
          <div className="table-scroll">
            <table className="compare" style={{ minWidth: 0 }}>
              <thead>
                <tr>
                  <th>Section</th>
                  <th>Will add</th>
                  <th>Skipped</th>
                </tr>
              </thead>
              <tbody>
                {preview.tables
                  .filter((t) => t.inserted + t.skipped > 0)
                  .map((t) => (
                    <tr key={t.name}>
                      <td>{t.name}</td>
                      <td className="num">{t.inserted}</td>
                      <td className="num">{t.skipped}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {preview.warnings.map((w) => (
            <p key={w} className="small" style={{ color: "var(--gold)" }}>
              • {w}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
