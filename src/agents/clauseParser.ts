import { z } from "zod";
import { callLlmJson } from "@/tools/llmClient";
import type { ContractMetadata, EngineInfo, ParsedClause } from "@/types/contract";

const LlmMetadataSchema = z.object({
  title: z.string(),
  vendorName: z.string().nullable().optional(),
  customerName: z.string().nullable().optional(),
  effectiveDate: z.string().nullable().optional(),
});

function extractMetadataDeterministic(rawText: string, clauses: ParsedClause[]): ContractMetadata {
  const lines = rawText
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const titleCandidate =
    lines.find((l) => l.length <= 80 && !/^\d+\./.test(l) && /^[A-Z\s&-]+$/.test(l)) ??
    lines.find((l) => /agreement|contract|msa|nda|terms/i.test(l) && l.length <= 90) ??
    "Commercial Services Agreement";

  const firstClausePos = clauses[0]?.startIndex ?? rawText.length;
  const preamble = rawText
    .slice(0, firstClausePos)
    .replace(titleCandidate, "")
    .trim();

  const betweenMatch = rawText.match(
    /between\s+([^("]+?)\s*\(\s*"?(?:Vendor|Supplier|Provider|Contractor)"?\s*\)\s+and\s+([^("]+?)\s*\(\s*"?(?:Customer|Client|Buyer|Company)"?\s*\)/i
  );
  const reverseBetweenMatch = rawText.match(
    /between\s+([^("]+?)\s*\(\s*"?(?:Customer|Client|Buyer|Company)"?\s*\)\s+and\s+([^("]+?)\s*\(\s*"?(?:Vendor|Supplier|Provider|Contractor)"?\s*\)/i
  );

  const vendorName = betweenMatch?.[1]?.trim() ?? reverseBetweenMatch?.[2]?.trim();
  const customerName = betweenMatch?.[2]?.trim() ?? reverseBetweenMatch?.[1]?.trim();

  const dateMatch = rawText.match(
    /(?:entered into as of|dated|effective date[:\s]+)\s*([A-Z][a-z]+\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})/i
  );

  const wordCount = rawText.split(/\s+/).filter(Boolean).length;

  return {
    title: titleCandidate,
    preamble,
    vendorName: vendorName || undefined,
    customerName: customerName || undefined,
    effectiveDate: dateMatch?.[1]?.trim() || undefined,
    totalClauses: clauses.length,
    wordCount,
  };
}

function segmentClausesDeterministic(rawText: string): ParsedClause[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  const headerRegex = /(?:^|\n)[ \t]*(\d{1,2}(?:\.\d+)?)\.\s+([A-Z][A-Za-z0-9 &/'’,-]{2,65}?)\.(?:\s+|$)/g;

  const matches: Array<{
    number: string;
    title: string;
    headerStart: number;
    bodyStart: number;
  }> = [];

  let match: RegExpExecArray | null;
  while ((match = headerRegex.exec(normalized)) !== null) {
    const leadingNewline = match[0].startsWith("\n") ? 1 : 0;
    const headerStart = match.index + leadingNewline;
    const bodyStart = match.index + match[0].length;
    matches.push({
      number: match[1],
      title: match[2].trim(),
      headerStart,
      bodyStart,
    });
  }

  if (matches.length === 0) {
    // Fallback: split by double newlines for unnumbered contracts
    const blocks = normalized
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter((b) => b.length > 25);

    return blocks.map((block, idx) => {
      const startIndex = normalized.indexOf(block);
      return {
        id: `clause-${idx + 1}`,
        number: String(idx + 1),
        title: `Section ${idx + 1}`,
        text: block,
        startIndex: Math.max(0, startIndex),
        endIndex: Math.max(0, startIndex) + block.length,
        charCount: block.length,
      };
    });
  }

  return matches.map((m, idx) => {
    const nextStart = matches[idx + 1]?.headerStart ?? normalized.length;
    const text = normalized.slice(m.bodyStart, nextStart).trim();
    return {
      id: `clause-${m.number.replace(/\./g, "-")}`,
      number: m.number,
      title: m.title,
      text,
      startIndex: m.headerStart,
      endIndex: nextStart,
      charCount: text.length,
    };
  });
}

export interface ClauseParserOutput {
  metadata: ContractMetadata;
  clauses: ParsedClause[];
  llmUsed: boolean;
}

/**
 * Stage 1 Agent: Segments the raw contract into numbered clauses and extracts
 * structured contract metadata.
 */
export async function runClauseParserAgent(
  rawText: string,
  engine: EngineInfo
): Promise<ClauseParserOutput> {
  const clauses = segmentClausesDeterministic(rawText);
  const metadata = extractMetadataDeterministic(rawText, clauses);

  if (!engine.llmEnabled) {
    return { metadata, clauses, llmUsed: false };
  }

  const llmResult = await callLlmJson(
    engine,
    "You extract metadata from commercial contracts. Return JSON with keys: title, vendorName, customerName, effectiveDate.",
    `Extract metadata from this contract excerpt:\n\n${rawText.slice(0, 1800)}`,
    LlmMetadataSchema,
    8000
  );

  if (!llmResult.ok || !llmResult.data) {
    return { metadata, clauses, llmUsed: false };
  }

  return {
    metadata: {
      ...metadata,
      title: llmResult.data.title || metadata.title,
      vendorName: llmResult.data.vendorName || metadata.vendorName,
      customerName: llmResult.data.customerName || metadata.customerName,
      effectiveDate: llmResult.data.effectiveDate || metadata.effectiveDate,
    },
    clauses,
    llmUsed: true,
  };
}
