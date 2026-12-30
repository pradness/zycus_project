"use client";

import { BookOpen, Cpu, Download, ShieldCheck, Sparkles } from "lucide-react";
import type { EngineInfo } from "@/types/contract";

interface HeaderProps {
  engine: EngineInfo | null;
  activeRuleCount: number;
  totalRuleCount: number;
  playbookDirty: boolean;
  canExport: boolean;
  onOpenPlaybook: () => void;
  onOpenExport: () => void;
}

export function Header({
  engine,
  activeRuleCount,
  totalRuleCount,
  playbookDirty,
  canExport,
  onOpenPlaybook,
  onOpenExport,
}: HeaderProps) {
  const isLiveLlm = engine?.llmEnabled === true;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-slate-900 text-white shadow-sm ring-1 ring-indigo-500/20">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                Zycus ClauseGuard
              </h1>
              <span className="hidden rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-700 sm:inline-flex">
                Track B · Redlining Agent
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Multi-agent contract review with deterministic checks &amp; HITL uncertainty gating
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Runtime Engine Pill */}
          <div
            title={engine?.fallbackReason || (isLiveLlm ? `Connected to ${engine?.model}` : "Checking engine...")}
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium md:flex ${
              isLiveLlm
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-slate-50 text-slate-600"
            }`}
          >
            {isLiveLlm ? (
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Cpu className="h-3.5 w-3.5 text-slate-500" />
            )}
            <span className="font-mono text-[11px]">
              {isLiveLlm
                ? `${engine.provider.toUpperCase()} · ${engine.model}`
                : "Deterministic Engine"}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenPlaybook}
            className={`relative inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              playbookDirty
                ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Playbook</span>
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
              {activeRuleCount}/{totalRuleCount}
            </span>
            {playbookDirty && (
              <span
                className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white"
                title="Playbook modified — re-run analysis"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            disabled={!canExport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 sm:text-sm"
          >
            <Download className="h-4 w-4" />
            <span>Export</span>
          </button>
        </div>
      </div>
    </header>
  );
}
