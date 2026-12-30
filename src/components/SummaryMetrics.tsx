"use client";

import {
  AlertOctagon,
  CheckCircle2,
  Eye,
  FileCheck2,
  Sparkles,
} from "lucide-react";
import type { AnalysisResult, ReviewerDecision } from "@/types/contract";

interface SummaryMetricsProps {
  analysis: AnalysisResult;
  decisions: Record<string, ReviewerDecision>;
}

export function SummaryMetrics({ analysis, decisions }: SummaryMetricsProps) {
  const { summary } = analysis;
  const actionableFindings = analysis.findings.filter(
    (f) => f.confidence.lane !== "compliant"
  );
  const decidedCount = actionableFindings.filter(
    (f) => decisions[f.clauseId] && decisions[f.clauseId].action !== "pending"
  ).length;
  const progressPct =
    actionableFindings.length > 0
      ? Math.round((decidedCount / actionableFindings.length) * 100)
      : 100;

  return (
    <section className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {/* Clauses & Risk Score */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Contract Risk Score</span>
            <FileCheck2 className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-bold tracking-tight ${
                summary.overallRiskScore >= 70
                  ? "text-rose-600"
                  : summary.overallRiskScore >= 40
                  ? "text-amber-600"
                  : "text-emerald-600"
              }`}
            >
              {summary.overallRiskScore}
            </span>
            <span className="text-xs font-medium text-slate-400">/ 100</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {summary.clausesWithDeviations} of {summary.totalClauses} clauses deviate
          </p>
        </div>

        {/* Escalate / Human Required */}
        <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-rose-700">
            <span>Escalate · Human Req.</span>
            <AlertOctagon className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-rose-700">
            {summary.escalateHumanCount}
          </div>
          <p className="mt-1 text-[11px] text-rose-600/90">
            {summary.criticalCount} critical · {summary.outOfPlaybookCount} out-of-playbook
          </p>
        </div>

        {/* Review Recommended */}
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-amber-800">
            <span>Review Recommended</span>
            <Eye className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-amber-700">
            {summary.reviewRecommendedCount}
          </div>
          <p className="mt-1 text-[11px] text-amber-700/85">
            Ambiguity or missing context
          </p>
        </div>

        {/* Auto-Suggest Ready */}
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-800">
            <span>Auto-Suggest Ready</span>
            <Sparkles className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-emerald-700">
            {summary.autoSuggestCount}
          </div>
          <p className="mt-1 text-[11px] text-emerald-700/85">
            High confidence · unambiguous
          </p>
        </div>

        {/* Review Progress */}
        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:col-span-1">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>HITL Sign-Off</span>
            <CheckCircle2 className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold tracking-tight text-slate-900">
              {progressPct}%
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              ({decidedCount}/{actionableFindings.length})
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
