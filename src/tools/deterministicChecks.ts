import type { DeterministicCheckResult, ParsedClause, PlaybookRule } from "@/types/contract";

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  "forty-five": 45,
  sixty: 60,
  ninety: 90,
};

function parseNumberToken(token: string): number | null {
  const cleaned = token.toLowerCase().replace(/[,()]/g, "").trim();
  if (/^\d+(\.\d+)?$/.test(cleaned)) {
    return Number(cleaned);
  }
  return WORD_NUMBERS[cleaned] ?? null;
}

/**
 * Extracts a numeric threshold from either `rule.numericThreshold` or
 * the rule's free-text description so live edits in the Playbook Drawer
 * immediately alter deterministic validation behavior.
 */
export function resolveRuleThreshold(
  rule: PlaybookRule,
  defaultValue: number,
  expectedUnit: "days" | "months"
): number {
  if (typeof rule.numericThreshold === "number" && rule.numericThreshold > 0) {
    return rule.numericThreshold;
  }
  const regex = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${expectedUnit}`, "i");
  const match = rule.description.match(regex);
  if (match?.[1]) {
    const parsed = Number(match[1]);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return defaultValue;
}

function extractMonthsFromLiability(text: string): number | null {
  // Matches e.g. "THREE (3) MONTHS", "12 months", "twelve months", "three (3) months"
  const parenMatch = text.match(/\((\d+)\)\s*months?/i);
  if (parenMatch?.[1]) return Number(parenMatch[1]);

  const directMatch = text.match(
    /\b(\d+|one|two|three|four|five|six|nine|twelve|twenty-four)\s*months?\b/i
  );
  if (directMatch?.[1]) {
    const normalized = directMatch[1].toLowerCase();
    if (normalized === "twenty-four") return 24;
    return parseNumberToken(normalized);
  }
  return null;
}

function extractNoticeDays(sentence: string): number | null {
  const parenMatch = sentence.match(/\((\d+)\)\s*days?/i);
  if (parenMatch?.[1]) return Number(parenMatch[1]);

  const directMatch = sentence.match(
    /\b(\d+|one|two|three|five|seven|ten|fifteen|twenty|thirty|forty-five|forty|sixty|ninety)\s*days?(?:['’])?\s*(?:prior|written|advance|notice|before)/i
  );
  if (directMatch?.[1]) return parseNumberToken(directMatch[1]);

  const altMatch = sentence.match(
    /(?:at least|upon|within)\s+(\d+|seven|ten|fifteen|thirty|forty-five|sixty|ninety)\s*days?/i
  );
  if (altMatch?.[1]) return parseNumberToken(altMatch[1]);

  return null;
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function runLiabilityCapCheck(clause: ParsedClause, rule: PlaybookRule): DeterministicCheckResult {
  const text = clause.text;
  const targetMonths = resolveRuleThreshold(rule, 12, "months");
  const months = extractMonthsFromLiability(text);
  const lower = text.toLowerCase();

  const isVendorOnlyCap =
    /\bvendor(?:'s|’s)?\s+(?:total\s+)?(?:aggregate\s+)?liability\b/.test(lower) &&
    !/\beach party(?:'s|’s)?\s+(?:total\s+)?(?:aggregate\s+)?liability\b/.test(lower) &&
    !/\bneither party\b/.test(lower);

  const isCustomerOnlyCap =
    /\bcustomer(?:'s|’s)?\s+(?:total\s+)?(?:aggregate\s+)?liability\b/.test(lower) &&
    !/\beach party\b/.test(lower);

  const mentionsConsequential = /\b(consequential|indirect|incidental)\s+damages\b/i.test(text);
  const unilateralConsequential =
    mentionsConsequential &&
    /\bin no event shall vendor\b/i.test(text) &&
    !/\bin no event shall either party\b|\bneither party shall be liable\b/i.test(text);

  const hasCarveOuts = /\b(carve[- ]out|except for|excluding.*(?:indemn|ip infringement|confidential|willful))/i.test(
    text
  );

  const ambiguityFlags: string[] = [];
  const outOfPlaybookNotes: string[] = [];
  let triggered = false;
  let severity: DeterministicCheckResult["severity"] = "low";
  const issues: string[] = [];

  if (months !== null && months < targetMonths && isVendorOnlyCap) {
    // Classic directional trap: "must not exceed 12 months" vs. Vendor capping ITSELF at 3 months!
    triggered = true;
    severity = "critical";
    issues.push(
      `Directional trap detected: Vendor caps ONLY its own liability at ${months} months of fees (well below the ${targetMonths}-month mutual standard).`
    );
    ambiguityFlags.push(
      `Playbook phrasing ("must not exceed ${targetMonths} months") is ambiguous for vendor-side caps — ${months} months <= ${targetMonths} months would falsely pass a naive check, even though it severely under-protects Zycus.`
    );
  } else if (months !== null && months > targetMonths) {
    triggered = true;
    severity = "high";
    issues.push(
      `Liability cap of ${months} months exceeds playbook ceiling of ${targetMonths} months.`
    );
  } else if (months === null && /\bunlimited|uncapped\b/i.test(text)) {
    triggered = true;
    severity = "critical";
    issues.push("Liability appears uncapped or unlimited.");
  } else if (months === null) {
    triggered = true;
    severity = "medium";
    ambiguityFlags.push("Could not parse a numeric liability cap period from this clause.");
    issues.push("Liability cap period is unspecified or ambiguous.");
  }

  if (isVendorOnlyCap && !issues.some((i) => i.includes("ONLY its own"))) {
    triggered = true;
    severity = severity === "critical" ? "critical" : "high";
    issues.push("Liability cap protects Vendor only rather than applying mutually to both parties.");
  }

  if (isCustomerOnlyCap) {
    ambiguityFlags.push("Liability cap references Customer only — confirm whether Vendor liability is capped or uncapped.");
  }

  if (unilateralConsequential) {
    triggered = true;
    severity = "critical";
    issues.push(
      "Consequential/indirect damages exclusion protects Vendor exclusively — not mutual."
    );
    outOfPlaybookNotes.push(
      "Unilateral consequential damages waiver leaves Zycus exposed while insulating Vendor."
    );
  }

  if (triggered && !hasCarveOuts) {
    outOfPlaybookNotes.push(
      "No explicit super-cap or carve-outs found for IP infringement, confidentiality breach, or indemnification."
    );
  }

  return {
    ruleId: rule.id,
    ruleTitle: rule.title,
    checkType: rule.checkType,
    triggered,
    severity,
    evidence:
      months !== null
        ? `Extracted cap: ${months} month(s); scope: ${
            isVendorOnlyCap ? "vendor-only" : isCustomerOnlyCap ? "customer-only" : "mutual/general"
          }; unilateral consequential waiver: ${unilateralConsequential ? "yes" : "no"}.`
        : `No numeric cap period extracted; unilateral consequential waiver: ${unilateralConsequential ? "yes" : "no"}.`,
    extractedValues: {
      capMonths: months,
      targetMonths,
      direction: isVendorOnlyCap ? "vendor_only" : isCustomerOnlyCap ? "customer_only" : "mutual",
      unilateralConsequential,
      hasCarveOuts,
      directionalTrap: months !== null && months < targetMonths && isVendorOnlyCap,
    },
    ambiguityFlags,
    outOfPlaybookNotes,
    suggestedIssueSummary:
      issues.length > 0
        ? issues.join(" ")
        : `Balanced ${months ?? targetMonths}-month liability cap aligns with playbook.`,
  };
}

function runTerminationNoticeCheck(
  clause: ParsedClause,
  rule: PlaybookRule
): DeterministicCheckResult {
  const targetDays = resolveRuleThreshold(rule, 30, "days");
  const sentences = splitSentences(clause.text);
  const terminationSentence =
    sentences.find((s) => /terminat(?:e|ion)\s+for\s+convenience/i.test(s)) ??
    sentences.find((s) => /\bterminat(?:e|ion)\b/i.test(s));

  if (!terminationSentence) {
    return {
      ruleId: rule.id,
      ruleTitle: rule.title,
      checkType: rule.checkType,
      triggered: false,
      severity: "low",
      evidence: "No termination-for-convenience provision found in this clause.",
      extractedValues: { noticeDays: null, targetDays },
      ambiguityFlags: ["Clause matched termination rule, but no convenience termination sentence was detected."],
      outOfPlaybookNotes: [],
      suggestedIssueSummary: "Confirm whether termination for convenience is intentionally omitted.",
    };
  }

  const noticeDays = extractNoticeDays(terminationSentence);
  if (noticeDays === null) {
    return {
      ruleId: rule.id,
      ruleTitle: rule.title,
      checkType: rule.checkType,
      triggered: true,
      severity: "medium",
      evidence: `Found termination sentence ("${terminationSentence.slice(0, 120)}") without parseable notice days.`,
      extractedValues: { noticeDays: null, targetDays },
      ambiguityFlags: ["Termination notice duration is missing or non-numeric."],
      outOfPlaybookNotes: [],
      suggestedIssueSummary: `Termination for convenience notice period is unclear; playbook requires at least ${targetDays} days.`,
    };
  }

  const triggered = noticeDays < targetDays;
  return {
    ruleId: rule.id,
    ruleTitle: rule.title,
    checkType: rule.checkType,
    triggered,
    severity: triggered ? (noticeDays <= 10 ? "high" : "medium") : "low",
    evidence: `Extracted termination-for-convenience notice: ${noticeDays} day(s) (playbook minimum: ${targetDays} days).`,
    extractedValues: { noticeDays, targetDays },
    ambiguityFlags: [],
    outOfPlaybookNotes: [],
    suggestedIssueSummary: triggered
      ? `Termination for convenience notice (${noticeDays} days) is ${targetDays - noticeDays} days short of the ${targetDays}-day playbook minimum.`
      : `Termination notice (${noticeDays} days) meets the ${targetDays}-day minimum.`,
  };
}

function runAutoRenewalCheck(clause: ParsedClause, rule: PlaybookRule): DeterministicCheckResult {
  const targetDays = resolveRuleThreshold(rule, 30, "days");
  const lower = clause.text.toLowerCase();
  const hasAutoRenewal = /\bauto(?:matic(?:ally)?)?\s+renew/i.test(lower);

  if (!hasAutoRenewal) {
    return {
      ruleId: rule.id,
      ruleTitle: rule.title,
      checkType: rule.checkType,
      triggered: false,
      severity: "low",
      evidence: "No automatic renewal language detected.",
      extractedValues: { hasAutoRenewal: false, noticeDays: null, targetDays, penaltyFreeMentioned: null },
      ambiguityFlags: [],
      outOfPlaybookNotes: [],
      suggestedIssueSummary: "No auto-renewal risk detected.",
    };
  }

  const sentences = splitSentences(clause.text);
  const renewalSentence =
    sentences.find((s) => /renew/i.test(s)) ?? clause.text;
  const noticeDays = extractNoticeDays(renewalSentence);
  const penaltyFreeMentioned = /\b(without penalty|no penalty|penalty[- ]free|without early termination fee)\b/i.test(
    clause.text
  );
  const mentionsPenalty = /\b(early termination fee|cancellation penalty|penalty of)\b/i.test(clause.text);

  const ambiguityFlags: string[] = [];
  const issues: string[] = [];
  let triggered = false;

  if (noticeDays !== null && noticeDays < targetDays) {
    triggered = true;
    issues.push(
      `Auto-renewal opt-out notice (${noticeDays} days) falls short of the ${targetDays}-day playbook minimum.`
    );
  } else if (noticeDays === null) {
    triggered = true;
    ambiguityFlags.push("Auto-renewal clause omits a clear opt-out notice period.");
    issues.push("Auto-renewal opt-out window is unspecified.");
  }

  if (!penaltyFreeMentioned) {
    triggered = true;
    ambiguityFlags.push(
      mentionsPenalty
        ? "Clause appears to include cancellation/early termination penalty terms."
        : "Clause is silent on penalty-free cancellation — silence does not guarantee no penalty."
    );
    issues.push("Auto-renewal lacks explicit penalty-free cancellation language.");
  }

  return {
    ruleId: rule.id,
    ruleTitle: rule.title,
    checkType: rule.checkType,
    triggered,
    severity: triggered ? "medium" : "low",
    evidence: `Auto-renewal notice: ${noticeDays ?? "unspecified"} day(s) (min: ${targetDays}); explicit "without penalty" language: ${
      penaltyFreeMentioned ? "present" : "missing"
    }.`,
    extractedValues: {
      hasAutoRenewal: true,
      noticeDays,
      targetDays,
      penaltyFreeMentioned,
    },
    ambiguityFlags,
    outOfPlaybookNotes: [],
    suggestedIssueSummary:
      issues.length > 0
        ? issues.join(" ")
        : `Auto-renewal meets ${targetDays}-day notice and penalty-free exit standards.`,
  };
}

function runDataOwnershipCheck(clause: ParsedClause, rule: PlaybookRule): DeterministicCheckResult {
  const lower = clause.text.toLowerCase();
  const vendorOwnsData =
    /\b(?:owned by vendor|property of vendor|vendor(?:'s|’s)?\s+(?:sole\s+)?(?:and exclusive\s+)?property|vest in vendor)\b/i.test(
      lower
    );
  const vendorBroadUse =
    /\b(?:improve its products|use such data.*generally|train.*(?:model|ai)|commercialize.*data)\b/i.test(
      lower
    );
  const customerOwnsData =
    /\b(?:owned by customer|property of customer|remain the (?:sole and exclusive )?property of customer|zycus)\b/i.test(
      lower
    );

  const ambiguityFlags: string[] = [];
  const outOfPlaybookNotes: string[] = [];
  let triggered = false;
  let severity: DeterministicCheckResult["severity"] = "low";

  if (vendorOwnsData) {
    triggered = true;
    severity = "critical";
  }
  if (vendorBroadUse && !customerOwnsData) {
    triggered = true;
    severity = "critical";
    outOfPlaybookNotes.push(
      "Vendor claims broad rights to use data/derivative works to improve its products generally (potential customer data leakage / AI training risk)."
    );
  } else if (vendorBroadUse && customerOwnsData) {
    ambiguityFlags.push(
      "Customer owns data, but verify whether anonymized/aggregated telemetry license is narrowly scoped."
    );
  }

  return {
    ruleId: rule.id,
    ruleTitle: rule.title,
    checkType: rule.checkType,
    triggered,
    severity,
    evidence: `Vendor ownership claim: ${vendorOwnsData ? "yes" : "no"}; broad product-improvement license: ${
      vendorBroadUse ? "yes" : "no"
    }; Customer ownership affirmed: ${customerOwnsData ? "yes" : "no"}.`,
    extractedValues: {
      vendorOwnsData,
      vendorBroadUse,
      customerOwnsData,
    },
    ambiguityFlags,
    outOfPlaybookNotes,
    suggestedIssueSummary: triggered
      ? "Data, insights, and derivative works are assigned to Vendor with broad secondary use rights, directly violating Zycus's customer data ownership mandate."
      : "Customer/Zycus data ownership is preserved.",
  };
}

function runIndemnificationCheck(
  clause: ParsedClause,
  rule: PlaybookRule
): DeterministicCheckResult {
  const lower = clause.text.toLowerCase();
  const explicitNoVendorIndemnity =
    /\bvendor shall have no indemnification obligations\b/i.test(lower);
  const customerIndemnifies = /\bcustomer shall indemnify\b/i.test(lower);
  const vendorIndemnifies = /\bvendor shall (?:additionally\s+)?indemnify\b/i.test(lower);
  const isMutual =
    /\bmutual(?:ly)? indemnify\b|\beach party shall (?:mutually )?indemnify\b/i.test(lower) &&
    !explicitNoVendorIndemnity;

  const triggered =
    explicitNoVendorIndemnity || (customerIndemnifies && !vendorIndemnifies && !isMutual);

  return {
    ruleId: rule.id,
    ruleTitle: rule.title,
    checkType: rule.checkType,
    triggered,
    severity: triggered ? "critical" : "low",
    evidence: `Customer indemnifies Vendor: ${customerIndemnifies ? "yes" : "no"}; Vendor indemnifies Customer: ${
      explicitNoVendorIndemnity ? "EXPLICITLY NO" : vendorIndemnifies || isMutual ? "yes" : "no"
    }; mutual framing: ${isMutual ? "yes" : "no"}.`,
    extractedValues: {
      customerIndemnifies,
      vendorIndemnifies,
      explicitNoVendorIndemnity,
      isMutual,
    },
    ambiguityFlags:
      !triggered && !isMutual
        ? ["Confirm indemnification triggers (IP infringement, breach of law, negligence) are balanced."]
        : [],
    outOfPlaybookNotes: triggered
      ? ["Missing Vendor IP infringement indemnity creates asymmetric third-party litigation exposure."]
      : [],
    suggestedIssueSummary: triggered
      ? "Indemnification is strictly one-sided (Customer indemnifies Vendor, while Vendor disclaims all indemnification obligations)."
      : "Indemnification obligations are mutual.",
  };
}

function runPaymentTermsCheck(clause: ParsedClause, rule: PlaybookRule): DeterministicCheckResult {
  const targetDays = resolveRuleThreshold(rule, 30, "days");
  const text = clause.text;

  const netMatch = text.match(/\bnet\s*(\d+)\b/i);
  const withinMatch = text.match(/\bwithin\s+(\d+|fifteen|thirty|forty-five|sixty|ninety)\s*days?\b/i);
  const paymentDays = netMatch?.[1]
    ? Number(netMatch[1])
    : withinMatch?.[1]
    ? parseNumberToken(withinMatch[1])
    : null;

  const interestMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*per\s*month/i);
  const monthlyInterestPct = interestMatch?.[1] ? Number(interestMatch[1]) : null;
  const mentionsUndisputed = /\bundisputed\b/i.test(text);

  const ambiguityFlags: string[] = [];
  const outOfPlaybookNotes: string[] = [];
  const issues: string[] = [];
  let triggered = false;
  let severity: DeterministicCheckResult["severity"] = "low";

  if (paymentDays !== null && paymentDays < targetDays) {
    triggered = true;
    severity = "high";
    issues.push(
      `Payment terms (Net ${paymentDays}) are shorter than the Net ${targetDays} playbook minimum and require escalation.`
    );
  } else if (paymentDays === null) {
    triggered = true;
    severity = "medium";
    ambiguityFlags.push("Payment due period could not be extracted unambiguously.");
    issues.push("Payment cycle length is unclear.");
  }

  if (monthlyInterestPct !== null && monthlyInterestPct > 1.5) {
    const apr = Math.round(monthlyInterestPct * 12 * 10) / 10;
    outOfPlaybookNotes.push(
      `Late payment interest of ${monthlyInterestPct}%/month (~${apr}% APR) is NOT covered by the playbook and appears aggressive — flag for commercial/finance review.`
    );
    ambiguityFlags.push(
      `Out-of-playbook commercial term: ${monthlyInterestPct}%/month late interest (~${apr}% APR).`
    );
    if (!triggered) {
      triggered = true;
      severity = "medium";
    }
    issues.push(`Aggressive late-payment interest (${monthlyInterestPct}%/mo) lacks playbook guidance.`);
  }

  if (triggered && !mentionsUndisputed) {
    outOfPlaybookNotes.push("Clause omits carve-out allowing Customer to withhold good-faith disputed invoices.");
  }

  return {
    ruleId: rule.id,
    ruleTitle: rule.title,
    checkType: rule.checkType,
    triggered,
    severity,
    evidence: `Extracted payment term: ${paymentDays !== null ? `Net ${paymentDays}` : "unspecified"} (min: Net ${targetDays}); late fee: ${
      monthlyInterestPct !== null ? `${monthlyInterestPct}%/month` : "none specified"
    }; "undisputed" carve-out: ${mentionsUndisputed ? "yes" : "no"}.`,
    extractedValues: {
      paymentDays,
      targetDays,
      monthlyInterestPct,
      mentionsUndisputed,
    },
    ambiguityFlags,
    outOfPlaybookNotes,
    suggestedIssueSummary:
      issues.length > 0
        ? issues.join(" ")
        : `Payment terms (Net ${paymentDays ?? targetDays}) satisfy the Net ${targetDays}+ playbook standard.`,
  };
}

function runGoverningLawCheck(clause: ParsedClause, rule: PlaybookRule): DeterministicCheckResult {
  const lower = clause.text.toLowerCase();
  const unnamedVendorHq =
    /\b(?:vendor(?:'s|’s)?\s+(?:headquarters|home jurisdiction|principal place of business)|jurisdiction in which vendor)/i.test(
      lower
    );
  const neutralOrZycus =
    /\b(delaware|new york|singapore|england and wales|london|neutral)\b/i.test(lower);

  const ambiguityFlags: string[] = [];
  let triggered = false;
  let severity: DeterministicCheckResult["severity"] = "low";

  if (unnamedVendorHq) {
    triggered = true;
    severity = "medium";
    ambiguityFlags.push(
      "Contract references Vendor's headquarters without naming the actual state/country — requires entity domicile & deal-value context to select the right neutral forum."
    );
  } else if (!neutralOrZycus) {
    triggered = true;
    severity = "medium";
    ambiguityFlags.push(
      "Governing law jurisdiction is not in the standard neutral/Zycus-preferred list (Delaware, New York, Singapore, England & Wales); verify with legal counsel."
    );
  }

  return {
    ruleId: rule.id,
    ruleTitle: rule.title,
    checkType: rule.checkType,
    triggered,
    severity,
    evidence: unnamedVendorHq
      ? "Defaults to unnamed Vendor headquarters jurisdiction with exclusive local courts."
      : neutralOrZycus
      ? "Names a standard neutral or Zycus-favorable jurisdiction."
      : "Names a non-standard jurisdiction requiring counsel confirmation.",
    extractedValues: {
      unnamedVendorHq,
      neutralOrZycus,
    },
    ambiguityFlags,
    outOfPlaybookNotes: unnamedVendorHq
      ? ["Exclusive venue in Vendor's unnamed home courts creates forum-shopping and enforcement risk."]
      : [],
    suggestedIssueSummary: unnamedVendorHq
      ? "Governing law and exclusive jurisdiction default blindly to Vendor's unnamed home headquarters instead of a mutually neutral or Zycus-favorable forum."
      : triggered
      ? "Governing law jurisdiction requires verification against neutral/Zycus-preferred forums."
      : "Governing law and jurisdiction meet playbook standards.",
  };
}

/**
 * Stage 3 Tool: Executes auditable, deterministic validators for every matched
 * playbook rule on a clause.
 */
export function runDeterministicChecks(
  clause: ParsedClause,
  matchedRules: PlaybookRule[]
): DeterministicCheckResult[] {
  return matchedRules
    .filter((r) => r.enabled)
    .map((rule) => {
      switch (rule.checkType) {
        case "liability_cap":
          return runLiabilityCapCheck(clause, rule);
        case "termination_notice":
          return runTerminationNoticeCheck(clause, rule);
        case "auto_renewal":
          return runAutoRenewalCheck(clause, rule);
        case "data_ownership":
          return runDataOwnershipCheck(clause, rule);
        case "indemnification":
          return runIndemnificationCheck(clause, rule);
        case "payment_terms":
          return runPaymentTermsCheck(clause, rule);
        case "governing_law":
          return runGoverningLawCheck(clause, rule);
        case "custom":
        default: {
          // Generic keyword overlap check for user-added custom playbook rules
          const keywords = rule.description
            .toLowerCase()
            .split(/\W+/)
            .filter((w) => w.length > 5);
          const hits = keywords.filter((kw) => clause.text.toLowerCase().includes(kw));
          return {
            ruleId: rule.id,
            ruleTitle: rule.title,
            checkType: "custom",
            triggered: hits.length > 0,
            severity: rule.severityDefault,
            evidence:
              hits.length > 0
                ? `Custom rule matched keywords: ${hits.slice(0, 5).join(", ")}.`
                : "No automated deterministic validator defined for this custom rule.",
            extractedValues: { keywordHits: hits.length },
            ambiguityFlags: [
              "Custom user-added rule relies on qualitative human/LLM verification.",
            ],
            outOfPlaybookNotes: [],
            suggestedIssueSummary: `Review this clause manually against custom rule "${rule.title}".`,
          };
        }
      }
    });
}
