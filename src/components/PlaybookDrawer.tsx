"use client";

import { useState } from "react";
import { Plus, RotateCcw, Shield, Trash2, X } from "lucide-react";
import type { PlaybookRule, Severity } from "@/types/contract";

interface PlaybookDrawerProps {
  open: boolean;
  onClose: () => void;
  rules: PlaybookRule[];
  onChangeRules: (next: PlaybookRule[]) => void;
  onResetDefaults: () => void;
  onApplyAndRerun: () => void;
  canRerun: boolean;
}

export function PlaybookDrawer({
  open,
  onClose,
  rules,
  onChangeRules,
  onResetDefaults,
  onApplyAndRerun,
  canRerun,
}: PlaybookDrawerProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("Custom Policy");
  const [newDescription, setNewDescription] = useState("");
  const [newWhy, setNewWhy] = useState("");
  const [newSeverity, setNewSeverity] = useState<Severity>("medium");

  if (!open) return null;

  function updateRule(id: string, patch: Partial<PlaybookRule>) {
    onChangeRules(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function removeRule(id: string) {
    onChangeRules(rules.filter((r) => r.id !== id));
  }

  function handleAddRule() {
    if (!newTitle.trim() || !newDescription.trim()) return;
    const nextNum = rules.length + 1;
    const customRule: PlaybookRule = {
      id: `PB-${String(nextNum).padStart(2, "0")}`,
      title: newTitle.trim(),
      category: newCategory.trim() || "Custom Policy",
      description: newDescription.trim(),
      whyItMatters: newWhy.trim() || "Organization-specific legal or procurement policy requirement.",
      preferredPosition: newDescription.trim(),
      severityDefault: newSeverity,
      enabled: true,
      checkType: "custom",
    };
    onChangeRules([...rules, customRule]);
    setNewTitle("");
    setNewDescription("");
    setNewWhy("");
    setShowAddForm(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
        onClick={onClose}
      />

      {/* Slide-over Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Zycus Standard Playbook
              </h2>
              <p className="text-xs text-slate-500">
                Live rule tool queried by Stage 2 &amp; Stage 3 — edit thresholds &amp; re-run live
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Rule List */}
        <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
          {rules.map((rule) => (
            <div
              key={rule.id}
              className={`rounded-xl border p-4 transition ${
                rule.enabled
                  ? "border-slate-200 bg-white shadow-xs"
                  : "border-slate-200/70 bg-slate-50/80 opacity-65"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) => updateRule(rule.id, { enabled: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                    {rule.id}
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900">{rule.title}</h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-600">
                    {rule.category}
                  </span>
                  {rule.checkType === "custom" && (
                    <button
                      type="button"
                      onClick={() => removeRule(rule.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete custom rule"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-3 space-y-2.5 pl-6">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Rule Standard
                  </label>
                  <textarea
                    value={rule.description}
                    onChange={(e) => updateRule(rule.id, { description: e.target.value })}
                    rows={2}
                    className="mt-1 w-full resize-none rounded-lg border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-400 focus:bg-white focus:outline-none"
                  />
                </div>

                {typeof rule.numericThreshold === "number" && rule.thresholdUnit && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-indigo-50/60 px-3 py-2">
                    <span className="text-[11px] font-medium text-indigo-900">
                      Dynamic Validator Threshold:
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={rule.numericThreshold}
                      onChange={(e) =>
                        updateRule(rule.id, {
                          numericThreshold: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-20 rounded-md border border-indigo-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-indigo-800 focus:border-indigo-500 focus:outline-none"
                    />
                    <span className="font-mono text-xs text-indigo-700">
                      {rule.thresholdUnit}
                    </span>
                  </div>
                )}

                <p className="text-[11px] leading-relaxed text-slate-500">
                  <span className="font-medium text-slate-600">Why it matters:</span>{" "}
                  {rule.whyItMatters}
                </p>
              </div>
            </div>
          ))}

          {/* Add Custom Rule */}
          {showAddForm ? (
            <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-800">
                Add Custom Playbook Rule
              </h4>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Rule title (e.g., Confidentiality Survival)"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-indigo-400 focus:outline-none"
                />
                <select
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value as Severity)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-indigo-400 focus:outline-none"
                >
                  <option value="critical">Severity: Critical</option>
                  <option value="high">Severity: High</option>
                  <option value="medium">Severity: Medium</option>
                  <option value="low">Severity: Low</option>
                </select>
              </div>
              <input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-indigo-400 focus:outline-none"
              />
              <textarea
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Policy requirement (e.g., Confidentiality obligations must survive at least 3 years post-termination.)"
                rows={2}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-indigo-400 focus:outline-none"
              />
              <input
                value={newWhy}
                onChange={(e) => setNewWhy(e.target.value)}
                placeholder="Why it matters (optional)"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-indigo-400 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddRule}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Add Rule
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 py-3 text-xs font-medium text-slate-600 transition hover:border-indigo-400 hover:bg-indigo-50/40 hover:text-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Add Custom Playbook Rule
            </button>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
            >
              Close
            </button>
            {canRerun && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onApplyAndRerun();
                }}
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                Apply &amp; Re-run Pipeline
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
