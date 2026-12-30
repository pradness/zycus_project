"use client";

import { Columns2, FileDiff } from "lucide-react";
import { computeWordDiff } from "@/tools/diffEngine";
import type { DiffToken } from "@/types/contract";

interface DiffViewerProps {
  originalText: string;
  proposedText: string;
  precomputedTokens?: DiffToken[];
  positionLabel?: string;
  viewMode: "inline" | "side_by_side";
  onChangeViewMode: (mode: "inline" | "side_by_side") => void;
  showPositionToggle?: boolean;
  isFallbackPreview?: boolean;
  onTogglePosition?: () => void;
}

export function DiffViewer({
  originalText,
  proposedText,
  precomputedTokens,
  positionLabel,
  viewMode,
  onChangeViewMode,
  showPositionToggle = false,
  isFallbackPreview = false,
  onTogglePosition,
}: DiffViewerProps) {
  const tokens =
    precomputedTokens && precomputedTokens.length > 0
      ? precomputedTokens
      : computeWordDiff(originalText, proposedText);

  const hasChanges = originalText.trim() !== proposedText.trim();

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/80 px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          {showPositionToggle && onTogglePosition ? (
            <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-100 p-0.5">
              <button
                type="button"
                onClick={() => isFallbackPreview && onTogglePosition()}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                  !isFallbackPreview
                    ? "bg-white text-[#0F2942] shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                Preferred
              </button>
              <button
                type="button"
                onClick={() => !isFallbackPreview && onTogglePosition()}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                  isFallbackPreview
                    ? "bg-white text-[#0F2942] shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                Fallback
              </button>
            </div>
          ) : (
            <span className="truncate text-[11px] font-semibold text-zinc-700">
              {positionLabel || "Proposed Redline"}
            </span>
          )}

          {hasChanges && (
            <span className="hidden items-center gap-1.5 text-[10px] text-zinc-400 sm:flex">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-rose-400" />
              del
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
              ins
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {showPositionToggle && (
            <kbd className="kbd hidden sm:inline-flex" title="Toggle Preferred / Fallback">
              V
            </kbd>
          )}
          <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-100 p-0.5">
            <button
              type="button"
              onClick={() => onChangeViewMode("inline")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition ${
                viewMode === "inline"
                  ? "bg-white text-zinc-900 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              <FileDiff className="h-3 w-3" />
              Inline
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode("side_by_side")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition ${
                viewMode === "side_by_side"
                  ? "bg-white text-zinc-900 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              <Columns2 className="h-3 w-3" />
              Split
            </button>
          </div>
          <kbd className="kbd hidden sm:inline-flex" title="Toggle Inline / Split diff">
            D
          </kbd>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {viewMode === "inline" ? (
          <div className="p-5 text-[13.5px] leading-[1.72] text-zinc-800">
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
          <div className="grid h-full divide-y divide-zinc-200 md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="bg-rose-50/25 p-5">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-rose-700">
                Original Clause
              </div>
              <p className="text-[13px] leading-[1.68] text-zinc-700">{originalText}</p>
            </div>
            <div className="bg-emerald-50/25 p-5">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                {isFallbackPreview ? "Fallback Compromise" : "Preferred Redline"}
              </div>
              <p className="text-[13px] leading-[1.68] text-zinc-800">{proposedText}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
