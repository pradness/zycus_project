"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Loader2,
  Wrench,
  XCircle,
} from "lucide-react";
import type { EngineInfo, PipelineTraceEvent } from "@/types/contract";

interface TraceViewProps {
  events: PipelineTraceEvent[];
  isAnalyzing: boolean;
  hasAnalysis: boolean;
  autoAdvancing: boolean;
  engine: EngineInfo | null;
  onGoToReview: () => void;
}

const STAGE_DEFS = [
  { stepNumber: 1, stage: "clause_parser", label: "Clause Parser", type: "agent" as const },
  { stepNumber: 2, stage: "playbook_matcher", label: "Playbook Matcher", type: "agent" as const },
  { stepNumber: 3, stage: "deterministic_validator", label: "Rule Validator", type: "tool" as const },
  { stepNumber: 4, stage: "redline_drafter", label: "Redline Drafter", type: "agent" as const },
  { stepNumber: 5, stage: "confidence_judge", label: "HITL Judge", type: "agent" as const },
];

export function TraceView({
  events,
  isAnalyzing,
  hasAnalysis,
  autoAdvancing,
  engine,
  onGoToReview,
}: TraceViewProps) {
  const stageMap = useMemo(() => {
    const map = new Map<string, PipelineTraceEvent>();
    for (const evt of events) {
      map.set(evt.stage, evt);
    }
    return map;
  }, [events]);

  const [selectedStage, setSelectedStage] = useState<string>("clause_parser");

  // Track the active stage automatically while streaming
  useEffect(() => {
    if (events.length === 0) return;
    const last = events[events.length - 1];
    setSelectedStage(last.stage);
  }, [events]);

  const activeEvent = stageMap.get(selectedStage);
  const completedCount = STAGE_DEFS.filter((d) => {
    const evt = stageMap.get(d.stage);
    return evt && evt.status !== "running";
  }).length;
  const totalMs = Array.from(stageMap.values()).reduce((sum, s) => sum + s.durationMs, 0);

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#F5F5F3] p-5 lg:p-6">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-col gap-5">
        {/* Top Status Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-zinc-900">
                Pipeline Execution Trace
              </h2>
              <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600 tabular-nums">
                {completedCount}/5 complete · {totalMs}ms
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500">
              {autoAdvancing
                ? "All stages complete — opening Clause Review deck automatically…"
                : isAnalyzing
                ? `Executing multi-agent workflow via ${engine?.provider ?? "pipeline"}…`
                : "Select any stage below to inspect its tool calls, timing, and structured output."}
            </p>
          </div>

          {hasAnalysis && (
            <button
              type="button"
              onClick={onGoToReview}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#173B5E]"
            >
              Open Clause Review
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Connected 5-Stage Horizontal Flow */}
        <div className="grid shrink-0 grid-cols-1 gap-3 md:grid-cols-5">
          {STAGE_DEFS.map((def) => {
            const evt = stageMap.get(def.stage);
            const status = evt?.status ?? "pending";
            const isSelected = selectedStage === def.stage;

            return (
              <button
                key={def.stage}
                type="button"
                onClick={() => setSelectedStage(def.stage)}
                className={`relative flex flex-col items-start rounded-xl border p-4 text-left transition ${
                  isSelected
                    ? "border-[#0F2942] bg-white shadow-sm ring-1 ring-[#0F2942]/15"
                    : "border-zinc-200 bg-white/85 hover:border-zinc-300 hover:bg-white"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold text-zinc-400">
                    0{def.stepNumber}
                  </span>
                  {status === "running" && (
                    <Loader2 className="h-4 w-4 animate-spin text-[#0F2942]" />
                  )}
                  {status === "completed" && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  )}
                  {status === "warning" && (
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                  )}
                  {status === "error" && (
                    <XCircle className="h-4 w-4 text-rose-600" />
                  )}
                  {status === "pending" && (
                    <span className="h-3.5 w-3.5 rounded-full border border-zinc-300" />
                  )}
                </div>

                <div className="mt-2.5 text-sm font-semibold text-zinc-900">
                  {def.label}
                </div>

                <div className="mt-1.5 flex w-full items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      def.type === "agent"
                        ? "bg-zinc-100 text-zinc-700"
                        : "bg-sky-50 text-sky-700"
                    }`}
                  >
                    {def.type === "agent" ? (
                      <Bot className="h-2.5 w-2.5" />
                    ) : (
                      <Wrench className="h-2.5 w-2.5" />
                    )}
                    {def.type}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                    {evt ? `${evt.durationMs}ms` : "—"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bounded Stage Inspector Panel */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-xl border border-zinc-200 bg-white lg:grid-cols-12">
          {/* Left: Summary & Tool Calls */}
          <div className="flex flex-col justify-between border-b border-zinc-200 p-5 lg:col-span-4 lg:border-b-0 lg:border-r">
            <div className="space-y-4">
              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Selected Stage
                </div>
                <h3 className="mt-1 text-base font-semibold text-zinc-900">
                  {activeEvent?.label ??
                    STAGE_DEFS.find((d) => d.stage === selectedStage)?.label}
                </h3>
              </div>

              <p className="text-xs leading-relaxed text-zinc-600">
                {activeEvent?.summary ?? "Waiting for this stage to execute…"}
              </p>

              {activeEvent && activeEvent.toolCalls.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Callable Tools Executed
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeEvent.toolCalls.map((tool) => (
                      <span
                        key={tool}
                        className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-700"
                      >
                        {tool}()
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {activeEvent && (
              <div className="mt-4 border-t border-zinc-100 pt-3 font-mono text-[11px] text-zinc-400">
                Duration: {activeEvent.durationMs}ms · Status: {activeEvent.status.toUpperCase()}
              </div>
            )}
          </div>

          {/* Right: Structured Payload Viewer (internally scrollable) */}
          <div className="flex min-h-0 flex-col bg-[#0E1726] lg:col-span-8">
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/10 px-4 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              <span>Stage Output Payload (JSON)</span>
              <span className="font-mono text-zinc-500">
                {selectedStage}
              </span>
            </div>
            <pre className="min-h-0 flex-1 overflow-auto p-4 font-mono text-[11.5px] leading-relaxed text-zinc-200">
              {activeEvent?.payload !== undefined
                ? JSON.stringify(activeEvent.payload, null, 2)
                : isAnalyzing
                ? "// Waiting for stage payload..."
                : "// Run analysis to inspect trace payload."}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
