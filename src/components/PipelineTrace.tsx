"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Wrench,
  XCircle,
} from "lucide-react";
import type { PipelineTraceEvent } from "@/types/contract";

interface PipelineTraceProps {
  events: PipelineTraceEvent[];
  isAnalyzing: boolean;
}

export function PipelineTrace({ events, isAnalyzing }: PipelineTraceProps) {
  const [expandedStage, setExpandedStage] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(true);

  if (events.length === 0 && !isAnalyzing) return null;

  // Deduplicate keeping the latest event per stage
  const stageMap = new Map<string, PipelineTraceEvent>();
  for (const evt of events) {
    stageMap.set(evt.stage, evt);
  }
  const latestStages = Array.from(stageMap.values()).sort(
    (a, b) => a.stepNumber - b.stepNumber
  );

  const totalMs = latestStages.reduce((sum, s) => sum + s.durationMs, 0);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div
        onClick={() => setShowAll((prev) => !prev)}
        className="flex cursor-pointer items-center justify-between border-b border-slate-100 px-5 py-3 hover:bg-slate-50/70"
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`h-2.5 w-2.5 rounded-full ${
              isAnalyzing
                ? "animate-pulse bg-indigo-500"
                : latestStages.some((s) => s.status === "warning")
                ? "bg-amber-500"
                : "bg-emerald-500"
            }`}
          />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Live Multi-Agent Orchestration Trace
          </h3>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
            {latestStages.length}/5 stages · {totalMs} ms
          </span>
        </div>
        <button type="button" className="text-slate-400 hover:text-slate-600">
          {showAll ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>

      {showAll && (
        <div className="divide-y divide-slate-100">
          {latestStages.map((stage) => {
            const isOpen = expandedStage === stage.stage;
            return (
              <div key={stage.stage} className="px-5 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5">
                      {stage.status === "running" && (
                        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                      )}
                      {stage.status === "completed" && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      )}
                      {stage.status === "warning" && (
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                      )}
                      {stage.status === "error" && (
                        <XCircle className="h-4 w-4 text-rose-600" />
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-400">
                          0{stage.stepNumber}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {stage.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                            stage.agentType === "agent"
                              ? "bg-indigo-50 text-indigo-700"
                              : "bg-sky-50 text-sky-700"
                          }`}
                        >
                          {stage.agentType === "agent" ? (
                            <Bot className="h-2.5 w-2.5" />
                          ) : (
                            <Wrench className="h-2.5 w-2.5" />
                          )}
                          {stage.agentType}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{stage.summary}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {stage.toolCalls.map((tool) => (
                          <span
                            key={tool}
                            className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500"
                          >
                            {tool}()
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-400">
                      {stage.durationMs}ms
                    </span>
                    {stage.payload !== undefined && (
                      <button
                        type="button"
                        onClick={() => setExpandedStage(isOpen ? null : stage.stage)}
                        className="rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                      >
                        {isOpen ? "Hide Trace" : "Inspect JSON"}
                      </button>
                    )}
                  </div>
                </div>

                {isOpen && stage.payload !== undefined && (
                  <pre className="mt-3 max-h-60 overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                    {JSON.stringify(stage.payload, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
