# AGENTS.md — Zycus ClauseGuard Architecture & Conventions

This document describes the multi-agent architecture, callable tools, prompt invariants, confidence-scoring rules, and contributor conventions for **Zycus ClauseGuard**.

---

## 1. Pipeline Overview (`src/agents/orchestrator.ts`)

Every `POST /api/analyze` call runs 5 ordered stages and streams `PipelineTraceEvent` updates via Server-Sent Events (SSE):

| Step | File | Kind | Responsibility |
| :---: | :--- | :---: | :--- |
| 1 | `src/agents/clauseParser.ts` | Agent | Segments any commercial contract (numbered, `Section`/`Article`, Roman numerals, or unnumbered prose via LLM fallback) and extracts metadata (`title`, `vendorName`, `customerName`, `effectiveDate`). |
| 2 | `src/agents/playbookMatcher.ts` | Agent | Queries the live editable playbook (`lookupEnabledPlaybookRules`) and maps each clause to `0..N` rule IDs. Detects multi-rule clauses and marks non-boilerplate 0-rule clauses as `outOfPlaybook: true`. |
| 3 | `src/tools/deterministicChecks.ts` | Tool | Pure TypeScript policy validators independent of the LLM: numeric duration extraction (digits + word numbers), party-scope directionality, consequential damages symmetry, penalty-free silence, late-fee APR, and unnamed jurisdiction checks. |
| 4 | `src/agents/redlineDrafter.ts` | Agent | Drafts surgical `preferredText` + pragmatic `fallbackText`, concise `rationale`, concrete `businessRisk`, and word-level diffs (`src/tools/diffEngine.ts`). |
| 5 | `src/agents/confidenceJudge.ts` | Agent | Computes a transparent 4-factor confidence score, detects **Deterministic ↔ LLM disagreements**, and assigns the HITL lane. |

---

## 2. Core Tool Contracts (`src/tools/`)

- **`llmClient.ts`**: Pluggable REST adapter (`gemini` → `openai` → `groq` → `deterministic`). Uses native `fetch`, strict timeouts, JSON fence stripping, and Zod schema validation. Always returns `{ ok: false, error }` cleanly on failure so callers degrade gracefully.
- **`deterministicChecks.ts`**: Dynamically reads `rule.numericThreshold` (or falls back to parsing the rule's `description`), so live edits in `PlaybookDrawer` alter validator outcomes immediately without code changes.
- **`diffEngine.ts`**: Uses `diffWords` to emit `{ value, type: "equal" | "added" | "removed" }[]` consumed by both `DiffViewer` and `docxExporter`.
- **`docxParser.ts`**: Mammoth-based `.docx` text extractor normalizing whitespace and smart quotes.
- **`docxExporter.ts`**: `docx`-based builder emitting:
  - **Redline Review Report (`.docx`)**: executive summary table, inline red strikethrough / green underline runs, confidence score, and reviewer notes.
  - **Clean Accepted Final Draft (`.docx`)**: merges accepted `preferred`, `fallback`, or `custom_edit` text while keeping original prose for `pending`/`reject`.

---

## 3. Prompt Engineering Invariants

When modifying prompts in `clauseParser.ts`, `playbookMatcher.ts`, or `redlineDrafter.ts`, preserve these rules so the platform generalizes to **any** contract format:

1. **Contract-Agnostic Terminology**: Never hardcode Northwind or Zycus-specific wording in prompts. Instruct models to preserve the contract's own defined party terms (`Supplier`/`Client`, `Provider`/`Company`, `Vendor`/`Customer`, `Disclosing Party`/`Receiving Party`).
2. **Verbatim Extraction**: Clause segmentation must never summarize, drop, or rewrite clause text. Metadata extraction must return `null` for missing fields rather than fabricating dates or entities.
3. **Obligation Over Cross-Reference**: In `playbookMatcher.ts`, never match rules based solely on incidental references (`"fees paid"` in Liability Cap, `"except for indemnification"` carve-outs, or `"claims, damages"` inside Indemnification).
4. **Directionality First**: In `redlineDrafter.ts`, always evaluate *whose* liability, indemnity, IP right, or termination window is restricted before comparing numeric values.
5. **Silence & Omissions**: Explicitly flag missing protections (e.g., silent cancellation penalty, missing liability carve-outs, minimal confidentiality without survival period, missing good-faith invoice dispute holdback).
6. **Structured JSON Only**: Every LLM call must be validated against a strict Zod schema.

---

## 4. Confidence & HITL Routing Policy (`src/agents/confidenceJudge.ts`)

```text
overall = 0.30 * ruleCoverage
        + 0.25 * extractionCertainty
        + 0.25 * validatorAgreement
        + 0.20 * legalClarity
```

Lane routing thresholds:
- **`compliant`**: No deviation, not out-of-playbook, zero ambiguity flags, zero disagreements.
- **`escalate_human`**: Critical severity, `outOfPlaybook === true`, `disagreementDetected === true`, `directionalTrap === true`, or `overall < 0.55`.
- **`review_recommended`**: `0.55 <= overall < 0.80`, ambiguity flags present, out-of-playbook notes present, or unnamed jurisdiction.
- **`auto_suggest`**: Clear, unambiguous deviation with `overall >= 0.80`, zero ambiguity flags, and validator agreement. Only this lane is eligible for bulk **Accept Auto**.

---

## 5. UI & Repository Conventions

- **Zero-scroll workbench**: Root layout uses `h-dvh overflow-hidden`; internal document, diff, and JSON payload panes scroll independently.
- **Workflow tabs**: `landing` → `upload` → `trace` → `review` (slide-by-slide deck) → `export`. Clicking the Header logo/brand always returns to `landing`.
- **Keyboard shortcuts (`ReviewDeck.tsx`)**: Must always ignore events targeting `INPUT`, `TEXTAREA`, `SELECT`, or `contentEditable` elements.
- **Brand palette**: Deep navy `#0F2942` primary accent on `#F5F5F3` canvas with crisp `zinc-200` hairlines.
- **Never commit secrets**: `.env.local` is ignored by `.gitignore`; `.env.example` documents supported keys.

---

## 6. Required Verification After Changes

```bash
npm run typecheck   # tsc --noEmit
npm test            # vitest run (must keep 100% passing including compliant control test)
npm run build       # next build
```
