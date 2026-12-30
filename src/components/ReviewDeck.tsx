"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  ListOrdered,
  MessageSquare,
  Pencil,
  Scale,
  Sparkles,
  X,
} from "lucide-react";
import { ConfidenceBreakdown } from "@/components/ConfidenceBreakdown";
import { DiffViewer } from "@/components/DiffViewer";
import type {
  AnalysisResult,
  ClauseFinding,
  DecisionAction,
  ReviewerDecision,
  ReviewLane,
} from "@/types/contract";

interface ReviewDeckProps {
  analysis: AnalysisResult;
  decisions: Record<string, ReviewerDecision>;
  onChangeDecision: (next: ReviewerDecision) => void;
  onAcceptAllAuto: () => void;
  onOpenPlaybook: () => void;
  onCompleteToExport: () => void;
  playbookDirty: boolean;
}

const LANE_PRIORITY: Record<ReviewLane, number> = {
  escalate_human: 0,
  review_recommended: 1,
  auto_suggest: 2,
  compliant: 3,
};

const SEVERITY_PRIORITY = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
} as const;

const LANE_STYLE = {
  escalate_human: {
    label: "Escalate",
    pill: "border-rose-200 bg-rose-50 text-rose-700",
    dot: "bg-rose-500",
    icon: AlertOctagon,
  },
  review_recommended: {
    label: "Human Review",
    pill: "border-amber-200 bg-amber-50 text-amber-800",
    dot: "bg-amber-500",
    icon: Eye,
  },
  auto_suggest: {
    label: "Auto-Suggest",
    pill: "border-emerald-200 bg-emerald-50 text-emerald-800",
    dot: "bg-emerald-500",
    icon: Sparkles,
  },
  compliant: {
    label: "Compliant",
    pill: "border-sky-200 bg-sky-50 text-sky-700",
    dot: "bg-sky-500",
    icon: CheckCircle2,
  },
} as const;

const DECISION_LABEL: Record<Exclude<DecisionAction, "pending">, { text: string; cls: string }> = {
  accept_preferred: { text: "Accepted Preferred", cls: "bg-emerald-700 text-white" },
  accept_fallback: { text: "Accepted Fallback", cls: "bg-[#0F2942] text-white" },
  custom_edit: { text: "Custom Edit", cls: "bg-zinc-900 text-white" },
  reject: { text: "Kept Original", cls: "bg-rose-100 text-rose-800 ring-1 ring-rose-200" },
};

function compareByImportance(a: ClauseFinding, b: ClauseFinding): number {
  const laneDiff = LANE_PRIORITY[a.confidence.lane] - LANE_PRIORITY[b.confidence.lane];
  if (laneDiff !== 0) return laneDiff;
  const sevDiff = SEVERITY_PRIORITY[a.severity] - SEVERITY_PRIORITY[b.severity];
  if (sevDiff !== 0) return sevDiff;
  return a.confidence.overall - b.confidence.overall;
}

