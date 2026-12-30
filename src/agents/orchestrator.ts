import { runClauseParserAgent } from "@/agents/clauseParser";
import { evaluateConfidenceAndLane } from "@/agents/confidenceJudge";
import { runPlaybookMatcherAgent } from "@/agents/playbookMatcher";
import { runRedlineDrafterAgent } from "@/agents/redlineDrafter";
import { runDeterministicChecks } from "@/tools/deterministicChecks";
import { detectEngineInfo } from "@/tools/llmClient";
import type {
  AnalysisResult,
  AnalysisSummary,
  ClauseFinding,
  PipelineTraceEvent,
  PlaybookRule,
} from "@/types/contract";

export interface OrchestratorOptions {
  contractText: string;
  playbook: PlaybookRule[];
  forceMode?: "auto" | "deterministic";
  onTrace?: (event: PipelineTraceEvent) => void;
}

function makeEvent(
  partial: Omit<PipelineTraceEvent, "timestamp">
): PipelineTraceEvent {
  return {
    ...partial,
    timestamp: new Date().toISOString(),
  };
}

function computeSummary(findings: ClauseFinding[]): AnalysisSummary {
  const totalClauses = findings.length;
  const clausesWithDeviations = findings.filter((f) => f.hasDeviation).length;
  const autoSuggestCount = findings.filter((f) => f.confidence.lane === "auto_suggest").length;
  const reviewRecommendedCount = findings.filter(
    (f) => f.confidence.lane === "review_recommended"
  ).length;
  const escalateHumanCount = findings.filter((f) => f.confidence.lane === "escalate_human").length;
  const compliantCount = findings.filter((f) => f.confidence.lane === "compliant").length;
  const criticalCount = findings.filter((f) => f.hasDeviation && f.severity === "critical").length;
  const highCount = findings.filter((f) => f.hasDeviation && f.severity === "high").length;
  const mediumCount = findings.filter(
    (f) => (f.hasDeviation || f.outOfPlaybook) && f.severity === "medium"
  ).length;
  const lowCount = findings.filter((f) => f.severity === "low").length;
  const outOfPlaybookCount = findings.filter((f) => f.outOfPlaybook).length;

  const averageConfidence =
    totalClauses > 0
      ? Math.round(
          (findings.reduce((sum, f) => sum + f.confidence.overall, 0) / totalClauses) * 100
        ) / 100
      : 0;

  // Weighted risk score capped at 100
  const rawRisk =
    criticalCount * 22 + highCount * 12 + mediumCount * 6 + outOfPlaybookCount * 5;
  const overallRiskScore = Math.min(100, rawRisk);

  return {
    totalClauses,
    clausesWithDeviations,
    autoSuggestCount,
    reviewRecommendedCount,
    escalateHumanCount,
    compliantCount,
    criticalCount,
    highCount,
    mediumCount,
    lowCount,
    outOfPlaybookCount,
    averageConfidence,
    overallRiskScore,
  };
}

/**
 * Runs the complete 5-stage multi-agent contract redlining pipeline and emits
 * structured `PipelineTraceEvent` updates for real-time streaming to the UI.
 */
