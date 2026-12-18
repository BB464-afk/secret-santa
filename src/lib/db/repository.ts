import { randomUUID } from "node:crypto";
import {
  APP_NAME,
  APP_TAGLINE,
  DEFAULT_EVENT_DATE,
  DEFAULT_EVENT_ID,
  DEFAULT_EVENT_TIMEZONE,
  DEFAULT_GIFT_CATEGORIES,
  DEFAULT_MESSAGE_TEMPLATE,
  SUPER_ADMIN_EMAIL,
} from "@/lib/constants";
import {
  buildDrawPreflightSummary,
  generateDrawForRemaining,
  selectIndividualRandomRecipient,
} from "@/lib/assignment-engine";
import type {
  AssignmentHistoryEntry,
  AuditLogEntry,
  DashboardSummary,
  Employee,
  EmployeeResponse,
  EventConfig,
  GiftCategory,
  MessageStatus,
  ResponseHistoryEntry,
  SecretSantaAssignment,
  UserProfile,
  UserRole,
  WishlistLink,
} from "@/lib/types";
import { normalizeEmail } from "@/lib/validation";
import type { PersistenceAdapter, TxContext } from "./types-internal";

export class DomainError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly code: string = "BAD_REQUEST"
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export class SecretSantaRepository {
  constructor(private readonly db: PersistenceAdapter) {}

  private nowIso(): string {
    return new Date().toISOString();
  }

  private writeAuditTx(
    tx: TxContext,
    params: {
      eventId: string;
      actorEmail: string;
      actorUid: string;
      actorRole: UserRole;
      action: string;
      targetType: string;
      targetId: string;
      summary: string;
      metadata?: Record<string, string | number | boolean | null>;
    }
  ): void {
    const id = randomUUID();
    const entry: AuditLogEntry = {
      id,
      eventId: params.eventId,
      actorEmail: params.actorEmail,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      summary: params.summary,
      ...(params.metadata !== undefined ? { metadata: params.metadata } : {}),
      createdAt: this.nowIso(),
    };
    tx.set("auditLogs", id, entry);
  }

  async ensureDefaultEventAndCategories(
    eventId = DEFAULT_EVENT_ID
  ): Promise<EventConfig> {
    return this.db.runTransaction(async (tx) => {
      const existing = await tx.get("events", eventId);
      const existingCategories = await tx.listByEvent(
        "giftCategories",
        eventId
      );
      const now = this.nowIso();

      let event = existing;
      if (!event) {
        event = {
          id: eventId,
          name: APP_NAME,
          tagline: APP_TAGLINE,
          eventDate: DEFAULT_EVENT_DATE,
          timezone: DEFAULT_EVENT_TIMEZONE,
          organizerEmail: SUPER_ADMIN_EMAIL,
          giftBudgetInr: null,
          submissionDeadline: null,
          registrationOpen: true,
          editingOpen: true,
          invitedOnlyMode: false,
          messageTemplate: DEFAULT_MESSAGE_TEMPLATE,
          instructions:
            "Share your availability and gift ideas so your Secret Santa can surprise you with something thoughtful on Christmas Day!",
          createdAt: now,
          updatedAt: now,
          createdBy: "system",
          updatedBy: "system",
        };
        tx.set("events", eventId, event);
      }

      const existingCatMap = new Map(existingCategories.map((c) => [c.id, c]));
      for (const seed of DEFAULT_GIFT_CATEGORIES) {
        const catId = `${eventId}__${seed.id}`;
        const existingCat = existingCatMap.get(catId);
        if (!existingCat) {
          tx.set("giftCategories", catId, {
            id: catId,
            eventId,
            name: seed.name,
            description: seed.description,
            iconKey: seed.iconKey,
            sortOrder: seed.sortOrder,
            active: true,
            createdAt: now,
            updatedAt: now,
            createdBy: "system",
            updatedBy: "system",
          });
        } else if (
          existingCat.updatedBy === "system" &&
          (existingCat.name !== seed.name ||
            existingCat.sortOrder !== seed.sortOrder)
        ) {
          tx.set("giftCategories", catId, {
            ...existingCat,
            name: seed.name,
            description: seed.description,
            iconKey: seed.iconKey,
            sortOrder: seed.sortOrder,
          });
        }
      }

      return event;
    });
  }

  async getEventConfig(eventId = DEFAULT_EVENT_ID): Promise<EventConfig> {
    const existing = await this.db.get("events", eventId);
    if (existing) return existing;
    return this.ensureDefaultEventAndCategories(eventId);
  }

  async updateEventConfig(params: {
    eventId?: string;
    patch: Partial<
      Pick<
        EventConfig,
        | "name"
        | "eventDate"
        | "timezone"
        | "giftBudgetInr"
        | "submissionDeadline"
        | "registrationOpen"
        | "editingOpen"
        | "invitedOnlyMode"
        | "messageTemplate"
        | "instructions"
      >
    >;
    actor: { email: string; uid: string; role: UserRole };
  }): Promise<EventConfig> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;
    await this.ensureDefaultEventAndCategories(eventId);

    return this.db.runTransaction(async (tx) => {
      const current = await tx.get("events", eventId);
      if (!current) throw new DomainError("Event not found.", 404, "NOT_FOUND");
      const now = this.nowIso();
      const updated: EventConfig = {
        ...current,
        ...params.patch,
        updatedAt: now,
        updatedBy: params.actor.email,
      };
      tx.set("events", eventId, updated);
      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "EVENT_SETTINGS_UPDATED",
        targetType: "event",
        targetId: eventId,
        summary: `Updated event settings (${Object.keys(params.patch).join(", ")})`,
      });
      return updated;
    });
  }

  async listGiftCategories(
    eventId = DEFAULT_EVENT_ID,
    onlyActive = false
  ): Promise<GiftCategory[]> {
    await this.ensureDefaultEventAndCategories(eventId);
    const list = await this.db.listByEvent("giftCategories", eventId);
    return list
      .filter((c) => (onlyActive ? c.active : true))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }

  async createGiftCategory(params: {
    eventId?: string;
    name: string;
    description: string;
    iconKey: string;
    sortOrder: number;
    active: boolean;
    actor: { email: string; uid: string; role: UserRole };
  }): Promise<GiftCategory> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;
    return this.db.runTransaction(async (tx) => {
      const id = `${eventId}__${randomUUID().slice(0, 8)}`;
      const now = this.nowIso();
      const cat: GiftCategory = {
        id,
        eventId,
        name: params.name,
        description: params.description,
        iconKey: params.iconKey,
        sortOrder: params.sortOrder,
        active: params.active,
        createdAt: now,
        updatedAt: now,
        createdBy: params.actor.email,
        updatedBy: params.actor.email,
      };
      tx.set("giftCategories", id, cat);
      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "CATEGORY_CREATED",
        targetType: "giftCategory",
        targetId: id,
        summary: `Created gift category "${params.name}"`,
      });
      return cat;
    });
  }

  async updateGiftCategory(params: {
    categoryId: string;
    eventId?: string;
    patch: Partial<
      Pick<GiftCategory, "name" | "description" | "iconKey" | "sortOrder" | "active">
    >;
    actor: { email: string; uid: string; role: UserRole };
  }): Promise<GiftCategory> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;
    return this.db.runTransaction(async (tx) => {
      const existing = await tx.get("giftCategories", params.categoryId);
      if (!existing) {
        throw new DomainError("Gift category not found.", 404, "NOT_FOUND");
      }
      const updated: GiftCategory = {
        ...existing,
        ...params.patch,
        updatedAt: this.nowIso(),
        updatedBy: params.actor.email,
      };
      tx.set("giftCategories", params.categoryId, updated);
      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "CATEGORY_UPDATED",
        targetType: "giftCategory",
        targetId: params.categoryId,
        summary: `Updated gift category "${updated.name}"`,
      });
      return updated;
    });
  }

  async resolveOrProvisionEmployeeOnLogin(params: {
    uid: string;
    email: string;
    name: string;
    photoURL: string | null;
    role: UserRole;
    eventId?: string;
  }): Promise<{ user: UserProfile; employee: Employee | null }> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;
    const normalizedEmail = normalizeEmail(params.email);
    const event = await this.ensureDefaultEventAndCategories(eventId);

    return this.db.runTransaction(async (tx) => {
      const now = this.nowIso();
      const emailIdx = await tx.get("employeeEmails", normalizedEmail);
      let employee: Employee | null = emailIdx
        ? await tx.get("employees", emailIdx.employeeId)
        : null;

      if (!employee) {
        // Fallback scan in case of pre-seeded employee without email index
        const all = await tx.listAll("employees");
        employee =
          all.find((e) => normalizeEmail(e.email) === normalizedEmail) || null;
      }

      if (employee) {
        if (!employee.active) {
          throw new DomainError(
            "Your employee profile is currently inactive. Please contact the Secret Santa organizer.",
            403,
            "EMPLOYEE_INACTIVE"
          );
        }
        if (event.invitedOnlyMode && !employee.invited && params.role !== "SUPER_ADMIN") {
          throw new DomainError(
            "Access is currently restricted to invited employees only. Please contact Bhoomi Barot if you should be included.",
            403,
            "INVITATION_REQUIRED"
          );
        }
      } else {
        if (event.invitedOnlyMode && params.role !== "SUPER_ADMIN") {
          throw new DomainError(
            "This event is in invited-employees-only mode and your email is not on the invited roster yet. Contact the organizer.",
            403,
            "INVITATION_REQUIRED"
          );
        }
        // Auto-register verified @hiddenbrains.in employee when invitedOnlyMode is off (or Super Admin)
        const newEmpId = randomUUID();
        const empCode = `HB-${Math.floor(100000 + Math.random() * 900000)}`;
        employee = {
          id: newEmpId,
          employeeCode: empCode,
          name: params.name || normalizedEmail.split("@")[0],
          email: normalizedEmail,
          department: null,
          active: true,
          invited: true,
          createdAt: now,
          updatedAt: now,
          createdBy: normalizedEmail,
          updatedBy: normalizedEmail,
        };
        tx.set("employees", newEmpId, employee);
        tx.set("employeeEmails", normalizedEmail, {
          email: normalizedEmail,
          employeeId: newEmpId,
        });
      }

      const existingUser = await tx.get("users", params.uid);
      const userProfile: UserProfile = {
        uid: params.uid,
        email: normalizedEmail,
        name: employee.name || params.name || normalizedEmail,
        photoURL: params.photoURL,
        role: params.role,
        employeeId: employee.id,
        lastLoginAt: now,
        createdAt: existingUser?.createdAt || now,
        updatedAt: now,
      };
      tx.set("users", params.uid, userProfile);

      return { user: userProfile, employee };
    });
  }

  async listEmployees(): Promise<Employee[]> {
    const all = await this.db.listAll("employees");
    return all.sort((a, b) => a.name.localeCompare(b.name));
  }

  async getEmployeeById(id: string): Promise<Employee | null> {
    return this.db.get("employees", id);
  }

  async getEmployeeByEmail(email: string): Promise<Employee | null> {
    const normalized = normalizeEmail(email);
    const idx = await this.db.get("employeeEmails", normalized);
    if (idx) {
      return this.db.get("employees", idx.employeeId);
    }
    const all = await this.db.listAll("employees");
    return all.find((e) => normalizeEmail(e.email) === normalized) || null;
  }

  async createEmployee(params: {
    employeeCode: string;
    name: string;
    email: string;
    department: string | null;
    active: boolean;
    invited: boolean;
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<Employee> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;
    const normalizedEmail = normalizeEmail(params.email);

    return this.db.runTransaction(async (tx) => {
      const existingEmail = await tx.get("employeeEmails", normalizedEmail);
      const allEmployees = await tx.listAll("employees");

      if (
        existingEmail ||
        allEmployees.some((e) => normalizeEmail(e.email) === normalizedEmail)
      ) {
        throw new DomainError(
          `An employee with email ${normalizedEmail} already exists.`,
          409,
          "DUPLICATE_EMAIL"
        );
      }

      if (
        allEmployees.some(
          (e) =>
            e.employeeCode.trim().toLowerCase() ===
            params.employeeCode.trim().toLowerCase()
        )
      ) {
        throw new DomainError(
          `Employee ID ${params.employeeCode} is already in use.`,
          409,
          "DUPLICATE_EMPLOYEE_ID"
        );
      }

      const id = randomUUID();
      const now = this.nowIso();
      const employee: Employee = {
        id,
        employeeCode: params.employeeCode,
        name: params.name,
        email: normalizedEmail,
        department: params.department,
        active: params.active,
        invited: params.invited,
        createdAt: now,
        updatedAt: now,
        createdBy: params.actor.email,
        updatedBy: params.actor.email,
      };
      tx.set("employees", id, employee);
      tx.set("employeeEmails", normalizedEmail, {
        email: normalizedEmail,
        employeeId: id,
      });

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "EMPLOYEE_CREATED",
        targetType: "employee",
        targetId: id,
        summary: `Added employee ${employee.name} (${employee.email})`,
      });

      return employee;
    });
  }

  async updateEmployee(params: {
    employeeId: string;
    patch: Partial<
      Pick<
        Employee,
        "employeeCode" | "name" | "email" | "department" | "active" | "invited"
      >
    >;
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<Employee> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;

    return this.db.runTransaction(async (tx) => {
      const existing = await tx.get("employees", params.employeeId);
      if (!existing) {
        throw new DomainError("Employee not found.", 404, "NOT_FOUND");
      }

      const allEmployees = await tx.listAll("employees");
      const nextEmail = params.patch.email
        ? normalizeEmail(params.patch.email)
        : existing.email;

      if (nextEmail !== existing.email) {
        const collision = await tx.get("employeeEmails", nextEmail);
        if (
          collision ||
          allEmployees.some(
            (e) => e.id !== existing.id && normalizeEmail(e.email) === nextEmail
          )
        ) {
          throw new DomainError(
            `Email ${nextEmail} is already assigned to another employee.`,
            409,
            "DUPLICATE_EMAIL"
          );
        }
      }

      if (
        params.patch.employeeCode &&
        allEmployees.some(
          (e) =>
            e.id !== existing.id &&
            e.employeeCode.trim().toLowerCase() ===
              params.patch.employeeCode!.trim().toLowerCase()
        )
      ) {
        throw new DomainError(
          `Employee ID ${params.patch.employeeCode} is already in use.`,
          409,
          "DUPLICATE_EMPLOYEE_ID"
        );
      }

      const now = this.nowIso();
      const updated: Employee = {
        ...existing,
        ...params.patch,
        email: nextEmail,
        updatedAt: now,
        updatedBy: params.actor.email,
      };

      if (nextEmail !== existing.email) {
        tx.delete("employeeEmails", existing.email);
        tx.set("employeeEmails", nextEmail, {
          email: nextEmail,
          employeeId: existing.id,
        });
      }

      tx.set("employees", existing.id, updated);

      // If employee became inactive or uninvited, flag any active assignments involving them for review
      if (!updated.active || !updated.invited) {
        const assignments = await tx.listByEvent("assignments", eventId);
        for (const a of assignments) {
          if (
            (a.giverEmployeeId === updated.id ||
              a.recipientEmployeeId === updated.id) &&
            a.status !== "NEEDS_REVIEW"
          ) {
            tx.set("assignments", a.id, {
              ...a,
              status: "NEEDS_REVIEW",
              updatedAt: now,
              updatedBy: params.actor.email,
            });
          }
        }
      }

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "EMPLOYEE_UPDATED",
        targetType: "employee",
        targetId: existing.id,
        summary: `Updated employee ${updated.name} (${updated.email})`,
      });

      return updated;
    });
  }

  async bulkUpdateEmployeeActive(params: {
    employeeIds: string[];
    active: boolean;
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<number> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;
    const uniqueIds = Array.from(new Set(params.employeeIds));
    if (uniqueIds.length === 0) return 0;

    return this.db.runTransaction(async (tx) => {
      const now = this.nowIso();
      const assignments = !params.active
        ? await tx.listByEvent("assignments", eventId)
        : [];
      let updatedCount = 0;

      const existingMap = new Map<string, Employee>();
      for (const id of uniqueIds) {
        const emp = await tx.get("employees", id);
        if (emp) existingMap.set(id, emp);
      }

      for (const emp of existingMap.values()) {
        if (emp.active !== params.active) {
          tx.set("employees", emp.id, {
            ...emp,
            active: params.active,
            updatedAt: now,
            updatedBy: params.actor.email,
          });
          updatedCount++;
        }
      }

      if (!params.active) {
        const deactivatedSet = new Set(uniqueIds);
        for (const a of assignments) {
          if (
            (deactivatedSet.has(a.giverEmployeeId) ||
              deactivatedSet.has(a.recipientEmployeeId)) &&
            a.status !== "NEEDS_REVIEW"
          ) {
            tx.set("assignments", a.id, {
              ...a,
              status: "NEEDS_REVIEW",
              updatedAt: now,
              updatedBy: params.actor.email,
            });
          }
        }
      }

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: params.active
          ? "EMPLOYEES_BULK_ACTIVATED"
          : "EMPLOYEES_BULK_DEACTIVATED",
        targetType: "employee",
        targetId: "bulk",
        summary: `${params.active ? "Activated" : "Deactivated"} ${updatedCount} employee(s)`,
      });

      return updatedCount;
    });
  }

  async importEmployeesBatch(params: {
    rows: Array<{
      employeeCode: string;
      name: string;
      email: string;
      department: string | null;
      active: boolean;
      invited: boolean;
    }>;
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<{ createdCount: number; skippedDuplicates: string[] }> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;

    return this.db.runTransaction(async (tx) => {
      const existingEmployees = await tx.listAll("employees");
      const existingEmails = new Set(
        existingEmployees.map((e) => normalizeEmail(e.email))
      );
      const existingCodes = new Set(
        existingEmployees.map((e) => e.employeeCode.trim().toLowerCase())
      );

      const now = this.nowIso();
      let createdCount = 0;
      const skippedDuplicates: string[] = [];

      for (const row of params.rows) {
        const email = normalizeEmail(row.email);
        const codeKey = row.employeeCode.trim().toLowerCase();

        if (existingEmails.has(email) || existingCodes.has(codeKey)) {
          skippedDuplicates.push(email);
          continue;
        }

        const id = randomUUID();
        const emp: Employee = {
          id,
          employeeCode: row.employeeCode,
          name: row.name,
          email,
          department: row.department,
          active: row.active,
          invited: row.invited,
          createdAt: now,
          updatedAt: now,
          createdBy: params.actor.email,
          updatedBy: params.actor.email,
        };
        tx.set("employees", id, emp);
        tx.set("employeeEmails", email, { email, employeeId: id });
        existingEmails.add(email);
        existingCodes.add(codeKey);
        createdCount++;
      }

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "EMPLOYEES_IMPORTED",
        targetType: "employee",
        targetId: "import",
        summary: `Imported ${createdCount} employee(s) (${skippedDuplicates.length} skipped duplicates)`,
      });

      return { createdCount, skippedDuplicates };
    });
  }

  async deleteEmployeeSafe(params: {
    employeeId: string;
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<void> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;

    return this.db.runTransaction(async (tx) => {
      const emp = await tx.get("employees", params.employeeId);
      if (!emp) {
        throw new DomainError("Employee not found.", 404, "NOT_FOUND");
      }

      const responses = await tx.listByEvent("responses", eventId);
      const assignments = await tx.listByEvent("assignments", eventId);

      const hasResponse = responses.some((r) => r.employeeId === emp.id);
      const hasAssignment = assignments.some(
        (a) =>
          a.giverEmployeeId === emp.id || a.recipientEmployeeId === emp.id
      );

      if (hasResponse || hasAssignment) {
        throw new DomainError(
          "Cannot delete an employee with existing responses or Secret Santa assignments. Deactivate the employee instead to preserve audit integrity.",
          409,
          "EMPLOYEE_HAS_DEPENDENCIES"
        );
      }

      tx.delete("employees", emp.id);
      tx.delete("employeeEmails", normalizeEmail(emp.email));

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "EMPLOYEE_DELETED",
        targetType: "employee",
        targetId: emp.id,
        summary: `Deleted employee ${emp.name} (${emp.email}) with zero dependencies`,
      });
    });
  }

  async getEmployeeResponse(
    employeeId: string,
    eventId = DEFAULT_EVENT_ID
  ): Promise<EmployeeResponse | null> {
    return this.db.get("responses", `${eventId}__${employeeId}`);
  }

  async listAllResponses(
    eventId = DEFAULT_EVENT_ID
  ): Promise<EmployeeResponse[]> {
    const list = await this.db.listByEvent("responses", eventId);
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getResponseHistory(
    employeeId: string,
    eventId = DEFAULT_EVENT_ID
  ): Promise<ResponseHistoryEntry[]> {
    const list = await this.db.listByEvent("responseHistory", eventId);
    return list
      .filter((h) => h.employeeId === employeeId)
      .sort((a, b) => b.revision - a.revision);
  }

  async submitOrUpdateResponse(params: {
    employeeId: string;
    availability: "AVAILABLE" | "UNAVAILABLE";
    categoryIds: string[];
    notes: string;
    wishlistLinks: WishlistLink[];
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<{
    response: EmployeeResponse;
    flaggedAssignment: boolean;
  }> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;
    const event = await this.ensureDefaultEventAndCategories(eventId);

    return this.db.runTransaction(async (tx) => {
      const employee = await tx.get("employees", params.employeeId);
      if (!employee || !employee.active) {
        throw new DomainError(
          "Your employee record is inactive or missing.",
          403,
          "EMPLOYEE_INACTIVE"
        );
      }
      if (event.invitedOnlyMode && !employee.invited && params.actor.role !== "SUPER_ADMIN") {
        throw new DomainError(
          "Participation is restricted to invited employees.",
          403,
          "INVITATION_REQUIRED"
        );
      }

      const responseId = `${eventId}__${employee.id}`;
      const existing = await tx.get("responses", responseId);
      const categories = await tx.listByEvent("giftCategories", eventId);
      const assignments = await tx.listByEvent("assignments", eventId);

      // Enforce registration / editing windows (also check optional deadline)
      const now = this.nowIso();
      if (!existing && !event.registrationOpen) {
        throw new DomainError(
          "Secret Santa registration is currently closed.",
          403,
          "REGISTRATION_CLOSED"
        );
      }
      if (existing && !event.editingOpen) {
        throw new DomainError(
          "Response editing has been closed by the organizer.",
          403,
          "EDITING_CLOSED"
        );
      }
      if (
        event.submissionDeadline &&
        new Date(now).getTime() > new Date(event.submissionDeadline).getTime()
      ) {
        throw new DomainError(
          "The response submission deadline has passed.",
          403,
          "DEADLINE_PASSED"
        );
      }

      // Resolve category names strictly from active configured categories
      // Employees may fill gift preferences, notes, and wishlist links regardless of availability
      const categoryMap = new Map(categories.map((c) => [c.id, c]));
      const cleanCategoryIds = Array.from(new Set(params.categoryIds)).filter(
        (id) => categoryMap.has(id)
      );

      if (params.availability === "AVAILABLE" && cleanCategoryIds.length === 0) {
        throw new DomainError(
          "Please select at least one valid gift preference category.",
          400,
          "VALIDATION_ERROR"
        );
      }

      const cleanCategoryNames = cleanCategoryIds.map(
        (id) => categoryMap.get(id)!.name
      );
      const cleanNotes = params.notes;
      const cleanLinks = params.wishlistLinks;

      const revision = existing ? existing.revision + 1 : 1;
      const relatedAssignments = assignments.filter(
        (a) =>
          a.giverEmployeeId === employee.id ||
          a.recipientEmployeeId === employee.id
      );

      let needsOrganizerReview = existing?.needsOrganizerReview || false;
      let reviewReason = existing?.reviewReason || null;
      let flaggedAssignment = false;

      if (existing && relatedAssignments.length > 0) {
        const availabilityChanged = existing.availability !== params.availability;
        if (availabilityChanged) {
          needsOrganizerReview = true;
          reviewReason =
            params.availability === "UNAVAILABLE"
              ? "AVAILABILITY_CHANGED_TO_UNAVAILABLE"
              : "AVAILABILITY_CHANGED_TO_AVAILABLE";
          flaggedAssignment = true;

          // Flag existing assignments for organizer review without silently changing or deleting them
          for (const a of relatedAssignments) {
            tx.set("assignments", a.id, {
              ...a,
              status: "NEEDS_REVIEW",
              updatedAt: now,
              updatedBy: params.actor.email,
            });
            const histId = randomUUID();
            tx.set("assignmentHistory", histId, {
              id: histId,
              eventId,
              assignmentId: a.id,
              giverEmployeeId: a.giverEmployeeId,
              giverEmail: a.giverEmail,
              previousRecipientId: a.recipientEmployeeId,
              newRecipientId: a.recipientEmployeeId,
              action: "FLAGGED_FOR_REVIEW",
              method: a.method,
              reason: `Employee ${employee.name} changed availability from ${existing.availability} to ${params.availability}`,
              performedBy: params.actor.email,
              performedAt: now,
            });
          }
        } else {
          // Check if recipient preferences changed while assigned
          const recipientAssignments = assignments.filter(
            (a) => a.recipientEmployeeId === employee.id
          );
          if (recipientAssignments.length > 0) {
            needsOrganizerReview = true;
            reviewReason = "PREFERENCES_UPDATED";
            flaggedAssignment = true;

            for (const a of recipientAssignments) {
              const nextMsgStatus: MessageStatus =
                a.messageStatus === "COPIED" ||
                a.messageStatus === "MARKED_SHARED"
                  ? "REQUIRES_UPDATE"
                  : a.messageStatus;
              tx.set("assignments", a.id, {
                ...a,
                messageStatus: nextMsgStatus,
                updatedAt: now,
                updatedBy: params.actor.email,
              });
            }
          }
        }
      }

      const nextResponse: EmployeeResponse = {
        id: responseId,
        eventId,
        employeeId: employee.id,
        employeeEmail: employee.email,
        employeeName: employee.name,
        department: employee.department,
        availability: params.availability,
        status: existing ? "UPDATED" : "SUBMITTED",
        categoryIds: cleanCategoryIds,
        categoryNames: cleanCategoryNames,
        notes: cleanNotes,
        wishlistLinks: cleanLinks,
        revision,
        submittedAt: existing?.submittedAt || now,
        updatedAt: now,
        needsOrganizerReview,
        reviewReason,
        createdBy: existing?.createdBy || params.actor.email,
        updatedBy: params.actor.email,
      };

      tx.set("responses", responseId, nextResponse);

      const historyId = randomUUID();
      tx.set("responseHistory", historyId, {
        id: historyId,
        eventId,
        employeeId: employee.id,
        responseId,
        revision,
        availability: params.availability,
        categoryIds: cleanCategoryIds,
        categoryNames: cleanCategoryNames,
        notes: cleanNotes,
        wishlistLinks: cleanLinks,
        changedAt: now,
        changedBy: params.actor.email,
        changeSummary: existing
          ? `Updated response (revision ${revision})`
          : "Initial response submitted",
      });

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: existing ? "RESPONSE_UPDATED" : "RESPONSE_SUBMITTED",
        targetType: "response",
        targetId: responseId,
        summary: `${employee.name} ${existing ? "updated" : "submitted"} availability (${params.availability})`,
        metadata: { revision, flaggedAssignment },
      });

      return { response: nextResponse, flaggedAssignment };
    });
  }

  async listAssignments(
    eventId = DEFAULT_EVENT_ID
  ): Promise<SecretSantaAssignment[]> {
    const list = await this.db.listByEvent("assignments", eventId);
    return list.sort((a, b) => a.giverName.localeCompare(b.giverName));
  }

  async getAssignmentHistory(
    eventId = DEFAULT_EVENT_ID
  ): Promise<AssignmentHistoryEntry[]> {
    const list = await this.db.listByEvent("assignmentHistory", eventId);
    return list.sort((a, b) => b.performedAt.localeCompare(a.performedAt));
  }

  private getEligibleEmployeeIds(
    employees: Employee[],
    responses: EmployeeResponse[]
  ): {
    eligibleIds: string[];
    employeeMap: Map<string, Employee>;
    responseMap: Map<string, EmployeeResponse>;
  } {
    const employeeMap = new Map(employees.map((e) => [e.id, e]));
    const responseMap = new Map(responses.map((r) => [r.employeeId, r]));
    const eligibleIds = employees
      .filter((e) => {
        if (!e.active || !e.invited) return false;
        const r = responseMap.get(e.id);
        return r?.availability === "AVAILABLE";
      })
      .map((e) => e.id);
    return { eligibleIds, employeeMap, responseMap };
  }

  async generateAllAssignments(params: {
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<{
    createdCount: number;
    assignments: SecretSantaAssignment[];
    preflight: ReturnType<typeof buildDrawPreflightSummary>;
  }> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;

    return this.db.runTransaction(async (tx) => {
      const employees = await tx.listAll("employees");
      const responses = await tx.listByEvent("responses", eventId);
      const existingAssignments = await tx.listByEvent("assignments", eventId);

      const { eligibleIds, employeeMap } = this.getEligibleEmployeeIds(
        employees,
        responses
      );

      const drawResult = generateDrawForRemaining({
        eligibleEmployeeIds: eligibleIds,
        existingAssignments,
      });

      if (!drawResult.success) {
        throw new DomainError(
          drawResult.error || "Unable to generate a valid Secret Santa draw.",
          400,
          "DRAW_INFEASIBLE"
        );
      }

      const now = this.nowIso();
      const created: SecretSantaAssignment[] = [];

      for (const pair of drawResult.pairs) {
        const giver = employeeMap.get(pair.giverEmployeeId)!;
        const recipient = employeeMap.get(pair.recipientEmployeeId)!;
        const assignmentId = `${eventId}__${giver.id}`;
        const reservationId = `${eventId}__${recipient.id}`;

        // Concurrency & uniqueness invariant check inside transaction
        const existingGiverAssignment = await tx.get("assignments", assignmentId);
        if (existingGiverAssignment) {
          throw new DomainError(
            `Concurrent assignment conflict for ${giver.name}.`,
            409,
            "CONCURRENT_CONFLICT"
          );
        }
        const existingReservation = await tx.get(
          "recipientReservations",
          reservationId
        );
        if (existingReservation) {
          throw new DomainError(
            `Recipient ${recipient.name} is already reserved by another assignment.`,
            409,
            "RECIPIENT_RESERVED"
          );
        }

        const assignment: SecretSantaAssignment = {
          id: assignmentId,
          eventId,
          giverEmployeeId: giver.id,
          giverName: giver.name,
          giverEmail: giver.email,
          recipientEmployeeId: recipient.id,
          recipientName: recipient.name,
          recipientEmail: recipient.email,
          method: "RANDOM",
          status: "ACTIVE",
          locked: false,
          manualOverride: false,
          overrideReason: null,
          messageStatus: "NOT_COPIED",
          messageCopiedAt: null,
          messageSharedAt: null,
          assignedAt: now,
          updatedAt: now,
          createdBy: params.actor.email,
          updatedBy: params.actor.email,
        };

        tx.set("assignments", assignmentId, assignment);
        tx.set("recipientReservations", reservationId, {
          id: reservationId,
          eventId,
          recipientEmployeeId: recipient.id,
          giverEmployeeId: giver.id,
          updatedAt: now,
        });

        const histId = randomUUID();
        tx.set("assignmentHistory", histId, {
          id: histId,
          eventId,
          assignmentId,
          giverEmployeeId: giver.id,
          giverEmail: giver.email,
          previousRecipientId: null,
          newRecipientId: recipient.id,
          action: "CREATED",
          method: "RANDOM",
          reason: "Generated via Secret Santa random draw",
          performedBy: params.actor.email,
          performedAt: now,
        });

        created.push(assignment);
      }

      const allAssignments = [...existingAssignments, ...created];
      const preflight = buildDrawPreflightSummary({
        employees,
        responses,
        assignments: allAssignments,
      });

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "DRAW_GENERATED",
        targetType: "draw",
        targetId: eventId,
        summary: `Generated ${created.length} Secret Santa assignment(s)`,
        metadata: { createdCount: created.length },
      });

      return {
        createdCount: created.length,
        assignments: allAssignments,
        preflight,
      };
    });
  }

  async assignIndividualRandom(params: {
    giverEmployeeId: string;
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<SecretSantaAssignment> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;

    return this.db.runTransaction(async (tx) => {
      const employees = await tx.listAll("employees");
      const responses = await tx.listByEvent("responses", eventId);
      const existingAssignments = await tx.listByEvent("assignments", eventId);

      const { eligibleIds, employeeMap } = this.getEligibleEmployeeIds(
        employees,
        responses
      );

      const pick = selectIndividualRandomRecipient({
        targetGiverId: params.giverEmployeeId,
        eligibleEmployeeIds: eligibleIds,
        existingAssignments,
      });

      if (!pick.success || !pick.recipientEmployeeId) {
        throw new DomainError(
          pick.error || "Cannot assign a random recipient to this employee.",
          400,
          "DRAW_INFEASIBLE"
        );
      }

      const giver = employeeMap.get(params.giverEmployeeId)!;
      const recipient = employeeMap.get(pick.recipientEmployeeId)!;
      const assignmentId = `${eventId}__${giver.id}`;
      const reservationId = `${eventId}__${recipient.id}`;
      const now = this.nowIso();

      const assignment: SecretSantaAssignment = {
        id: assignmentId,
        eventId,
        giverEmployeeId: giver.id,
        giverName: giver.name,
        giverEmail: giver.email,
        recipientEmployeeId: recipient.id,
        recipientName: recipient.name,
        recipientEmail: recipient.email,
        method: "RANDOM",
        status: "ACTIVE",
        locked: false,
        manualOverride: false,
        overrideReason: null,
        messageStatus: "NOT_COPIED",
        messageCopiedAt: null,
        messageSharedAt: null,
        assignedAt: now,
        updatedAt: now,
        createdBy: params.actor.email,
        updatedBy: params.actor.email,
      };

      tx.set("assignments", assignmentId, assignment);
      tx.set("recipientReservations", reservationId, {
        id: reservationId,
        eventId,
        recipientEmployeeId: recipient.id,
        giverEmployeeId: giver.id,
        updatedAt: now,
      });

      const histId = randomUUID();
      tx.set("assignmentHistory", histId, {
        id: histId,
        eventId,
        assignmentId,
        giverEmployeeId: giver.id,
        giverEmail: giver.email,
        previousRecipientId: null,
        newRecipientId: recipient.id,
        action: "CREATED",
        method: "RANDOM",
        reason: "Individual random recipient assignment",
        performedBy: params.actor.email,
        performedAt: now,
      });

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "INDIVIDUAL_RANDOM_ASSIGNED",
        targetType: "assignment",
        targetId: assignmentId,
        summary: `Randomly assigned recipient to ${giver.name}`,
      });

      return assignment;
    });
  }

  async manualAssignOrReassign(params: {
    giverEmployeeId: string;
    recipientEmployeeId: string;
    allowDuplicateOverride: boolean;
    overrideReason: string;
    confirmReassign: boolean;
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<{
    assignment: SecretSantaAssignment;
    messageWarning: string | null;
  }> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;

    if (params.giverEmployeeId === params.recipientEmployeeId) {
      throw new DomainError(
        "Self-assignment is blocked: an employee cannot be their own Secret Santa.",
        400,
        "SELF_ASSIGNMENT_BLOCKED"
      );
    }

    return this.db.runTransaction(async (tx) => {
      const giver = await tx.get("employees", params.giverEmployeeId);
      const recipient = await tx.get("employees", params.recipientEmployeeId);
      if (!giver || !recipient) {
        throw new DomainError(
          "Selected giver or recipient employee was not found.",
          404,
          "NOT_FOUND"
        );
      }

      const responses = await tx.listByEvent("responses", eventId);
      const giverResp = responses.find((r) => r.employeeId === giver.id);
      const recipientResp = responses.find((r) => r.employeeId === recipient.id);

      if (
        !giver.active ||
        !giver.invited ||
        giverResp?.availability !== "AVAILABLE"
      ) {
        throw new DomainError(
          `${giver.name} is not an active, invited, and available participant.`,
          400,
          "GIVER_INELIGIBLE"
        );
      }

      if (
        !recipient.active ||
        !recipient.invited ||
        recipientResp?.availability !== "AVAILABLE"
      ) {
        throw new DomainError(
          `${recipient.name} is not an active, invited, and available participant.`,
          400,
          "RECIPIENT_INELIGIBLE"
        );
      }

      const allAssignments = await tx.listByEvent("assignments", eventId);
      const assignmentId = `${eventId}__${giver.id}`;
      const existingAssignment = allAssignments.find(
        (a) => a.id === assignmentId
      );

      if (existingAssignment) {
        if (existingAssignment.locked) {
          throw new DomainError(
            "This assignment is locked. Unlock it before reassigning.",
            409,
            "ASSIGNMENT_LOCKED"
          );
        }
        if (!params.confirmReassign) {
          throw new DomainError(
            "Reassigning an existing Secret Santa requires explicit confirmation.",
            409,
            "CONFIRMATION_REQUIRED"
          );
        }
      }

      const otherAssignmentsWithRecipient = allAssignments.filter(
        (a) =>
          a.id !== assignmentId && a.recipientEmployeeId === recipient.id
      );

      const isDuplicateRecipient = otherAssignmentsWithRecipient.length > 0;
      if (isDuplicateRecipient) {
        if (!params.allowDuplicateOverride) {
          throw new DomainError(
            `${recipient.name} is already assigned to ${otherAssignmentsWithRecipient[0].giverName}. Enable duplicate override with a mandatory reason to proceed.`,
            409,
            "DUPLICATE_RECIPIENT_WARNING"
          );
        }
        if (!params.overrideReason || params.overrideReason.trim().length < 5) {
          throw new DomainError(
            "A mandatory reason (at least 5 characters) is required for a duplicate recipient override.",
            400,
            "OVERRIDE_REASON_REQUIRED"
          );
        }
      }

      const now = this.nowIso();
      let messageWarning: string | null = null;
      let nextMessageStatus: MessageStatus = "NOT_COPIED";

      if (
        existingAssignment &&
        (existingAssignment.messageStatus === "COPIED" ||
          existingAssignment.messageStatus === "MARKED_SHARED" ||
          existingAssignment.messageStatus === "REQUIRES_UPDATE")
      ) {
        nextMessageStatus = "REQUIRES_UPDATE";
        messageWarning = `Warning: A message was previously ${
          existingAssignment.messageStatus === "MARKED_SHARED"
            ? "marked as shared"
            : "copied"
        } for ${giver.name}. You must copy and resend the updated message.`;
      }

      // Release previous recipient reservation if no other giver holds it
      if (
        existingAssignment &&
        existingAssignment.recipientEmployeeId !== recipient.id
      ) {
        const stillHeldByOther = allAssignments.some(
          (a) =>
            a.id !== assignmentId &&
            a.recipientEmployeeId === existingAssignment.recipientEmployeeId
        );
        if (!stillHeldByOther) {
          tx.delete(
            "recipientReservations",
            `${eventId}__${existingAssignment.recipientEmployeeId}`
          );
        }
      }

      const assignment: SecretSantaAssignment = {
        id: assignmentId,
        eventId,
        giverEmployeeId: giver.id,
        giverName: giver.name,
        giverEmail: giver.email,
        recipientEmployeeId: recipient.id,
        recipientName: recipient.name,
        recipientEmail: recipient.email,
        method: "MANUAL",
        status: "ACTIVE",
        locked: existingAssignment?.locked || false,
        manualOverride: isDuplicateRecipient,
        overrideReason: isDuplicateRecipient ? params.overrideReason.trim() : null,
        messageStatus: nextMessageStatus,
        messageCopiedAt: existingAssignment?.messageCopiedAt || null,
        messageSharedAt: existingAssignment?.messageSharedAt || null,
        assignedAt: now,
        updatedAt: now,
        createdBy: existingAssignment?.createdBy || params.actor.email,
        updatedBy: params.actor.email,
      };

      tx.set("assignments", assignmentId, assignment);
      tx.set("recipientReservations", `${eventId}__${recipient.id}`, {
        id: `${eventId}__${recipient.id}`,
        eventId,
        recipientEmployeeId: recipient.id,
        giverEmployeeId: giver.id,
        updatedAt: now,
      });

      const histId = randomUUID();
      tx.set("assignmentHistory", histId, {
        id: histId,
        eventId,
        assignmentId,
        giverEmployeeId: giver.id,
        giverEmail: giver.email,
        previousRecipientId: existingAssignment?.recipientEmployeeId || null,
        newRecipientId: recipient.id,
        action: existingAssignment ? "REASSIGNED" : "CREATED",
        method: "MANUAL",
        reason: isDuplicateRecipient
          ? `Manual duplicate override: ${params.overrideReason.trim()}`
          : existingAssignment
          ? "Manual reassignment by Super Admin"
          : "Manual assignment by Super Admin",
        performedBy: params.actor.email,
        performedAt: now,
      });

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: existingAssignment
          ? "ASSIGNMENT_REASSIGNED"
          : "ASSIGNMENT_MANUAL_CREATED",
        targetType: "assignment",
        targetId: assignmentId,
        summary: `${existingAssignment ? "Reassigned" : "Manually assigned"} ${giver.name} -> ${recipient.name}${isDuplicateRecipient ? " (duplicate override)" : ""}`,
        metadata: { manualOverride: isDuplicateRecipient },
      });

      return { assignment, messageWarning };
    });
  }

  async toggleAssignmentLock(params: {
    assignmentId: string;
    locked: boolean;
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<SecretSantaAssignment> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;

    return this.db.runTransaction(async (tx) => {
      const existing = await tx.get("assignments", params.assignmentId);
      if (!existing) {
        throw new DomainError("Assignment not found.", 404, "NOT_FOUND");
      }
      const now = this.nowIso();
      const updated: SecretSantaAssignment = {
        ...existing,
        locked: params.locked,
        updatedAt: now,
        updatedBy: params.actor.email,
      };
      tx.set("assignments", existing.id, updated);

      const histId = randomUUID();
      tx.set("assignmentHistory", histId, {
        id: histId,
        eventId,
        assignmentId: existing.id,
        giverEmployeeId: existing.giverEmployeeId,
        giverEmail: existing.giverEmail,
        previousRecipientId: existing.recipientEmployeeId,
        newRecipientId: existing.recipientEmployeeId,
        action: params.locked ? "LOCKED" : "UNLOCKED",
        method: existing.method,
        reason: params.locked ? "Locked by organizer" : "Unlocked by organizer",
        performedBy: params.actor.email,
        performedAt: now,
      });

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: params.locked ? "ASSIGNMENT_LOCKED" : "ASSIGNMENT_UNLOCKED",
        targetType: "assignment",
        targetId: existing.id,
        summary: `${params.locked ? "Locked" : "Unlocked"} assignment for ${existing.giverName}`,
      });

      return updated;
    });
  }

  async removeAssignment(params: {
    assignmentId: string;
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<void> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;

    return this.db.runTransaction(async (tx) => {
      const existing = await tx.get("assignments", params.assignmentId);
      if (!existing) {
        throw new DomainError("Assignment not found.", 404, "NOT_FOUND");
      }
      if (existing.locked) {
        throw new DomainError(
          "Locked assignment cannot be removed. Unlock it first.",
          409,
          "ASSIGNMENT_LOCKED"
        );
      }

      const all = await tx.listByEvent("assignments", eventId);
      const stillHeldByOther = all.some(
        (a) =>
          a.id !== existing.id &&
          a.recipientEmployeeId === existing.recipientEmployeeId
      );

      tx.delete("assignments", existing.id);
      if (!stillHeldByOther) {
        tx.delete(
          "recipientReservations",
          `${eventId}__${existing.recipientEmployeeId}`
        );
      }

      const now = this.nowIso();
      const histId = randomUUID();
      tx.set("assignmentHistory", histId, {
        id: histId,
        eventId,
        assignmentId: existing.id,
        giverEmployeeId: existing.giverEmployeeId,
        giverEmail: existing.giverEmail,
        previousRecipientId: existing.recipientEmployeeId,
        newRecipientId: null,
        action: "REMOVED",
        method: existing.method,
        reason: "Removed by organizer",
        performedBy: params.actor.email,
        performedAt: now,
      });

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "ASSIGNMENT_REMOVED",
        targetType: "assignment",
        targetId: existing.id,
        summary: `Removed assignment for ${existing.giverName}`,
      });
    });
  }

  async resetDraw(params: {
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<{ removedCount: number; preservedLockedCount: number }> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;

    return this.db.runTransaction(async (tx) => {
      const all = await tx.listByEvent("assignments", eventId);
      const reservations = await tx.listByEvent(
        "recipientReservations",
        eventId
      );
      const now = this.nowIso();

      const locked = all.filter((a) => a.locked);
      const unlocked = all.filter((a) => !a.locked);
      const lockedRecipientIds = new Set(locked.map((a) => a.recipientEmployeeId));

      for (const a of unlocked) {
        tx.delete("assignments", a.id);
        const histId = randomUUID();
        tx.set("assignmentHistory", histId, {
          id: histId,
          eventId,
          assignmentId: a.id,
          giverEmployeeId: a.giverEmployeeId,
          giverEmail: a.giverEmail,
          previousRecipientId: a.recipientEmployeeId,
          newRecipientId: null,
          action: "RESET",
          method: a.method,
          reason: "Draw reset (unlocked assignment cleared)",
          performedBy: params.actor.email,
          performedAt: now,
        });
      }

      for (const res of reservations) {
        if (!lockedRecipientIds.has(res.recipientEmployeeId)) {
          tx.delete("recipientReservations", res.id);
        }
      }

      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "DRAW_RESET",
        targetType: "draw",
        targetId: eventId,
        summary: `Reset Secret Santa draw: cleared ${unlocked.length}, preserved ${locked.length} locked`,
      });

      return {
        removedCount: unlocked.length,
        preservedLockedCount: locked.length,
      };
    });
  }

  async updateAssignmentMessageStatus(params: {
    assignmentId: string;
    messageStatus: Extract<MessageStatus, "COPIED" | "MARKED_SHARED">;
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<SecretSantaAssignment> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;

    return this.db.runTransaction(async (tx) => {
      const existing = await tx.get("assignments", params.assignmentId);
      if (!existing) {
        throw new DomainError("Assignment not found.", 404, "NOT_FOUND");
      }

      const now = this.nowIso();
      const updated: SecretSantaAssignment = {
        ...existing,
        messageStatus: params.messageStatus,
        messageCopiedAt:
          params.messageStatus === "COPIED"
            ? now
            : existing.messageCopiedAt,
        messageSharedAt:
          params.messageStatus === "MARKED_SHARED"
            ? now
            : existing.messageSharedAt,
        updatedAt: now,
        updatedBy: params.actor.email,
      };

      tx.set("assignments", existing.id, updated);

      const histId = randomUUID();
      tx.set("assignmentHistory", histId, {
        id: histId,
        eventId,
        assignmentId: existing.id,
        giverEmployeeId: existing.giverEmployeeId,
        giverEmail: existing.giverEmail,
        previousRecipientId: existing.recipientEmployeeId,
        newRecipientId: existing.recipientEmployeeId,
        action:
          params.messageStatus === "MARKED_SHARED"
            ? "MESSAGE_SHARED"
            : "MESSAGE_COPIED",
        method: existing.method,
        reason: `Message marked as ${params.messageStatus}`,
        performedBy: params.actor.email,
        performedAt: now,
      });

      return updated;
    });
  }

  async getDashboardSummary(
    eventId = DEFAULT_EVENT_ID
  ): Promise<{
    summary: DashboardSummary;
    preflight: ReturnType<typeof buildDrawPreflightSummary>;
  }> {
    const [employees, responses, assignments] = await Promise.all([
      this.listEmployees(),
      this.listAllResponses(eventId),
      this.listAssignments(eventId),
    ]);

    const invitedActiveEmployees = employees.filter((e) => e.active && e.invited);
    const invitedIds = new Set(invitedActiveEmployees.map((e) => e.id));
    const responseByEmp = new Map(responses.map((r) => [r.employeeId, r]));

    const invitedResponses = responses.filter((r) => invitedIds.has(r.employeeId));
    const availableCount = invitedResponses.filter(
      (r) => r.availability === "AVAILABLE"
    ).length;
    const unavailableCount = invitedResponses.filter(
      (r) => r.availability === "UNAVAILABLE"
    ).length;
    const totalInvited = invitedActiveEmployees.length;
    const totalReceived = invitedResponses.length;
    const pendingCount = Math.max(0, totalInvited - totalReceived);

    const eligibleEmployees = invitedActiveEmployees.filter(
      (e) => responseByEmp.get(e.id)?.availability === "AVAILABLE"
    );
    const eligibleSet = new Set(eligibleEmployees.map((e) => e.id));
    const assignedGivers = new Set(assignments.map((a) => a.giverEmployeeId));
    const assignedRecipients = new Set(
      assignments.map((a) => a.recipientEmployeeId)
    );

    const preflight = buildDrawPreflightSummary({
      employees,
      responses,
      assignments,
    });

    const summary: DashboardSummary = {
      totalInvitedEmployees: totalInvited,
      totalActiveEmployees: employees.filter((e) => e.active).length,
      totalResponsesReceived: totalReceived,
      pendingResponses: pendingCount,
      availableEmployees: availableCount,
      unavailableEmployees: unavailableCount,
      participationPercentage:
        totalReceived > 0
          ? Math.round((availableCount / totalReceived) * 100)
          : 0,
      responseCompletionPercentage:
        totalInvited > 0
          ? Math.round((totalReceived / totalInvited) * 100)
          : 0,
      assignedSecretSantas: assignments.length,
      unassignedSecretSantas: eligibleEmployees.filter(
        (e) => !assignedGivers.has(e.id)
      ).length,
      recipientsAwaitingAssignment: eligibleEmployees.filter(
        (e) => !assignedRecipients.has(e.id)
      ).length,
      messagesMarkedAsShared: assignments.filter(
        (a) => a.messageStatus === "MARKED_SHARED"
      ).length,
      messagesCopiedNotShared: assignments.filter(
        (a) => a.messageStatus === "COPIED"
      ).length,
      assignmentsRequiringReview: assignments.filter(
        (a) =>
          a.status === "NEEDS_REVIEW" || a.messageStatus === "REQUIRES_UPDATE"
      ).length + responses.filter((r) => r.needsOrganizerReview).length,
      manualDuplicateExceptions: preflight.duplicateRecipients.length,
      standardOneToOneValid:
        eligibleSet.size >= 2 &&
        assignments.length === eligibleSet.size &&
        preflight.duplicateRecipients.length === 0 &&
        preflight.missingRecipients.length === 0 &&
        preflight.validationIssues.length === 0,
    };

    return { summary, preflight };
  }

  async listAuditLogs(eventId = DEFAULT_EVENT_ID): Promise<AuditLogEntry[]> {
    const logs = await this.db.listByEvent("auditLogs", eventId);
    return logs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async acknowledgeResponseReview(params: {
    responseId: string;
    actor: { email: string; uid: string; role: UserRole };
    eventId?: string;
  }): Promise<void> {
    const eventId = params.eventId || DEFAULT_EVENT_ID;
    await this.db.runTransaction(async (tx) => {
      const resp = await tx.get("responses", params.responseId);
      if (!resp) return;
      tx.set("responses", resp.id, {
        ...resp,
        needsOrganizerReview: false,
        reviewReason: null,
        updatedAt: this.nowIso(),
        updatedBy: params.actor.email,
      });
      this.writeAuditTx(tx, {
        eventId,
        actorEmail: params.actor.email,
        actorUid: params.actor.uid,
        actorRole: params.actor.role,
        action: "RESPONSE_REVIEW_ACKNOWLEDGED",
        targetType: "response",
        targetId: resp.id,
        summary: `Cleared review flag on response for ${resp.employeeName}`,
      });
    });
  }
}
