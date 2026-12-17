import { describe, expect, it } from "vitest";
import { InMemoryPersistenceAdapter } from "@/lib/db/adapters";
import { SecretSantaRepository } from "@/lib/db/repository";

const ADMIN = {
  email: "bhoomi.barot@hiddenbrains.in",
  uid: "admin-uid",
  role: "SUPER_ADMIN" as const,
};

describe("Dashboard Metrics, Reassignment Warnings, & Closure Rules", () => {
  it("computes accurate live dashboard counts and pending calculations", async () => {
    const repo = new SecretSantaRepository(new InMemoryPersistenceAdapter());
    const event = await repo.ensureDefaultEventAndCategories();
    const cats = await repo.listGiftCategories(event.id, true);

    const e1 = await repo.createEmployee({
      employeeCode: "HB-1",
      name: "Alice",
      email: "alice@hiddenbrains.in",
      department: "Eng",
      active: true,
      invited: true,
      actor: ADMIN,
    });
    const e2 = await repo.createEmployee({
      employeeCode: "HB-2",
      name: "Bob",
      email: "bob@hiddenbrains.in",
      department: "Eng",
      active: true,
      invited: true,
      actor: ADMIN,
    });
    const e3 = await repo.createEmployee({
      employeeCode: "HB-3",
      name: "Charlie",
      email: "charlie@hiddenbrains.in",
      department: "Design",
      active: true,
      invited: true,
      actor: ADMIN,
    });
    // Inactive / uninvited employee must NOT inflate pending counts
    await repo.createEmployee({
      employeeCode: "HB-4",
      name: "Inactive User",
      email: "inactive@hiddenbrains.in",
      department: "Design",
      active: false,
      invited: true,
      actor: ADMIN,
    });

    await repo.submitOrUpdateResponse({
      employeeId: e1.id,
      availability: "AVAILABLE",
      categoryIds: [cats[0].id],
      notes: "",
      wishlistLinks: [],
      actor: { email: e1.email, uid: "u1", role: "EMPLOYEE" },
    });
    await repo.submitOrUpdateResponse({
      employeeId: e2.id,
      availability: "UNAVAILABLE",
      categoryIds: [],
      notes: "",
      wishlistLinks: [],
      actor: { email: e2.email, uid: "u2", role: "EMPLOYEE" },
    });

    const { summary } = await repo.getDashboardSummary();
    expect(summary.totalInvitedEmployees).toBe(3);
    expect(summary.totalResponsesReceived).toBe(2);
    expect(summary.pendingResponses).toBe(1); // Charlie only
    expect(summary.availableEmployees).toBe(1);
    expect(summary.unavailableEmployees).toBe(1);
    expect(summary.participationPercentage).toBe(50);
    expect(summary.responseCompletionPercentage).toBe(67);

    // Charlie responds AVAILABLE -> now 2 eligible (Alice & Charlie)
    await repo.submitOrUpdateResponse({
      employeeId: e3.id,
      availability: "AVAILABLE",
      categoryIds: [cats[1].id],
      notes: "",
      wishlistLinks: [],
      actor: { email: e3.email, uid: "u3", role: "EMPLOYEE" },
    });

    await repo.generateAllAssignments({ actor: ADMIN });
    const afterDraw = await repo.getDashboardSummary();
    expect(afterDraw.summary.assignedSecretSantas).toBe(2);
    expect(afterDraw.summary.unassignedSecretSantas).toBe(0);
    expect(afterDraw.summary.recipientsAwaitingAssignment).toBe(0);
    expect(afterDraw.summary.standardOneToOneValid).toBe(true);
  });

  it("flags messageStatus as REQUIRES_UPDATE when reassigning after message was marked shared, and enforces editingOpen", async () => {
    const repo = new SecretSantaRepository(new InMemoryPersistenceAdapter());
    const event = await repo.ensureDefaultEventAndCategories();
    const cats = await repo.listGiftCategories(event.id, true);

    const employees = [];
    for (let i = 1; i <= 3; i++) {
      const emp = await repo.createEmployee({
        employeeCode: `HB-${i}`,
        name: `User ${i}`,
        email: `user${i}@hiddenbrains.in`,
        department: "Tech",
        active: true,
        invited: true,
        actor: ADMIN,
      });
      await repo.submitOrUpdateResponse({
        employeeId: emp.id,
        availability: "AVAILABLE",
        categoryIds: [cats[0].id],
        notes: "",
        wishlistLinks: [],
        actor: { email: emp.email, uid: `u${i}`, role: "EMPLOYEE" },
      });
      employees.push(emp);
    }

    await repo.generateAllAssignments({ actor: ADMIN });
    const assignments = await repo.listAssignments();
    const target = assignments[0];

    await repo.updateAssignmentMessageStatus({
      assignmentId: target.id,
      messageStatus: "MARKED_SHARED",
      actor: ADMIN,
    });

    const otherRecipient = employees.find(
      (e) =>
        e.id !== target.giverEmployeeId && e.id !== target.recipientEmployeeId
    )!;

    const reassigned = await repo.manualAssignOrReassign({
      giverEmployeeId: target.giverEmployeeId,
      recipientEmployeeId: otherRecipient.id,
      allowDuplicateOverride: true,
      overrideReason: "Manual swap after message shared",
      confirmReassign: true,
      actor: ADMIN,
    });

    expect(reassigned.assignment.messageStatus).toBe("REQUIRES_UPDATE");
    expect(reassigned.messageWarning).toContain("marked as shared");

    // Close editing and verify existing employee cannot update response
    await repo.updateEventConfig({
      patch: { editingOpen: false },
      actor: ADMIN,
    });

    await expect(
      repo.submitOrUpdateResponse({
        employeeId: employees[0].id,
        availability: "AVAILABLE",
        categoryIds: [cats[1].id],
        notes: "Late edit",
        wishlistLinks: [],
        actor: { email: employees[0].email, uid: "u1", role: "EMPLOYEE" },
      })
    ).rejects.toThrow(/editing has been closed/i);
  });
});
