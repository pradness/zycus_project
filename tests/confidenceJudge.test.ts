import { describe, expect, it } from "vitest";
import { evaluateConfidenceAndLane } from "@/agents/confidenceJudge";
import type { DraftedClauseOutput } from "@/agents/redlineDrafter";
import type { ClauseMatch, DeterministicCheckResult } from "@/types/contract";

const baseDraft: DraftedClauseOutput = {
  clauseId: "clause-1",
  hasDeviation: true,
  llmHasDeviation: null,
  severity: "high",
  issueHeadline: "Termination notice too short",
  issueDetails: ["7 days < 30 days"],
  preferredText: "30 days' written notice.",
  rationale: "Need transition time.",
  businessRisk: "Continuity risk.",
  diffTokens: [],
  llmUsed: false,
};

const baseMatch: ClauseMatch = {
  clauseId: "clause-1",
  matchedRuleIds: ["PB-02"],
  matchRationale: "Matched PB-02",
  isBoilerplate: false,
  outOfPlaybook: false,
};

const cleanTriggeredCheck: DeterministicCheckResult = {
  ruleId: "PB-02",
  ruleTitle: "Termination Notice",
  checkType: "termination_notice",
  triggered: true,
  severity: "high",
  evidence: "7 days < 30 days",
  extractedValues: { noticeDays: 7, targetDays: 30 },
  ambiguityFlags: [],
  outOfPlaybookNotes: [],
  suggestedIssueSummary: "Notice too short",
};

describe("confidenceJudge", () => {
  it("routes unambiguous, high-confidence numeric deviations to auto_suggest", () => {
    const result = evaluateConfidenceAndLane(baseMatch, [cleanTriggeredCheck], baseDraft);
    expect(result.lane).toBe("auto_suggest");
    expect(result.overall).toBeGreaterThanOrEqual(0.8);
    expect(result.disagreementDetected).toBe(false);
  });

  it("forces escalate_human when LLM disagrees with Deterministic Validator", () => {
    const conflictingDraft: DraftedClauseOutput = {
      ...baseDraft,
      llmUsed: true,
      llmHasDeviation: false, // Conflict! Validator triggered=true
    };
    const result = evaluateConfidenceAndLane(baseMatch, [cleanTriggeredCheck], conflictingDraft);
    expect(result.disagreementDetected).toBe(true);
    expect(result.lane).toBe("escalate_human");
    expect(result.validatorAgreement).toBeLessThan(0.5);
  });

  it("escalates out-of-playbook substantive clauses rather than silently marking compliant", () => {
    const oopMatch: ClauseMatch = {
      clauseId: "clause-7",
      matchedRuleIds: [],
      matchRationale: "No rule",
      isBoilerplate: false,
      outOfPlaybook: true,
    };
    const oopDraft: DraftedClauseOutput = {
      ...baseDraft,
      hasDeviation: false,
      severity: "medium",
    };
    const result = evaluateConfidenceAndLane(oopMatch, [], oopDraft);
    expect(result.lane).toBe("escalate_human");
    expect(result.ruleCoverage).toBeLessThan(0.4);
  });

  it("routes ambiguous clauses (e.g. unnamed jurisdiction) to review_recommended", () => {
    const ambiguousCheck: DeterministicCheckResult = {
      ruleId: "PB-07",
      ruleTitle: "Governing Law",
      checkType: "governing_law",
      triggered: true,
      severity: "medium",
      evidence: "Unnamed vendor HQ",
      extractedValues: { unnamedVendorHq: true, neutralOrZycus: false },
      ambiguityFlags: ["Jurisdiction is unnamed."],
      outOfPlaybookNotes: [],
      suggestedIssueSummary: "Unnamed vendor HQ",
    };
    const result = evaluateConfidenceAndLane(
      { ...baseMatch, matchedRuleIds: ["PB-07"] },
      [ambiguousCheck],
      { ...baseDraft, severity: "medium" }
    );
    expect(result.lane).toBe("review_recommended");
  });
});
