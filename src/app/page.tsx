"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, BookCheck, Cpu, GitBranch, ShieldCheck } from "lucide-react";
import { ClauseCard } from "@/components/ClauseCard";
import { ExportModal } from "@/components/ExportModal";
import { FilterToolbar, type FilterLane } from "@/components/FilterToolbar";
import { Header } from "@/components/Header";
import { InputPanel } from "@/components/InputPanel";
import { PipelineTrace } from "@/components/PipelineTrace";
import { PlaybookDrawer } from "@/components/PlaybookDrawer";
import { SummaryMetrics } from "@/components/SummaryMetrics";
import { DEFAULT_PLAYBOOK } from "@/data/defaultPlaybook";
import { NORTHWIND_SAMPLE_CONTRACT } from "@/data/sampleContract";
import type {
  AnalysisResult,
  EngineInfo,
  PipelineTraceEvent,
  PlaybookRule,
  ReviewerDecision,
} from "@/types/contract";

export default function HomePage() {
  const [engine, setEngine] = useState<EngineInfo | null>(null);
  const [contractText, setContractText] = useState<string>(NORTHWIND_SAMPLE_CONTRACT);
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(
    "Northwind Vendor Agreement (Track B Sample)"
  );
  const [playbook, setPlaybook] = useState<PlaybookRule[]>(DEFAULT_PLAYBOOK);
  const [playbookDirty, setPlaybookDirty] = useState(false);
  const [playbookOpen, setPlaybookOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [forceMode, setForceMode] = useState<"auto" | "deterministic">("auto");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [traceEvents, setTraceEvents] = useState<PipelineTraceEvent[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [decisions, setDecisions] = useState<Record<string, ReviewerDecision>>({});
  const [activeFilter, setActiveFilter] = useState<FilterLane>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    void fetch("/api/health")
      .then((res) => res.json())
      .then((json: { engine?: EngineInfo }) => {
        if (json.engine) setEngine(json.engine);
      })
      .catch(() => {
        setEngine({
          provider: "deterministic",
          llmEnabled: false,
          model: "rule-engine-v1",
          fallbackReason: "Health check unavailable; defaulting to deterministic mode.",
        });
      });
  }, []);

  async function runAnalysis() {
    if (contractText.trim().length < 20) return;
    setIsAnalyzing(true);
    setAnalysisError(null);
    setTraceEvents([]);
    setAnalysis(null);
    setDecisions({});
    setActiveFilter("all");

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractText,
          playbook,
          forceMode,
        }),
      });

      if (!res.ok || !res.body) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Analysis request failed (HTTP ${res.status}).`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";

        for (const block of blocks) {
          let eventType = "message";
          let dataRaw = "";
          for (const line of block.split("\n")) {
            if (line.startsWith("event:")) {
              eventType = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataRaw += line.slice(5).trim();
            }
          }
          if (!dataRaw) continue;
          const payload = JSON.parse(dataRaw) as unknown;

          if (eventType === "trace") {
            setTraceEvents((prev) => [...prev, payload as PipelineTraceEvent]);
          } else if (eventType === "result") {
            const finalResult = payload as AnalysisResult;
            setAnalysis(finalResult);
            setEngine(finalResult.engine);
            setPlaybookDirty(false);
          } else if (eventType === "error") {
            const errObj = payload as { error?: string };
            throw new Error(errObj.error || "Pipeline error.");
          }
        }
      }
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : "Failed to run analysis.");
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handlePlaybookChange(next: PlaybookRule[]) {
    setPlaybook(next);
    if (analysis) setPlaybookDirty(true);
  }

  function handleResetPlaybook() {
    setPlaybook(DEFAULT_PLAYBOOK);
    if (analysis) setPlaybookDirty(true);
  }

  function handleDecisionChange(next: ReviewerDecision) {
    setDecisions((prev) => ({ ...prev, [next.clauseId]: next }));
  }

  function handleAcceptAllAuto() {
    if (!analysis) return;
    const now = new Date().toISOString();
    setDecisions((prev) => {
      const next = { ...prev };
      for (const finding of analysis.findings) {
        if (
          finding.confidence.lane === "auto_suggest" &&
          (!next[finding.clauseId] || next[finding.clauseId].action === "pending")
        ) {
          next[finding.clauseId] = {
            clauseId: finding.clauseId,
            action: "accept_preferred",
            note: "Bulk-accepted (high-confidence, unambiguous playbook deviation).",
            decidedAt: now,
          };
        }
      }
      return next;
    });
  }

  const filterCounts = useMemo(() => {
    if (!analysis) {
      return {
        all: 0,
        escalate_human: 0,
        review_recommended: 0,
        auto_suggest: 0,
        compliant: 0,
        pending: 0,
      };
    }
    const f = analysis.findings;
    return {
      all: f.length,
      escalate_human: f.filter((c) => c.confidence.lane === "escalate_human").length,
      review_recommended: f.filter((c) => c.confidence.lane === "review_recommended").length,
      auto_suggest: f.filter((c) => c.confidence.lane === "auto_suggest").length,
      compliant: f.filter((c) => c.confidence.lane === "compliant").length,
      pending: f.filter(
        (c) =>
          c.confidence.lane !== "compliant" &&
          (!decisions[c.clauseId] || decisions[c.clauseId].action === "pending")
      ).length,
    };
  }, [analysis, decisions]);

  const pendingAutoCount = useMemo(() => {
    if (!analysis) return 0;
    return analysis.findings.filter(
      (f) =>
        f.confidence.lane === "auto_suggest" &&
        (!decisions[f.clauseId] || decisions[f.clauseId].action === "pending")
    ).length;
  }, [analysis, decisions]);

  const filteredFindings = useMemo(() => {
    if (!analysis) return [];
    const q = searchQuery.trim().toLowerCase();
    return analysis.findings.filter((f) => {
      if (activeFilter === "pending") {
        const isPending =
          f.confidence.lane !== "compliant" &&
          (!decisions[f.clauseId] || decisions[f.clauseId].action === "pending");
        if (!isPending) return false;
      } else if (activeFilter !== "all" && f.confidence.lane !== activeFilter) {
        return false;
      }

      if (!q) return true;
      const haystack = [
        f.clauseNumber,
        f.clauseTitle,
        f.issueHeadline,
        f.originalText,
        ...f.matchedRules.map((r) => `${r.id} ${r.title}`),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [analysis, activeFilter, searchQuery, decisions]);

  const activeRuleCount = playbook.filter((r) => r.enabled).length;

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        engine={engine}
        activeRuleCount={activeRuleCount}
        totalRuleCount={playbook.length}
        playbookDirty={playbookDirty}
        canExport={Boolean(analysis)}
        onOpenPlaybook={() => setPlaybookOpen(true)}
        onOpenExport={() => setExportOpen(true)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6 sm:px-6">
        {/* Compact hero guidance strip when idle */}
        {!analysis && !isAnalyzing && (
          <div className="grid gap-3 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-white to-sky-50/60 p-4 sm:grid-cols-3 sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-indigo-600 shadow-xs ring-1 ring-indigo-100">
                <GitBranch className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  5-Stage Multi-Agent Pipeline
                </h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                  Parser → Playbook Lookup Tool → Deterministic Validator → Surgical Redline Drafter → Confidence &amp; HITL Judge.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-amber-600 shadow-xs ring-1 ring-amber-100">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  Explicit Uncertainty &amp; Traps
                </h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                  Catches directional traps (PB-01 3-mo vendor cap), missing penalty language, aggressive late fees, and out-of-playbook clauses.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-600 shadow-xs ring-1 ring-emerald-100">
                <BookCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  Live Editable Playbook &amp; DOCX
                </h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                  Upload real `.docx` files, tweak rule thresholds live to test re-runs, and export tracked Redline Reports or Clean Drafts.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Input Section */}
        <InputPanel
          contractText={contractText}
          onChangeText={setContractText}
          onRunAnalysis={() => void runAnalysis()}
          isAnalyzing={isAnalyzing}
          hasResult={Boolean(analysis)}
          playbookDirty={playbookDirty}
          uploadedFilename={uploadedFilename}
          onSetUploadedFilename={setUploadedFilename}
          forceMode={forceMode}
          onChangeForceMode={setForceMode}
          llmAvailable={Boolean(engine?.llmEnabled)}
        />

        {/* Error Alert */}
        {analysisError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{analysisError}</span>
          </div>
        )}

        {/* Live SSE Multi-Agent Execution Trace */}
        <PipelineTrace events={traceEvents} isAnalyzing={isAnalyzing} />

        {/* Workbench Results */}
        {analysis && (
          <div className="space-y-4">
            {/* Active contract meta bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {analysis.metadata.title}
                </h2>
                <p className="text-xs text-slate-500">
                  {analysis.metadata.vendorName && `Vendor: ${analysis.metadata.vendorName} · `}
                  {analysis.metadata.customerName && `Customer: ${analysis.metadata.customerName} · `}
                  Avg. Confidence: {Math.round(analysis.summary.averageConfidence * 100)}%
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-600">
                <Cpu className="h-3 w-3" />
                {analysis.engine.provider.toUpperCase()} · {analysis.engine.model}
              </span>
            </div>

            <SummaryMetrics analysis={analysis} decisions={decisions} />

            <FilterToolbar
              activeFilter={activeFilter}
              onChangeFilter={setActiveFilter}
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              counts={filterCounts}
              pendingAutoCount={pendingAutoCount}
              onAcceptAllAuto={handleAcceptAllAuto}
            />

            {/* Clause Cards */}
            <div className="space-y-3">
              {filteredFindings.length > 0 ? (
                filteredFindings.map((finding) => (
                  <ClauseCard
                    key={finding.clauseId}
                    finding={finding}
                    decision={decisions[finding.clauseId]}
                    onChangeDecision={handleDecisionChange}
                    defaultExpanded={finding.confidence.lane !== "compliant"}
                  />
                ))
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
                  <p className="text-sm font-medium text-slate-600">
                    No clauses match the current filter or search query.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFilter("all");
                      setSearchQuery("");
                    }}
                    className="mt-2 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="mt-10 border-t border-slate-200/80 bg-white/70 py-4 text-center text-xs text-slate-500">
        Zycus ClauseGuard · Track B Redlining Agent Assignment · Simplified non-binding sample data (not legal advice)
      </footer>

      <PlaybookDrawer
        open={playbookOpen}
        onClose={() => setPlaybookOpen(false)}
        rules={playbook}
        onChangeRules={handlePlaybookChange}
        onResetDefaults={handleResetPlaybook}
        onApplyAndRerun={() => void runAnalysis()}
        canRerun={contractText.trim().length >= 20}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        analysis={analysis}
        decisions={decisions}
      />
    </div>
  );
}
