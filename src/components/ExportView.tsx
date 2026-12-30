"use client";

import { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCheck2,
  FileCode2,
  FileDiff,
  Loader2,
  RotateCcw,
} from "lucide-react";
import type { AnalysisResult, ReviewerDecision } from "@/types/contract";

interface ExportViewProps {
  analysis: AnalysisResult;
  decisions: Record<string, ReviewerDecision>;
  onBackToReview: () => void;
  onRestart: () => void;
}

export function ExportView({
  analysis,
  decisions,
  onBackToReview,
  onRestart,
}: ExportViewProps) {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadedLabels, setDownloadedLabels] = useState<string[]>([]);

  const actionable = analysis.findings.filter((f) => f.confidence.lane !== "compliant");
  const values = actionable.map((f) => decisions[f.clauseId]?.action ?? "pending");
  const preferredCount = values.filter((a) => a === "accept_preferred").length;
  const fallbackCount = values.filter((a) => a === "accept_fallback").length;
  const customCount = values.filter((a) => a === "custom_edit").length;
  const rejectCount = values.filter((a) => a === "reject").length;
  const pendingCount = values.filter((a) => a === "pending").length;

  async function downloadDocx(format: "redline" | "clean") {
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
      const match = disposition.match(/filename="([^"]+)"/);
      a.href = url;
      a.download =
        match?.[1] ||
        (format === "redline"
          ? "clauseguard-redline-report.docx"
          : "clauseguard-clean-draft.docx");
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      const label =
        format === "redline" ? "Redline Review Report (.docx)" : "Clean Accepted Draft (.docx)";
      setDownloadedLabels((prev) => (prev.includes(label) ? prev : [...prev, label]));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setDownloading(null);
    }
  }

  function downloadJson() {
    setError(null);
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

    const label = "Pipeline Audit Log (.json)";
    setDownloadedLabels((prev) => (prev.includes(label) ? prev : [...prev, label]));
  }

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center bg-[#F5F5F3] p-6">
      <div className="w-full max-w-5xl space-y-5">
        {/* Header Row */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
              Export Deliverables
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">
              {analysis.metadata.title}
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Download as many outputs as you need, then click Restart to review another contract.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToReview}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Review
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B5E]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restart · New Contract
            </button>
          </div>
        </div>

        {/* Decision Summary Bar */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-5">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Accepted Preferred
            </div>
            <div className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
              {preferredCount}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Fallback Used
            </div>
            <div className="mt-1 text-xl font-bold text-[#0F2942] tabular-nums">
              {fallbackCount}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Custom Edits
            </div>
            <div className="mt-1 text-xl font-bold text-zinc-900 tabular-nums">
              {customCount}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Kept Original
            </div>
            <div className="mt-1 text-xl font-bold text-rose-700 tabular-nums">
              {rejectCount}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Still Pending
            </div>
            <div className="mt-1 text-xl font-bold text-amber-600 tabular-nums">
              {pendingCount}
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        {downloadedLabels.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>Downloaded: {downloadedLabels.join(" · ")}</span>
          </div>
        )}

        {/* 3 Direct Export Cards */}
        <div className="grid gap-4 md:grid-cols-3">
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void downloadDocx("redline")}
            className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 text-left transition hover:border-[#0F2942] hover:shadow-sm disabled:opacity-60"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
                <FileDiff className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-zinc-900">
                Redline Review Report
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                Word `.docx` with executive summary table, tracked red/green inline diffs, confidence scores, and reviewer notes.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs font-semibold text-[#0F2942]">
              <span>Download .docx</span>
              {downloading === "redline" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4 transition group-hover:translate-y-0.5" />
              )}
            </div>
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void downloadDocx("clean")}
            className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 text-left transition hover:border-[#0F2942] hover:shadow-sm disabled:opacity-60"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-zinc-900">
                Clean Accepted Draft
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                Ready-to-send Word `.docx` merging all accepted preferred, fallback, and custom edits into clean contract prose.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs font-semibold text-[#0F2942]">
              <span>Download .docx</span>
              {downloading === "clean" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4 transition group-hover:translate-y-0.5" />
              )}
            </div>
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={downloadJson}
            className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 text-left transition hover:border-[#0F2942] hover:shadow-sm disabled:opacity-60"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700">
                <FileCode2 className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-zinc-900">
                Pipeline Audit Log
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                Structured `.json` containing the 5-stage trace, deterministic evidence, 4-factor scores, and timestamped decisions.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs font-semibold text-[#0F2942]">
              <span>Download .json</span>
              <Download className="h-4 w-4 transition group-hover:translate-y-0.5" />
            </div>
          </button>
        </div>

        <p className="text-center text-[11px] text-zinc-400">
          Simplified non-binding sample output for demonstration purposes — not legal advice.
        </p>
      </div>
    </div>
  );
}