export function ReviewDeck({
  analysis,
  decisions,
  onChangeDecision,
  onAcceptAllAuto,
  onOpenPlaybook,
  onCompleteToExport,
  playbookDirty,
}: ReviewDeckProps) {
  const [sortMode, setSortMode] = useState<"document" | "importance">("document");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewMode, setViewMode] = useState<"inline" | "side_by_side">("inline");
  const [isFallbackPreview, setIsFallbackPreview] = useState(false);
  const [showCustomEditor, setShowCustomEditor] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [draftCustom, setDraftCustom] = useState("");
  const [draftNote, setDraftNote] = useState("");

  const orderedFindings = useMemo(() => {
    const copy = [...analysis.findings];
    if (sortMode === "importance") {
      copy.sort(compareByImportance);
    }
    return copy;
  }, [analysis.findings, sortMode]);

  const safeIndex = Math.min(currentIndex, Math.max(0, orderedFindings.length - 1));
  const finding = orderedFindings[safeIndex];
  const decision = finding ? decisions[finding.clauseId] : undefined;
  const currentAction: DecisionAction = decision?.action ?? "pending";

  const hasFallback = Boolean(
    finding?.fallbackText && finding.fallbackText !== finding.preferredText
  );

  // Sync per-clause local drafts when slide changes
  useEffect(() => {
    if (!finding) return;
    setIsFallbackPreview(false);
    setShowCustomEditor(false);
    setDraftCustom(decisions[finding.clauseId]?.customText || finding.preferredText);
    setDraftNote(decisions[finding.clauseId]?.note || "");
    setShowNote(Boolean(decisions[finding.clauseId]?.note));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finding?.clauseId]);

  const toggleSortMode = useCallback(() => {
    const activeId = finding?.clauseId;
    setSortMode((prev) => {
      const next = prev === "document" ? "importance" : "document";
      if (activeId) {
        const nextList = [...analysis.findings];
        if (next === "importance") nextList.sort(compareByImportance);
        const newIdx = nextList.findIndex((f) => f.clauseId === activeId);
        if (newIdx >= 0) setCurrentIndex(newIdx);
      }
      return next;
    });
  }, [analysis.findings, finding?.clauseId]);

  const goPrev = useCallback(() => {
    setCurrentIndex((i) => Math.max(0, i - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentIndex((i) => Math.min(orderedFindings.length - 1, i + 1));
  }, [orderedFindings.length]);

  const commitDecision = useCallback(
    (action: DecisionAction, extra?: Partial<ReviewerDecision>) => {
      if (!finding) return;
      onChangeDecision({
        clauseId: finding.clauseId,
        action,
        customText: extra?.customText ?? decision?.customText,
        note: extra?.note !== undefined ? extra.note : draftNote.trim() || undefined,
        decidedAt: new Date().toISOString(),
      });
    },
    [finding, decision?.customText, draftNote, onChangeDecision]
  );

  // Full Keyboard Shortcut Layer
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (showCustomEditor) setShowCustomEditor(false);
        else if (showNote) setShowNote(false);
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (key === "o") {
        e.preventDefault();
        toggleSortMode();
      } else if (key === "d") {
        e.preventDefault();
        setViewMode((m) => (m === "inline" ? "side_by_side" : "inline"));
      } else if (key === "v" && hasFallback) {
        e.preventDefault();
        setIsFallbackPreview((p) => !p);
      } else if (key === "e") {
        e.preventDefault();
        onCompleteToExport();
      } else if (finding && finding.confidence.lane !== "compliant") {
        if (key === "a") {
          e.preventDefault();
          setShowCustomEditor(false);
          commitDecision("accept_preferred");
        } else if (key === "f" && hasFallback) {
          e.preventDefault();
          setShowCustomEditor(false);
          commitDecision("accept_fallback");
        } else if (key === "c") {
          e.preventDefault();
          setShowCustomEditor((prev) => !prev);
        } else if (key === "r") {
          e.preventDefault();
          setShowCustomEditor(false);
          commitDecision("reject");
        } else if (key === "m") {
          e.preventDefault();
          setShowNote((prev) => !prev);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    commitDecision,
    finding,
    goNext,
    goPrev,
    hasFallback,
    onCompleteToExport,
    showCustomEditor,
    showNote,
    toggleSortMode,
  ]);

  if (!finding) return null;

  const lane = LANE_STYLE[finding.confidence.lane];
  const LaneIcon = lane.icon;
  const isCompliant = finding.confidence.lane === "compliant";

  const actionableFindings = analysis.findings.filter(
    (f) => f.confidence.lane !== "compliant"
  );
  const decidedCount = actionableFindings.filter(
    (f) => decisions[f.clauseId] && decisions[f.clauseId].action !== "pending"
  ).length;
  const pendingAutoCount = analysis.findings.filter(
    (f) =>
      f.confidence.lane === "auto_suggest" &&
      (!decisions[f.clauseId] || decisions[f.clauseId].action === "pending")
  ).length;

  const activeProposal =
    isFallbackPreview && finding.fallbackText
      ? finding.fallbackText
      : finding.preferredText;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#F5F5F3]">
      {/* TOP DECK BAR: Slide Progress Rail + Order Toggle + Complete CTA */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 lg:px-6">
        {/* Left: Compact Contract Meta + Progress Dots */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="hidden items-center gap-2 text-xs text-zinc-500 xl:flex">
            <span className="font-semibold text-zinc-800 tabular-nums">
              Risk {analysis.summary.overallRiskScore}/100
            </span>
            <span className="text-zinc-300">·</span>
            <span className="tabular-nums">
              {decidedCount}/{actionableFindings.length} decided
            </span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {orderedFindings.map((item, idx) => {
              const itemLane = LANE_STYLE[item.confidence.lane];
              const isCurrent = idx === safeIndex;
              const isDecided =
                decisions[item.clauseId] &&
                decisions[item.clauseId].action !== "pending";
              return (
                <button
                  key={item.clauseId}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  title={`§${item.clauseNumber} ${item.clauseTitle} (${itemLane.label})`}
                  className={`flex h-7 items-center gap-1 rounded-md border px-2 font-mono text-[11px] font-medium transition ${
                    isCurrent
                      ? "border-[#0F2942] bg-[#0F2942] text-white"
                      : isDecided
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:bg-white"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isCurrent ? "bg-white" : itemLane.dot
                    }`}
                  />
                  <span>§{item.clauseNumber}</span>
                  {isDecided && !isCurrent && (
                    <Check className="h-2.5 w-2.5 text-emerald-700" strokeWidth={3} />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Order Toggle, Auto-Accept, Playbook, Complete */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleSortMode}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100"
            title="Toggle Document Order vs. Priority Order (O)"
          >
            {sortMode === "document" ? (
              <>
                <ListOrdered className="h-3.5 w-3.5 text-zinc-500" />
                <span className="hidden sm:inline">Document Order</span>
              </>
            ) : (
              <>
                <ArrowDownWideNarrow className="h-3.5 w-3.5 text-rose-600" />
                <span className="hidden sm:inline">Priority Order</span>
              </>
            )}
            <kbd className="kbd hidden md:inline-flex">O</kbd>
          </button>

          {pendingAutoCount > 0 && (
            <button
              type="button"
              onClick={onAcceptAllAuto}
              className="hidden items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 lg:inline-flex"
            >
              <Sparkles className="h-3 w-3" />
              Accept Auto ({pendingAutoCount})
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPlaybook}
            className={`hidden items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition md:inline-flex ${
              playbookDirty
                ? "border-amber-300 bg-amber-50 text-amber-800"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Playbook</span>
          </button>

          <button
            type="button"
            onClick={onCompleteToExport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#173B5E]"
          >
            <span>Complete</span>
            <ArrowRight className="h-3.5 w-3.5" />
            <kbd className="kbd kbd-dark hidden sm:inline-flex">E</kbd>
          </button>
        </div>
      </div>

      {/* SLIDE STAGE: Fits completely inside remaining viewport height */}
      <div className="min-h-0 flex-1 p-4 lg:p-5">
        <div className="mx-auto flex h-full min-h-0 max-w-7xl flex-col gap-3">
          {/* Slide Header */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-zinc-400 tabular-nums">
                {safeIndex + 1}/{orderedFindings.length}
              </span>
              <h2 className="truncate text-lg font-semibold tracking-tight text-zinc-900">
                §{finding.clauseNumber}. {finding.clauseTitle}
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${lane.pill}`}
              >
                <LaneIcon className="h-3 w-3" />
                {lane.label}
              </span>
              {!isCompliant && (
                <span className="rounded bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-700">
                  {finding.severity}
                </span>
              )}
              {currentAction !== "pending" && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${DECISION_LABEL[currentAction].cls}`}
                >
                  {DECISION_LABEL[currentAction].text}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {finding.matchedRules.map((rule) => (
                <span
                  key={rule.id}
                  className="rounded border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-600"
                >
                  {rule.id}
                </span>
              ))}
              {finding.outOfPlaybook && (
                <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-800">
                  Out-of-Playbook
                </span>
              )}
            </div>
          </div>

          {/* 2-Column Slide Content */}
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
            {/* LEFT (~62%): Diff Viewer or Custom Editor + Headline */}
            <div className="flex min-h-0 flex-col gap-2.5 lg:col-span-7">
              <div className="shrink-0 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800">
                {finding.issueHeadline}
              </div>

              {showCustomEditor ? (
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[#0F2942] bg-white">
                  <div className="flex h-10 shrink-0 items-center justify-between border-b border-zinc-200 bg-zinc-50 px-3.5">
                    <span className="text-[11px] font-semibold text-zinc-800">
                      Custom Negotiated Clause Text
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCustomEditor(false)}
                      className="text-[11px] text-zinc-500 hover:text-zinc-800"
                    >
                      Cancel (Esc)
                    </button>
                  </div>
                  <textarea
                    autoFocus
                    value={draftCustom}
                    onChange={(e) => setDraftCustom(e.target.value)}
                    className="min-h-0 flex-1 resize-none p-4 text-[13px] leading-relaxed text-zinc-800 focus:outline-none"
                  />
                  <div className="flex h-11 shrink-0 items-center justify-end gap-2 border-t border-zinc-100 bg-zinc-50 px-3.5">
                    <button
                      type="button"
                      onClick={() => {
                        commitDecision("custom_edit", { customText: draftCustom });
                        setShowCustomEditor(false);
                      }}
                      className="rounded-md bg-[#0F2942] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#173B5E]"
                    >
                      Save Custom Edit
                    </button>
                  </div>
                </div>
              ) : finding.hasDeviation || finding.outOfPlaybook ? (
                <DiffViewer
                  originalText={finding.originalText}
                  proposedText={activeProposal}
                  precomputedTokens={isFallbackPreview ? undefined : finding.diffTokens}
                  positionLabel={
                    finding.outOfPlaybook
                      ? "Optional Suggested Enhancement"
                      : "Preferred Redline"
                  }
                  viewMode={viewMode}
                  onChangeViewMode={setViewMode}
                  showPositionToggle={hasFallback}
                  isFallbackPreview={isFallbackPreview}
                  onTogglePosition={() => setIsFallbackPreview((p) => !p)}
                />
              ) : (
                <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-5">
                  <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-sky-700">
                    Original Clause (Compliant)
                  </div>
                  <p className="text-[13.5px] leading-[1.72] text-zinc-700">
                    {finding.originalText}
                  </p>
                </div>
              )}

              {showNote && (
                <div className="flex shrink-0 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2">
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <input
                    autoFocus
                    type="text"
                    value={draftNote}
                    onChange={(e) => setDraftNote(e.target.value)}
                    onBlur={() => {
                      if (currentAction !== "pending") {
                        commitDecision(currentAction, { note: draftNote.trim() || undefined });
                      }
                    }}
                    placeholder="Reviewer note for legal counsel (saved to .docx export)…"
                    className="w-full text-xs text-zinc-800 placeholder:text-zinc-400 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* RIGHT (~38%): Compact Audit, Flags, Rationale & 4-Factor Confidence */}
            <div className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-0.5 lg:col-span-5">
              {(finding.ambiguityFlags.length > 0 || finding.outOfPlaybookNotes.length > 0) && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/75 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    Flagged for Human Attention
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11.5px] leading-snug text-amber-900/90">
                    {finding.ambiguityFlags.map((flag, i) => (
                      <li key={`a-${i}`}>{flag}</li>
                    ))}
                    {finding.outOfPlaybookNotes.map((note, i) => (
                      <li key={`o-${i}`}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              <ConfidenceBreakdown confidence={finding.confidence} />

              {finding.deterministicChecks.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Deterministic Tool Evidence
                  </div>
                  {finding.deterministicChecks.map((chk) => (
                    <div
                      key={chk.ruleId}
                      className={`rounded-lg border px-3 py-2 text-[11.5px] ${
                        chk.triggered
                          ? "border-rose-200/80 bg-white text-zinc-800"
                          : "border-emerald-200/80 bg-white text-zinc-700"
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] font-semibold">
                        <span className="text-zinc-500">{chk.ruleId}</span>
                        <span
                          className={
                            chk.triggered ? "text-rose-700" : "text-emerald-700"
                          }
                        >
                          {chk.triggered ? "DEVIATION" : "PASS"}
                        </span>
                      </div>
                      <p className="mt-0.5 leading-snug text-zinc-700">{chk.evidence}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-lg border border-zinc-200 bg-white p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Rationale &amp; Risk
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-zinc-700">
                  {finding.rationale}
                </p>
                {finding.businessRisk && (
                  <p className="mt-1.5 border-t border-zinc-100 pt-1.5 text-[11.5px] leading-relaxed text-zinc-500">
                    {finding.businessRisk}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* FIXED BOTTOM DOCK: Navigation + HITL Decision Buttons w/ Keycaps */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-t border-zinc-200 bg-white px-4 lg:px-6">
        {/* Prev / Next */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safeIndex === 0}
            onClick={goPrev}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Previous</span>
            <kbd className="kbd hidden md:inline-flex">←</kbd>
          </button>

          <button
            type="button"
            disabled={safeIndex === orderedFindings.length - 1}
            onClick={goNext}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="hidden sm:inline">Next</span>
            <kbd className="kbd hidden md:inline-flex">→</kbd>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Center/Right: Decision Actions */}
        {!isCompliant ? (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShowCustomEditor(false);
                commitDecision("accept_preferred");
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                currentAction === "accept_preferred"
                  ? "border-emerald-700 bg-emerald-700 text-white"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              <span>Accept</span>
              <kbd className={`kbd hidden sm:inline-flex ${currentAction === "accept_preferred" ? "kbd-dark" : ""}`}>
                A
              </kbd>
            </button>

            {hasFallback && (
              <button
                type="button"
                onClick={() => {
                  setShowCustomEditor(false);
                  commitDecision("accept_fallback");
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  currentAction === "accept_fallback"
                    ? "border-[#0F2942] bg-[#0F2942] text-white"
                    : "border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100"
                }`}
              >
                <Scale className="h-3.5 w-3.5" />
                <span>Fallback</span>
                <kbd className={`kbd hidden sm:inline-flex ${currentAction === "accept_fallback" ? "kbd-dark" : ""}`}>
                  F
                </kbd>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCustomEditor((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                currentAction === "custom_edit" || showCustomEditor
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Custom</span>
              <kbd className={`kbd hidden sm:inline-flex ${currentAction === "custom_edit" || showCustomEditor ? "kbd-dark" : ""}`}>
                C
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowCustomEditor(false);
                commitDecision("reject");
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                currentAction === "reject"
                  ? "border-rose-700 bg-rose-700 text-white"
                  : "border-zinc-200 bg-white text-zinc-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              }`}
            >
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keep Original</span>
              <span className="sm:hidden">Keep</span>
              <kbd className={`kbd hidden sm:inline-flex ${currentAction === "reject" ? "kbd-dark" : ""}`}>
                R
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setShowNote((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                showNote || draftNote.trim()
                  ? "border-zinc-400 bg-zinc-100 text-zinc-900"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
              }`}
              title="Add Reviewer Note (M)"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <kbd className="kbd hidden md:inline-flex">M</kbd>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-sky-700">
            <CheckCircle2 className="h-4 w-4" />
            <span>No playbook deviations detected — press</span>
            <kbd className="kbd">→</kbd>
            <span>to continue or</span>
            <kbd className="kbd">E</kbd>
            <span>to export.</span>
          </div>
        )}
      </div>
    </div>
  );
}
