import { z } from "zod";
import { callLlmJson } from "@/tools/llmClient";
import type { ContractMetadata, EngineInfo, ParsedClause } from "@/types/contract";

const LlmMetadataSchema = z.object({
  title: z.string(),
  vendorName: z.string().nullable().optional(),
  customerName: z.string().nullable().optional(),
  effectiveDate: z.string().nullable().optional(),
});

const LlmSegmentSchema = z.object({
  clauses: z.array(
    z.object({
      number: z.string(),
      title: z.string(),
      text: z.string(),
    })
  ),
});

function extractMetadataDeterministic(rawText: string, clauses: ParsedClause[]): ContractMetadata {
  const lines = rawText
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const titleCandidate =
    lines.find((l) => l.length <= 85 && !/^\d+\./.test(l) && /^[A-Z0-9\s&/()-]+$/.test(l)) ??
    lines.find((l) => /agreement|contract|msa|nda|sow|terms|addendum|policy/i.test(l) && l.length <= 95) ??
    "Commercial Agreement";

  const firstClausePos = clauses[0]?.startIndex ?? rawText.length;
  const preamble = rawText
    .slice(0, firstClausePos)
    .replace(titleCandidate, "")
    .trim();

  // Support diverse party labels across MSAs, SaaS, NDAs, Consulting, and Vendor agreements
  const betweenMatch = rawText.match(
    /between\s+([^("]+?)\s*\(\s*"?(?:Vendor|Supplier|Provider|Contractor|Licensor|Consultant|Disclosing Party)"?\s*\)\s+and\s+([^("]+?)\s*\(\s*"?(?:Customer|Client|Buyer|Company|Licensee|Receiving Party)"?\s*\)/i
  );
  const reverseBetweenMatch = rawText.match(
    /between\s+([^("]+?)\s*\(\s*"?(?:Customer|Client|Buyer|Company|Licensee|Receiving Party)"?\s*\)\s+and\s+([^("]+?)\s*\(\s*"?(?:Vendor|Supplier|Provider|Contractor|Licensor|Consultant|Disclosing Party)"?\s*\)/i
  );

  const vendorName = betweenMatch?.[1]?.trim() ?? reverseBetweenMatch?.[2]?.trim();
  const customerName = betweenMatch?.[2]?.trim() ?? reverseBetweenMatch?.[1]?.trim();

  const dateMatch = rawText.match(
    /(?:entered into as of|dated|effective date[:\s]+)\s*([A-Z][a-z]+\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/i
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

  // Match numbered headings like "1. Term.", "Section 1: Term", "ARTICLE I - Term", "1.1 Fees."
  const headerRegex =
    /(?:^|\n)[ \t]*(?:(?:SECTION|ARTICLE)\s+)?(\d{1,2}(?:\.\d+)?|[IVX]{1,4})[.:)-]\s+([A-Z][A-Za-z0-9 &/'’,-]{2,70}?)(?:\.|\n|:)(?:\s+|$)/g;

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
 * Stage 1 Agent: Segments any commercial contract (numbered, Section/Article,
 * or unnumbered prose) into structured clauses and extracts party metadata.
 */
export async function runClauseParserAgent(
  rawText: string,
  engine: EngineInfo
): Promise<ClauseParserOutput> {
  let clauses = segmentClausesDeterministic(rawText);
  const metadata = extractMetadataDeterministic(rawText, clauses);

  if (!engine.llmEnabled) {
    return { metadata, clauses, llmUsed: false };
  }

  let llmUsed = false;

  // If deterministic segmentation found <= 1 clause in a long document, use LLM to segment accurately
  if (clauses.length <= 1 && rawText.length > 350) {
    const segResult = await callLlmJson(
      engine,
      `You are a legal document parser. Split the contract into its logical substantive clauses without dropping, summarizing, or rewriting any wording.
Preserve original text verbatim inside each clause's "text" field.
Respond strictly with JSON: { "clauses": [{ "number": "1", "title": "Short Title", "text": "verbatim clause text" }] }.`,
      `Segment this contract verbatim:\n\n${rawText.slice(0, 12000)}`,
      LlmSegmentSchema,
      15000
    );

    if (segResult.ok && segResult.data && segResult.data.clauses.length > 1) {
      llmUsed = true;
      clauses = segResult.data.clauses.map((c, idx) => ({
        id: `clause-${c.number.replace(/[^a-zA-Z0-9]+/g, "-") || idx + 1}`,
        number: c.number || String(idx + 1),
        title: c.title.trim() || `Section ${idx + 1}`,
        text: c.text.trim(),
        startIndex: idx,
        endIndex: idx + c.text.length,
        charCount: c.text.length,
      }));
    }
  }

  const llmResult = await callLlmJson(
    engine,
    `You extract structured metadata from any commercial contract (MSA, SaaS, Vendor Services, SOW, NDA, Consulting, DPA).
Identify:
- "title": official agreement title (e.g., "Master Services Agreement")
- "vendorName": counterparty providing goods/services (Supplier, Provider, Vendor, Contractor, Licensor, Consultant), or null if unclear
- "customerName": buying/receiving organization (Customer, Client, Buyer, Company, Licensee), or null if unclear
- "effectiveDate": explicit date string, or null if blank/unspecified/placeholder
Never fabricate missing fields — return null.
Respond strictly in JSON: { "title", "vendorName", "customerName", "effectiveDate" }.`,
    `Extract metadata from this contract opening:\n\n${rawText.slice(0, 2400)}`,
    LlmMetadataSchema,
    10000
  );

  if (!llmResult.ok || !llmResult.data) {
    return { metadata: { ...metadata, totalClauses: clauses.length }, clauses, llmUsed };
  }

  return {
    metadata: {
      ...metadata,
      title: llmResult.data.title || metadata.title,
      vendorName: llmResult.data.vendorName ?? metadata.vendorName,
      customerName: llmResult.data.customerName ?? metadata.customerName,
      effectiveDate: llmResult.data.effectiveDate ?? metadata.effectiveDate,
      totalClauses: clauses.length,
    },
    clauses,
    llmUsed: true,
  };
}
