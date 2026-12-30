"use client";

import { useState } from "react";
import { Plus, RotateCcw, Scale, Trash2, X } from "lucide-react";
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
      whyItMatters:
        newWhy.trim() || "Organization-specific legal or procurement policy requirement.",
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
      <div
        className="fixed inset-0 bg-zinc-900/35 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-zinc-200 bg-white shadow-2xl">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0F2942] text-white">
              <Scale className="h-3.5 w-3.5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">
                Zycus Standard Playbook
              </h2>
              <p className="text-[11px] text-zinc-500">
                Edit thresholds or toggle rules, then re-run
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#F5F5F3] p-4">
          {rules.map((rule) => (
            <div
              key={rule.id}
              className={`rounded-lg border p-3.5 transition ${
                rule.enabled
                  ? "border-zinc-200 bg-white"
                  : "border-zinc-200/70 bg-zinc-100/70 opacity-65"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) => updateRule(rule.id, { enabled: e.target.checked })}
                    className="h-3.5 w-3.5 rounded border-zinc-300 text-[#0F2942] focus:ring-[#0F2942]"
                  />
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-700">
                    {rule.id}
                  </span>
                  <h3 className="text-xs font-semibold text-zinc-900">{rule.title}</h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-medium text-zinc-400">
                    {rule.category}
                  </span>
                  {rule.checkType === "custom" && (
                    <button
                      type="button"
                      onClick={() => removeRule(rule.id)}
                      className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2.5 space-y-2 pl-5.5">
                <textarea
                  value={rule.description}
                  onChange={(e) => updateRule(rule.id, { description: e.target.value })}
                  rows={2}
                  className="w-full resize-none rounded-md border border-zinc-200 bg-zinc-50/70 px-2.5 py-1.5 text-[11.5px] leading-snug text-zinc-800 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                />

                {typeof rule.numericThreshold === "number" && rule.thresholdUnit && (
                  <div className="flex items-center gap-2 text-[11px] text-zinc-600">
                    <span>Threshold:</span>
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
                      className="w-16 rounded border border-zinc-300 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-[#0F2942] tabular-nums focus:border-[#0F2942] focus:outline-none"
                    />
                    <span className="font-mono text-[11px] text-zinc-500">
                      {rule.thresholdUnit}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}

          {showAddForm ? (
            <div className="space-y-2.5 rounded-lg border border-zinc-300 bg-white p-3.5">
              <div className="text-[11px] font-semibold text-zinc-800">
                New Custom Rule
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Rule title"
                  className="rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs focus:border-[#0F2942] focus:outline-none"
                />
                <select
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value as Severity)}
                  className="rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs focus:border-[#0F2942] focus:outline-none"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category"
                className="w-full rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs focus:border-[#0F2942] focus:outline-none"
              />
              <textarea
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Policy requirement..."
                rows={2}
                className="w-full rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs focus:border-[#0F2942] focus:outline-none"
              />
              <input
                value={newWhy}
                onChange={(e) => setNewWhy(e.target.value)}
                placeholder="Why it matters (optional)"
                className="w-full rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs focus:border-[#0F2942] focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded px-2.5 py-1 text-xs text-zinc-600 hover:bg-zinc-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddRule}
                  className="rounded-md bg-[#0F2942] px-3 py-1 text-xs font-medium text-white hover:bg-[#173B5E]"
                >
                  Add
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-zinc-300 bg-white/70 py-2.5 text-xs font-medium text-zinc-600 hover:border-[#0F2942] hover:text-[#0F2942]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Custom Rule
            </button>
          )}
        </div>

        <div className="flex h-14 shrink-0 items-center justify-between border-t border-zinc-200 bg-white px-5">
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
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
                className="rounded-md bg-[#0F2942] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#173B5E]"
              >
                Apply &amp; Re-run
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
