"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserX,
} from "lucide-react";
import type { EmployeeImportPreview } from "@/lib/csv-import";
import type { Employee } from "@/lib/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";

interface EmployeeMasterSectionProps {
  employees: Employee[];
  departments: string[];
  onRefresh: () => Promise<void>;
}

export function EmployeeMasterSection({
  employees,
  departments,
  onRefresh,
}: EmployeeMasterSectionProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [invitedFilter, setInvitedFilter] = useState<"all" | "invited" | "uninvited">("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Add / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [employeeCode, setEmployeeCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [active, setActive] = useState(true);
  const [invited, setInvited] = useState(true);
  const [saving, setSaving] = useState(false);

  // Import state
  const [importPreview, setImportPreview] = useState<EmployeeImportPreview | null>(null);
  const [uploadingPreview, setUploadingPreview] = useState(false);
  const [committingImport, setCommittingImport] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (
        q &&
        !e.name.toLowerCase().includes(q) &&
        !e.email.toLowerCase().includes(q) &&
        !e.employeeCode.toLowerCase().includes(q) &&
        !(e.department || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (statusFilter === "active" && !e.active) return false;
      if (statusFilter === "inactive" && e.active) return false;
      if (invitedFilter === "invited" && !e.invited) return false;
      if (invitedFilter === "uninvited" && e.invited) return false;
      if (deptFilter !== "all" && (e.department || "Unassigned") !== deptFilter) {
        return false;
      }
      return true;
    });
  }, [employees, search, statusFilter, invitedFilter, deptFilter]);

  const openAddModal = () => {
    setEditingEmployee(null);
    setEmployeeCode(`HB-${1000 + employees.length + 1}`);
    setName("");
    setEmail("");
    setDepartment("");
    setActive(true);
    setInvited(true);
    setFormOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setEmployeeCode(emp.employeeCode);
    setName(emp.name);
    setEmail(emp.email);
    setDepartment(emp.department || "");
    setActive(emp.active);
    setInvited(emp.invited);
    setFormOpen(true);
  };

  const handleSaveEmployee = async () => {
    setSaving(true);
    try {
      const payload = {
        employeeCode,
        name,
        email,
        department: department.trim() || null,
        active,
        invited,
      };
      const res = await fetch(
        editingEmployee
          ? `/api/admin/employees/${editingEmployee.id}`
          : "/api/admin/employees",
        {
          method: editingEmployee ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Could not save employee",
          description: data.error || "Check the fields and try again.",
        });
        return;
      }
      setFormOpen(false);
      await onRefresh();
      showToast({
        variant: "success",
        title: editingEmployee ? "Employee updated" : "Employee added",
        description: `${data.employee.name} (${data.employee.email})`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleBulkActive = async (targetActive: boolean) => {
    if (selectedIds.length === 0) return;
    const res = await fetch("/api/admin/employees", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeIds: selectedIds, active: targetActive }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast({
        variant: "error",
        title: "Bulk update failed",
        description: data.error || "Please try again.",
      });
      return;
    }
    setSelectedIds([]);
    await onRefresh();
    showToast({
      variant: "success",
      title: `Updated ${data.updatedCount} employee(s)`,
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingPreview(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/employees/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Import preview failed",
          description: data.error || "Could not parse the file.",
        });
        return;
      }
      setImportPreview(data.preview);
    } finally {
      setUploadingPreview(false);
    }
  };

  const handleCommitImport = async () => {
    if (!importPreview) return;
    const validRows = importPreview.rows
      .filter((r) => r.status === "VALID")
      .map((r) => ({
        employeeCode: r.employeeCode,
        name: r.name,
        email: r.email,
        department: r.department,
        active: r.active,
        invited: r.invited,
      }));

    if (validRows.length === 0) return;

    setCommittingImport(true);
    try {
      const res = await fetch("/api/admin/employees/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: validRows }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Import failed",
          description: data.error || "Could not save imported employees.",
        });
        return;
      }
      setImportPreview(null);
      await onRefresh();
      showToast({
        variant: "success",
        title: `Imported ${data.createdCount} employee(s)`,
        description:
          data.skippedDuplicates?.length > 0
            ? `${data.skippedDuplicates.length} duplicate(s) skipped.`
            : undefined,
      });
    } finally {
      setCommittingImport(false);
    }
  };

  const handleDeleteEmployee = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/employees/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Deletion blocked",
          description: data.error || "Could not delete employee.",
        });
        setDeleteTarget(null);
        return;
      }
      setDeleteTarget(null);
      await onRefresh();
      showToast({
        variant: "success",
        title: "Employee removed",
      });
    } finally {
      setDeleting(false);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredEmployees.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredEmployees.map((e) => e.id));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#123C2D]">
            Employee Master
          </h1>
          <p className="text-sm text-[#10221C]/70">
            Source of truth for employee invitations, department tracking, and
            pending submissions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={async () => {
              const res = await fetch("/api/admin/employees/import");
              if (!res.ok) return;
              const blob = await res.blob();
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "hb-secret-santa-2026-employee-template.csv";
              document.body.appendChild(a);
              a.click();
              a.remove();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#123C2D]/25 bg-white px-4 py-2 text-xs font-semibold text-[#123C2D] hover:bg-[#123C2D]/5"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Sample CSV Template</span>
          </button>

          <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#D4AF37] bg-[#FFF8ED] px-4 py-2 text-xs font-semibold text-[#123C2D] hover:bg-[#D4AF37]/15">
            <Upload className="h-4 w-4 text-[#A61B29]" aria-hidden="true" />
            <span>
              {uploadingPreview ? "Parsing file..." : "Import CSV / Excel"}
            </span>
            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={handleFileUpload}
              className="visually-hidden"
            />
          </label>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#123C2D] px-4 py-2 text-xs font-semibold text-[#FFF8ED] hover:bg-[#10221C]"
          >
            <Plus className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
            <span>Add Employee</span>
          </button>
        </div>
      </div>

      {/* Import Preview Panel */}
      {importPreview && (
        <section className="rounded-2xl border-2 border-[#D4AF37] bg-white p-5 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#123C2D]/10 pb-4">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-5 w-5 text-[#123C2D]" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-[#123C2D]">
                  Import Validation Preview
                </h2>
                <p className="text-xs text-[#10221C]/70">
                  {importPreview.validCount} valid ·{" "}
                  {importPreview.alreadyExistsCount} already exist ·{" "}
                  {importPreview.duplicateInFileCount} duplicate in file ·{" "}
                  {importPreview.invalidCount} invalid
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="min-h-[38px] rounded-xl border border-[#123C2D]/20 px-3 py-1.5 text-xs font-semibold"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={importPreview.validCount === 0 || committingImport}
                onClick={handleCommitImport}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#123C2D] px-4 py-1.5 text-xs font-semibold text-[#FFF8ED] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
                <span>
                  {committingImport
                    ? "Importing..."
                    : `Save ${importPreview.validCount} Valid Record(s)`}
                </span>
              </button>
            </div>
          </div>

          <div className="table-wrapper mt-4 max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#123C2D]/10 bg-[#FFF8ED] text-[#123C2D]">
                  <th scope="col" className="px-3 py-2">Row</th>
                  <th scope="col" className="px-3 py-2">Employee ID</th>
                  <th scope="col" className="px-3 py-2">Name</th>
                  <th scope="col" className="px-3 py-2">Email</th>
                  <th scope="col" className="px-3 py-2">Department</th>
                  <th scope="col" className="px-3 py-2">Validation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#123C2D]/10">
                {importPreview.rows.map((r) => (
                  <tr key={r.rowNumber}>
                    <td className="px-3 py-2 tabular-nums">{r.rowNumber}</td>
                    <td className="px-3 py-2 font-mono">{r.employeeCode}</td>
                    <td className="px-3 py-2 font-medium">{r.name}</td>
                    <td className="px-3 py-2">{r.email}</td>
                    <td className="px-3 py-2">{r.department || "—"}</td>
                    <td className="px-3 py-2">
                      {r.status === "VALID" ? (
                        <span className="rounded-full bg-[#123C2D]/10 px-2.5 py-0.5 font-semibold text-[#123C2D]">
                          Valid
                        </span>
                      ) : (
                        <span className="text-[#A61B29]">
                          {r.errors.join(" ")}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Search & Filter Toolbar */}
      <search className="grid gap-3 rounded-2xl border border-[#D4AF37]/30 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <label htmlFor="emp-search" className="visually-hidden">
            Search employees
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#10221C]/45"
            aria-hidden="true"
          />
          <input
            id="emp-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, ID..."
            className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/20 pl-9 pr-3 text-sm"
          />
        </div>

        <select
          aria-label="Filter by active status"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "all" | "active" | "inactive")
          }
          className="min-h-[42px] rounded-xl border border-[#123C2D]/20 bg-white px-3 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
        </select>

        <select
          aria-label="Filter by invitation eligibility"
          value={invitedFilter}
          onChange={(e) =>
            setInvitedFilter(e.target.value as "all" | "invited" | "uninvited")
          }
          className="min-h-[42px] rounded-xl border border-[#123C2D]/20 bg-white px-3 text-sm"
        >
          <option value="all">All Invitation Statuses</option>
          <option value="invited">Invited</option>
          <option value="uninvited">Not Invited</option>
        </select>

        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="min-h-[42px] rounded-xl border border-[#123C2D]/20 bg-white px-3 text-sm"
        >
          <option value="all">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </search>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4AF37] bg-[#123C2D] px-4 py-3 text-xs text-[#FFF8ED]">
          <span className="font-semibold">
            {selectedIds.length} employee(s) selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulkActive(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 font-bold text-[#10221C]"
            >
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bulk Activate</span>
            </button>
            <button
              type="button"
              onClick={() => handleBulkActive(false)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#A61B29] px-3 py-1.5 font-bold text-white"
            >
              <UserX className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bulk Deactivate</span>
            </button>
          </div>
        </div>
      )}

      {/* Employee Master Table */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="emp-table-caption"
        className="table-wrapper rounded-2xl border border-[#D4AF37]/30 bg-white shadow-sm"
      >
        <table className="w-full text-left text-sm">
          <caption id="emp-table-caption" className="visually-hidden">
            Hidden Brains Employee Master Directory
          </caption>
          <thead className="border-b border-[#123C2D]/15 bg-[#FFF8ED] text-xs font-bold uppercase tracking-wider text-[#123C2D]">
            <tr>
              <th scope="col" className="px-4 py-3">
                <input
                  type="checkbox"
                  aria-label="Select all visible employees"
                  checked={
                    filteredEmployees.length > 0 &&
                    selectedIds.length === filteredEmployees.length
                  }
                  onChange={toggleSelectAll}
                  className="h-4 w-4 accent-[#123C2D]"
                />
              </th>
              <th scope="col" className="px-4 py-3">ID</th>
              <th scope="col" className="px-4 py-3">Name</th>
              <th scope="col" className="px-4 py-3">Official Email</th>
              <th scope="col" className="px-4 py-3">Department</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3">Invited</th>
              <th scope="col" className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#123C2D]/10 text-xs sm:text-sm">
            {filteredEmployees.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-[#10221C]/60">
                  No employees match your current filters.
                </td>
              </tr>
            ) : (
              filteredEmployees.map((emp) => (
                <tr key={emp.id} className="hover:bg-[#FFF8ED]/60">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label={`Select ${emp.name}`}
                      checked={selectedIds.includes(emp.id)}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          prev.includes(emp.id)
                            ? prev.filter((id) => id !== emp.id)
                            : [...prev, emp.id]
                        )
                      }
                      className="h-4 w-4 accent-[#123C2D]"
                    />
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{emp.employeeCode}</td>
                  <th scope="row" className="px-4 py-3 font-semibold text-[#123C2D]">
                    {emp.name}
                  </th>
                  <td className="px-4 py-3 text-[#10221C]/80">{emp.email}</td>
                  <td className="px-4 py-3 text-[#10221C]/75">
                    {emp.department || "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        emp.active
                          ? "bg-[#123C2D]/10 text-[#123C2D]"
                          : "bg-[#A61B29]/10 text-[#A61B29]"
                      }`}
                    >
                      {emp.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        emp.invited
                          ? "bg-[#D4AF37]/20 text-[#8A6D10]"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {emp.invited ? "Invited" : "No"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(emp)}
                        aria-label={`Edit ${emp.name}`}
                        className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#123C2D]/20 text-[#123C2D] hover:bg-[#123C2D]/5"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(emp)}
                        aria-label={`Delete ${emp.name}`}
                        className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#A61B29]/25 text-[#A61B29] hover:bg-[#A61B29]/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Employee Dialog */}
      <ConfirmDialog
        open={formOpen}
        title={editingEmployee ? "Edit Employee" : "Add Employee"}
        confirmLabel={editingEmployee ? "Save Changes" : "Add Employee"}
        loading={saving}
        onConfirm={handleSaveEmployee}
        onCancel={() => setFormOpen(false)}
      >
        <div className="space-y-3.5 text-sm">
          <div>
            <label htmlFor="emp-code-in" className="mb-1 block text-xs font-bold">
              Employee ID *
            </label>
            <input
              id="emp-code-in"
              type="text"
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/25 bg-white px-3"
            />
          </div>
          <div>
            <label htmlFor="emp-name-in" className="mb-1 block text-xs font-bold">
              Employee Name *
            </label>
            <input
              id="emp-name-in"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/25 bg-white px-3"
            />
          </div>
          <div>
            <label htmlFor="emp-email-in" className="mb-1 block text-xs font-bold">
              Official Email (@hiddenbrains.in) *
            </label>
            <input
              id="emp-email-in"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@hiddenbrains.in"
              className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/25 bg-white px-3"
            />
          </div>
          <div>
            <label htmlFor="emp-dept-in" className="mb-1 block text-xs font-bold">
              Department (optional)
            </label>
            <input
              id="emp-dept-in"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Engineering, Design, QA..."
              className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/25 bg-white px-3"
            />
          </div>
          <div className="flex flex-wrap gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 accent-[#123C2D]"
              />
              Active Employee
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={invited}
                onChange={(e) => setInvited(e.target.checked)}
                className="h-4 w-4 accent-[#123C2D]"
              />
              Invited to Secret Santa
            </label>
          </div>
        </div>
      </ConfirmDialog>

      {/* Safe Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Employee Record?"
        description={
          deleteTarget
            ? `Attempt to remove ${deleteTarget.name} (${deleteTarget.email}). Employees with existing responses or Secret Santa assignments cannot be deleted — deactivate them instead.`
            : undefined
        }
        confirmLabel="Delete Employee"
        destructive
        loading={deleting}
        onConfirm={handleDeleteEmployee}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
