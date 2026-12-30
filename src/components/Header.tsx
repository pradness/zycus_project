"use client";

import { ArrowRight, BookOpen, Check, Scale } from "lucide-react";
import type { EngineInfo } from "@/types/contract";

export type AppTab = "landing" | "upload" | "trace" | "review" | "export";

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  hasTrace: boolean;
  hasAnalysis: boolean;
  isAnalyzing: boolean;
  reviewTabTitle: string;
  engine: EngineInfo | null;
  activeRuleCount: number;
  totalRuleCount: number;
  playbookDirty: boolean;
  onOpenPlaybook: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  hasTrace,
  hasAnalysis,
  isAnalyzing,
  reviewTabTitle,
  engine,
  activeRuleCount,
  totalRuleCount,
  playbookDirty,
  onOpenPlaybook,
}: HeaderProps) {
  const isLiveLlm = engine?.llmEnabled === true;
  const isLanding = activeTab === "landing";

  const tabs: Array<{
    id: Exclude<AppTab, "landing">;
    step: string;
    label: string;
    enabled: boolean;
    completed: boolean;
  }> = [
    {
      id: "upload",
      step: "1",
      label: "Upload",
      enabled: true,
      completed: hasTrace || hasAnalysis,
    },
    {
      id: "trace",
      step: "2",
      label: "Trace",
      enabled: hasTrace || isAnalyzing,
      completed: hasAnalysis && !isAnalyzing,
    },
    {
      id: "review",
      step: "3",
      label: reviewTabTitle,
      enabled: hasAnalysis,
      completed: false,
    },
    {
      id: "export",
      step: "4",
      label: "Export",
      enabled: hasAnalysis,
      completed: false,
    },
  ];

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-zinc-200 bg-white px-4 lg:px-6">
      {/* Left: Clickable Brand -> Landing Page */}
      <button
        type="button"
        onClick={() => onSelectTab("landing")}
        title="Return to home"
        className="flex shrink-0 items-center gap-2.5 rounded-md py-1 pr-2 text-left transition hover:opacity-80"
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F2942] text-white">
          <Scale className="h-4 w-4" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold tracking-tight text-zinc-900">
            ClauseGuard
          </div>
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Zycus Legal Ops
          </div>
        </div>
      </button>

      {/* Center: 4-Stage Workflow Tabs (hidden on Landing for clean entry) */}
      {!isLanding && (
        <nav
          aria-label="Workflow steps"
          className="flex items-center gap-1 overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-100/80 p-1"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                disabled={!tab.enabled}
                onClick={() => onSelectTab(tab.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? "bg-white text-[#0F2942] shadow-xs ring-1 ring-zinc-200/80"
                    : tab.enabled
                    ? "text-zinc-600 hover:bg-white/60 hover:text-zinc-900"
                    : "cursor-not-allowed text-zinc-400"
                }`}
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full font-mono text-[10px] font-semibold ${
                    isActive
                      ? "bg-[#0F2942] text-white"
                      : tab.completed
                      ? "bg-emerald-600 text-white"
                      : "bg-zinc-200/90 text-zinc-600"
                  }`}
                >
                  {tab.completed && !isActive ? (
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  ) : (
                    tab.step
                  )}
                </span>
                <span className="max-w-[170px] truncate">{tab.label}</span>
                {tab.id === "trace" && isAnalyzing && (
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
                )}
              </button>
            );
          })}
        </nav>
      )}

      {/* Right: Engine status dot + Playbook + optional Launch button on Landing */}
      <div className="flex shrink-0 items-center gap-2.5">
        <div
          title={
            engine?.fallbackReason ||
            (isLiveLlm ? `Live LLM: ${engine?.provider} (${engine?.model})` : "Deterministic rule engine")
          }
          className="hidden items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-600 md:flex"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isLiveLlm ? "bg-emerald-500" : "bg-zinc-400"
            }`}
          />
          <span className="font-mono text-[10px]">
            {isLiveLlm ? `${engine.provider}` : "deterministic"}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenPlaybook}
          className={`relative inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            playbookDirty
              ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
              : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Playbook</span>
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-600 tabular-nums">
            {activeRuleCount}/{totalRuleCount}
          </span>
          {playbookDirty && (
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" />
          )}
        </button>

        {isLanding && (
          <button
            type="button"
            onClick={() => onSelectTab("upload")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#173B5E]"
          >
            Start
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </header>
  );
}
