import { diffWords } from "diff";
import type { DiffToken } from "@/types/contract";

/**
 * Computes word-level inline redline tokens between the original clause text
 * and the proposed replacement language.
 */
export function computeWordDiff(original: string, proposed: string): DiffToken[] {
  if (original.trim() === proposed.trim()) {
    return [{ value: original, type: "equal" }];
  }

  const changes = diffWords(original, proposed);
  return changes.map((part) => ({
    value: part.value,
    type: part.added ? "added" : part.removed ? "removed" : "equal",
  }));
}

export function countDiffChanges(tokens: DiffToken[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const token of tokens) {
    const words = token.value.trim().split(/\s+/).filter(Boolean).length;
    if (token.type === "added") added += words;
    if (token.type === "removed") removed += words;
  }
  return { added, removed };
}
