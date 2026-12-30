import { z } from "zod";
import { callLlmJson } from "@/tools/llmClient";
import type { ClauseMatch, EngineInfo, ParsedClause, PlaybookRule } from "@/types/contract";

const CHECK_TYPE_KEYWORDS: Record<PlaybookRule["checkType"], RegExp> = {
  liability_cap: /\b(limitation of liability|aggregate liability|total liability|liability cap|consequential damages|indirect, incidental|uncapped liability)\b/i,
  termination_notice: /\b(terminat(?:e|ion)\s+for\s+convenience|terminat(?:e|ion)\b[\s\S]{0,60}written notice|term and termination)\b/i,
  auto_renewal: /\b(auto(?:matic(?:ally)?)?\s+renew|non-renewal|successive\s+\d+|renewal term)\b/i,
  data_ownership: /\b(data ownership|owned by vendor|owned by customer|derivative works|customer data|insights.*platform|improve its products)\b/i,
  indemnification: /\b(indemnif(?:y|ies|ied)|hold harmless|defend.*claims|indemnification obligations)\b/i,
  payment_terms: /\b(payment|invoice|invoiced|net\s*\d+|late payment|accrue interest|fees and payment|billing)\b/i,
  governing_law: /\b(governing law|jurisdiction|construed in accordance|exclusive jurisdiction|courts located)\b/i,
  custom: /$^/,
};

const BOILERPLATE_TITLE_REGEX = /\b(general|miscellaneous|entire agreement|notices|severability|headings|counterparts)\b/i;

/**
 * Callable playbook lookup tool — fetches all currently enabled rules.
 */
export function lookupEnabledPlaybookRules(playbook: PlaybookRule[]): PlaybookRule[] {
  return playbook.filter((rule) => rule.enabled);
}

function matchClauseDeterministic(
  clause: ParsedClause,
  enabledRules: PlaybookRule[]
): ClauseMatch {
  const combined = `${clause.title}\n${clause.text}`;
  const matchedRuleIds: string[] = [];

  for (const rule of enabledRules) {
    if (rule.checkType !== "custom") {
      const pattern = CHECK_TYPE_KEYWORDS[rule.checkType];
      if (pattern.test(combined)) {
        if (rule.checkType === "termination_notice" && !/\bterminat/i.test(combined)) {
          continue;
        }
        if (
          rule.checkType === "indemnification" &&
          !/indemnif/i.test(clause.title) &&
          !/\b(shall (?:mutually |additionally )?indemnify|hold harmless|no indemnification obligations)\b/i.test(
            clause.text
          )
        ) {
          continue;
        }
        if (
          rule.checkType === "liability_cap" &&
          /indemnif/i.test(clause.title) &&
          !/\b(not exceed|consequential damages|aggregate liability|total liability)\b/i.test(
            clause.text
          )
        ) {
          continue;
        }
        matchedRuleIds.push(rule.id);
      }
    } else {
      const keywords = `${rule.title} ${rule.description}`
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 4 && !["shall", "should", "under", "must", "their", "agreement"].includes(w));
      const hitCount = keywords.filter((kw) => combined.toLowerCase().includes(kw)).length;
      if (hitCount >= 2) {
        matchedRuleIds.push(rule.id);
      }
    }
  }

  const isBoilerplate =
    matchedRuleIds.length === 0 &&
    (BOILERPLATE_TITLE_REGEX.test(clause.title) ||
      /\bentire agreement and supersedes\b/i.test(clause.text));

  const outOfPlaybook = matchedRuleIds.length === 0 && !isBoilerplate;

  const matchRationale =
    matchedRuleIds.length > 0
      ? `Mapped to ${matchedRuleIds.length} playbook rule(s): ${matchedRuleIds.join(", ")}.`
      : isBoilerplate
      ? "Standard general/boilerplate provision with no playbook conflict."
      : `Substantive clause ("${clause.title}") has no explicit rule in the active playbook — flagged as Out-of-Playbook for human legal review.`;

  return {
    clauseId: clause.id,
    matchedRuleIds,
    matchRationale,
    isBoilerplate,
    outOfPlaybook,
  };
}

