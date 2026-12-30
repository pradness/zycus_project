import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import type { AnalysisResult, ClauseFinding, ReviewerDecision } from "@/types/contract";

function getLaneLabel(lane: ClauseFinding["confidence"]["lane"]): string {
  switch (lane) {
    case "auto_suggest":
      return "AUTO-SUGGEST READY";
    case "review_recommended":
      return "HUMAN REVIEW RECOMMENDED";
    case "escalate_human":
      return "ESCALATE — HUMAN REQUIRED";
    case "compliant":
      return "COMPLIANT";
  }
}

function getDecisionLabel(decision?: ReviewerDecision): string {
  if (!decision || decision.action === "pending") return "Pending Review";
  switch (decision.action) {
    case "accept_preferred":
      return "Accepted — Preferred Redline";
    case "accept_fallback":
      return "Accepted — Fallback Position";
    case "custom_edit":
      return "Accepted — Custom Reviewer Edit";
    case "reject":
      return "Rejected — Kept Original";
  }
}

function resolveFinalText(finding: ClauseFinding, decision?: ReviewerDecision): string {
  if (!decision || decision.action === "pending" || decision.action === "reject") {
    return finding.originalText;
  }
  if (decision.action === "accept_preferred") {
    return finding.preferredText;
  }
  if (decision.action === "accept_fallback") {
    return finding.fallbackText || finding.preferredText;
  }
  return decision.customText?.trim() || finding.preferredText;
}

function makeCell(text: string, opts?: { bold?: boolean; bg?: string; color?: string }): TableCell {
  return new TableCell({
    shading: opts?.bg ? { type: ShadingType.CLEAR, fill: opts.bg } : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text,
            bold: opts?.bold ?? false,
            color: opts?.color ?? "0F172A",
            size: 18,
            font: "Calibri",
          }),
        ],
      }),
    ],
  });
}

/**
 * Generates a styled Track-Changes-style Word `.docx` Redline Report
 * containing an executive summary, rule compliance table, inline red/green
 * diff runs, confidence breakdown, and reviewer decisions.
 */
