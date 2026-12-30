import { z } from "zod";
import { computeWordDiff } from "@/tools/diffEngine";
import { resolveRuleThreshold } from "@/tools/deterministicChecks";
import { callLlmJson } from "@/tools/llmClient";
import type {
  ClauseMatch,
  DeterministicCheckResult,
  DiffToken,
  EngineInfo,
  ParsedClause,
  PlaybookRule,
  Severity,
} from "@/types/contract";

const SEVERITY_RANK: Record<Severity, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export interface DraftedClauseOutput {
  clauseId: string;
  hasDeviation: boolean;
  llmHasDeviation: boolean | null;
  severity: Severity;
  issueHeadline: string;
  issueDetails: string[];
  preferredText: string;
  fallbackText?: string;
  rationale: string;
  businessRisk: string;
  diffTokens: DiffToken[];
  llmUsed: boolean;
}

const LlmRedlineSchema = z.object({
  hasDeviation: z.boolean(),
  severity: z.enum(["critical", "high", "medium", "low"]),
  issueHeadline: z.string(),
  issueDetails: z.array(z.string()),
  preferredText: z.string(),
  fallbackText: z.string().optional(),
  rationale: z.string(),
  businessRisk: z.string(),
});

function maxSeverity(checks: DeterministicCheckResult[]): Severity {
  let max: Severity = "low";
  for (const c of checks) {
    if (c.triggered && SEVERITY_RANK[c.severity] > SEVERITY_RANK[max]) {
      max = c.severity;
    }
  }
  return max;
}

