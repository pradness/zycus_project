"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Play,
  RotateCcw,
  Upload,
} from "lucide-react";
import { SAMPLE_CONTRACTS } from "@/data/sampleContract";

interface InputPanelProps {
  contractText: string;
  onChangeText: (text: string) => void;
  onRunAnalysis: () => void;
  isAnalyzing: boolean;
  hasResult: boolean;
  playbookDirty: boolean;
  uploadedFilename: string | null;
  onSetUploadedFilename: (name: string | null) => void;
  forceMode: "auto" | "deterministic";
  onChangeForceMode: (mode: "auto" | "deterministic") => void;
  llmAvailable: boolean;
}

export function InputPanel({
  contractText,
  onChangeText,
  onRunAnalysis,
  isAnalyzing,
  hasResult,
  playbookDirty,
  uploadedFilename,
  onSetUploadedFilename,
  forceMode,
  onChangeForceMode,
  llmAvailable,
}: InputPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const wordCount = contractText.trim()
    ? contractText.trim().split(/\s+/).filter(Boolean).length
    : 0;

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
      setExpanded(true);
    } catch {
      setUploadError("Upload failed. Please try a .docx, .txt, or .md file.");
    } finally {
      setIsParsing(false);
    }
  }

  function loadSample(id: string) {
    const sample = SAMPLE_CONTRACTS.find((s) => s.id === id);
    if (!sample) return;
    setUploadError(null);
    onSetUploadedFilename(`${sample.label}.docx`);
    onChangeText(sample.text);
    setExpanded(true);
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Counterparty Contract Input
              </h2>
              {uploadedFilename && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  {uploadedFilename}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {wordCount > 0
                ? `${wordCount.toLocaleString()} words ready for 5-stage pipeline`
                : "Upload a .docx/.txt contract, paste clauses, or load the Track B sample"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {SAMPLE_CONTRACTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => loadSample(sample.id)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              Load {sample.id === "northwind-track-b" ? "Northwind Sample" : "Compliant Control"}
            </button>
          ))}

          {hasResult && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
            >
              {expanded ? (
                <>
                  Collapse <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Edit Input <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Input Body */}
      {expanded && (
        <div className="space-y-4 p-5">
          {/* Drag-and-drop uploader */}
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
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-4 text-center transition ${
              isDragging
                ? "border-indigo-500 bg-indigo-50/70"
                : "border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-indigo-50/30"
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
            {isParsing ? (
              <div className="flex items-center gap-2 text-sm text-indigo-700">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Extracting contract text via Mammoth `.docx` parser…</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600 sm:text-sm">
                <Upload className="h-4 w-4 text-indigo-600" />
                <span className="font-medium text-slate-800">
                  Drop a Word `.docx`, `.txt`, or `.md` contract here
                </span>
                <span className="text-slate-400">or click to browse (max 10 MB)</span>
              </div>
            )}
          </div>

          {uploadError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {/* Raw Contract Editor */}
          <div>
            <textarea
              value={contractText}
              onChange={(e) => {
                onChangeText(e.target.value);
                if (uploadedFilename) onSetUploadedFilename(null);
              }}
              placeholder="Paste the counterparty's proposed contract text here (numbered clauses like '1. Term and Termination. ...' give the cleanest parsing)..."
              rows={hasResult ? 7 : 10}
              className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3 font-mono text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
              {llmAvailable ? (
                <label className="inline-flex items-center gap-2">
                  <span>Execution mode:</span>
                  <select
                    value={forceMode}
                    onChange={(e) =>
                      onChangeForceMode(e.target.value as "auto" | "deterministic")
                    }
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-400 focus:outline-none"
                  >
                    <option value="auto">Hybrid (Live LLM + Deterministic Validator)</option>
                    <option value="deterministic">Deterministic Only (Fast / Offline)</option>
                  </select>
                </label>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-600">
                  Mode: Deterministic + Surgical Rule Engine (no LLM key required)
                </span>
              )}
              {playbookDirty && (
                <span className="rounded-md bg-amber-50 px-2 py-1 font-medium text-amber-700 ring-1 ring-amber-200">
                  Playbook edited — click Re-run to update findings
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {contractText.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeText("");
                    onSetUploadedFilename(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
              <button
                type="button"
                disabled={isAnalyzing || contractText.trim().length < 20}
                onClick={() => {
                  onRunAnalysis();
                  setExpanded(false);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running 5-Stage Pipeline…
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" />
                    {hasResult ? "Re-run Redline Analysis" : "Run Redline Analysis"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
