import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { DEFAULT_MESSAGE_TEMPLATE } from "@/lib/constants";
import {
  buildExportFilename,
  generateCsvReport,
  generateExcelReport,
} from "@/lib/export-service";
import { generatePersonalizedMessage } from "@/lib/message-generator";
import type {
  Employee,
  EmployeeResponse,
  EventConfig,
  SecretSantaAssignment,
} from "@/lib/types";

const sampleEvent: EventConfig = {
  id: "hb-secret-santa-2026",
  name: "The HB Secret Santa 2026",
  tagline: "A little mystery. A little magic. A lot of joy.",
  eventDate: "2026-12-25",
  timezone: "Asia/Kolkata",
  organizerEmail: "bhoomi.barot@hiddenbrains.in",
  giftBudgetInr: 1000,
  submissionDeadline: null,
  registrationOpen: true,
  editingOpen: true,
  invitedOnlyMode: false,
  messageTemplate: DEFAULT_MESSAGE_TEMPLATE,
  instructions: "",
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  createdBy: "system",
  updatedBy: "system",
};

describe("Personalized Message Generator", () => {
  it("populates all sections when present", () => {
    const msg = generatePersonalizedMessage({
      assignment: { giverName: "Aarav Patel", recipientName: "Priya Sharma" },
      recipientResponse: {
        categoryNames: ["Coffee, tea and mugs", "Books and stationery"],
        notes: "Love dark roast coffee!",
        wishlistLinks: [
          { title: "Ceramic Mug", url: "https://www.amazon.in/dp/B0123" },
        ],
      },
      event: sampleEvent,
    });

    expect(msg).toContain("Ho Ho Ho, Aarav Patel!");
    expect(msg).toContain("Secret Santa for Priya Sharma");
    expect(msg).toContain("Coffee, tea and mugs");
    expect(msg).toContain("Love dark roast coffee!");
    expect(msg).toContain("Ceramic Mug: https://www.amazon.in/dp/B0123");
    expect(msg).toContain("25 December 2026");
    expect(msg).toContain("₹1,000");
  });

  it("omits empty optional sections cleanly (notes, links, budget)", () => {
    const msg = generatePersonalizedMessage({
      assignment: { giverName: "Aarav Patel", recipientName: "Priya Sharma" },
      recipientResponse: {
        categoryNames: ["Surprise me"],
        notes: "",
        wishlistLinks: [],
      },
      event: { ...sampleEvent, giftBudgetInr: null },
    });

    expect(msg).toContain("Surprise me");
    expect(msg).not.toContain("A little note from them:");
    expect(msg).not.toContain("Wishlist links:");
    expect(msg).not.toContain("Gift budget:");
  });
});

describe("Reports & Formula Injection Sanitization", () => {
  const emp1: Employee = {
    id: "1",
    employeeCode: "HB-1",
    name: "=EVIL()",
    email: "evil@hiddenbrains.in",
    department: "Engineering",
    active: true,
    invited: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    createdBy: "admin",
    updatedBy: "admin",
  };
  const emp2: Employee = {
    id: "2",
    employeeCode: "HB-2",
    name: "Priya Sharma",
    email: "priya@hiddenbrains.in",
    department: "Design",
    active: true,
    invited: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    createdBy: "admin",
    updatedBy: "admin",
  };

  const resp1: EmployeeResponse = {
    id: "e__1",
    eventId: sampleEvent.id,
    employeeId: "1",
    employeeEmail: emp1.email,
    employeeName: emp1.name,
    department: "Engineering",
    availability: "AVAILABLE",
    status: "SUBMITTED",
    categoryIds: ["c1"],
    categoryNames: ["Surprise me"],
    notes: "+SUM(A1:A5)",
    wishlistLinks: [],
    revision: 1,
    submittedAt: "2026-12-02T00:00:00Z",
    updatedAt: "2026-12-02T00:00:00Z",
    needsOrganizerReview: false,
    reviewReason: null,
    createdBy: emp1.email,
    updatedBy: emp1.email,
  };

  const assignment: SecretSantaAssignment = {
    id: "e__1",
    eventId: sampleEvent.id,
    giverEmployeeId: "1",
    giverName: emp1.name,
    giverEmail: emp1.email,
    recipientEmployeeId: "2",
    recipientName: emp2.name,
    recipientEmail: emp2.email,
    method: "RANDOM",
    status: "ACTIVE",
    locked: false,
    manualOverride: false,
    overrideReason: null,
    messageStatus: "NOT_COPIED",
    messageCopiedAt: null,
    messageSharedAt: null,
    assignedAt: "2026-12-03T00:00:00Z",
    updatedAt: "2026-12-03T00:00:00Z",
    createdBy: "admin",
    updatedBy: "admin",
  };

  it("sanitizes dangerous spreadsheet cells in CSV and generates consolidated 4-sheet XLSX", async () => {
    const dataset = {
      event: sampleEvent,
      employees: [emp1, emp2],
      responses: [resp1],
      assignments: [assignment],
    };

    const csv = generateCsvReport(dataset, "preferences");
    expect(csv).toContain("'=EVIL()");
    expect(csv).toContain("'+SUM(A1:A5)");

    const filename = buildExportFilename(
      sampleEvent.name,
      "consolidated",
      "xlsx"
    );
    expect(filename).toMatch(/^the-hb-secret-santa-2026-consolidated-.*-IST\.xlsx$/);

    const buffer = await generateExcelReport(dataset, "consolidated");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Employee Participation",
      "Gift Preferences",
      "Secret Santa Assignments",
      "Pending Responses",
    ]);

    const pendingSheet = wb.getWorksheet("Pending Responses")!;
    expect(pendingSheet.getRow(2).getCell(2).value).toBe("priya@hiddenbrains.in");
  });
});
