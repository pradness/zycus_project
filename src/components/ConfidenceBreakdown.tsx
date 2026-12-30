"use client";

import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { ConfidenceBreakdown as ConfidenceData } from "@/types/contract";

interface ConfidenceBreakdownProps {
  confidence: ConfidenceData;
}

function FactorBar({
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
    pct >= 80 ? "bg-emerald-500" : pct >= 55 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-slate-700">
          {label} <span className="text-slate-400">({weight})</span>
        </span>
        <span className="font-mono font-semibold text-slate-700">{pct}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
        <div
          className={`h-full rounded-full transition-all duration-300 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function ConfidenceBreakdown({ confidence }: ConfidenceBreakdownProps) {
  const overallPct = Math.round(confidence.overall * 100);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-indigo-600" />
          <h4 className="text-xs font-semibold text-slate-800">
            4-Factor Confidence &amp; Uncertainty Audit
          </h4>
        </div>
        <div className="flex items-center gap-2">
          {confidence.disagreementDetected ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
              <AlertTriangle className="h-3 w-3" />
              Validator ↔ LLM Conflict
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              <CheckCircle2 className="h-3 w-3" />
              Cross-Check Consistent
            </span>
          )}
          <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
            {overallPct}% overall
          </span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FactorBar label="Rule Coverage" weight="30%" value={confidence.ruleCoverage} />
        <FactorBar
          label="Extraction Certainty"
          weight="25%"
          value={confidence.extractionCertainty}
        />
        <FactorBar
          label="Validator Agreement"
          weight="25%"
          value={confidence.validatorAgreement}
        />
        <FactorBar label="Legal Clarity" weight="20%" value={confidence.legalClarity} />
      </div>

      {confidence.reasons.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-slate-200/80 pt-2.5 text-[11px] text-slate-600">
          {confidence.reasons.map((reason, idx) => (
            <li key={idx} className="flex items-start gap-1.5">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
              <span>{reason}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
