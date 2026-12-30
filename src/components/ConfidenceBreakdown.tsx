"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { ConfidenceBreakdown as ConfidenceData } from "@/types/contract";

interface ConfidenceBreakdownProps {
  confidence: ConfidenceData;
}

function FactorRow({
  label,
  weight,
  value,
}: {
  label: string;
  weight: string;
  value: number;
}) {
  const pct = Math.round(value * 100);
  const color =
    pct >= 80 ? "bg-emerald-600" : pct >= 55 ? "bg-amber-500" : "bg-rose-600";
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-2">
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-zinc-600">
            {label} <span className="text-zinc-400">{weight}</span>
          </span>
          <span className="font-mono font-semibold text-zinc-800 tabular-nums">{pct}%</span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-200/80">
          <div
            className={`h-full rounded-full transition-all duration-300 ${color}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function ConfidenceBreakdown({ confidence }: ConfidenceBreakdownProps) {
  const overallPct = Math.round(confidence.overall * 100);

  return (
    <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          Confidence Breakdown
        </span>
        <div className="flex items-center gap-1.5">
          {confidence.disagreementDetected ? (
            <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200">
              <AlertTriangle className="h-2.5 w-2.5" />
              Conflict
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-2.5 w-2.5" />
              Aligned
            </span>
          )}
          <span className="font-mono text-[11px] font-bold text-zinc-900 tabular-nums">
            {overallPct}%
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <FactorRow label="Rule Coverage" weight="30%" value={confidence.ruleCoverage} />
        <FactorRow label="Extraction" weight="25%" value={confidence.extractionCertainty} />
        <FactorRow label="Agreement" weight="25%" value={confidence.validatorAgreement} />
        <FactorRow label="Legal Clarity" weight="20%" value={confidence.legalClarity} />
      </div>

      {confidence.reasons.length > 0 && (
        <p className="border-t border-zinc-200/70 pt-2 text-[11px] leading-snug text-zinc-600">
          {confidence.reasons[0]}
        </p>
      )}
    </div>
  );
}
