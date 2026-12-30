# Zycus ClauseGuard — Track B: Contract Redlining Agent

A working, multi-agent **Contract Redlining Workbench** built for the **Zycus Product Intern (AI PM Track)** take-home assignment.

Given a counterparty-proposed contract (pasted text, `.docx`/`.txt`/`.md` upload, or one-click sample load) and an editable Zycus standard playbook, **ClauseGuard** runs a **5-stage multi-agent orchestration pipeline** with callable tools, surgical tracked-changes diffs, an explainable **4-factor Confidence & HITL Gate**, and real Word `.docx` export.

> **Disclaimer:** Simplified, non-binding sample data and outputs for evaluation purposes only — not legal advice.

---

## Key Features

- **5-Stage Multi-Agent Pipeline (Live SSE Trace):** Streams real-time status, latency, tool calls, and inspectable JSON payloads for every stage.
- **Editable Playbook Store:** Toggle rules on/off, tweak numeric thresholds live (e.g., change `PB-02` Termination Notice from `30` → `7` days), or add custom rules and re-run immediately.
- **Deterministic + LLM Hybrid Engine:** Auto-detects `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `GROQ_API_KEY` — and gracefully falls back to a full deterministic surgical rule engine when no API key is configured so live demos never crash.
- **Explicit Uncertainty & HITL Gating:** Every clause gets a transparent 4-factor confidence breakdown (Rule Coverage, Extraction Certainty, Validator ↔ LLM Agreement, Legal Clarity) and routes to **Auto-Suggest Ready**, **Human Review Recommended**, **Escalate · Human Required**, or **Compliant**. Bulk *"Accept Auto-Suggested"* intentionally skips HITL and Escalated items.
- **Real `.docx` Upload & Dual Export:** Upload `Zycus_TrackB_Sample_Redlining.docx` directly via Mammoth; export a styled **Redline Review Report (`.docx`)**, a **Clean Accepted Final Draft (`.docx`)**, and a **Full Pipeline Audit Log (`.json`)**.

---

## Architecture

```text
Counterparty Contract (.docx / .txt / Paste)  +  Editable Zycus Playbook (PB-01..PB-07)
                                      │
                             POST /api/analyze (SSE)
                                      ▼
  ┌────────────────────────┐     ┌────────────────────────┐     ┌───────────────────────────┐
  │ 1. Clause Parser Agent │ ──► │ 2. Playbook Matcher    │ ──► │ 3. Deterministic Tool     │
  │ segmentClauses()       │     │ lookupEnabledRules()   │     │ numeric, symmetry &       │
  │ extractMetadata()      │     │ multi-rule & 0-rule    │     │ directional trap checks   │
  └────────────────────────┘     └────────────────────────┘     └───────────────────────────┘
                                                                              │
                                                                              ▼
  ┌────────────────────────┐     ┌────────────────────────┐     ┌───────────────────────────┐
  │ Export Engine (.docx)  │ ◄── │ 5. Confidence & HITL   │ ◄── │ 4. Redline Drafter Agent  │
  │ Redline Report + Clean │     │ 4-factor score + lane  │     │ Preferred + Fallback text │
  │ Final Draft + JSON     │     │ LLM↔Validator conflict │     │ word-level diffEngine()   │
  └────────────────────────┘     └────────────────────────┘     └───────────────────────────┘
```

---

## Subtle Issues Caught on the Track B Sample

1. **Clause 1 (Multi-rule `PB-02` + `PB-03`):** Flags both 7-day termination (< 30 days) *and* 10-day auto-renewal (< 30 days) plus the **omitted** penalty-free cancellation clause.
2. **Clause 2 (`PB-06`):** Flags Net 15 (< Net 30) *and* flags the **2%/month (~24% APR) late fee** as an out-of-playbook commercial term requiring review.
3. **Clause 3 (`PB-01` — Directional Trap!):** The playbook states *"must not exceed 12 months."* A naive literal check (`3 <= 12`) would **falsely pass** a 3-month cap protecting *only the Vendor*! ClauseGuard detects the party directionality + unilateral consequential damages exclusion and escalates to Human Review.
4. **Clause 4 (`PB-05`):** Critical one-sided indemnification violation; proposes balanced mutual + Vendor IP infringement indemnity.
5. **Clause 5 (`PB-04`):** Critical Vendor data ownership & broad product-improvement usage violation; restores Zycus/Customer ownership.
6. **Clause 6 (`PB-07`):** Flags *unnamed* Vendor HQ jurisdiction with medium confidence (`review_recommended`), since domicile and deal context determine the right neutral forum.
7. **Clause 7 (Confidentiality):** Zero matching playbook rules — **never silently approved**. Flagged as Out-of-Playbook for Human Review with optional suggested survival/exclusion language.
8. **Clause 8 (General):** Standard boilerplate — marked **Compliant**.

---

## Two Real Debugging Wins During Build

1. **`PB-01` Liability Cap Directional Ambiguity:** Caught that checking `capMonths <= 12` fails on asymmetric vendor-side caps (`3 months` under-protects Zycus). Added party-scope detection (`vendor_only` vs `mutual`), unilateral consequential damages detection, and an explicit `directionalTrap` penalty into `confidenceJudge.ts`.
2. **Control Contract False Positives in Stage 2:** Running our Vitest suite against `COMPLIANT_BASELINE_CONTRACT` initially returned **2 deviations instead of 0** because broad keywords matched `"FEES PAID"` inside *Limitation of Liability* (`PB-06`), `"damages"` inside *Indemnification* (`PB-01`), and `"except for indemnification"` carve-outs (`PB-05`). Scoping `playbookMatcher.ts` with context-aware rules brought the suite cleanly to **16/16 passing** and **0 false positives**.

---

## Getting Started

```bash
npm install
cp .env.example .env.local   # Optional: add GEMINI_API_KEY, OPENAI_API_KEY, or GROQ_API_KEY
npm run dev                  # http://localhost:3000
```

### Verification Commands

```bash
npm run typecheck
npm test
npm run build
```

### Optional Live LLM Configuration

Set any one of the following in `.env.local` (or Vercel Environment Variables):

| Variable | Default Model |
| :--- | :--- |
| `GEMINI_API_KEY` | `gemini-2.5-flash` |
| `OPENAI_API_KEY` | `gpt-4o-mini` |
| `GROQ_API_KEY` | `llama-3.3-70b-versatile` |

If none are set, ClauseGuard runs in **Deterministic Mode** automatically.

---

## Deployment (Vercel)

1. Push this repository to GitHub.
2. Import the repo on [Vercel](https://vercel.com) (root directory `.`, framework auto-detected as Next.js).
3. *(Optional)* Add `GEMINI_API_KEY` / `OPENAI_API_KEY` / `GROQ_API_KEY` in **Project Settings → Environment Variables**.
4. Deploy — all Node API routes (`/api/health`, `/api/parse-docx`, `/api/analyze`, `/api/export-docx`) work out of the box with zero extra config.

---

## Slide Deck Deliverable

Open [`docs/presentation/deck.html`](docs/presentation/deck.html) in any browser for the **6-slide presentation deck** (use `←`/`→` arrow keys or click **Print / Save PDF**).
