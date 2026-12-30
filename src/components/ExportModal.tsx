"use client";

import { useState } from "react";
import { Download, FileCheck2, FileCode2, FileDiff, Loader2, X } from "lucide-react";
import type { AnalysisResult, ReviewerDecision } from "@/types/contract";

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  analysis: AnalysisResult | null;
  decisions: Record<string, ReviewerDecision>;
}

export function ExportModal({ open, onClose, analysis, decisions }: ExportModalProps) {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open || !analysis) return null;

  const decided = Object.values(decisions).filter((d) => d.action !== "pending");
  const acceptedCount = decided.filter(
    (d) =>
      d.action === "accept_preferred" ||
      d.action === "accept_fallback" ||
      d.action === "custom_edit"
  ).length;
  const rejectedCount = decided.filter((d) => d.action === "reject").length;

  async function downloadDocx(format: "redline" | "clean") {
    if (!analysis) return;
    setError(null);
    setDownloading(format);
    try {
      const res = await fetch("/api/export-docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysis, decisions, format }),
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        throw new Error(json.error || "Failed to generate Word document.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const filenameMatch = disposition.match(/filename="([^"]+)"/);
      a.href = url;
      a.download =
        filenameMatch?.[1] ||
        (format === "redline"
          ? "clauseguard-redline-report.docx"
          : "clauseguard-clean-draft.docx");
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setDownloading(null);
    }
  }

  function downloadJson() {
    if (!analysis) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      analysis,
      decisions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "clauseguard-audit-log.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Export Reviewed Contract Package
            </h2>
            <p className="text-xs text-slate-500">
              Reflects your current HITL decisions ({acceptedCount} accepted · {rejectedCount} kept original)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 p-6">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {/* Redline Report DOCX */}
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void downloadDocx("redline")}
            className="flex w-full items-start justify-between gap-4 rounded-xl border border-slate-200 p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <FileDiff className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Redline Review Report (.docx)
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Executive summary KPI table, red strikethrough / green underline tracked edits, confidence audit, and reviewer notes.
                </p>
              </div>
            </div>
            {downloading === "redline" ? (
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-indigo-600" />
            ) : (
              <Download className="h-5 w-5 shrink-0 text-slate-400" />
            )}
          </button>

          {/* Clean Accepted Draft DOCX */}
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void downloadDocx("clean")}
            className="flex w-full items-start justify-between gap-4 rounded-xl border border-slate-200 p-4 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Clean Accepted Final Draft (.docx)
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Ready-to-send contract merging every accepted preferred, fallback, or custom clause edit into clean prose.
                </p>
              </div>
            </div>
            {downloading === "clean" ? (
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-emerald-600" />
            ) : (
              <Download className="h-5 w-5 shrink-0 text-slate-400" />
            )}
          </button>

          {/* JSON Audit Log */}
          <button
            type="button"
            onClick={downloadJson}
            className="flex w-full items-start justify-between gap-4 rounded-xl border border-slate-200 p-4 text-left transition hover:border-slate-300 hover:bg-slate-50"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                <FileCode2 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Full Pipeline &amp; HITL Audit Log (.json)
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Complete 5-stage execution trace, deterministic evidence, 4-factor confidence scores, and timestamped decisions.
                </p>
              </div>
            </div>
            <Download className="h-5 w-5 shrink-0 text-slate-400" />
          </button>
        </div>

        <div className="border-t border-slate-100 bg-slate-50 px-6 py-3 text-[11px] text-slate-500">
          Simplified non-binding sample output for demonstration purposes — not legal advice.
        </div>
      </div>
    </div>
  );
}
