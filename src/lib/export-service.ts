import ExcelJS from "exceljs";
import type {
  Employee,
  EmployeeResponse,
  EventConfig,
  SecretSantaAssignment,
} from "./types";
import { sanitizeSpreadsheetCell } from "./validation";

export type ReportKind =
  | "participation"
  | "preferences"
  | "assignments"
  | "pending"
  | "consolidated";

export function buildExportFilename(
  eventName: string,
  reportKind: ReportKind,
  ext: "xlsx" | "csv"
): string {
  const slug = eventName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const now = new Date();
  const istParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) =>
    istParts.find((p) => p.type === type)?.value || "00";
  const timestamp = `${get("year")}${get("month")}${get("day")}-${get("hour")}${get("minute")}${get("second")}-IST`;

  return `${slug || "hb-secret-santa"}-${reportKind}-${timestamp}.${ext}`;
}

export interface ReportDataset {
  event: EventConfig;
  employees: Employee[];
  responses: EmployeeResponse[];
  assignments: SecretSantaAssignment[];
}

function buildParticipationRows(dataset: ReportDataset) {
  const responseByEmp = new Map(
    dataset.responses.map((r) => [r.employeeId, r])
  );

  return dataset.employees.map((emp) => {
    const resp = responseByEmp.get(emp.id);
    const availability = resp
      ? resp.availability === "AVAILABLE"
        ? "Available"
        : "Unavailable"
      : "Not responded";
    const responseStatus = resp
      ? resp.status === "UPDATED"
        ? "Updated"
        : "Submitted"
      : "Pending";

    return [
      emp.name,
      emp.email,
      emp.department || "",
      availability,
      responseStatus,
      resp?.submittedAt || "",
      resp?.updatedAt || "",
    ].map(sanitizeSpreadsheetCell);
  });
}

function buildGiftPreferencesRows(dataset: ReportDataset) {
  return dataset.responses
    .filter(
      (r) =>
        r.availability === "AVAILABLE" ||
        r.categoryNames.length > 0 ||
        Boolean(r.notes) ||
        r.wishlistLinks.length > 0
    )
    .map((r) => {
      const links = r.wishlistLinks
        .map((l) => (l.title ? `${l.title}: ${l.url}` : l.url))
        .join(" | ");
      return [
        r.employeeName,
        r.employeeEmail,
        r.categoryNames.join(", "),
        r.notes || "",
        links,
      ].map(sanitizeSpreadsheetCell);
    });
}

function buildAssignmentsRows(dataset: ReportDataset) {
  const responseByEmp = new Map(
    dataset.responses.map((r) => [r.employeeId, r])
  );

  return dataset.assignments.map((a) => {
    const recipientResp = responseByEmp.get(a.recipientEmployeeId);
    const links = (recipientResp?.wishlistLinks || [])
      .map((l) => (l.title ? `${l.title}: ${l.url}` : l.url))
      .join(" | ");

    return [
      a.giverName,
      a.giverEmail,
      a.recipientName,
      a.recipientEmail,
      (recipientResp?.categoryNames || []).join(", "),
      recipientResp?.notes || "",
      links,
      a.method === "MANUAL" ? "Manual" : "Random",
      a.status === "NEEDS_REVIEW" ? "Needs Review" : "Active",
      a.manualOverride ? "Yes" : "No",
      a.messageStatus,
      a.assignedAt,
    ].map(sanitizeSpreadsheetCell);
  });
}

function buildPendingRows(dataset: ReportDataset) {
  const responseByEmp = new Map(
    dataset.responses.map((r) => [r.employeeId, r])
  );

  return dataset.employees
    .filter((emp) => emp.active && emp.invited && !responseByEmp.has(emp.id))
    .map((emp) =>
      [emp.name, emp.email, emp.department || "", "Pending"].map(
        sanitizeSpreadsheetCell
      )
    );
}

const HEADERS = {
  participation: [
    "Employee Name",
    "Email",
    "Department",
    "Availability",
    "Response Status",
    "Submitted Date",
    "Updated Date",
  ],
  preferences: [
    "Employee Name",
    "Email",
    "Selected Gift Categories",
    "Notes",
    "Wishlist Links",
  ],
  assignments: [
    "Secret Santa Name",
    "Secret Santa Email",
    "Recipient Name",
    "Recipient Email",
    "Recipient Gift Categories",
    "Recipient Additional Notes",
    "Wishlist Links",
    "Assignment Method",
    "Assignment Status",
    "Manual Override Flag",
    "Message Status",
    "Assigned Date",
  ],
  pending: ["Employee Name", "Email", "Department", "Response Status"],
} as const;

function escapeCsvCell(value: string): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

export function generateCsvReport(
  dataset: ReportDataset,
  kind: Exclude<ReportKind, "consolidated">
): string {
  const headers = HEADERS[kind];
  let rows: string[][];
  switch (kind) {
    case "participation":
      rows = buildParticipationRows(dataset);
      break;
    case "preferences":
      rows = buildGiftPreferencesRows(dataset);
      break;
    case "assignments":
      rows = buildAssignmentsRows(dataset);
      break;
    case "pending":
      rows = buildPendingRows(dataset);
      break;
  }

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  // UTF-8 BOM for clean Excel opening
  return `\uFEFF${lines.join("\r\n")}`;
}

function addStyledWorksheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  headers: readonly string[],
  rows: string[][]
) {
  const sheet = workbook.addWorksheet(sheetName);
  const headerRow = sheet.addRow([...headers]);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF123C2D" },
  };
  headerRow.alignment = { vertical: "middle", horizontal: "left" };
  headerRow.height = 24;

  for (const row of rows) {
    const added = sheet.addRow(row);
    added.alignment = { vertical: "top", wrapText: true };
  }

  sheet.views = [{ state: "frozen", ySplit: 1 }];

  headers.forEach((header, idx) => {
    const col = sheet.getColumn(idx + 1);
    const maxLen = Math.max(
      header.length + 4,
      ...rows.slice(0, 200).map((r) => Math.min(48, (r[idx] || "").length + 3))
    );
    col.width = Math.max(16, Math.min(50, maxLen));
  });
}

export async function generateExcelReport(
  dataset: ReportDataset,
  kind: ReportKind
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "The HB Secret Santa 2026";
  workbook.created = new Date();

  if (kind === "consolidated") {
    addStyledWorksheet(
      workbook,
      "Employee Participation",
      HEADERS.participation,
      buildParticipationRows(dataset)
    );
    addStyledWorksheet(
      workbook,
      "Gift Preferences",
      HEADERS.preferences,
      buildGiftPreferencesRows(dataset)
    );
    addStyledWorksheet(
      workbook,
      "Secret Santa Assignments",
      HEADERS.assignments,
      buildAssignmentsRows(dataset)
    );
    addStyledWorksheet(
      workbook,
      "Pending Responses",
      HEADERS.pending,
      buildPendingRows(dataset)
    );
  } else {
    const titles: Record<Exclude<ReportKind, "consolidated">, string> = {
      participation: "Employee Participation",
      preferences: "Gift Preferences",
      assignments: "Secret Santa Assignments",
      pending: "Pending Responses",
    };
    const rowBuilders: Record<
      Exclude<ReportKind, "consolidated">,
      () => string[][]
    > = {
      participation: () => buildParticipationRows(dataset),
      preferences: () => buildGiftPreferencesRows(dataset),
      assignments: () => buildAssignmentsRows(dataset),
      pending: () => buildPendingRows(dataset),
    };
    addStyledWorksheet(
      workbook,
      titles[kind],
      HEADERS[kind],
      rowBuilders[kind]()
    );
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
