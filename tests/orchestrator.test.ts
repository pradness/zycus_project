import { describe, expect, it } from "vitest";
import { runRedliningPipeline } from "@/agents/orchestrator";
import { DEFAULT_PLAYBOOK } from "@/data/defaultPlaybook";
import {
  COMPLIANT_BASELINE_CONTRACT,
  NORTHWIND_SAMPLE_CONTRACT,
} from "@/data/sampleContract";
import type { PipelineTraceEvent } from "@/types/contract";

describe("orchestrator end-to-end", () => {
  it("detects all 6 planted deviations + Clause 7 out-of-playbook on the Northwind sample", async () => {
    const traceEvents: PipelineTraceEvent[] = [];
    const result = await runRedliningPipeline({
      contractText: NORTHWIND_SAMPLE_CONTRACT,
      playbook: DEFAULT_PLAYBOOK,
      forceMode: "deterministic",
      onTrace: (e) => traceEvents.push(e),
    });

    expect(result.engine.provider).toBe("deterministic");
    expect(result.metadata.vendorName).toContain("Northwind");
    expect(result.metadata.customerName).toContain("Zycus");
    expect(result.findings).toHaveLength(8);
    expect(traceEvents.some((t) => t.stage === "confidence_judge" && t.status !== "running")).toBe(
      true
    );

    // Clause 1: Multi-rule PB-02 + PB-03
    const c1 = result.findings.find((f) => f.clauseNumber === "1")!;
    expect(c1.matchedRules.map((r) => r.id).sort()).toEqual(["PB-02", "PB-03"]);
    expect(c1.hasDeviation).toBe(true);
    expect(c1.preferredText).toContain("30 days");
    expect(c1.preferredText.toLowerCase()).toContain("without penalty");

    // Clause 2: PB-06 Net 15 + 2%/mo late fee
    const c2 = result.findings.find((f) => f.clauseNumber === "2")!;
    expect(c2.hasDeviation).toBe(true);
    expect(c2.preferredText).toContain("30 days");
    expect(c2.outOfPlaybookNotes.length).toBeGreaterThan(0);

    // Clause 3: PB-01 Directional Trap escalated
    const c3 = result.findings.find((f) => f.clauseNumber === "3")!;
    expect(c3.hasDeviation).toBe(true);
    expect(c3.severity).toBe("critical");
    expect(c3.confidence.lane).toBe("escalate_human");

    // Clause 4: PB-05 One-sided Indemnity escalated
    const c4 = result.findings.find((f) => f.clauseNumber === "4")!;
    expect(c4.hasDeviation).toBe(true);
    expect(c4.severity).toBe("critical");
    expect(c4.confidence.lane).toBe("escalate_human");

    // Clause 5: PB-04 Data Ownership escalated
    const c5 = result.findings.find((f) => f.clauseNumber === "5")!;
    expect(c5.hasDeviation).toBe(true);
    expect(c5.severity).toBe("critical");
    expect(c5.confidence.lane).toBe("escalate_human");

    // Clause 6: PB-07 Unnamed Vendor HQ -> review_recommended
    const c6 = result.findings.find((f) => f.clauseNumber === "6")!;
    expect(c6.hasDeviation).toBe(true);
    expect(c6.confidence.lane).toBe("review_recommended");

    // Clause 7: Confidentiality -> outOfPlaybook, never silently compliant
    const c7 = result.findings.find((f) => f.clauseNumber === "7")!;
    expect(c7.outOfPlaybook).toBe(true);
    expect(c7.confidence.lane).toBe("escalate_human");

    // Clause 8: General boilerplate -> compliant
    const c8 = result.findings.find((f) => f.clauseNumber === "8")!;
    expect(c8.hasDeviation).toBe(false);
    expect(c8.isBoilerplate).toBe(true);
    expect(c8.confidence.lane).toBe("compliant");
  });

  it("produces zero deviations on the Compliant Baseline control contract", async () => {
    const result = await runRedliningPipeline({
      contractText: COMPLIANT_BASELINE_CONTRACT,
      playbook: DEFAULT_PLAYBOOK,
      forceMode: "deterministic",
    });

    expect(result.summary.clausesWithDeviations).toBe(0);
    expect(result.summary.escalateHumanCount).toBe(0);
    expect(result.summary.overallRiskScore).toBe(0);
    expect(result.findings.every((f) => f.confidence.lane === "compliant")).toBe(true);
  });

  it("updates Clause 1 results dynamically when PB-02 and PB-03 are disabled", async () => {
    const modifiedPlaybook = DEFAULT_PLAYBOOK.map((r) =>
      r.id === "PB-02" || r.id === "PB-03" ? { ...r, enabled: false } : r
    );
    const result = await runRedliningPipeline({
      contractText: NORTHWIND_SAMPLE_CONTRACT,
      playbook: modifiedPlaybook,
      forceMode: "deterministic",
    });
    const c1 = result.findings.find((f) => f.clauseNumber === "1")!;
    expect(c1.matchedRules).toHaveLength(0);
    expect(c1.outOfPlaybook).toBe(true);
  });
});
