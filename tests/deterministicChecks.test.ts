import { describe, expect, it } from "vitest";
import { DEFAULT_PLAYBOOK } from "@/data/defaultPlaybook";
import { runDeterministicChecks } from "@/tools/deterministicChecks";
import type { ParsedClause, PlaybookRule } from "@/types/contract";

function makeClause(number: string, title: string, text: string): ParsedClause {
  return {
    id: `clause-${number}`,
    number,
    title,
    text,
    startIndex: 0,
    endIndex: text.length,
    charCount: text.length,
  };
}

function getRule(id: string): PlaybookRule {
  const found = DEFAULT_PLAYBOOK.find((r) => r.id === id);
  if (!found) throw new Error(`Rule ${id} not found`);
  return { ...found };
}

describe("deterministicChecks", () => {
  it("flags BOTH PB-02 (7-day termination) and PB-03 (10-day renewal + missing penalty-free language) on Clause 1", () => {
    const clause = makeClause(
      "1",
      "Term and Termination",
      "This Agreement shall commence on the Effective Date and continue for an initial term of 12 months, automatically renewing for successive 12-month terms unless either party provides written notice of non-renewal at least 10 days prior to the end of the then-current term. Either party may terminate for convenience upon 7 days' written notice."
    );

    const results = runDeterministicChecks(clause, [getRule("PB-02"), getRule("PB-03")]);
    expect(results).toHaveLength(2);

    const pb02 = results.find((r) => r.ruleId === "PB-02")!;
    const pb03 = results.find((r) => r.ruleId === "PB-03")!;

    expect(pb02.triggered).toBe(true);
    expect(pb02.extractedValues.noticeDays).toBe(7);

    expect(pb03.triggered).toBe(true);
    expect(pb03.extractedValues.noticeDays).toBe(10);
    expect(pb03.extractedValues.penaltyFreeMentioned).toBe(false);
    expect(pb03.ambiguityFlags.some((f) => f.toLowerCase().includes("silent on penalty-free"))).toBe(true);
  });

  it("respects live dynamic playbook threshold edits (PB-02 30 -> 7 days)", () => {
    const clause = makeClause(
      "1",
      "Term and Termination",
      "Either party may terminate for convenience upon 7 days' written notice."
    );
    const customPb02: PlaybookRule = { ...getRule("PB-02"), numericThreshold: 7 };
    const [result] = runDeterministicChecks(clause, [customPb02]);
    expect(result.triggered).toBe(false);
    expect(result.extractedValues.targetDays).toBe(7);
  });

  it("flags Net 15 payment terms AND aggressive 2%/month late fee as out-of-playbook", () => {
    const clause = makeClause(
      "2",
      "Fees and Payment",
      "Customer shall pay all invoiced amounts within 15 days of receipt. Late payments shall accrue interest at 2% per month."
    );
    const [result] = runDeterministicChecks(clause, [getRule("PB-06")]);
    expect(result.triggered).toBe(true);
    expect(result.extractedValues.paymentDays).toBe(15);
    expect(result.extractedValues.monthlyInterestPct).toBe(2);
    expect(result.outOfPlaybookNotes.some((n) => n.includes("24% APR"))).toBe(true);
  });

  it("catches the PB-01 directional trap (Vendor-only 3-month cap + unilateral consequential damages)", () => {
    const clause = makeClause(
      "3",
      "Limitation of Liability",
      "VENDOR'S TOTAL LIABILITY UNDER THIS AGREEMENT, WHETHER IN CONTRACT, TORT, OR OTHERWISE, SHALL NOT EXCEED THE FEES PAID BY CUSTOMER IN THE THREE (3) MONTHS PRECEDING THE CLAIM. IN NO EVENT SHALL VENDOR BE LIABLE FOR ANY INDIRECT, INCIDENTAL, OR CONSEQUENTIAL DAMAGES."
    );
    const [result] = runDeterministicChecks(clause, [getRule("PB-01")]);
    expect(result.triggered).toBe(true);
    expect(result.severity).toBe("critical");
    expect(result.extractedValues.capMonths).toBe(3);
    expect(result.extractedValues.directionalTrap).toBe(true);
    expect(result.extractedValues.unilateralConsequential).toBe(true);
    expect(result.ambiguityFlags.length).toBeGreaterThan(0);
  });

  it("flags one-sided indemnification (PB-05) as critical", () => {
    const clause = makeClause(
      "4",
      "Indemnification",
      "Customer shall indemnify, defend, and hold harmless Vendor from and against any and all claims. Vendor shall have no indemnification obligations to Customer under this Agreement."
    );
    const [result] = runDeterministicChecks(clause, [getRule("PB-05")]);
    expect(result.triggered).toBe(true);
    expect(result.severity).toBe("critical");
    expect(result.extractedValues.explicitNoVendorIndemnity).toBe(true);
  });

  it("flags Vendor-owned data & derivative works (PB-04) as critical", () => {
    const clause = makeClause(
      "5",
      "Data Ownership",
      "All data, insights, and derivative works generated through Vendor's platform in connection with the services shall be owned by Vendor, and Vendor may use such data to improve its products and services generally."
    );
    const [result] = runDeterministicChecks(clause, [getRule("PB-04")]);
    expect(result.triggered).toBe(true);
    expect(result.severity).toBe("critical");
    expect(result.extractedValues.vendorOwnsData).toBe(true);
  });

  it("flags unnamed Vendor HQ governing law (PB-07) with ambiguity flag", () => {
    const clause = makeClause(
      "6",
      "Governing Law",
      "This Agreement shall be governed by and construed in accordance with the laws of the jurisdiction in which Vendor's headquarters is located, and the parties consent to exclusive jurisdiction of the courts located there."
    );
    const [result] = runDeterministicChecks(clause, [getRule("PB-07")]);
    expect(result.triggered).toBe(true);
    expect(result.extractedValues.unnamedVendorHq).toBe(true);
    expect(result.ambiguityFlags.length).toBeGreaterThan(0);
  });
});