export async function runRedliningPipeline(
  options: OrchestratorOptions
): Promise<AnalysisResult> {
  const { contractText, playbook, forceMode, onTrace } = options;
  const engine = detectEngineInfo(forceMode);
  const trace: PipelineTraceEvent[] = [];

  const emit = (event: PipelineTraceEvent) => {
    trace.push(event);
    onTrace?.(event);
  };

  // Stage 1: Clause Parser Agent
  const s1Start = Date.now();
  emit(
    makeEvent({
      stage: "clause_parser",
      stepNumber: 1,
      label: "Clause Parser Agent",
      agentType: "agent",
      status: "running",
      durationMs: 0,
      summary: "Segmenting contract into numbered clauses and extracting parties/metadata...",
      toolCalls: ["segmentClauses", "extractMetadata"],
    })
  );
  const parsed = await runClauseParserAgent(contractText, engine);
  emit(
    makeEvent({
      stage: "clause_parser",
      stepNumber: 1,
      label: "Clause Parser Agent",
      agentType: "agent",
      status: "completed",
      durationMs: Date.now() - s1Start,
      summary: `Parsed ${parsed.clauses.length} clauses (${parsed.metadata.wordCount} words)${
        parsed.metadata.vendorName ? ` · Vendor: ${parsed.metadata.vendorName}` : ""
      }`,
      toolCalls: parsed.llmUsed
        ? ["segmentClauses", "extractMetadata", `${engine.provider}.extract`]
        : ["segmentClauses", "extractMetadata"],
      payload: {
        metadata: parsed.metadata,
        clauses: parsed.clauses.map((c) => ({ id: c.id, number: c.number, title: c.title, chars: c.charCount })),
      },
    })
  );

  // Stage 2: Playbook Matcher Agent
  const s2Start = Date.now();
  emit(
    makeEvent({
      stage: "playbook_matcher",
      stepNumber: 2,
      label: "Playbook Matcher Agent",
      agentType: "agent",
      status: "running",
      durationMs: 0,
      summary: "Querying active playbook rules and mapping each clause (including multi-rule & 0-rule clauses)...",
      toolCalls: ["playbookStore.lookupEnabledRules"],
    })
  );
  const matched = await runPlaybookMatcherAgent(parsed.clauses, playbook, engine);
  const outOfPlaybookCount = matched.matches.filter((m) => m.outOfPlaybook).length;
  const multiRuleCount = matched.matches.filter((m) => m.matchedRuleIds.length > 1).length;
  emit(
    makeEvent({
      stage: "playbook_matcher",
      stepNumber: 2,
      label: "Playbook Matcher Agent",
      agentType: "agent",
      status: outOfPlaybookCount > 0 ? "warning" : "completed",
      durationMs: Date.now() - s2Start,
      summary: `Matched against ${matched.enabledRules.length} active rule(s): ${multiRuleCount} multi-rule clause(s), ${outOfPlaybookCount} out-of-playbook clause(s).`,
      toolCalls: matched.llmUsed
        ? ["playbookStore.lookupEnabledRules", `${engine.provider}.mapRules`]
        : ["playbookStore.lookupEnabledRules", "keywordRuleMatcher"],
      payload: matched.matches.map((m) => ({
        clauseId: m.clauseId,
        rules: m.matchedRuleIds,
        outOfPlaybook: m.outOfPlaybook,
        isBoilerplate: m.isBoilerplate,
      })),
    })
  );

  // Stage 3: Deterministic Policy Validator Tool
  const s3Start = Date.now();
  emit(
    makeEvent({
      stage: "deterministic_validator",
      stepNumber: 3,
      label: "Deterministic Policy Validator",
      agentType: "tool",
      status: "running",
      durationMs: 0,
      summary: "Running auditable numeric, directional, and symmetry checks across matched clauses...",
      toolCalls: ["deterministicChecks.run"],
    })
  );
  const ruleMap = new Map(matched.enabledRules.map((r) => [r.id, r]));
  const checksByClause = new Map<string, ReturnType<typeof runDeterministicChecks>>();
  let totalTriggered = 0;
  let totalAmbiguities = 0;

  for (const clause of parsed.clauses) {
    const match = matched.matches.find((m) => m.clauseId === clause.id)!;
    const rulesForClause = match.matchedRuleIds
      .map((id) => ruleMap.get(id))
      .filter((r): r is PlaybookRule => Boolean(r));
    const checks = runDeterministicChecks(clause, rulesForClause);
    checksByClause.set(clause.id, checks);
    totalTriggered += checks.filter((c) => c.triggered).length;
    totalAmbiguities += checks.reduce((sum, c) => sum + c.ambiguityFlags.length, 0);
  }

  emit(
    makeEvent({
      stage: "deterministic_validator",
      stepNumber: 3,
      label: "Deterministic Policy Validator",
      agentType: "tool",
      status: totalAmbiguities > 0 ? "warning" : "completed",
      durationMs: Date.now() - s3Start,
      summary: `Executed policy checks: ${totalTriggered} rule violation(s) triggered, ${totalAmbiguities} ambiguity flag(s) raised.`,
      toolCalls: [
        "checkLiabilityCap",
        "checkTerminationNotice",
        "checkAutoRenewal",
        "checkDataOwnership",
        "checkIndemnification",
        "checkPaymentTerms",
        "checkGoverningLaw",
      ],
      payload: parsed.clauses.map((c) => ({
        clauseId: c.id,
        checks: (checksByClause.get(c.id) ?? []).map((chk) => ({
          ruleId: chk.ruleId,
          triggered: chk.triggered,
          evidence: chk.evidence,
          ambiguityCount: chk.ambiguityFlags.length,
        })),
      })),
    })
  );

  // Stage 4: Redline Drafter Agent
  const s4Start = Date.now();
  emit(
    makeEvent({
      stage: "redline_drafter",
      stepNumber: 4,
      label: "Redline Drafter Agent",
      agentType: "agent",
      status: "running",
      durationMs: 0,
      summary: "Drafting preferred & fallback replacement language and computing word-level diffs...",
      toolCalls: ["draftRedlines", "diffEngine.computeWordDiff"],
    })
  );

  const draftedList = await Promise.all(
    parsed.clauses.map(async (clause) => {
      const match = matched.matches.find((m) => m.clauseId === clause.id)!;
      const rulesForClause = match.matchedRuleIds
        .map((id) => ruleMap.get(id))
        .filter((r): r is PlaybookRule => Boolean(r));
      const checks = checksByClause.get(clause.id) ?? [];
      return await runRedlineDrafterAgent(clause, match, rulesForClause, checks, engine);
    })
  );
  const draftedCount = draftedList.filter((d) => d.hasDeviation).length;
  const anyDraftLlm = draftedList.some((d) => d.llmUsed);

  emit(
    makeEvent({
      stage: "redline_drafter",
      stepNumber: 4,
      label: "Redline Drafter Agent",
      agentType: "agent",
      status: "completed",
      durationMs: Date.now() - s4Start,
      summary: `Generated surgical redline language & word diffs for ${draftedCount} deviating clause(s)${
        anyDraftLlm ? ` via ${engine.provider}` : " (deterministic surgical templates)"
      }.`,
      toolCalls: anyDraftLlm
        ? [`${engine.provider}.draftRedline`, "diffEngine.computeWordDiff"]
        : ["templateRedliner", "diffEngine.computeWordDiff"],
      payload: draftedList.map((d) => ({
        clauseId: d.clauseId,
        hasDeviation: d.hasDeviation,
        severity: d.severity,
        diffTokenCount: d.diffTokens.length,
        llmUsed: d.llmUsed,
      })),
    })
  );

  // Stage 5: Confidence & Uncertainty Judge (HITL Gate)
  const s5Start = Date.now();
  emit(
    makeEvent({
      stage: "confidence_judge",
      stepNumber: 5,
      label: "Confidence & HITL Judge",
      agentType: "agent",
      status: "running",
      durationMs: 0,
      summary: "Scoring 4-factor confidence and routing clauses to Auto-Suggest vs. Human Review vs. Escalate...",
      toolCalls: ["confidenceJudge.evaluate"],
    })
  );

  const findings: ClauseFinding[] = parsed.clauses.map((clause) => {
    const match = matched.matches.find((m) => m.clauseId === clause.id)!;
    const checks = checksByClause.get(clause.id) ?? [];
    const draft = draftedList.find((d) => d.clauseId === clause.id)!;
    const confidence = evaluateConfidenceAndLane(match, checks, draft);

    const matchedRuleSummaries = match.matchedRuleIds
      .map((id) => ruleMap.get(id))
      .filter((r): r is PlaybookRule => Boolean(r))
      .map((r) => ({ id: r.id, title: r.title, category: r.category }));

    return {
      clauseId: clause.id,
      clauseNumber: clause.number,
      clauseTitle: clause.title,
      originalText: clause.text,
      matchedRules: matchedRuleSummaries,
      isBoilerplate: match.isBoilerplate,
      outOfPlaybook: match.outOfPlaybook,
      hasDeviation: draft.hasDeviation,
      severity: draft.severity,
      issueHeadline: draft.issueHeadline,
      issueDetails: draft.issueDetails,
      deterministicChecks: checks,
      ambiguityFlags: Array.from(new Set(checks.flatMap((c) => c.ambiguityFlags))),
      outOfPlaybookNotes: Array.from(new Set(checks.flatMap((c) => c.outOfPlaybookNotes))),
      preferredText: draft.preferredText,
      fallbackText: draft.fallbackText,
      rationale: draft.rationale,
      businessRisk: draft.businessRisk,
      diffTokens: draft.diffTokens,
      confidence,
      llmUsed: draft.llmUsed || matched.llmUsed || parsed.llmUsed,
    };
  });

  const summary = computeSummary(findings);
  emit(
    makeEvent({
      stage: "confidence_judge",
      stepNumber: 5,
      label: "Confidence & HITL Judge",
      agentType: "agent",
      status: summary.escalateHumanCount > 0 ? "warning" : "completed",
      durationMs: Date.now() - s5Start,
      summary: `Routed: ${summary.escalateHumanCount} Escalate, ${summary.reviewRecommendedCount} Review Recommended, ${summary.autoSuggestCount} Auto-Suggest Ready, ${summary.compliantCount} Compliant.`,
      toolCalls: ["confidenceJudge.score4Factors", "hitlRouter.assignLane"],
      payload: findings.map((f) => ({
        clause: `${f.clauseNumber}. ${f.clauseTitle}`,
        lane: f.confidence.lane,
        score: f.confidence.overall,
        disagreement: f.confidence.disagreementDetected,
      })),
    })
  );

  return {
    id: `analysis-${Date.now()}`,
    analyzedAt: new Date().toISOString(),
    engine,
    metadata: parsed.metadata,
    playbookSnapshot: playbook,
    findings,
    summary,
    trace,
  };
}
