"use client";

import { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { ConfidenceBreakdown } from "@/components/ConfidenceBreakdown";
import { DecisionBar } from "@/components/DecisionBar";
import { DiffViewer } from "@/components/DiffViewer";
import type { ClauseFinding, ReviewerDecision } from "@/types/contract";

interface ClauseCardProps {
  finding: ClauseFinding;
  decision?: ReviewerDecision;
  onChangeDecision: (next: ReviewerDecision) => void;
  defaultExpanded?: boolean;
}

const LANE_META = {
  escalate_human: {
    label: "Escalate · Human Required",
    badge: "border-rose-200 bg-rose-50 text-rose-700",
    accent: "border-l-rose-500",
    icon: AlertOctagon,
  },
  review_recommended: {
    label: "Human Review Recommended",
    badge: "border-amber-200 bg-amber-50 text-amber-800",
    accent: "border-l-amber-500",
    icon: Eye,
  },
  auto_suggest: {
    label: "Auto-Suggest Ready",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-800",
    accent: "border-l-emerald-500",
    icon: Sparkles,
  },
  compliant: {
    label: "Compliant",
    badge: "border-sky-200 bg-sky-50 text-sky-700",
    accent: "border-l-sky-400",
    icon: CheckCircle2,
  },
} as const;

const SEVERITY_BADGE = {
  critical: "bg-rose-600 text-white",
  high: "bg-orange-100 text-orange-800 ring-1 ring-orange-200",
  medium: "bg-amber-100 text-amber-800 ring-1 ring-amber-200",
  low: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
} as const;

export function ClauseCard({
  finding,
  decision,
  onChangeDecision,
  defaultExpanded = true,
}: ClauseCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showFallbackPreview, setShowFallbackPreview] = useState(false);

  const lane = LANE_META[finding.confidence.lane];
  const LaneIcon = lane.icon;
  const confPct = Math.round(finding.confidence.overall * 100);

  const decisionBadge =
    decision && decision.action !== "pending"
      ? decision.action === "accept_preferred"
        ? { text: "Accepted Preferred", cls: "bg-emerald-600 text-white" }
        : decision.action === "accept_fallback"
        ? { text: "Accepted Fallback", cls: "bg-indigo-600 text-white" }
        : decision.action === "custom_edit"
        ? { text: "Custom Edit Saved", cls: "bg-slate-900 text-white" }
        : { text: "Kept Original", cls: "bg-rose-100 text-rose-700 ring-1 ring-rose-200" }
      : null;

  const activeProposal =
    showFallbackPreview && finding.fallbackText
      ? finding.fallbackText
      : finding.preferredText;

  return (
    <article
      className={`overflow-hidden rounded-2xl border border-slate-200 border-l-4 bg-white shadow-xs transition ${lane.accent}`}
    >
      {/* Header Row */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50/60"
      >
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-slate-400">
              §{finding.clauseNumber}
            </span>
            <h3 className="text-sm font-semibold text-slate-900 sm:text-[15px]">
              {finding.clauseTitle}
            </h3>

            {/* Lane Badge */}
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${lane.badge}`}
            >
              <LaneIcon className="h-3 w-3" />
              {lane.label}
            </span>

            {/* Severity Badge */}
            {finding.confidence.lane !== "compliant" && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  SEVERITY_BADGE[finding.severity]
                }`}
              >
                {finding.severity}
              </span>
            )}

            {/* Decision Status */}
            {decisionBadge && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${decisionBadge.cls}`}
              >
                {decisionBadge.text}
              </span>
            )}
          </div>

          <p className="text-xs font-medium text-slate-700">{finding.issueHeadline}</p>

          {/* Rule chips */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {finding.matchedRules.map((rule) => (
              <span
                key={rule.id}
                className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600"
              >
                {rule.id}: {rule.title}
              </span>
            ))}
            {finding.outOfPlaybook && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-800">
                <ShieldAlert className="h-3 w-3" />
                Out-of-Playbook
              </span>
            )}
          </div>
        </div>

        {/* Confidence Score Pill & Chevron */}
        <div className="flex shrink-0 items-center gap-3">
          <div className="text-right">
            <div className="font-mono text-xs font-bold text-slate-900">{confPct}%</div>
            <div className="text-[10px] text-slate-400">confidence</div>
          </div>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </div>
      </button>

      {/* Body */}
      {expanded && (
        <div className="space-y-4 border-t border-slate-100 px-5 py-4">
          {/* Ambiguity / Out-of-Playbook Alerts */}
          {(finding.ambiguityFlags.length > 0 || finding.outOfPlaybookNotes.length > 0) && (
            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                <span>Why Human Review Was Flagged</span>
              </div>
              <ul className="space-y-1 pl-5 text-xs text-amber-900/90 list-disc">
                {finding.ambiguityFlags.map((flag, i) => (
                  <li key={`amb-${i}`}>{flag}</li>
                ))}
                {finding.outOfPlaybookNotes.map((note, i) => (
                  <li key={`oop-${i}`}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Deterministic Audit Evidence */}
          {finding.deterministicChecks.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {finding.deterministicChecks.map((chk) => (
                <div
                  key={chk.ruleId}
                  className={`rounded-lg border px-3 py-2 text-[11px] ${
                    chk.triggered
                      ? "border-rose-200/80 bg-rose-50/40 text-rose-900"
                      : "border-emerald-200/80 bg-emerald-50/40 text-emerald-900"
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px] font-semibold">
                    <span>{chk.ruleId} · Deterministic Tool</span>
                    <span>{chk.triggered ? "DEVIATION" : "PASS"}</span>
                  </div>
                  <p className="mt-0.5 leading-snug">{chk.evidence}</p>
                </div>
              ))}
            </div>
          )}

          {/* Preferred vs. Fallback Switcher + Diff Viewer */}
          {(finding.hasDeviation || finding.outOfPlaybook) && (
            <div className="space-y-2">
              {finding.fallbackText && finding.fallbackText !== finding.preferredText && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-500">Preview:</span>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => setShowFallbackPreview(false)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                        !showFallbackPreview
                          ? "bg-white text-indigo-700 shadow-xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      Preferred Redline
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFallbackPreview(true)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                        showFallbackPreview
                          ? "bg-white text-indigo-700 shadow-xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      Fallback Compromise
                    </button>
                  </div>
                </div>
              )}

              <DiffViewer
                originalText={finding.originalText}
                proposedText={activeProposal}
                precomputedTokens={showFallbackPreview ? undefined : finding.diffTokens}
                positionLabel={
                  showFallbackPreview
                    ? "Fallback Negotiation Position"
                    : finding.outOfPlaybook
                    ? "Optional Suggested Enhancement (Human Approval Required)"
                    : "Preferred Redline Replacement"
                }
              />
            </div>
          )}

          {!finding.hasDeviation && !finding.outOfPlaybook && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-[13px] leading-relaxed text-slate-700">
              {finding.originalText}
            </div>
          )}

          {/* Rationale & Business Risk */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Playbook Rationale
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">{finding.rationale}</p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Business &amp; Legal Risk
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">{finding.businessRisk}</p>
            </div>
          </div>

          {/* 4-Factor Confidence Meter */}
          <ConfidenceBreakdown confidence={finding.confidence} />

          {/* HITL Action Bar */}
          {finding.confidence.lane !== "compliant" && (
            <DecisionBar
              finding={finding}
              decision={decision}
              onChangeDecision={onChangeDecision}
            />
          )}
        </div>
      )}
    </article>
  );
}