export async function buildRedlineReportDocx(
  analysis: AnalysisResult,
  decisions: Record<string, ReviewerDecision>
): Promise<Buffer> {
  const children: Array<Paragraph | Table> = [];

  children.push(
    new Paragraph({
      text: "ZYCUS CLAUSEGUARD — CONTRACT REDLINE REPORT",
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${analysis.metadata.title}  |  Generated: ${new Date(analysis.analyzedAt).toLocaleString()}  |  Engine: ${analysis.engine.provider.toUpperCase()} (${analysis.engine.model})`,
          size: 18,
          color: "475569",
        }),
      ],
      spacing: { after: 240 },
    })
  );

  // Executive Summary KPI Table
  const summaryTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell("Total Clauses", { bold: true, bg: "F1F5F9" }),
          makeCell("Deviations Flagged", { bold: true, bg: "F1F5F9" }),
          makeCell("Escalate (HITL)", { bold: true, bg: "FEF2F2", color: "991B1B" }),
          makeCell("Review Recommended", { bold: true, bg: "FFFBEB", color: "92400E" }),
          makeCell("Auto-Suggest Ready", { bold: true, bg: "ECFDF5", color: "065F46" }),
          makeCell("Risk Score", { bold: true, bg: "F1F5F9" }),
        ],
      }),
      new TableRow({
        children: [
          makeCell(String(analysis.summary.totalClauses), { bold: true }),
          makeCell(String(analysis.summary.clausesWithDeviations), { bold: true }),
          makeCell(String(analysis.summary.escalateHumanCount), { bold: true, color: "DC2626" }),
          makeCell(String(analysis.summary.reviewRecommendedCount), { bold: true, color: "D97706" }),
          makeCell(String(analysis.summary.autoSuggestCount), { bold: true, color: "059669" }),
          makeCell(`${analysis.summary.overallRiskScore}/100`, { bold: true }),
        ],
      }),
    ],
  });
  children.push(summaryTable);

  children.push(
    new Paragraph({
      text: "Clause-by-Clause Redline Review",
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 320, after: 160 },
    })
  );

  for (const finding of analysis.findings) {
    const decision = decisions[finding.clauseId];
    const confPct = Math.round(finding.confidence.overall * 100);
    const rulesStr =
      finding.matchedRules.length > 0
        ? finding.matchedRules.map((r) => `${r.id}: ${r.title}`).join(" | ")
        : finding.outOfPlaybook
        ? "No matching playbook rule (Out-of-Playbook)"
        : "Standard boilerplate";

    children.push(
      new Paragraph({
        text: `${finding.clauseNumber}. ${finding.clauseTitle}`,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 220, after: 80 },
        border: {
          bottom: { color: "CBD5E1", space: 4, style: BorderStyle.SINGLE, size: 6 },
        },
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({ text: "Lane: ", bold: true, size: 18 }),
          new TextRun({
            text: getLaneLabel(finding.confidence.lane),
            bold: true,
            size: 18,
            color:
              finding.confidence.lane === "escalate_human"
                ? "DC2626"
                : finding.confidence.lane === "review_recommended"
                ? "D97706"
                : finding.confidence.lane === "auto_suggest"
                ? "059669"
                : "0284C7",
          }),
          new TextRun({ text: `   |   Severity: ${finding.severity.toUpperCase()}`, size: 18, color: "334155" }),
          new TextRun({ text: `   |   Confidence: ${confPct}%`, size: 18, color: "334155" }),
        ],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({ text: "Playbook Mapping: ", bold: true, size: 18 }),
          new TextRun({ text: rulesStr, size: 18, color: "475569" }),
        ],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({ text: "Finding: ", bold: true, size: 18 }),
          new TextRun({ text: finding.issueHeadline, size: 18 }),
        ],
      })
    );

    if (finding.hasDeviation && finding.diffTokens.length > 0) {
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 40 },
          children: [new TextRun({ text: "Inline Redline Diff:", bold: true, size: 18, color: "1E293B" })],
        }),
        new Paragraph({
          spacing: { after: 100 },
          shading: { type: ShadingType.CLEAR, fill: "F8FAFC" },
          children: finding.diffTokens.map((token) => {
            if (token.type === "removed") {
              return new TextRun({
                text: token.value,
                strike: true,
                color: "B91C1C",
                size: 19,
                shading: { type: ShadingType.CLEAR, fill: "FEE2E2" },
              });
            }
            if (token.type === "added") {
              return new TextRun({
                text: token.value,
                underline: {},
                color: "047857",
                size: 19,
                shading: { type: ShadingType.CLEAR, fill: "D1FAE5" },
              });
            }
            return new TextRun({ text: token.value, size: 19, color: "1E293B" });
          }),
        })
      );
    } else {
      children.push(
        new Paragraph({
          spacing: { after: 80 },
          children: [new TextRun({ text: finding.originalText, size: 19, color: "334155" })],
        })
      );
    }

    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({ text: "Rationale: ", bold: true, size: 18 }),
          new TextRun({ text: finding.rationale, size: 18, color: "334155" }),
        ],
      }),
      new Paragraph({
        spacing: { after: 120 },
        children: [
          new TextRun({ text: "Reviewer Decision: ", bold: true, size: 18 }),
          new TextRun({ text: getDecisionLabel(decision), size: 18, color: "4F46E5", bold: true }),
          ...(decision?.note
            ? [new TextRun({ text: `  —  Note: ${decision.note}`, size: 18, italics: true, color: "475569" })]
            : []),
        ],
      })
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  return await Packer.toBuffer(doc);
}

/**
 * Generates a clean, ready-to-send Word `.docx` contract incorporating all
 * accepted redlines (preferred, fallback, or custom edits).
 */
export async function buildCleanDraftDocx(
  analysis: AnalysisResult,
  decisions: Record<string, ReviewerDecision>
): Promise<Buffer> {
  const children: Paragraph[] = [
    new Paragraph({
      text: analysis.metadata.title.toUpperCase(),
      alignment: AlignmentType.CENTER,
      heading: HeadingLevel.TITLE,
      spacing: { after: 200 },
    }),
  ];

  if (analysis.metadata.preamble.trim()) {
    children.push(
      new Paragraph({
        text: analysis.metadata.preamble.trim(),
        spacing: { after: 200 },
      })
    );
  }

  for (const finding of analysis.findings) {
    const decision = decisions[finding.clauseId];
    const finalText = resolveFinalText(finding, decision);
    children.push(
      new Paragraph({
        spacing: { before: 140, after: 100 },
        children: [
          new TextRun({
            text: `${finding.clauseNumber}. ${finding.clauseTitle}. `,
            bold: true,
            size: 22,
          }),
          new TextRun({
            text: finalText,
            size: 22,
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      spacing: { before: 320, after: 60 },
      border: { top: { color: "CBD5E1", space: 6, style: BorderStyle.SINGLE, size: 6 } },
      children: [
        new TextRun({
          text: "Draft generated by Zycus ClauseGuard based on reviewer decisions. Non-binding sample output; final legal counsel review required prior to execution.",
          italics: true,
          size: 16,
          color: "64748B",
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  return await Packer.toBuffer(doc);
}
