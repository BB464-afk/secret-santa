"use client";

import { useState } from "react";
import { Plus, RotateCcw, Save } from "lucide-react";
import { DEFAULT_MESSAGE_TEMPLATE } from "@/lib/constants";
import type { EventConfig, GiftCategory } from "@/lib/types";
import { useToast } from "@/components/ui/ToastProvider";

interface EventSettingsSectionProps {
  event: EventConfig;
  categories: GiftCategory[];
  onRefresh: () => Promise<void>;
}

export function EventSettingsSection({
  event,
  categories,
  onRefresh,
}: EventSettingsSectionProps) {
  const { showToast } = useToast();

  const [name, setName] = useState(event.name);
  const [eventDate, setEventDate] = useState(event.eventDate);
  const [timezone, setTimezone] = useState(event.timezone);
  const [budgetStr, setBudgetStr] = useState(
    event.giftBudgetInr ? String(event.giftBudgetInr) : ""
  );
  const [deadlineStr, setDeadlineStr] = useState(
    event.submissionDeadline ? event.submissionDeadline.slice(0, 16) : ""
  );
  const [registrationOpen, setRegistrationOpen] = useState(
    event.registrationOpen
  );
  const [editingOpen, setEditingOpen] = useState(event.editingOpen);
  const [invitedOnlyMode, setInvitedOnlyMode] = useState(event.invitedOnlyMode);
  const [instructions, setInstructions] = useState(event.instructions);
  const [messageTemplate, setMessageTemplate] = useState(event.messageTemplate);
  const [savingSettings, setSavingSettings] = useState(false);

  // New Category form
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const parsedBudget = budgetStr.trim()
        ? Number.parseInt(budgetStr.trim(), 10)
        : null;
      if (budgetStr.trim() && (Number.isNaN(parsedBudget) || (parsedBudget ?? 0) <= 0)) {
        showToast({
          variant: "error",
          title: "Invalid gift budget",
          description: "Enter a positive number in INR or leave blank.",
        });
        return;
      }

      const submissionDeadline = deadlineStr.trim()
        ? new Date(`${deadlineStr.trim()}:00+05:30`).toISOString()
        : null;

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          eventDate,
          timezone,
          giftBudgetInr: parsedBudget,
          submissionDeadline,
          registrationOpen,
          editingOpen,
          invitedOnlyMode,
          instructions,
          messageTemplate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Could not save settings",
          description: data.error || "Check values and try again.",
        });
        return;
      }

      await onRefresh();
      showToast({
        variant: "success",
        title: "Event settings saved",
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setCreatingCat(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCatName.trim(),
          description: newCatDesc.trim(),
          iconKey: "gift",
          sortOrder: categories.length + 1,
          active: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Could not add category",
          description: data.error || "Try again.",
        });
        return;
      }
      setNewCatName("");
      setNewCatDesc("");
      await onRefresh();
      showToast({
        variant: "success",
        title: "Gift category added",
      });
    } finally {
      setCreatingCat(false);
    }
  };

  const toggleCategoryActive = async (cat: GiftCategory) => {
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoryId: cat.id,
        patch: { active: !cat.active },
      }),
    });
    if (res.ok) {
      await onRefresh();
      showToast({
        variant: "success",
        title: `${cat.name} ${cat.active ? "hidden" : "activated"}`,
      });
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#123C2D]">
          Event Settings &amp; Categories
        </h1>
        <p className="text-sm text-[#10221C]/70">
          Configure event schedule, INR budget, registration controls, message
          template, and gift categories.
        </p>
      </div>

      {/* Main Event Config Form */}
      <form
        onSubmit={handleSaveSettings}
        className="space-y-5 rounded-2xl border border-[#D4AF37]/35 bg-white p-6 shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="cfg-name" className="mb-1 block text-xs font-bold text-[#123C2D]">
              Event Name
            </label>
            <input
              id="cfg-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/20 px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="cfg-date" className="mb-1 block text-xs font-bold text-[#123C2D]">
              Event Date
            </label>
            <input
              id="cfg-date"
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/20 px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="cfg-tz" className="mb-1 block text-xs font-bold text-[#123C2D]">
              Timezone
            </label>
            <input
              id="cfg-tz"
              type="text"
              required
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/20 px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="cfg-budget" className="mb-1 block text-xs font-bold text-[#123C2D]">
              Gift Budget in INR (optional)
            </label>
            <input
              id="cfg-budget"
              type="text"
              inputMode="numeric"
              value={budgetStr}
              onChange={(e) => setBudgetStr(e.target.value)}
              placeholder="Leave blank if no fixed budget"
              className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/20 px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="cfg-deadline" className="mb-1 block text-xs font-bold text-[#123C2D]">
              Submission Deadline (IST, optional)
            </label>
            <input
              id="cfg-deadline"
              type="datetime-local"
              value={deadlineStr}
              onChange={(e) => setDeadlineStr(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/20 px-3 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 rounded-xl bg-[#FFF8ED] p-4 text-xs font-semibold text-[#123C2D]">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={registrationOpen}
              onChange={(e) => setRegistrationOpen(e.target.checked)}
              className="h-4 w-4 accent-[#123C2D]"
            />
            Registration Open (New Submissions)
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={editingOpen}
              onChange={(e) => setEditingOpen(e.target.checked)}
              className="h-4 w-4 accent-[#123C2D]"
            />
            Employee Response Editing Open
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={invitedOnlyMode}
              onChange={(e) => setInvitedOnlyMode(e.target.checked)}
              className="h-4 w-4 accent-[#123C2D]"
            />
            Invited-Employees-Only Mode
          </label>
        </div>

        <div>
          <label htmlFor="cfg-instr" className="mb-1 block text-xs font-bold text-[#123C2D]">
            Event Instructions (shown to employees)
          </label>
          <textarea
            id="cfg-instr"
            rows={2}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="w-full rounded-xl border border-[#123C2D]/20 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="cfg-tpl" className="text-xs font-bold text-[#123C2D]">
              Personalized Message Template
            </label>
            <button
              type="button"
              onClick={() => setMessageTemplate(DEFAULT_MESSAGE_TEMPLATE)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#A61B29] hover:underline"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset to Default Template
            </button>
          </div>
          <p className="mb-2 text-[11px] text-[#10221C]/65">
            Available placeholders:{" "}
            <code>[Secret Santa Name]</code>, <code>[Recipient Name]</code>,{" "}
            <code>[Gift Preferences Section]</code>,{" "}
            <code>[Additional Notes Section]</code>,{" "}
            <code>[Wishlist Links Section]</code>, <code>[Event Date]</code>,{" "}
            <code>[Gift Budget Section]</code>.
          </p>
          <textarea
            id="cfg-tpl"
            rows={9}
            value={messageTemplate}
            onChange={(e) => setMessageTemplate(e.target.value)}
            className="w-full rounded-xl border border-[#123C2D]/20 px-3 py-2 font-mono text-xs"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#123C2D] px-5 py-2 text-sm font-semibold text-[#FFF8ED] hover:bg-[#10221C] disabled:opacity-50"
          >
            <Save className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
            <span>{savingSettings ? "Saving..." : "Save Event Settings"}</span>
          </button>
        </div>
      </form>

      {/* Gift Category Management */}
      <section className="space-y-4 rounded-2xl border border-[#D4AF37]/35 bg-white p-6 shadow-sm">
        <h2 className="font-display text-xl font-bold text-[#123C2D]">
          Gift Categories ({categories.length})
        </h2>

        <form onSubmit={handleCreateCategory} className="grid gap-3 sm:grid-cols-12">
          <input
            type="text"
            aria-label="New category name"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="New category name..."
            className="min-h-[42px] rounded-xl border border-[#123C2D]/20 px-3 text-sm sm:col-span-4"
          />
          <input
            type="text"
            aria-label="New category description"
            value={newCatDesc}
            onChange={(e) => setNewCatDesc(e.target.value)}
            placeholder="Short description..."
            className="min-h-[42px] rounded-xl border border-[#123C2D]/20 px-3 text-sm sm:col-span-5"
          />
          <button
            type="submit"
            disabled={creatingCat || !newCatName.trim()}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#123C2D] px-4 text-xs font-semibold text-[#FFF8ED] disabled:opacity-50 sm:col-span-3"
          >
            <Plus className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
            <span>Add Category</span>
          </button>
        </form>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
                cat.active
                  ? "border-[#123C2D]/15 bg-[#FFF8ED]/60"
                  : "border-gray-200 bg-gray-50 opacity-65"
              }`}
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-[#123C2D]">
                  {cat.name}
                </p>
                <p className="truncate text-[11px] text-[#10221C]/65">
                  {cat.description || "No description"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleCategoryActive(cat)}
                className={`shrink-0 rounded-lg px-2.5 py-1 font-semibold ${
                  cat.active
                    ? "bg-[#123C2D] text-[#FFF8ED]"
                    : "border border-[#123C2D]/25 bg-white text-[#123C2D]"
                }`}
              >
                {cat.active ? "Active" : "Hidden"}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
