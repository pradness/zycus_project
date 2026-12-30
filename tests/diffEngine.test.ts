import { describe, expect, it } from "vitest";
import { computeWordDiff, countDiffChanges } from "@/tools/diffEngine";

describe("diffEngine", () => {
  it("returns a single equal token when texts are identical", () => {
    const tokens = computeWordDiff("Net 30 days.", "Net 30 days.");
    expect(tokens).toEqual([{ value: "Net 30 days.", type: "equal" }]);
    expect(countDiffChanges(tokens)).toEqual({ added: 0, removed: 0 });
  });

  it("identifies word-level removals and additions accurately", () => {
    const tokens = computeWordDiff(
      "terminate for convenience upon 7 days' written notice.",
      "terminate for convenience upon 30 days' written notice."
    );
    expect(tokens.some((t) => t.type === "removed" && t.value.includes("7"))).toBe(true);
    expect(tokens.some((t) => t.type === "added" && t.value.includes("30"))).toBe(true);
    const counts = countDiffChanges(tokens);
    expect(counts.added).toBeGreaterThanOrEqual(1);
    expect(counts.removed).toBeGreaterThanOrEqual(1);
  });
});
