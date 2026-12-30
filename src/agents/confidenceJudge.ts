import type {
  ClauseMatch,
  ConfidenceBreakdown,
  DeterministicCheckResult,
  ReviewLane,
} from "@/types/contract";
import type { DraftedClauseOutput } from "@/agents/redlineDrafter";

function clamp01(value: number): number {
  return Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
}

/**
 * Stage 5 Agent — Explicit Uncertainty & HITL Gate.
 * Combines 4 transparent, weighted signals:
 *   - 30% Rule Coverage
 *   - 25% Extraction Certainty
 *   - 25% Validator ↔ LLM Agreement
 *   - 20% Legal / Directional Clarity
 */
export function evaluateConfidenceAndLane(
  match: ClauseMatch,
  checks: DeterministicCheckResult[],
  draft: DraftedClauseOutput
): ConfidenceBreakdown {
  const ambiguityFlags = checks.flatMap((c) => c.ambiguityFlags);
  const outOfPlaybookNotes = checks.flatMap((c) => c.outOfPlaybookNotes);
  const reasons: string[] = [];

  // 1. Rule Coverage (30%)
  let ruleCoverage = 0.96;
  if (match.outOfPlaybook) {
    ruleCoverage = 0.3;
    reasons.push("No active playbook rule covers this substantive clause (Out-of-Playbook).");
  } else if (match.isBoilerplate) {
    ruleCoverage = 0.88;
    reasons.push("Standard boilerplate clause; minimal playbook exposure.");
  } else if (checks.some((c) => c.checkType === "custom")) {
    ruleCoverage = 0.55;
    reasons.push("Matched a custom user-defined rule without a specialized numeric validator.");
  } else if (outOfPlaybookNotes.length > 0) {
    ruleCoverage = 0.72;
    reasons.push("Primary rule matched, but clause contains additional out-of-playbook terms.");
  }

  // 2. Extraction Certainty (25%)
  let extractionCertainty = 0.94;
  const hasNullExtract = checks.some((c) =>
    Object.values(c.extractedValues).some((v) => v === null)
  );
  if (match.outOfPlaybook) {
    extractionCertainty = 0.65;
  } else if (hasNullExtract) {
    extractionCertainty = 0.55;
    reasons.push("One or more expected numeric/structural parameters could not be extracted cleanly.");
  } else if (ambiguityFlags.length > 0) {
    extractionCertainty = Math.max(0.58, 0.88 - ambiguityFlags.length * 0.14);
  }

  // 3. Validator ↔ LLM Agreement (25%)
  const detHasDeviation = checks.some((c) => c.triggered);
  let disagreementDetected = false;
  let validatorAgreement = 0.95;

  if (draft.llmHasDeviation !== null && draft.llmHasDeviation !== detHasDeviation) {
    disagreementDetected = true;
    validatorAgreement = 0.25;
    reasons.push(
      `Conflict detected: Deterministic validator reported deviation=${detHasDeviation}, while LLM reported deviation=${draft.llmHasDeviation}. Forced to human escalation.`
    );
  } else if (draft.llmUsed && draft.llmHasDeviation === detHasDeviation) {
    validatorAgreement = 0.98;
    reasons.push("Deterministic validator and live LLM independently agreed on compliance status.");
  } else {
    validatorAgreement = match.outOfPlaybook ? 0.55 : 0.9;
  }

  // 4. Legal / Directional Clarity (20%)
  let legalClarity = 0.94;
  const directionalTrap = checks.some((c) => c.extractedValues.directionalTrap === true);
  const unnamedJurisdiction = checks.some((c) => c.extractedValues.unnamedVendorHq === true);
  const hasMissingPenaltySilence = ambiguityFlags.some((f) =>
    f.toLowerCase().includes("silent on penalty-free")
  );

  if (directionalTrap) {
    legalClarity = 0.42;
    reasons.push(
      "Directional ambiguity on liability cap wording: literal '≤ 12 months' reading conflicts with commercial protection of Zycus."
    );
  } else if (unnamedJurisdiction) {
    legalClarity = 0.5;
    reasons.push("Unnamed Vendor HQ jurisdiction depends on entity domicile & deal context.");
  } else if (match.outOfPlaybook) {
    legalClarity = 0.45;
  } else if (hasMissingPenaltySilence) {
    legalClarity = 0.68;
    reasons.push("Silence on cancellation penalties requires confirmation rather than assuming penalty-free.");
  } else if (ambiguityFlags.length > 0) {
    legalClarity = Math.max(0.55, 0.85 - ambiguityFlags.length * 0.12);
  }

  const overall = clamp01(
    0.3 * ruleCoverage +
      0.25 * extractionCertainty +
      0.25 * validatorAgreement +
      0.2 * legalClarity
  );

  // Explicit HITL Routing Gate
  let lane: ReviewLane;

  if (!draft.hasDeviation && !match.outOfPlaybook && !disagreementDetected && ambiguityFlags.length === 0) {
    lane = "compliant";
    if (reasons.length === 0) {
      reasons.push("Verified compliant with no ambiguity flags.");
    }
  } else if (
    disagreementDetected ||
    match.outOfPlaybook ||
    draft.severity === "critical" ||
    directionalTrap ||
    overall < 0.55
  ) {
    lane = "escalate_human";
    if (draft.severity === "critical" && !reasons.some((r) => r.includes("Critical"))) {
      reasons.unshift("Critical legal/IP/financial exposure requires mandatory human approval before acceptance.");
    }
  } else if (
    overall < 0.8 ||
    ambiguityFlags.length > 0 ||
    outOfPlaybookNotes.length > 0 ||
    unnamedJurisdiction
  ) {
    lane = "review_recommended";
    if (!reasons.some((r) => r.includes("recommended") || r.includes("confirm") || r.includes("context"))) {
      reasons.push("Human verification recommended due to commercial nuance or incomplete playbook coverage.");
    }
  } else {
    lane = "auto_suggest";
    reasons.push("High confidence, unambiguous numeric deviation with clear playbook-backed redline.");
  }

  return {
    ruleCoverage: clamp01(ruleCoverage),
    extractionCertainty: clamp01(extractionCertainty),
    validatorAgreement: clamp01(validatorAgreement),
    legalClarity: clamp01(legalClarity),
    overall,
    lane,
    reasons,
    disagreementDetected,
  };
}