function buildDeterministicRedline(
  clause: ParsedClause,
  match: ClauseMatch,
  matchedRules: PlaybookRule[],
  checks: DeterministicCheckResult[]
): DraftedClauseOutput {
  const triggeredChecks = checks.filter((c) => c.triggered);
  const hasDeviation = triggeredChecks.length > 0;

  // Out-of-playbook substantive clause (e.g., Clause 7 Confidentiality)
  if (match.outOfPlaybook) {
    const isConfidentiality = /confidential/i.test(`${clause.title} ${clause.text}`);
    const suggestedAddition = isConfidentiality
      ? `${clause.text.trim()} Confidentiality obligations shall survive termination or expiration of this Agreement for a period of three (3) years (and indefinitely with respect to trade secrets). Standard exclusions apply for information that is publicly available, independently developed, or rightfully received from a third party. Upon termination, the receiving party shall promptly return or certify destruction of Confidential Information.`
      : clause.text;

    return {
      clauseId: clause.id,
      hasDeviation: false,
      llmHasDeviation: null,
      severity: "medium",
      issueHeadline: isConfidentiality
        ? "Out-of-Playbook Clause — Minimal Confidentiality Protection"
        : "Out-of-Playbook Clause — Human Legal Review Required",
      issueDetails: isConfidentiality
        ? [
            "No active playbook rule covers Confidentiality obligations.",
            "Current language omits survival period, standard exclusions, compelled disclosure notice, and return/destruction obligations.",
            "Agent intentionally declined to mark this clause 'Compliant' without human sign-off.",
          ]
        : [
            `No active playbook rule explicitly governs "${clause.title}".`,
            "Substantive provisions outside playbook coverage are routed to human review rather than silently approved.",
          ],
      preferredText: suggestedAddition,
      fallbackText: clause.text,
      rationale: isConfidentiality
        ? "Because the playbook does not specify a Confidentiality standard, the agent flags this gap instead of silently passing a one-sentence clause."
        : "Human review ensures non-standard risk outside automated playbook coverage is assessed.",
      businessRisk: isConfidentiality
        ? "Weak confidentiality wording creates ambiguity around post-termination protection of sensitive procurement pricing and vendor data."
        : "Potential unmodeled legal or commercial risk outside the current playbook.",
      diffTokens: computeWordDiff(clause.text, suggestedAddition),
      llmUsed: false,
    };
  }

  // Standard compliant or boilerplate clause
  if (!hasDeviation) {
    const boilerplateNote = match.isBoilerplate
      ? "Standard Entire Agreement boilerplate. Low risk; optional counsel check for severability, assignment, and force majeure completeness."
      : "Clause satisfies all matched playbook rules with no detected deviations.";

    return {
      clauseId: clause.id,
      hasDeviation: false,
      llmHasDeviation: null,
      severity: "low",
      issueHeadline: match.isBoilerplate
        ? "Standard Boilerplate — No Playbook Conflict"
        : "Compliant with Active Playbook Rules",
      issueDetails: checks.map((c) => c.suggestedIssueSummary),
      preferredText: clause.text,
      rationale: boilerplateNote,
      businessRisk: "Minimal direct commercial or legal risk based on active playbook.",
      diffTokens: computeWordDiff(clause.text, clause.text),
      llmUsed: false,
    };
  }

  // Targeted, surgical clause-preserving redlines based on triggered rule types
  let preferredText = clause.text;
  let fallbackText: string | undefined;
  const rationales: string[] = [];
  const risks: string[] = [];

  const checkByType = new Map(checks.map((c) => [c.checkType, c]));
  const ruleByType = new Map(matchedRules.map((r) => [r.checkType, r]));

  // Handle Clause 1 style multi-rule (Auto-Renewal + Termination Notice)
  const autoRenewalCheck = checkByType.get("auto_renewal");
  const termCheck = checkByType.get("termination_notice");

  if (autoRenewalCheck?.triggered) {
    const rule = ruleByType.get("auto_renewal")!;
    const targetDays = resolveRuleThreshold(rule, 30, "days");
    preferredText = preferredText.replace(
      /(written notice of non-renewal at least\s+)\d+(\s*days?)/i,
      `$1${targetDays}$2`
    );
    if (!/without penalty|no penalty|penalty[- ]free/i.test(preferredText)) {
      const renewalInsert = ` Any non-renewal or cancellation shall be effective without penalty or early termination fee.`;
      if (/then-current term\./i.test(preferredText)) {
        preferredText = preferredText.replace(/then-current term\./i, `then-current term.${renewalInsert}`);
      } else {
        preferredText = `${preferredText.trim()}${renewalInsert}`;
      }
    }
    rationales.push(rule.whyItMatters);
    risks.push(`Short renewal notice window and missing penalty-free language can lock Zycus into an unwanted 12-month renewal.`);
  }

  if (termCheck?.triggered) {
    const rule = ruleByType.get("termination_notice")!;
    const targetDays = resolveRuleThreshold(rule, 30, "days");
    preferredText = preferredText.replace(
      /(terminate for convenience upon\s+)\d+(\s*days?(?:['’])?\s*written notice)/i,
      `$1${targetDays}$2`
    );
    if (!/pro-rata refund/i.test(preferredText)) {
      preferredText = preferredText.replace(
        /written notice\.?$/i,
        `written notice, with a pro-rata refund of any prepaid, unearned fees.`
      );
    }
    rationales.push(rule.whyItMatters);
    risks.push(`Short convenience termination notice jeopardizes continuity of procurement workflows.`);
  }

  if (autoRenewalCheck?.triggered || termCheck?.triggered) {
    const targetTerm = ruleByType.get("termination_notice")
      ? resolveRuleThreshold(ruleByType.get("termination_notice")!, 30, "days")
      : 30;
    const targetRenew = ruleByType.get("auto_renewal")
      ? resolveRuleThreshold(ruleByType.get("auto_renewal")!, 30, "days")
      : 30;
    fallbackText = clause.text
      .replace(/(written notice of non-renewal at least\s+)\d+(\s*days?)/i, `$1${targetRenew}$2`)
      .replace(
        /(Either party may terminate for convenience upon\s+)\d+(\s*days?(?:['’])?\s*written notice)/i,
        `Customer may terminate for convenience upon ${targetTerm} days' written notice (and Vendor upon 60 days' written notice)`
      );
    if (!/without penalty/i.test(fallbackText)) {
      fallbackText = `${fallbackText.trim()} Any non-renewal shall be without penalty.`;
    }
  }

  // Handle PB-06 Payment Terms
  const paymentCheck = checkByType.get("payment_terms");
  if (paymentCheck?.triggered) {
    const rule = ruleByType.get("payment_terms")!;
    const targetDays = resolveRuleThreshold(rule, 30, "days");
    preferredText = preferredText
      .replace(/pay all invoiced amounts/i, "pay all undisputed invoiced amounts")
      .replace(/\bwithin\s+\d+\s*days?\s+of receipt\b/i, `within ${targetDays} days of receipt (Net ${targetDays})`)
      .replace(/\bnet\s*\d+\b/i, `Net ${targetDays}`)
      .replace(
        /Late payments shall accrue interest at\s+\d+(?:\.\d+)?%\s*per\s*month\.?/i,
        "Undisputed overdue amounts shall accrue interest at the lesser of 1.0% per month or the maximum rate permitted by law, following 15 days' written notice of delinquency."
      );
    fallbackText = `Customer shall pay all undisputed invoiced amounts within ${targetDays} days of receipt of a valid invoice. Good-faith disputed amounts shall not accrue late fees while under resolution.`;
    rationales.push(rule.whyItMatters);
    risks.push(
      "Accelerating AP payment cycles below Net 30 strains working capital, and 2%/month (~24% APR) late fees lack playbook approval."
    );
  }

  // Handle PB-01 Liability Cap
  const liabilityCheck = checkByType.get("liability_cap");
  if (liabilityCheck?.triggered) {
    const rule = ruleByType.get("liability_cap")!;
    const targetMonths = resolveRuleThreshold(rule, 12, "months");
    preferredText = `EXCEPT FOR EXCLUDED CLAIMS (INDEMNIFICATION OBLIGATIONS, IP INFRINGEMENT, BREACH OF CONFIDENTIALITY, DATA PROTECTION VIOLATIONS, GROSS NEGLIGENCE, OR WILLFUL MISCONDUCT), EACH PARTY'S TOTAL AGGREGATE LIABILITY UNDER THIS AGREEMENT, WHETHER IN CONTRACT, TORT, OR OTHERWISE, SHALL NOT EXCEED THE FEES PAID OR PAYABLE BY CUSTOMER IN THE TWELVE (${targetMonths}) MONTHS PRECEDING THE CLAIM. IN NO EVENT SHALL EITHER PARTY BE LIABLE FOR ANY INDIRECT, INCIDENTAL, OR CONSEQUENTIAL DAMAGES, EXCEPT FOR EXCLUDED CLAIMS.`;
    fallbackText = `EACH PARTY'S TOTAL AGGREGATE LIABILITY UNDER THIS AGREEMENT SHALL NOT EXCEED THE FEES PAID OR PAYABLE IN THE TWELVE (${targetMonths}) MONTHS PRECEDING THE CLAIM, WITH A 2X SUPER-CAP FOR DATA SECURITY AND CONFIDENTIALITY BREACHES. NEITHER PARTY SHALL BE LIABLE FOR INDIRECT OR CONSEQUENTIAL DAMAGES.`;
    rationales.push(rule.whyItMatters);
    risks.push(
      "Severe asymmetric liability exposure: Vendor caps itself at 3 months of fees and waives consequential damages unilaterally, leaving Zycus bearing disproportionate loss."
    );
  }

  // Handle PB-05 Indemnification
  const indemnityCheck = checkByType.get("indemnification");
  if (indemnityCheck?.triggered) {
    const rule = ruleByType.get("indemnification")!;
    preferredText = `Each party ("Indemnifying Party") shall indemnify, defend, and hold harmless the other party from and against third-party claims, damages, liabilities, and reasonable expenses arising out of the Indemnifying Party's breach of applicable law, gross negligence, or willful misconduct. In addition, Vendor shall indemnify, defend, and hold harmless Customer from and against any third-party claim alleging that the services infringe or misappropriate any intellectual property right.`;
    fallbackText = `Each party shall mutually indemnify the other against third-party claims for bodily injury, tangible property damage, gross negligence, or willful misconduct. Vendor shall additionally provide standard IP infringement indemnification for the services, subject to prompt written notice and reasonable cooperation.`;
    rationales.push(rule.whyItMatters);
    risks.push(
      "One-sided indemnification forces Zycus to absorb third-party claims while releasing Vendor completely — including for Vendor IP infringement."
    );
  }

  // Handle PB-04 Data Ownership
  const dataCheck = checkByType.get("data_ownership");
  if (dataCheck?.triggered) {
    const rule = ruleByType.get("data_ownership")!;
    preferredText = `All Customer data, inputs, outputs, business insights, and derivative works processed or generated in connection with the services ("Customer Data") shall remain the sole and exclusive property of Customer (Zycus) or its applicable customer. Vendor is granted a limited, non-exclusive, revocable license solely during the term to process Customer Data as necessary to provide the services, and shall not use Customer Data to train models or improve its products or services generally.`;
    fallbackText = `Customer retains sole and exclusive ownership of all Customer Data and customer-specific insights. Vendor may collect strictly de-identified, aggregated system telemetry that cannot identify Customer, its suppliers, or its users solely to maintain service security and performance.`;
    rationales.push(rule.whyItMatters);
    risks.push(
      "Granting Vendor ownership of Customer data, insights, and derivative works creates critical IP leakage, privacy/compliance violations, and vendor lock-in."
    );
  }

  // Handle PB-07 Governing Law
  const govCheck = checkByType.get("governing_law");
  if (govCheck?.triggered) {
    const rule = ruleByType.get("governing_law")!;
    preferredText = `This Agreement shall be governed by and construed in accordance with the laws of the State of Delaware, USA, without regard to its conflict of laws principles, and the parties consent to the exclusive jurisdiction of the state and federal courts located in Wilmington, Delaware.`;
    fallbackText = `This Agreement shall be governed by the laws of a mutually agreed neutral jurisdiction (e.g., State of New York, USA, or Republic of Singapore), explicitly named prior to execution, with disputes resolved exclusively in its courts or via binding arbitration (AAA/SIAC).`;
    rationales.push(rule.whyItMatters);
    risks.push(
      "Accepting an unnamed 'Vendor headquarters' jurisdiction forces Zycus into unfamiliar local courts with elevated litigation cost and legal uncertainty."
    );
  }

  // Fallback for custom user-added rules where no preset rewriter ran
  if (preferredText === clause.text && triggeredChecks.length > 0) {
    const primaryRule = matchedRules[0];
    preferredText = `${clause.text.trim()} [Proposed Revision aligned with ${primaryRule?.id ?? "Playbook"}: ${primaryRule?.preferredPosition ?? "Align clause with company standard."}]`;
    rationales.push(primaryRule?.whyItMatters ?? "Aligns contract language with custom playbook policy.");
    risks.push("Custom playbook deviation requires manual legal phrasing verification.");
  }

  const issueDetails = triggeredChecks.map((c) => c.suggestedIssueSummary);
  const headline =
    triggeredChecks.length === 1
      ? triggeredChecks[0].suggestedIssueSummary
      : `${triggeredChecks.length} Playbook Deviations: ${triggeredChecks
          .map((c) => c.ruleId)
          .join(" & ")}`;

  return {
    clauseId: clause.id,
    hasDeviation: true,
    llmHasDeviation: null,
    severity: maxSeverity(checks),
    issueHeadline: headline,
    issueDetails,
    preferredText,
    fallbackText,
    rationale: Array.from(new Set(rationales)).join(" "),
    businessRisk: Array.from(new Set(risks)).join(" "),
    diffTokens: computeWordDiff(clause.text, preferredText),
    llmUsed: false,
  };
}

/**
 * Stage 4 Agent: Drafts concrete replacement language (preferred + fallback),
 * rationale, and inline word-level diffs. In live LLM mode, uses the LLM to
 * author bespoke redlines while retaining Stage 3 deterministic evidence for
 * Stage 5 cross-checking.
 */
export async function runRedlineDrafterAgent(
  clause: ParsedClause,
  match: ClauseMatch,
  matchedRules: PlaybookRule[],
  checks: DeterministicCheckResult[],
  engine: EngineInfo
): Promise<DraftedClauseOutput> {
  const baseline = buildDeterministicRedline(clause, match, matchedRules, checks);

  if (!engine.llmEnabled || match.isBoilerplate) {
    return baseline;
  }

  const ruleText =
    matchedRules.length > 0
      ? matchedRules
          .map(
            (r) =>
              `- ${r.id} ${r.title}: ${r.description}\n  Preferred: ${r.preferredPosition}\n  Why: ${r.whyItMatters}`
          )
          .join("\n")
      : "No explicit playbook rule matches this clause. Flag conservatively for human review.";

  const detSummary =
    checks.length > 0
      ? checks.map((c) => `${c.ruleId}: triggered=${c.triggered}; evidence=${c.evidence}`).join("\n")
      : "No deterministic rules applied.";

  const llmResult = await callLlmJson(
    engine,
    `You are a senior procurement counsel redlining a counterparty contract (any format: MSA, SaaS, Vendor Services, SOW, Consulting, NDA, DPA) on behalf of the buying customer organization (e.g., Zycus / Customer / Client / Buyer).

Critical legal analysis rules:
1. DIRECTIONALITY CHECK: Always verify WHICH party is protected or obligated. Never evaluate a numeric cap or notice period naively without checking direction. For example, a vendor capping ONLY its own liability at 3 months is severely worse for the customer than a mutual 12-month cap — even though "3 <= 12".
2. SILENCE & OMISSIONS: Flag missing protections explicitly (e.g., auto-renewal silent on "without penalty", liability cap missing carve-outs for IP/confidentiality/indemnity/willful misconduct, payment clause missing good-faith dispute holdback, minimal confidentiality missing survival period/exclusions/return-or-destruction).
3. OUT-OF-PLAYBOOK RISK: If no playbook rule applies (or if an extra aggressive term appears, like 2%/month late fees, unilateral price hikes, or AI training rights), never silently approve it — note it clearly for human review.
4. SURGICAL DRAFTING: Produce concrete, drop-in replacement language — NEVER vague commentary like "revise this to be fair". Match the contract's own defined party labels (e.g., Supplier/Client or Vendor/Customer) and capitalization/tone, changing only what is necessary to align with the playbook.
5. TWO POSITIONS: Always provide:
   - "preferredText": ideal customer-favorable playbook-compliant language.
   - "fallbackText": pragmatic, commercially realistic compromise language for negotiation.
6. HONEST ASSESSMENT: Set "hasDeviation" strictly based on substantive alignment with the matched playbook rules (compliant clauses MUST have hasDeviation: false and return the original text unchanged). Do not invent problems on compliant clauses.

Return strictly valid JSON:
{
  "hasDeviation": boolean,
  "severity": "critical" | "high" | "medium" | "low",
  "issueHeadline": "one crisp sentence summarizing the issue or compliance",
  "issueDetails": ["specific bullet findings"],
  "preferredText": "complete drop-in replacement clause text",
  "fallbackText": "complete pragmatic negotiation compromise clause text",
  "rationale": "why this matters linked to playbook policy",
  "businessRisk": "concrete operational, financial, IP, or legal consequence if left unchanged"
}.`,
    `Clause §${clause.number} — ${clause.title}\n\nOriginal Clause Text:\n"""\n${clause.text}\n"""\n\nMatched Playbook Rules:\n${ruleText}\n\nStage 3 Deterministic Validator Output (cross-check):\n${detSummary}`,
    LlmRedlineSchema,
    18000
  );

  if (!llmResult.ok || !llmResult.data) {
    return baseline;
  }

  const data = llmResult.data;
  const preferredText = data.preferredText.trim() || baseline.preferredText;
  const mergedSeverity =
    SEVERITY_RANK[baseline.severity] > SEVERITY_RANK[data.severity]
      ? baseline.severity
      : data.severity;

  return {
    clauseId: clause.id,
    hasDeviation: data.hasDeviation || baseline.hasDeviation,
    llmHasDeviation: data.hasDeviation,
    severity: mergedSeverity,
    issueHeadline: data.issueHeadline || baseline.issueHeadline,
    issueDetails: data.issueDetails.length > 0 ? data.issueDetails : baseline.issueDetails,
    preferredText,
    fallbackText: data.fallbackText?.trim() || baseline.fallbackText,
    rationale: data.rationale || baseline.rationale,
    businessRisk: data.businessRisk || baseline.businessRisk,
    diffTokens: computeWordDiff(clause.text, preferredText),
    llmUsed: true,
  };
}
