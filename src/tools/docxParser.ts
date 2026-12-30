import mammoth from "mammoth";

export interface ParsedDocumentOutput {
  text: string;
  wordCount: number;
  warnings: string[];
}

/**
 * Extracts clean plain text from an uploaded `.docx` buffer while preserving
 * paragraph boundaries for downstream clause segmentation.
 */
export async function parseDocxBuffer(buffer: Buffer): Promise<ParsedDocumentOutput> {
  const result = await mammoth.extractRawText({ buffer });
  const normalized = result.value
    .replace(/\u00a0/g, " ")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const wordCount = normalized.split(/\s+/).filter(Boolean).length;

  return {
    text: normalized,
    wordCount,
    warnings: result.messages.map((m) => m.message),
  };
}
