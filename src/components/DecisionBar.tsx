"use client";

import { useState } from "react";
import { Check, MessageSquare, Pencil, Scale, X } from "lucide-react";
import type { ClauseFinding, DecisionAction, ReviewerDecision } from "@/types/contract";

interface DecisionBarProps {
  finding: ClauseFinding;
  decision?: ReviewerDecision;
  onChangeDecision: (next: ReviewerDecision) => void;
}

export function DecisionBar({
  finding,
  decision,
  onChangeDecision,
}: DecisionBarProps) {
  const currentAction: DecisionAction = decision?.action ?? "pending";
  const [showCustomEditor, setShowCustomEditor] = useState(
    currentAction === "custom_edit"
  );
  const [showNote, setShowNote] = useState(Boolean(decision?.note));
  const [draftCustom, setDraftCustom] = useState(
    decision?.customText || finding.preferredText
  );
  const [draftNote, setDraftNote] = useState(decision?.note || "");

  function setAction(action: DecisionAction, extra?: Partial<ReviewerDecision>) {
    onChangeDecision({
      clauseId: finding.clauseId,
      action,
      customText: extra?.customText ?? decision?.customText,
      note: extra?.note ?? (draftNote.trim() || undefined),
      decidedAt: new Date().toISOString(),
    });
  }

  return (
    <div className="space-y-2.5 border-t border-slate-100 pt-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowCustomEditor(false);
              setAction("accept_preferred");
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              currentAction === "accept_preferred"
                ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            }`}
          >
            <Check className="h-3.5 w-3.5" />
            Accept Preferred
          </button>

          {finding.fallbackText && finding.fallbackText !== finding.preferredText && (
            <button
              type="button"
              onClick={() => {
                setShowCustomEditor(false);
                setAction("accept_fallback");
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                currentAction === "accept_fallback"
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                  : "border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
              Use Fallback
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowCustomEditor((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              currentAction === "custom_edit"
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            Custom Edit
          </button>

          <button
            type="button"
            onClick={() => {
              setShowCustomEditor(false);
              setAction("reject");
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              currentAction === "reject"
                ? "border-rose-600 bg-rose-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            }`}
          >
            <X className="h-3.5 w-3.5" />
            Keep Original
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowNote((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          {draftNote.trim() ? "Edit Reviewer Note" : "Add Note"}
        </button>
      </div>

      {showCustomEditor && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <label className="block text-[11px] font-semibold text-slate-700">
            Custom Negotiated Clause Text
          </label>
          <textarea
            value={draftCustom}
            onChange={(e) => setDraftCustom(e.target.value)}
            rows={4}
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCustomEditor(false)}
              className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setAction("custom_edit", { customText: draftCustom });
                setShowCustomEditor(false);
              }}
              className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Save Custom Edit
            </button>
          </div>
        </div>
      )}

      {showNote && (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            onBlur={() => {
              if (currentAction !== "pending") {
                setAction(currentAction, { note: draftNote.trim() || undefined });
              }
            }}
            placeholder="Add negotiation rationale or escalation note for legal counsel (included in .docx export)…"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none"
          />
        </div>
      )}
    </div>
  );
}
