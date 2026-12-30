"use client";

import { Search, Sparkles } from "lucide-react";
import type { ReviewLane } from "@/types/contract";

export type FilterLane = "all" | ReviewLane | "pending";

interface FilterToolbarProps {
  activeFilter: FilterLane;
  onChangeFilter: (filter: FilterLane) => void;
  searchQuery: string;
  onChangeSearch: (query: string) => void;
  counts: {
    all: number;
    escalate_human: number;
    review_recommended: number;
    auto_suggest: number;
    compliant: number;
    pending: number;
  };
  pendingAutoCount: number;
  onAcceptAllAuto: () => void;
}

export function FilterToolbar({
  activeFilter,
  onChangeFilter,
  searchQuery,
  onChangeSearch,
  counts,
  pendingAutoCount,
  onAcceptAllAuto,
}: FilterToolbarProps) {
  const tabs: Array<{ id: FilterLane; label: string; count: number; dotColor?: string }> = [
    { id: "all", label: "All Clauses", count: counts.all },
    { id: "escalate_human", label: "Escalate", count: counts.escalate_human, dotColor: "bg-rose-500" },
    { id: "review_recommended", label: "Human Review", count: counts.review_recommended, dotColor: "bg-amber-500" },
    { id: "auto_suggest", label: "Auto-Suggest", count: counts.auto_suggest, dotColor: "bg-emerald-500" },
    { id: "compliant", label: "Compliant", count: counts.compliant, dotColor: "bg-sky-500" },
    { id: "pending", label: "Pending", count: counts.pending },
  ];

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs lg:flex-row lg:items-center lg:justify-between">
      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {tabs.map((tab) => {
          const active = activeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeFilter(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                active
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {tab.dotColor && (
                <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-white" : tab.dotColor}`} />
              )}
              <span>{tab.label}</span>
              <span
                className={`rounded px-1 py-0 font-mono text-[10px] ${
                  active ? "bg-white/20 text-white" : "bg-white text-slate-500"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search + Safe Bulk Action */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 sm:w-52 sm:flex-none">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Search clauses or rules…"
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none"
          />
        </div>

        <button
          type="button"
          disabled={pendingAutoCount === 0}
          onClick={onAcceptAllAuto}
          title="Only accepts high-confidence Auto-Suggest Ready clauses. Escalated and Human Review clauses are intentionally never auto-accepted."
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Accept Auto-Suggested ({pendingAutoCount})</span>
        </button>
      </div>
    </div>
  );
}
