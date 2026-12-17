import ExcelJS from "exceljs";
import { ALLOWED_EMAIL_DOMAIN } from "./constants";
import type { Employee } from "./types";
import { isValidCompanyEmail, normalizeEmail, sanitizeText } from "./validation";

export interface ParsedEmployeeImportRow {
  rowNumber: number;
  employeeCode: string;
  name: string;
  email: string;
  department: string | null;
  active: boolean;
  invited: boolean;
  status: "VALID" | "DUPLICATE_IN_FILE" | "ALREADY_EXISTS" | "INVALID";
  errors: string[];
}

export interface EmployeeImportPreview {
  totalRows: number;
  validCount: number;
  duplicateInFileCount: number;
  alreadyExistsCount: number;
  invalidCount: number;
  rows: ParsedEmployeeImportRow[];
}

/**
 * RFC-4180 compliant CSV line parser supporting quoted fields and escaped quotes.
 */
export function parseCsvText(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        currentRow.push(currentCell.trim());
        currentCell = "";
      } else if (ch === "\r" && next === "\n") {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = "";
      } else {
        currentCell += ch;
      }
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.length > 0));
}

function parseBoolFlag(value: string | undefined, defaultValue: boolean): boolean {
  if (!value) return defaultValue;
  const normalized = value.trim().toLowerCase();
  if (["false", "0", "no", "inactive", "n"].includes(normalized)) return false;
  if (["true", "1", "yes", "active", "y"].includes(normalized)) return true;
  return defaultValue;
}

function normalizeHeaderKey(header: string): string {
  return header
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export async function parseEmployeeImportBuffer(params: {
  buffer: Buffer;
  filename: string;
  existingEmployees: readonly Employee[];
}): Promise<EmployeeImportPreview> {
  const { buffer, filename, existingEmployees } = params;
  const lowerName = filename.toLowerCase();

  let matrix: string[][] = [];
  if (lowerName.endsWith(".csv")) {
    matrix = parseCsvText(buffer.toString("utf8"));
  } else if (lowerName.endsWith(".xlsx")) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new Error("The uploaded Excel file contains no worksheets.");
    }
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const val = cell.text ?? cell.value ?? "";
        cells[colNumber - 1] = String(val).trim();
      });
      if (cells.some((c) => c && c.length > 0)) {
        matrix.push(cells.map((c) => c || ""));
      }
    });
  } else {
    throw new Error("Unsupported file format. Upload a .csv or .xlsx file.");
  }

  if (matrix.length < 2) {
    throw new Error(
      "The file must contain a header row and at least one employee record."
    );
  }

  const headerKeys = matrix[0].map(normalizeHeaderKey);
  const findCol = (candidates: string[]) =>
    headerKeys.findIndex((h) => candidates.includes(h));

  const codeIdx = findCol([
    "employeeid",
    "employeecode",
    "empid",
    "code",
    "id",
  ]);
  const nameIdx = findCol(["name", "employeename", "fullname"]);
  const emailIdx = findCol([
    "email",
    "officialemail",
    "emailaddress",
    "officialemailaddress",
    "companyemail",
  ]);
  const deptIdx = findCol(["department", "dept", "team"]);
  const activeIdx = findCol(["active", "status", "isactive"]);
  const invitedIdx = findCol(["invited", "invitationeligibility", "eligible"]);

  if (nameIdx === -1 || emailIdx === -1) {
    throw new Error(
      "Missing required columns. Expected headers including Employee ID, Name, and Email."
    );
  }

  const existingByEmail = new Set(
    existingEmployees.map((e) => normalizeEmail(e.email))
  );
  const existingByCode = new Set(
    existingEmployees.map((e) => e.employeeCode.trim().toLowerCase())
  );
  const seenEmailsInFile = new Set<string>();

  const rows: ParsedEmployeeImportRow[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const raw = matrix[i];
    const rowNumber = i + 1;

    const rawCode = codeIdx >= 0 ? raw[codeIdx] || "" : `HB-${rowNumber}`;
    const employeeCode = sanitizeText(rawCode, 40) || `HB-${rowNumber}`;
    const name = sanitizeText(raw[nameIdx] || "", 120);
    const email = normalizeEmail(raw[emailIdx] || "");
    const department =
      deptIdx >= 0 && raw[deptIdx] ? sanitizeText(raw[deptIdx], 80) : null;
    const active = activeIdx >= 0 ? parseBoolFlag(raw[activeIdx], true) : true;
    const invited = invitedIdx >= 0 ? parseBoolFlag(raw[invitedIdx], true) : true;

    const errors: string[] = [];
    if (!employeeCode) errors.push("Missing Employee ID.");
    if (!name || name.length < 2) errors.push("Name must be at least 2 characters.");
    if (!email) {
      errors.push("Missing email address.");
    } else if (!isValidCompanyEmail(email)) {
      errors.push(`Invalid domain: email must end with @${ALLOWED_EMAIL_DOMAIN}.`);
    }

    let status: ParsedEmployeeImportRow["status"] = "VALID";

    if (errors.length > 0) {
      status = "INVALID";
    } else if (seenEmailsInFile.has(email)) {
      status = "DUPLICATE_IN_FILE";
      errors.push("Duplicate email within this import file.");
    } else if (existingByEmail.has(email)) {
      status = "ALREADY_EXISTS";
      errors.push("An employee with this email already exists in the master list.");
    } else if (existingByCode.has(employeeCode.toLowerCase())) {
      status = "INVALID";
      errors.push("An employee with this Employee ID already exists.");
    }

    if (email) {
      seenEmailsInFile.add(email);
    }

    rows.push({
      rowNumber,
      employeeCode,
      name,
      email,
      department,
      active,
      invited,
      status,
      errors,
    });
  }

  return {
    totalRows: rows.length,
    validCount: rows.filter((r) => r.status === "VALID").length,
    duplicateInFileCount: rows.filter((r) => r.status === "DUPLICATE_IN_FILE")
      .length,
    alreadyExistsCount: rows.filter((r) => r.status === "ALREADY_EXISTS").length,
    invalidCount: rows.filter((r) => r.status === "INVALID").length,
    rows,
  };
}

export function generateSampleImportCsv(): string {
  const headers = [
    "Employee ID",
    "Employee Name",
    "Official Email",
    "Department",
    "Active",
    "Invited",
  ];
  const sampleRows = [
    ["HB-1001", "Aarav Patel", "aarav.patel@hiddenbrains.in", "Engineering", "true", "true"],
    ["HB-1002", "Priya Sharma", "priya.sharma@hiddenbrains.in", "UI/UX Design", "true", "true"],
    ["HB-1003", "Rohan Mehta", "rohan.mehta@hiddenbrains.in", "QA & Testing", "true", "true"],
  ];
  return [headers.join(","), ...sampleRows.map((r) => r.join(","))].join("\r\n");
}
