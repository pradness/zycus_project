"use client";

import { useState } from "react";
import { Columns2, FileDiff } from "lucide-react";
import { computeWordDiff } from "@/tools/diffEngine";
import type { DiffToken } from "@/types/contract";

interface DiffViewerProps {
  originalText: string;
  proposedText: string;
  precomputedTokens?: DiffToken[];
  positionLabel?: string;
}

export function DiffViewer({
  originalText,
  proposedText,
  precomputedTokens,
  positionLabel,
}: DiffViewerProps) {
  const [viewMode, setViewMode] = useState<"inline" | "side_by_side">("inline");

  const tokens =
    precomputedTokens && precomputedTokens.length > 0
      ? precomputedTokens
      : computeWordDiff(originalText, proposedText);

  const hasChanges = originalText.trim() !== proposedText.trim();

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3.5 py-2">
        <div className="flex items-center gap-2 text-[11px] font-medium text-slate-600">
          <span>{positionLabel || "Proposed Redline"}</span>
          {hasChanges && (
            <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
              <span className="inline-block h-2 w-2 rounded-xs bg-rose-300" /> removed
              <span className="inline-block h-2 w-2 rounded-xs bg-emerald-300" /> added
            </span>
          )}
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("inline")}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
              viewMode === "inline"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <FileDiff className="h-3 w-3" />
            Inline Diff
          </button>
          <button
            type="button"
            onClick={() => setViewMode("side_by_side")}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
              viewMode === "side_by_side"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Columns2 className="h-3 w-3" />
            Side-by-Side
          </button>
        </div>
      </div>

      {viewMode === "inline" ? (
        <div className="p-4 text-[13px] leading-relaxed text-slate-800">
          {tokens.map((token, idx) => {
            if (token.type === "added") {
              return (
                <span key={idx} className="diff-added">
                  {token.value}
                </span>
              );
            }
            if (token.type === "removed") {
              return (
                <span key={idx} className="diff-removed">
                  {token.value}
                </span>
              );
            }
            return <span key={idx}>{token.value}</span>;
          })}
        </div>
      ) : (
        <div className="grid divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0">
          <div className="bg-rose-50/20 p-4">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-rose-700">
              Original Counterparty Language
            </div>
            <p className="text-[13px] leading-relaxed text-slate-700">{originalText}</p>
          </div>
          <div className="bg-emerald-50/20 p-4">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
              Proposed Redline Language
            </div>
            <p className="text-[13px] leading-relaxed text-slate-800">{proposedText}</p>
          </div>
        </div>
      )}
    </div>
  );
}
