"use client";

import {
  ArrowRight,
  BookOpen,
  FileDiff,
  GitBranch,
  Keyboard,
  ShieldCheck,
} from "lucide-react";

interface LandingViewProps {
  onStart: () => void;
  onOpenPlaybook: () => void;
  activeRuleCount: number;
}

export function LandingView({
  onStart,
  onOpenPlaybook,
  activeRuleCount,
}: LandingViewProps) {
  return (
    <div className="h-full min-h-0 overflow-y-auto bg-[#F5F5F3]">
      <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col justify-between gap-10 px-6 py-8 lg:px-12 lg:py-10">
        <div className="my-auto flex flex-col gap-10">
        {/* Top Hero */}
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] font-medium text-zinc-600">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Zycus Product Intern Assignment · Track B Redlining Agent
            </div>

            <h1 className="text-4xl font-semibold tracking-tight text-zinc-900 sm:text-5xl sm:leading-[1.08]">
              Contract redlining built for{" "}
              <span className="text-[#0F2942]">auditable judgment</span>, not blind AI edits.
            </h1>

            <p className="max-w-xl text-[15px] leading-relaxed text-zinc-600">
              ClauseGuard reviews counterparty contracts against your live playbook using a
              5-stage multi-agent pipeline. It pairs LLM reasoning with deterministic policy
              validators, drafts surgical replacement language, and routes uncertain clauses
              to human review instead of silently approving them.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStart}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#173B5E]"
              >
                Start Redlining
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onOpenPlaybook}
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
              >
                <BookOpen className="h-4 w-4" />
                Inspect Playbook ({activeRuleCount} rules)
              </button>
            </div>
          </div>

          {/* Right: Architectural Pipeline Preview Card */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs lg:col-span-5">
            <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                Pipeline Overview
              </span>
              <span className="font-mono text-[10px] text-zinc-400">5 stages · SSE trace</span>
            </div>

            <ol className="space-y-3">
              {[
                { n: "01", title: "Clause Parser Agent", desc: "Segments MSAs, SaaS, SOWs, NDAs & Word docs verbatim" },
                { n: "02", title: "Playbook Matcher Agent", desc: "Multi-rule mapping + flags out-of-playbook clauses" },
                { n: "03", title: "Deterministic Validator", desc: "Checks thresholds, party symmetry & directional traps", tool: true },
                { n: "04", title: "Redline Drafter Agent", desc: "Preferred & fallback clauses with word-level diffs" },
                { n: "05", title: "Confidence & HITL Judge", desc: "4-factor score + LLM↔Validator conflict escalation" },
              ].map((step) => (
                <li
                  key={step.n}
                  className="flex items-start gap-3 rounded-lg border border-zinc-100 bg-zinc-50/70 px-3 py-2.5"
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[10px] font-semibold ${
                      step.tool
                        ? "bg-sky-100 text-sky-800"
                        : "bg-[#0F2942] text-white"
                    }`}
                  >
                    {step.n}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900">{step.title}</div>
                    <div className="text-[11px] text-zinc-500">{step.desc}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Bottom 3 Pillars */}
        <div className="grid gap-4 border-t border-zinc-200 pt-7 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <GitBranch className="h-4 w-4 text-[#0F2942]" />
            <h3 className="text-xs font-semibold text-zinc-900">Multi-Agent &amp; Live Trace</h3>
            <p className="text-[11.5px] leading-relaxed text-zinc-500">
              Every tool call, timing, and JSON payload is inspectable before review.
            </p>
          </div>
          <div className="space-y-1">
            <ShieldCheck className="h-4 w-4 text-[#0F2942]" />
            <h3 className="text-xs font-semibold text-zinc-900">Explicit Uncertainty</h3>
            <p className="text-[11.5px] leading-relaxed text-zinc-500">
              Separates safe Auto-Suggest fixes from Escalate and Human Review lanes.
            </p>
          </div>
          <div className="space-y-1">
            <Keyboard className="h-4 w-4 text-[#0F2942]" />
            <h3 className="text-xs font-semibold text-zinc-900">Keyboard-First Slides</h3>
            <p className="text-[11.5px] leading-relaxed text-zinc-500">
              Navigate clauses with arrows and decide instantly via A / F / C / R shortcuts.
            </p>
          </div>
          <div className="space-y-1">
            <FileDiff className="h-4 w-4 text-[#0F2942]" />
            <h3 className="text-xs font-semibold text-zinc-900">Real Word Round-Trip</h3>
            <p className="text-[11.5px] leading-relaxed text-zinc-500">
              Upload `.docx` contracts and export tracked Redline Reports + Clean Drafts.
            </p>
          </div>
        </div>
      </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/80 pt-4 text-[11px] text-zinc-400">
          <span>ClauseGuard · Zycus Legal Ops Prototype</span>
          <span>Simplified sample data for evaluation — not legal advice</span>
        </footer>
      </div>
    </div>
  );
}
