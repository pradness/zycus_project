# Zycus ClauseGuard — Track B: Contract Redlining Platform

**ClauseGuard** is a zero-scroll, multi-agent **Contract Redlining Workbench** built for the **Zycus Product Intern (AI PM Track)** take-home assignment.

**Live Demo:** [https://zycusproject.vercel.app/](https://zycusproject.vercel.app/) · **Presentation:** [https://zycusproject.vercel.app/ppt](https://zycusproject.vercel.app/ppt) · **Repo:** [github.com/pradness/zycus_project](https://github.com/pradness/zycus_project)

It accepts any commercial contract (MSAs, SaaS Agreements, Vendor Services Agreements, SOWs, Consulting Agreements, NDAs, or Word `.docx` uploads), runs a **5-stage multi-agent orchestration pipeline** with callable deterministic validators, drafts surgical replacement clauses, and explicitly separates confident **Auto-Suggest** fixes from **Human Review** and **Escalate** decisions.

> **Disclaimer:** Simplified, non-binding sample data and outputs for evaluation purposes only — not legal advice.

---

## Workflow (Zero-Scroll Tabbed Experience)

| Stage | Tab | What Happens |
| :---: | :--- | :--- |
| `0` | **Landing** | Platform overview, 5-stage pipeline summary, **Start Redlining** button, and **Inspect Playbook**. Clicking the **ClauseGuard** logo/name in the header returns here anytime. |
| `1` | **Upload** | Vertically split layout: upload `.docx`/`.txt`/`.md` or pick a sample on the left; formatted document preview & raw editor on the right. Clicking **Run Analysis** advances straight to **Trace**. |
| `2` | **Trace** | Connected 5-node pipeline visualizer streaming live Server-Sent Events (SSE) with latency, tool calls, and inspectable JSON output payloads. Auto-advances to **Review** once finished. |
| `3` | **Review Deck** | Slide-by-slide clause workbench with **Document Order ↔ Priority Order** toggle, lane-colored progress rail, Preferred/Fallback & Inline/Split diff views, 4-factor confidence bars, and full keyboard shortcuts. |
| `4` | **Export** | Direct downloads for **Redline Review Report (`.docx`)**, **Clean Accepted Draft (`.docx`)**, and **Pipeline Audit Log (`.json`)**, plus **Back to Review** and **Restart · New Contract**. |

---

## Keyboard Shortcuts (Review Deck)

| Key | Action | Key | Action |
| :--- | :--- | :--- | :--- |
| `←` / `→` | Previous / Next clause slide | `M` | Toggle Reviewer Note input |
| `A` | Accept Preferred redline | `O` | Toggle Document ↔ Priority Order |
| `F` | Use Fallback compromise | `D` | Toggle Inline ↔ Split diff view |
| `C` | Open / toggle Custom Edit (`Esc` cancels) | `V` | Toggle Preferred ↔ Fallback preview |
| `R` | Keep Original (Reject) | `E` | Complete → go to Export tab |

*(Shortcuts automatically ignore keystrokes when typing inside inputs or textareas.)*

---

## Architecture

See [`AGENTS.md`](AGENTS.md) for full agent specs, prompt invariants, tool contracts, and confidence-scoring thresholds.

```text
Contract (.docx / .txt / Paste)  +  Editable Zycus Playbook (PB-01..PB-07)
                                  │
                         POST /api/analyze (SSE)
                                  ▼
  1. Clause Parser Agent      ──►  2. Playbook Matcher Agent  ──►  3. Deterministic Validator Tool
     (MSA/SaaS/NDA/unnumbered)        (0..N rules, carve-out safe)     (thresholds, symmetry, direction)
                                                                                 │
                                                                                 ▼
  Export Engine (.docx/.json) ◄──  5. Confidence & HITL Judge ◄──  4. Redline Drafter Agent
  (Redline + Clean Draft)             (4-factor + LLM↔Tool gate)       (Preferred + Fallback + word diff)
```

---

## Key Engineering Highlights

1. **Generalized Multi-Format LLM Prompts:** Stage 1, 2, and 4 prompts handle arbitrary commercial agreements (`Supplier`/`Client`, `Provider`/`Company`, `Vendor`/`Customer`, `Section`/`Article`/unnumbered prose) — never tuned only to the Northwind sample.
2. **Directional Trap Detection (`PB-01`):** A naive check comparing `3 months <= 12 months` would falsely approve a Vendor capping *only its own* liability at 3 months. ClauseGuard inspects party directionality and consequential-damages symmetry, escalating the clause for human approval.
3. **Control-Test Bug Fix (Stage 2):** Running our Vitest control contract (`COMPLIANT_BASELINE_CONTRACT`) initially flagged 2 false positives because broad keywords matched `"FEES PAID"` inside *Limitation of Liability* and `"damages"` inside *Indemnification*. Context-scoped matchers brought the test suite to **16/16 passing** and **0 false escalations**.
4. **Explicit Uncertainty & HITL Gating:** Out-of-playbook substantive clauses (e.g., Confidentiality, SLA, Audit Rights) and any **Deterministic ↔ LLM disagreement** automatically escalate. Bulk **Accept Auto** skips Escalate and Human Review items.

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

| Env Variable | Default Model | Notes |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | `gemini-2.5-flash` | Auto-detected first |
| `OPENAI_API_KEY` | `gpt-4o-mini` | Auto-detected second |
| `GROQ_API_KEY` | `llama-3.3-70b-versatile` | Auto-detected third |

When no API key is configured (or if an API call times out/fails), ClauseGuard degrades gracefully to its deterministic multi-stage rule engine.

---

## Deployment (Vercel)

1. Push to `main` on GitHub.
2. Import the repository on [Vercel](https://vercel.com) (framework preset: **Next.js**, root directory: `.`).
3. *(Optional)* Add `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `GROQ_API_KEY` in **Project Settings → Environment Variables**.
4. Deploy. All API routes (`/api/health`, `/api/parse-docx`, `/api/analyze`, `/api/export-docx`) run in Node.js runtime out of the box.

---

## Documentation Map

- [`AGENTS.md`](AGENTS.md) — Multi-agent architecture, prompt invariants, tool APIs, and repo conventions.
- [`docs/presentation/deck.html`](docs/presentation/deck.html) — 6-slide presentation deck (arrow keys + Print-to-PDF ready).
