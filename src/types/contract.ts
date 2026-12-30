import { z } from "zod";

export const SeveritySchema = z.enum(["critical", "high", "medium", "low"]);
export type Severity = z.infer<typeof SeveritySchema>;

export const ReviewLaneSchema = z.enum([
  "auto_suggest",
  "review_recommended",
  "escalate_human",
  "compliant",
]);
export type ReviewLane = z.infer<typeof ReviewLaneSchema>;

export const CheckTypeSchema = z.enum([
  "liability_cap",
  "termination_notice",
  "auto_renewal",
  "data_ownership",
  "indemnification",
  "payment_terms",
  "governing_law",
  "custom",
]);
export type CheckType = z.infer<typeof CheckTypeSchema>;

export const PlaybookRuleSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  category: z.string().min(1),
  description: z.string().min(1),
  whyItMatters: z.string().min(1),
  preferredPosition: z.string().min(1),
  fallbackPosition: z.string().optional(),
  severityDefault: SeveritySchema,
  enabled: z.boolean().default(true),
  checkType: CheckTypeSchema.default("custom"),
  /** Optional numeric threshold used dynamically by deterministic validators (e.g., 30 days, 12 months). */
  numericThreshold: z.number().nonnegative().optional(),
  thresholdUnit: z.enum(["days", "months", "percent"]).optional(),
});
export type PlaybookRule = z.infer<typeof PlaybookRuleSchema>;

export const ParsedClauseSchema = z.object({
  id: z.string(),
  number: z.string(),
  title: z.string(),
  text: z.string(),
  startIndex: z.number(),
  endIndex: z.number(),
  charCount: z.number(),
});
export type ParsedClause = z.infer<typeof ParsedClauseSchema>;

export const ContractMetadataSchema = z.object({
  title: z.string(),
  preamble: z.string(),
  vendorName: z.string().optional(),
  customerName: z.string().optional(),
  effectiveDate: z.string().optional(),
  totalClauses: z.number(),
  wordCount: z.number(),
});
export type ContractMetadata = z.infer<typeof ContractMetadataSchema>;

export const DeterministicCheckResultSchema = z.object({
  ruleId: z.string(),
  ruleTitle: z.string(),
  checkType: CheckTypeSchema,
  triggered: z.boolean(),
  severity: SeveritySchema,
  evidence: z.string(),
  extractedValues: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
  ambiguityFlags: z.array(z.string()),
  outOfPlaybookNotes: z.array(z.string()),
  suggestedIssueSummary: z.string(),
});
export type DeterministicCheckResult = z.infer<typeof DeterministicCheckResultSchema>;

export const DiffTokenSchema = z.object({
  value: z.string(),
  type: z.enum(["equal", "added", "removed"]),
});
export type DiffToken = z.infer<typeof DiffTokenSchema>;

export const ConfidenceBreakdownSchema = z.object({
  ruleCoverage: z.number().min(0).max(1),
  extractionCertainty: z.number().min(0).max(1),
  validatorAgreement: z.number().min(0).max(1),
  legalClarity: z.number().min(0).max(1),
  overall: z.number().min(0).max(1),
  lane: ReviewLaneSchema,
  reasons: z.array(z.string()),
  disagreementDetected: z.boolean(),
});
export type ConfidenceBreakdown = z.infer<typeof ConfidenceBreakdownSchema>;

export const ClauseMatchSchema = z.object({
  clauseId: z.string(),
  matchedRuleIds: z.array(z.string()),
  matchRationale: z.string(),
  isBoilerplate: z.boolean(),
  outOfPlaybook: z.boolean(),
});
export type ClauseMatch = z.infer<typeof ClauseMatchSchema>;

