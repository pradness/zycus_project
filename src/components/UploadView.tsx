"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  FileText,
  Loader2,
  PencilLine,
  Eye,
  Upload,
} from "lucide-react";
import { SAMPLE_CONTRACTS } from "@/data/sampleContract";

interface UploadViewProps {
  contractText: string;
  onChangeText: (text: string) => void;
  uploadedFilename: string | null;
  onSetUploadedFilename: (name: string | null) => void;
  onRunAnalysis: () => void;
  isAnalyzing: boolean;
  onOpenPlaybook: () => void;
  activeRuleCount: number;
  totalRuleCount: number;
  forceMode: "auto" | "deterministic";
  onChangeForceMode: (mode: "auto" | "deterministic") => void;
  llmAvailable: boolean;
  analysisError: string | null;
}

export function UploadView({
  contractText,
  onChangeText,
  uploadedFilename,
  onSetUploadedFilename,
  onRunAnalysis,
  isAnalyzing,
  onOpenPlaybook,
  activeRuleCount,
  totalRuleCount,
  forceMode,
  onChangeForceMode,
  llmAvailable,
  analysisError,
}: UploadViewProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"formatted" | "edit">("formatted");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const trimmed = contractText.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  const approxClauses = trimmed
    ? (trimmed.match(/(?:^|\n)\s*\d{1,2}\.\s+[A-Z]/g) || []).length
    : 0;
  const canRun = trimmed.length >= 20 && !isAnalyzing && !isParsing;

  async function handleFileUpload(file: File) {
    setUploadError(null);
    setIsParsing(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/parse-docx", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        filename?: string;
        text?: string;
        error?: string;
      };
      if (!res.ok || !json.text) {
        setUploadError(json.error || "Unable to read document text.");
        return;
      }
      onChangeText(json.text);
      onSetUploadedFilename(json.filename || file.name);
      setPreviewMode("formatted");
    } catch {
      setUploadError("Upload failed. Please upload a .docx, .txt, or .md file.");
    } finally {
      setIsParsing(false);
    }
  }

  function loadSample(id: string) {
    const sample = SAMPLE_CONTRACTS.find((s) => s.id === id);
    if (!sample) return;
    setUploadError(null);
    onSetUploadedFilename(sample.label);
    onChangeText(sample.text);
    setPreviewMode("formatted");
  }

  const blocks = trimmed ? trimmed.split(/\n{2,}/) : [];

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-12">
      {/* LEFT PANEL: Concise Controls (no dead vertical gap) */}
      <aside className="flex min-h-0 flex-col border-b border-zinc-200 bg-white lg:col-span-5 lg:border-b-0 lg:border-r">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 lg:p-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
              Contract Redlining
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-900">
              Review counterparty paper against your playbook.
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
              Upload a Word document or paste text. ClauseGuard runs a 5-stage validation pipeline, drafts replacement language, and flags uncertain terms for human sign-off.
            </p>
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFileUpload(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`group flex cursor-pointer items-center gap-3 rounded-xl border border-dashed p-3.5 transition ${
              isDragging
                ? "border-[#0F2942] bg-[#0F2942]/5"
                : "border-zinc-300 bg-zinc-50/70 hover:border-[#0F2942]/60 hover:bg-zinc-50"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileUpload(file);
                e.target.value = "";
              }}
            />
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-[#0F2942]">
              {isParsing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-zinc-900">
                {isParsing ? "Extracting document text…" : "Upload contract file"}
              </div>
              <div className="text-xs text-zinc-500">
                Drop `.docx`, `.txt`, or `.md` here, or click to browse
              </div>
            </div>
          </div>

          {(uploadError || analysisError) && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{uploadError || analysisError}</span>
            </div>
          )}

          {/* Quick Samples */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Sample Contracts
            </div>
            <div className="grid grid-cols-2 gap-2">
              {SAMPLE_CONTRACTS.map((sample) => {
                const isSelected = uploadedFilename === sample.label;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => loadSample(sample.id)}
                    className={`rounded-lg border px-3 py-2 text-left transition ${
                      isSelected
                        ? "border-[#0F2942] bg-[#0F2942]/5 text-[#0F2942]"
                        : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"
                    }`}
                  >
                    <div className="text-xs font-semibold">{sample.label}</div>
                    <div className="mt-0.5 text-[10px] text-zinc-500">{sample.badge}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Playbook & Mode Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50/60 px-3.5 py-2">
            <div className="text-xs text-zinc-600">
              <span className="font-semibold text-zinc-900 tabular-nums">
                {activeRuleCount}/{totalRuleCount}
              </span>{" "}
              playbook rules active
            </div>
            <button
              type="button"
              onClick={onOpenPlaybook}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Edit Playbook
            </button>
          </div>

          {llmAvailable && (
            <label className="flex items-center justify-between gap-3 text-xs text-zinc-600">
              <span>Analysis engine</span>
              <select
                value={forceMode}
                onChange={(e) => onChangeForceMode(e.target.value as "auto" | "deterministic")}
                className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 focus:border-[#0F2942] focus:outline-none"
              >
                <option value="auto">Hybrid (LLM + Validator)</option>
                <option value="deterministic">Deterministic Only</option>
              </select>
            </label>
          )}

          {/* Primary CTA directly below controls — no dead gap */}
          <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-4">
            <div className="text-[11px] text-zinc-500">
              {wordCount > 0 ? (
                <span className="font-mono tabular-nums">
                  {wordCount} words{approxClauses > 0 ? ` · ~${approxClauses} clauses` : ""}
                </span>
              ) : (
                "No document loaded"
              )}
            </div>
            <button
              type="button"
              disabled={!canRun}
              onClick={onRunAnalysis}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#173B5E] disabled:cursor-not-allowed disabled:bg-zinc-300"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Starting…
                </>
              ) : (
                <>
                  Run Analysis
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* RIGHT PANEL: Extracted Document Preview */}
      <section className="flex min-h-0 flex-col bg-[#F5F5F3] lg:col-span-7">
        {/* Preview Top Bar */}
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-zinc-200 bg-white/70 px-5 backdrop-blur-xs">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-zinc-500" />
            <span className="truncate text-xs font-semibold text-zinc-800">
              {uploadedFilename || "Document Preview"}
            </span>
          </div>

          <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-100 p-0.5">
            <button
              type="button"
              onClick={() => setPreviewMode("formatted")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition ${
                previewMode === "formatted"
                  ? "bg-white text-zinc-900 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              <Eye className="h-3 w-3" />
              Preview
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode("edit")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition ${
                previewMode === "edit"
                  ? "bg-white text-zinc-900 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              <PencilLine className="h-3 w-3" />
              Edit Text
            </button>
          </div>
        </div>

        {/* Internally-scrolling Paper Sheet */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5 lg:p-7">
          {previewMode === "edit" ? (
            <textarea
              value={contractText}
              onChange={(e) => {
                onChangeText(e.target.value);
                if (uploadedFilename) onSetUploadedFilename(null);
              }}
              placeholder="Paste counterparty contract text here (e.g., 1. Term and Termination. ...)"
              className="h-full min-h-[360px] w-full resize-none rounded-xl border border-zinc-200 bg-white p-6 font-mono text-xs leading-relaxed text-zinc-800 shadow-xs focus:border-[#0F2942] focus:outline-none"
            />
          ) : trimmed ? (
            <article className="mx-auto max-w-3xl rounded-xl border border-zinc-200 bg-white px-7 py-6 shadow-xs">
              <div className="space-y-4">
                {blocks.map((block, i) => {
                  const isTitle = i === 0 && block.length < 70 && block === block.toUpperCase();
                  const clauseMatch = block.match(/^(\d{1,2}\.\s+[A-Z][A-Za-z0-9 &/'’-]+?\.)\s*([\s\S]*)$/);

                  if (isTitle) {
                    return (
                      <h2
                        key={i}
                        className="border-b border-zinc-200 pb-3 text-center text-sm font-bold tracking-[0.12em] text-zinc-900"
                      >
                        {block}
                      </h2>
                    );
                  }
                  if (clauseMatch) {
                    return (
                      <p key={i} className="text-[13px] leading-[1.65] text-zinc-700">
                        <span className="font-semibold text-zinc-900">{clauseMatch[1]} </span>
                        {clauseMatch[2]}
                      </p>
                    );
                  }
                  return (
                    <p key={i} className="text-[13px] leading-[1.65] text-zinc-700">
                      {block}
                    </p>
                  );
                })}
              </div>
            </article>
          ) : (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/60 p-8 text-center">
              <FileText className="h-8 w-8 text-zinc-300" />
              <p className="mt-3 text-sm font-medium text-zinc-600">
                Extracted contract preview appears here
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Upload a file or choose a sample on the left to inspect its clauses before running.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
