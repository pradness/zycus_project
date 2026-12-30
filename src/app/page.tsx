"use client";

import { useEffect, useRef, useState } from "react";
import { ExportView } from "@/components/ExportView";
import { Header, type AppTab } from "@/components/Header";
import { LandingView } from "@/components/LandingView";
import { PlaybookDrawer } from "@/components/PlaybookDrawer";
import { ReviewDeck } from "@/components/ReviewDeck";
import { TraceView } from "@/components/TraceView";
import { UploadView } from "@/components/UploadView";
import { DEFAULT_PLAYBOOK } from "@/data/defaultPlaybook";
import { NORTHWIND_SAMPLE_CONTRACT } from "@/data/sampleContract";
import type {
  AnalysisResult,
  EngineInfo,
  PipelineTraceEvent,
  PlaybookRule,
  ReviewerDecision,
} from "@/types/contract";

function toShortTabTitle(title?: string): string {
  if (!title) return "Review";
  return title
    .split(" ")
    .map((w) => (w.length > 2 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()))
    .join(" ")
    .replace(/Agreement$/i, "Review")
    .trim();
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<AppTab>("landing");
  const [engine, setEngine] = useState<EngineInfo | null>(null);
  const [contractText, setContractText] = useState<string>(NORTHWIND_SAMPLE_CONTRACT);
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(
    "Northwind Vendor Agreement"
  );
  const [playbook, setPlaybook] = useState<PlaybookRule[]>(DEFAULT_PLAYBOOK);
  const [playbookDirty, setPlaybookDirty] = useState(false);
  const [playbookOpen, setPlaybookOpen] = useState(false);
  const [forceMode, setForceMode] = useState<"auto" | "deterministic">("auto");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [autoAdvancing, setAutoAdvancing] = useState(false);
  const [traceEvents, setTraceEvents] = useState<PipelineTraceEvent[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Record<string, ReviewerDecision>>({});

  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
  }, []);

  async function runAnalysis() {
    if (contractText.trim().length < 20) return;

    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);

    setActiveTab("trace");
    setIsAnalyzing(true);
    setAutoAdvancing(false);
    setAnalysisError(null);
    setTraceEvents([]);
    setAnalysis(null);
    setDecisions({});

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
            setAutoAdvancing(true);

            advanceTimerRef.current = setTimeout(() => {
              setAutoAdvancing(false);
              setActiveTab("review");
            }, 950);
          } else if (eventType === "error") {
            const errObj = payload as { error?: string };
            throw new Error(errObj.error || "Pipeline error.");
          }
        }
      }
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : "Failed to run analysis.");
      setActiveTab("upload");
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleSelectTab(tab: AppTab) {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      setAutoAdvancing(false);
    }
    setActiveTab(tab);
  }

  function handleRestart() {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    setTraceEvents([]);
    setAnalysis(null);
    setAnalysisError(null);
    setDecisions({});
    setPlaybookDirty(false);
    setAutoAdvancing(false);
    setActiveTab("upload");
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
            note: "Bulk-accepted (high-confidence, unambiguous deviation).",
            decidedAt: now,
          };
        }
      }
      return next;
    });
  }

  const activeRuleCount = playbook.filter((r) => r.enabled).length;
  const reviewTabTitle = toShortTabTitle(analysis?.metadata.title);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#F5F5F3]">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        hasTrace={traceEvents.length > 0}
        hasAnalysis={Boolean(analysis)}
        isAnalyzing={isAnalyzing}
        reviewTabTitle={reviewTabTitle}
        engine={engine}
        activeRuleCount={activeRuleCount}
        totalRuleCount={playbook.length}
        playbookDirty={playbookDirty}
        onOpenPlaybook={() => setPlaybookOpen(true)}
      />

      <main className="min-h-0 flex-1 overflow-hidden">
        {activeTab === "landing" && (
          <LandingView
            onStart={() => handleSelectTab("upload")}
            onOpenPlaybook={() => setPlaybookOpen(true)}
            activeRuleCount={activeRuleCount}
          />
        )}

        {activeTab === "upload" && (
          <UploadView
            contractText={contractText}
            onChangeText={setContractText}
            uploadedFilename={uploadedFilename}
            onSetUploadedFilename={setUploadedFilename}
            onRunAnalysis={() => void runAnalysis()}
            isAnalyzing={isAnalyzing}
            onOpenPlaybook={() => setPlaybookOpen(true)}
            activeRuleCount={activeRuleCount}
            totalRuleCount={playbook.length}
            forceMode={forceMode}
            onChangeForceMode={setForceMode}
            llmAvailable={Boolean(engine?.llmEnabled)}
            analysisError={analysisError}
          />
        )}

        {activeTab === "trace" && (
          <TraceView
            events={traceEvents}
            isAnalyzing={isAnalyzing}
            hasAnalysis={Boolean(analysis)}
            autoAdvancing={autoAdvancing}
            engine={engine}
            onGoToReview={() => handleSelectTab("review")}
          />
        )}

        {activeTab === "review" && analysis && (
          <ReviewDeck
            analysis={analysis}
            decisions={decisions}
            onChangeDecision={handleDecisionChange}
            onAcceptAllAuto={handleAcceptAllAuto}
            onOpenPlaybook={() => setPlaybookOpen(true)}
            onCompleteToExport={() => handleSelectTab("export")}
            playbookDirty={playbookDirty}
          />
        )}

        {activeTab === "export" && analysis && (
          <ExportView
            analysis={analysis}
            decisions={decisions}
            onBackToReview={() => handleSelectTab("review")}
            onRestart={handleRestart}
          />
        )}
      </main>

      <PlaybookDrawer
        open={playbookOpen}
        onClose={() => setPlaybookOpen(false)}
        rules={playbook}
        onChangeRules={handlePlaybookChange}
        onResetDefaults={handleResetPlaybook}
        onApplyAndRerun={() => void runAnalysis()}
        canRerun={contractText.trim().length >= 20}
      />
    </div>
  );
}
