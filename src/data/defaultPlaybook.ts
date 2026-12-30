import type { PlaybookRule } from "@/types/contract";

export const DEFAULT_PLAYBOOK: PlaybookRule[] = [
  {
    id: "PB-01",
    title: "Liability Cap & Consequential Damages",
    category: "Liability",
    description:
      "Liability cap must not exceed 12 months of fees paid under the agreement, and must be balanced/mutual with standard mutual consequential damages treatment.",
    whyItMatters:
      "Uncapped or asymmetric liability exposure is a standard deal-breaker for procurement contracts. Notably, a cap set well BELOW 12 months solely for the vendor (e.g., 3 months) unfairly shields the vendor from Zycus's losses.",
    preferredPosition:
      "Mutual aggregate liability cap equal to twelve (12) months of fees paid or payable prior to the claim, with mutual exclusion of indirect/consequential damages and carve-outs for IP infringement, confidentiality breach, indemnification, and willful misconduct.",
    fallbackPosition:
      "Mutual aggregate liability cap of twelve (12) months of fees paid or payable, with a 2x super-cap for data protection and confidentiality breaches.",
    severityDefault: "critical",
    enabled: true,
    checkType: "liability_cap",
    numericThreshold: 12,
    thresholdUnit: "months",
  },
  {
    id: "PB-02",
    title: "Termination for Convenience Notice",
    category: "Termination",
    description:
      "Termination for convenience requires at least 30 days' written notice.",
    whyItMatters:
      "Shorter notice periods don't give enough time to transition critical procurement workflows and vendor dependencies.",
    preferredPosition:
      "Either party may terminate for convenience upon at least thirty (30) days' prior written notice, with pro-rata refund of any prepaid unearned fees.",
    fallbackPosition:
      "Customer may terminate for convenience upon thirty (30) days' written notice; Vendor requires sixty (60) days' written notice.",
    severityDefault: "high",
    enabled: true,
    checkType: "termination_notice",
    numericThreshold: 30,
    thresholdUnit: "days",
  },
  {
    id: "PB-03",
    title: "Auto-Renewal Notice & Penalty-Free Exit",
    category: "Term & Renewal",
    description:
      "Auto-renewal terms must include a notice period of at least 30 days before renewal, and must be cancellable without penalty.",
    whyItMatters:
      "Silent auto-renewals with short windows or early-exit penalties trap the company into unwanted multi-year spend.",
    preferredPosition:
      "Either party may opt out of renewal with at least thirty (30) days' written notice prior to the end of the then-current term, and any non-renewal or cancellation shall be without penalty or early termination fee.",
    fallbackPosition:
      "Renewal requires mutual written consent or at least thirty (30) days' written reminder from Vendor prior to the opt-out window, cancellable without penalty.",
    severityDefault: "medium",
    enabled: true,
    checkType: "auto_renewal",
    numericThreshold: 30,
    thresholdUnit: "days",
  },
  {
    id: "PB-04",
    title: "Data Ownership & Usage Rights",
    category: "Data & IP",
    description:
      "All data processed under the agreement remains the property of Zycus (or its customer, where applicable).",
    whyItMatters:
      "Ambiguous or vendor-owned data clauses create severe downstream compliance, confidentiality, and IP ownership risks.",
    preferredPosition:
      "All Customer Data, outputs, insights, and derivative works generated from Customer's use of the services remain the sole and exclusive property of Customer (Zycus) or its applicable customer. Vendor receives only a limited license solely to perform the services during the term.",
    fallbackPosition:
      "Customer retains exclusive ownership of all Customer Data and business-specific outputs. Vendor may use strictly anonymized, aggregated operational telemetry that cannot identify Customer or its users solely to maintain platform performance.",
    severityDefault: "critical",
    enabled: true,
    checkType: "data_ownership",
  },
  {
    id: "PB-05",
    title: "Mutual Indemnification",
    category: "Indemnification",
    description: "Indemnification must be mutual, not one-sided.",
    whyItMatters:
      "One-sided indemnification unfairly shifts third-party IP, security, and operational claim risk onto Zycus.",
    preferredPosition:
      "Mutual indemnification: each party defends and indemnifies the other against third-party claims arising from breach of law, gross negligence, or willful misconduct, and Vendor indemnifies Customer against IP infringement claims related to the services.",
    fallbackPosition:
      "Mutual indemnification scoped to third-party bodily injury/property damage, gross negligence, willful misconduct, and Vendor IP infringement indemnity subject to standard notice and defense control procedures.",
    severityDefault: "critical",
    enabled: true,
    checkType: "indemnification",
  },
  {
    id: "PB-06",
    title: "Payment Terms (Net 30+)",
    category: "Commercial",
    description:
      "Payment terms should be Net 30 or longer; anything shorter needs escalation.",
    whyItMatters:
      "Shorter payment cycles create working-capital strain and deviate from Zycus AP processing schedules.",
    preferredPosition:
      "Undisputed invoiced amounts payable within thirty (30) days of receipt of a valid invoice (Net 30). Any late payment interest capped at the lesser of 1.0% per month or the maximum permitted by law, excluding good-faith disputed amounts.",
    fallbackPosition:
      "Net 30 for standard invoices (or Net 45 for enterprise annual prepayments), with a 15-day cure notice prior to accruing late fees.",
    severityDefault: "high",
    enabled: true,
    checkType: "payment_terms",
    numericThreshold: 30,
    thresholdUnit: "days",
  },
  {
    id: "PB-07",
    title: "Governing Law & Jurisdiction",
    category: "Dispute Resolution",
    description:
      "Governing law/jurisdiction should be a mutually neutral or Zycus-favorable jurisdiction, not automatically the counterparty's home jurisdiction.",
    whyItMatters:
      "Unfavorable or unspecified counterparty home jurisdiction increases legal cost, enforceability uncertainty, and litigation risk.",
    preferredPosition:
      "Governed by the laws of the State of Delaware, USA (without regard to conflict-of-laws principles), with exclusive jurisdiction in the state or federal courts located in Wilmington, Delaware.",
    fallbackPosition:
      "Mutually agreed neutral jurisdiction (e.g., New York, USA or Singapore, with SIAC/AAA arbitration) explicitly named in the Agreement.",
    severityDefault: "medium",
    enabled: true,
    checkType: "governing_law",
  },
];