export const ClauseFindingSchema = z.object({
  clauseId: z.string(),
  clauseNumber: z.string(),
  clauseTitle: z.string(),
  originalText: z.string(),
  matchedRules: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      category: z.string(),
    })
  ),
  isBoilerplate: z.boolean(),
  outOfPlaybook: z.boolean(),
  hasDeviation: z.boolean(),
  severity: SeveritySchema,
  issueHeadline: z.string(),
  issueDetails: z.array(z.string()),
  deterministicChecks: z.array(DeterministicCheckResultSchema),
  ambiguityFlags: z.array(z.string()),
  outOfPlaybookNotes: z.array(z.string()),
  preferredText: z.string(),
  fallbackText: z.string().optional(),
  rationale: z.string(),
  businessRisk: z.string(),
  diffTokens: z.array(DiffTokenSchema),
  confidence: ConfidenceBreakdownSchema,
  llmUsed: z.boolean(),
});
export type ClauseFinding = z.infer<typeof ClauseFindingSchema>;

export const PipelineStageIdSchema = z.enum([
  "clause_parser",
  "playbook_matcher",
  "deterministic_validator",
  "redline_drafter",
  "confidence_judge",
]);
export type PipelineStageId = z.infer<typeof PipelineStageIdSchema>;

export const PipelineTraceEventSchema = z.object({
  stage: PipelineStageIdSchema,
  stepNumber: z.number().min(1).max(5),
  label: z.string(),
  agentType: z.enum(["agent", "tool"]),
  status: z.enum(["running", "completed", "warning", "error"]),
  durationMs: z.number().nonnegative(),
  summary: z.string(),
  toolCalls: z.array(z.string()),
  payload: z.unknown().optional(),
  timestamp: z.string(),
});
export type PipelineTraceEvent = z.infer<typeof PipelineTraceEventSchema>;

export const EngineInfoSchema = z.object({
  provider: z.enum(["gemini", "openai", "groq", "deterministic"]),
  llmEnabled: z.boolean(),
  model: z.string(),
  fallbackReason: z.string().optional(),
});
export type EngineInfo = z.infer<typeof EngineInfoSchema>;

export const AnalysisSummarySchema = z.object({
  totalClauses: z.number(),
  clausesWithDeviations: z.number(),
  autoSuggestCount: z.number(),
  reviewRecommendedCount: z.number(),
  escalateHumanCount: z.number(),
  compliantCount: z.number(),
  criticalCount: z.number(),
  highCount: z.number(),
  mediumCount: z.number(),
  lowCount: z.number(),
  outOfPlaybookCount: z.number(),
  averageConfidence: z.number(),
  overallRiskScore: z.number().min(0).max(100),
});
export type AnalysisSummary = z.infer<typeof AnalysisSummarySchema>;

export const AnalysisResultSchema = z.object({
  id: z.string(),
  analyzedAt: z.string(),
  engine: EngineInfoSchema,
  metadata: ContractMetadataSchema,
  playbookSnapshot: z.array(PlaybookRuleSchema),
  findings: z.array(ClauseFindingSchema),
  summary: AnalysisSummarySchema,
  trace: z.array(PipelineTraceEventSchema),
});
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

export const DecisionActionSchema = z.enum([
  "pending",
  "accept_preferred",
  "accept_fallback",
  "custom_edit",
  "reject",
]);
export type DecisionAction = z.infer<typeof DecisionActionSchema>;

export const ReviewerDecisionSchema = z.object({
  clauseId: z.string(),
  action: DecisionActionSchema,
  customText: z.string().optional(),
  note: z.string().optional(),
  decidedAt: z.string().optional(),
});
export type ReviewerDecision = z.infer<typeof ReviewerDecisionSchema>;

export const AnalyzeRequestSchema = z.object({
  contractText: z.string().min(20, "Contract text must be at least 20 characters."),
  playbook: z.array(PlaybookRuleSchema).min(1, "At least one playbook rule is required."),
  forceMode: z.enum(["auto", "deterministic"]).optional(),
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const ExportRequestSchema = z.object({
  analysis: AnalysisResultSchema,
  decisions: z.record(z.string(), ReviewerDecisionSchema),
  format: z.enum(["redline", "clean"]),
});
export type ExportRequest = z.infer<typeof ExportRequestSchema>;