const LlmMatchBatchSchema = z.object({
  matches: z.array(
    z.object({
      clauseId: z.string(),
      matchedRuleIds: z.array(z.string()),
      isBoilerplate: z.boolean().optional(),
      matchRationale: z.string(),
    })
  ),
});

export interface PlaybookMatcherOutput {
  matches: ClauseMatch[];
  enabledRules: PlaybookRule[];
  llmUsed: boolean;
}

/**
 * Stage 2 Agent: Queries the editable playbook store as a callable tool and
 * maps each clause to 0..N rules across any commercial contract format.
 */
export async function runPlaybookMatcherAgent(
  clauses: ParsedClause[],
  playbook: PlaybookRule[],
  engine: EngineInfo
): Promise<PlaybookMatcherOutput> {
  const enabledRules = lookupEnabledPlaybookRules(playbook);
  const deterministicMatches = clauses.map((c) => matchClauseDeterministic(c, enabledRules));

  if (!engine.llmEnabled || enabledRules.length === 0) {
    return { matches: deterministicMatches, enabledRules, llmUsed: false };
  }

  const ruleCatalog = enabledRules
    .map((r) => `- ${r.id} [${r.category}] ${r.title}: ${r.description}`)
    .join("\n");
  const clauseCatalog = clauses
    .map((c) => `[${c.id}] §${c.number} ${c.title}:\n${c.text.slice(0, 700)}`)
    .join("\n\n---\n\n");

  const llmResult = await callLlmJson(
    engine,
    `You are a senior procurement legal analyst mapping clauses from ANY commercial contract (MSA, SaaS, Vendor Services, SOW, Consulting, NDA, DPA) to a company's active contract playbook.

Strict mapping rules:
1. A single clause may legitimately match 0, 1, or MULTIPLE rules (e.g., a combined "Term & Termination" clause may trigger both Termination Notice and Auto-Renewal).
2. Match based on SUBSTANTIVE OBLIGATIONS, never incidental cross-references or boilerplate phrases:
   - Do NOT match Payment Terms just because a Liability Cap says "fees paid".
   - Do NOT match Indemnification just because a Liability Cap says "except for indemnification".
   - Do NOT match Liability Cap just because an Indemnification clause says "claims, damages, liabilities".
3. Never force-match unrelated substantive clauses (e.g., Confidentiality, SLA, Audit Rights, Insurance, Subcontracting, Force Majeure, IP License) if no active playbook rule governs them — return "matchedRuleIds": [] and "isBoilerplate": false so they are safely flagged as Out-of-Playbook.
4. Set "isBoilerplate": true ONLY for standard administrative clauses (Entire Agreement, Counterparts, Headings, Notices, Severability) with zero material commercial or legal exposure.
5. Only output rule IDs that exist verbatim in the provided Active Playbook Rules list.

Respond strictly with JSON:
{ "matches": [{ "clauseId": string, "matchedRuleIds": string[], "isBoilerplate": boolean, "matchRationale": string }] }.`,
    `Active Playbook Rules:\n${ruleCatalog}\n\nContract Clauses:\n${clauseCatalog}`,
    LlmMatchBatchSchema,
    15000
  );

  if (!llmResult.ok || !llmResult.data) {
    return { matches: deterministicMatches, enabledRules, llmUsed: false };
  }

  const validRuleIds = new Set(enabledRules.map((r) => r.id));
  const llmMap = new Map(llmResult.data.matches.map((m) => [m.clauseId, m]));

  // Union deterministic hits with validated LLM hits so neither side misses a critical rule
  const merged = deterministicMatches.map((det) => {
    const llm = llmMap.get(det.clauseId);
    if (!llm) return det;

    const unionIds = Array.from(
      new Set([
        ...det.matchedRuleIds,
        ...llm.matchedRuleIds.filter((id) => validRuleIds.has(id)),
      ])
    );
    const isBoilerplate = unionIds.length === 0 && (det.isBoilerplate || Boolean(llm.isBoilerplate));
    const outOfPlaybook = unionIds.length === 0 && !isBoilerplate;

    return {
      clauseId: det.clauseId,
      matchedRuleIds: unionIds,
      matchRationale: llm.matchRationale || det.matchRationale,
      isBoilerplate,
      outOfPlaybook,
    };
  });

  return { matches: merged, enabledRules, llmUsed: true };
}
