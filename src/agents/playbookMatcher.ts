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
        // Avoid falsely matching PB-02 on a clause that ONLY mentions renewal/payment without termination
        if (rule.checkType === "termination_notice" && !/\bterminat/i.test(combined)) {
          continue;
        }
        // Avoid falsely matching PB-05 on liability carve-outs ("except for indemnification")
        if (
          rule.checkType === "indemnification" &&
          !/indemnif/i.test(clause.title) &&
          !/\b(shall (?:mutually |additionally )?indemnify|hold harmless|no indemnification obligations)\b/i.test(
            clause.text
          )
        ) {
          continue;
        }
        // Avoid falsely matching PB-01 on Indemnification boilerplate ("claims, damages, liabilities")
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
 * maps each clause to 0..N rules (supporting multi-rule clauses and explicitly
 * flagging out-of-playbook clauses rather than silently skipping them).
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
    .map((r) => `- ${r.id} (${r.title}): ${r.description}`)
    .join("\n");
  const clauseCatalog = clauses
    .map((c) => `[${c.id}] ${c.number}. ${c.title}: ${c.text.slice(0, 400)}`)
    .join("\n\n");

  const llmResult = await callLlmJson(
    engine,
    `You map contract clauses to applicable company playbook rules. A clause may match 0, 1, or multiple rules. Never force-match unrelated clauses (e.g., Confidentiality with no rule MUST return []). Respond in JSON: { "matches": [{ "clauseId", "matchedRuleIds", "matchRationale" }] }.`,
    `Active Playbook Rules:\n${ruleCatalog}\n\nContract Clauses:\n${clauseCatalog}`,
    LlmMatchBatchSchema,
    12000
  );

  if (!llmResult.ok || !llmResult.data) {
    return { matches: deterministicMatches, enabledRules, llmUsed: false };
  }

  const validRuleIds = new Set(enabledRules.map((r) => r.id));
  const llmMap = new Map(llmResult.data.matches.map((m) => [m.clauseId, m]));

  // Union deterministic matches + validated LLM matches so neither misses critical rules
  const merged = deterministicMatches.map((det) => {
    const llm = llmMap.get(det.clauseId);
    if (!llm) return det;

    const unionIds = Array.from(
      new Set([
        ...det.matchedRuleIds,
        ...llm.matchedRuleIds.filter((id) => validRuleIds.has(id)),
      ])
    );
    const outOfPlaybook = unionIds.length === 0 && !det.isBoilerplate;

    return {
      clauseId: det.clauseId,
      matchedRuleIds: unionIds,
      matchRationale: llm.matchRationale || det.matchRationale,
      isBoilerplate: det.isBoilerplate,
      outOfPlaybook,
    };
  });

  return { matches: merged, enabledRules, llmUsed: true };
}
