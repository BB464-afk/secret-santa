import { describe, expect, it } from "vitest";
import { parseEmployeeImportBuffer } from "@/lib/csv-import";
import { InMemoryPersistenceAdapter } from "@/lib/db/adapters";
import { DomainError, SecretSantaRepository } from "@/lib/db/repository";

const ADMIN_ACTOR = {
  email: "bhoomi.barot@hiddenbrains.in",
  uid: "admin-uid",
  role: "SUPER_ADMIN" as const,
};

async function setupSeededRepo(participantCount = 4) {
  const repo = new SecretSantaRepository(new InMemoryPersistenceAdapter());
  const event = await repo.ensureDefaultEventAndCategories();
  const categories = await repo.listGiftCategories(event.id, true);

  const employees = [];
  for (let i = 1; i <= participantCount; i++) {
    const emp = await repo.createEmployee({
      employeeCode: `HB-${100 + i}`,
      name: `Employee ${i}`,
      email: `emp${i}@hiddenbrains.in`,
      department: i % 2 === 0 ? "Engineering" : "Design",
      active: true,
      invited: true,
      actor: ADMIN_ACTOR,
    });
    employees.push(emp);
  }

  return { repo, event, categories, employees };
}

describe("Repository Workflows, Security & Concurrency", () => {
  it("enforces unique lowercase employee emails, CSV import validation, and safe delete dependencies", async () => {
    const { repo, categories, employees } = await setupSeededRepo(2);

    await expect(
      repo.createEmployee({
        employeeCode: "HB-999",
        name: "Dup",
        email: "EMP1@hiddenbrains.in",
        department: null,
        active: true,
        invited: true,
        actor: ADMIN_ACTOR,
      })
    ).rejects.toThrow(/already exists/i);

    const csv = [
      "Employee ID,Employee Name,Official Email,Department,Active,Invited",
      "HB-201,Valid User,valid.user@hiddenbrains.in,QA,true,true",
      "HB-202,Dup Existing,emp1@hiddenbrains.in,QA,true,true",
      "HB-203,Bad Domain,bad@gmail.com,QA,true,true",
      "HB-204,Dup In File,valid.user@hiddenbrains.in,QA,true,true",
    ].join("\n");

    const preview = await parseEmployeeImportBuffer({
      buffer: Buffer.from(csv, "utf8"),
      filename: "roster.csv",
      existingEmployees: employees,
    });
    expect(preview.validCount).toBe(1);
    expect(preview.alreadyExistsCount).toBe(1);
    expect(preview.invalidCount).toBe(1);
    expect(preview.duplicateInFileCount).toBe(1);

    // Submit response for emp1, then verify emp1 cannot be deleted
    await repo.submitOrUpdateResponse({
      employeeId: employees[0].id,
      availability: "AVAILABLE",
      categoryIds: [categories[0].id],
      notes: "Sci-fi books",
      wishlistLinks: [],
      actor: { email: employees[0].email, uid: "u1", role: "EMPLOYEE" },
    });

    await expect(
      repo.deleteEmployeeSafe({
        employeeId: employees[0].id,
        actor: ADMIN_ACTOR,
      })
    ).rejects.toThrow(/Cannot delete/i);

    // Emp2 has no responses or assignments, so safe delete succeeds
    await repo.deleteEmployeeSafe({
      employeeId: employees[1].id,
      actor: ADMIN_ACTOR,
    });
  });

  it("maintains single active response per employee, revision history, and allows filling preferences even when UNAVAILABLE", async () => {
    const { repo, categories, employees } = await setupSeededRepo(3);
    const emp = employees[0];
    const empActor = { email: emp.email, uid: "u1", role: "EMPLOYEE" as const };

    const first = await repo.submitOrUpdateResponse({
      employeeId: emp.id,
      availability: "AVAILABLE",
      categoryIds: [categories[0].id, categories[1].id],
      notes: "Dark chocolate",
      wishlistLinks: [{ title: "Mug", url: "https://www.amazon.in/dp/B001" }],
      actor: empActor,
    });
    expect(first.response.revision).toBe(1);
    expect(first.response.status).toBe("SUBMITTED");

    // Change to UNAVAILABLE while still filling out categories/notes/links -> preserved!
    const second = await repo.submitOrUpdateResponse({
      employeeId: emp.id,
      availability: "UNAVAILABLE",
      categoryIds: [categories[0].id],
      notes: "Won't be in office Dec 25, happy to pick up later!",
      wishlistLinks: [{ title: "Mug", url: "https://www.amazon.in/dp/B001" }],
      actor: empActor,
    });
    expect(second.response.revision).toBe(2);
    expect(second.response.status).toBe("UPDATED");
    expect(second.response.categoryIds).toEqual([categories[0].id]);
    expect(second.response.notes).toBe(
      "Won't be in office Dec 25, happy to pick up later!"
    );
    expect(second.response.wishlistLinks).toHaveLength(1);

    const history = await repo.getResponseHistory(emp.id);
    expect(history.length).toBe(2);
    expect(history[0].revision).toBe(2);
    expect(history[1].revision).toBe(1);
    expect(history[1].categoryIds.length).toBe(2);
  });

  it("flags assigned employees on response update/availability change without silently deleting assignments", async () => {
    const { repo, categories, employees } = await setupSeededRepo(3);

    for (const emp of employees) {
      await repo.submitOrUpdateResponse({
        employeeId: emp.id,
        availability: "AVAILABLE",
        categoryIds: [categories[0].id],
        notes: "",
        wishlistLinks: [],
        actor: { email: emp.email, uid: emp.id, role: "EMPLOYEE" },
      });
    }

    await repo.generateAllAssignments({ actor: ADMIN_ACTOR });
    const assignments = await repo.listAssignments();
    expect(assignments.length).toBe(3);

    // Mark message as copied for assignment where employees[0] is the recipient
    const targetAssignment = assignments.find(
      (a) => a.recipientEmployeeId === employees[0].id
    )!;
    await repo.updateAssignmentMessageStatus({
      assignmentId: targetAssignment.id,
      messageStatus: "COPIED",
      actor: ADMIN_ACTOR,
    });

    // Recipient updates preferences -> assignment messageStatus becomes REQUIRES_UPDATE
    await repo.submitOrUpdateResponse({
      employeeId: employees[0].id,
      availability: "AVAILABLE",
      categoryIds: [categories[2].id],
      notes: "Updated preference!",
      wishlistLinks: [],
      actor: { email: employees[0].email, uid: "u1", role: "EMPLOYEE" },
    });

    let updatedAssignments = await repo.listAssignments();
    const afterPref = updatedAssignments.find(
      (a) => a.id === targetAssignment.id
    )!;
    expect(afterPref.messageStatus).toBe("REQUIRES_UPDATE");

    // Employee switches to UNAVAILABLE -> assignments involving them become NEEDS_REVIEW, NOT deleted
    await repo.submitOrUpdateResponse({
      employeeId: employees[0].id,
      availability: "UNAVAILABLE",
      categoryIds: [],
      notes: "",
      wishlistLinks: [],
      actor: { email: employees[0].email, uid: "u1", role: "EMPLOYEE" },
    });

    updatedAssignments = await repo.listAssignments();
    expect(updatedAssignments.length).toBe(3);
    const flagged = updatedAssignments.filter(
      (a) =>
        a.giverEmployeeId === employees[0].id ||
        a.recipientEmployeeId === employees[0].id
    );
    expect(flagged.every((a) => a.status === "NEEDS_REVIEW")).toBe(true);
  });

  it("handles concurrent draw requests safely, lock/reset preservation, manual duplicate overrides, and registration closure", async () => {
    const { repo, categories, employees } = await setupSeededRepo(4);
    for (const emp of employees) {
      await repo.submitOrUpdateResponse({
        employeeId: emp.id,
        availability: "AVAILABLE",
        categoryIds: [categories[0].id],
        notes: "",
        wishlistLinks: [],
        actor: { email: emp.email, uid: emp.id, role: "EMPLOYEE" },
      });
    }

    // Fire two concurrent generateAll requests simultaneously
    const [r1, r2] = await Promise.allSettled([
      repo.generateAllAssignments({ actor: ADMIN_ACTOR }),
      repo.generateAllAssignments({ actor: ADMIN_ACTOR }),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    // Lock one assignment, then reset draw -> locked one survives!
    const all = await repo.listAssignments();
    await repo.toggleAssignmentLock({
      assignmentId: all[0].id,
      locked: true,
      actor: ADMIN_ACTOR,
    });

    const reset = await repo.resetDraw({ actor: ADMIN_ACTOR });
    expect(reset.preservedLockedCount).toBe(1);
    expect(reset.removedCount).toBe(3);
    expect((await repo.listAssignments()).length).toBe(1);

    // Self-assignment blocked
    await expect(
      repo.manualAssignOrReassign({
        giverEmployeeId: employees[1].id,
        recipientEmployeeId: employees[1].id,
        allowDuplicateOverride: false,
        overrideReason: "",
        confirmReassign: false,
        actor: ADMIN_ACTOR,
      })
    ).rejects.toThrow(DomainError);

    // Duplicate recipient blocked without override & reason
    const otherGiver = employees.find(
      (e) =>
        e.id !== all[0].giverEmployeeId &&
        e.id !== all[0].recipientEmployeeId
    )!;
    await expect(
      repo.manualAssignOrReassign({
        giverEmployeeId: otherGiver.id,
        recipientEmployeeId: all[0].recipientEmployeeId,
        allowDuplicateOverride: false,
        overrideReason: "",
        confirmReassign: false,
        actor: ADMIN_ACTOR,
      })
    ).rejects.toThrow(/already assigned/i);

    // Duplicate recipient allowed with explicit override + mandatory reason
    const dupOk = await repo.manualAssignOrReassign({
      giverEmployeeId: otherGiver.id,
      recipientEmployeeId: all[0].recipientEmployeeId,
      allowDuplicateOverride: true,
      overrideReason: "Special team adjustment requested by HR",
      confirmReassign: false,
      actor: ADMIN_ACTOR,
    });
    expect(dupOk.assignment.manualOverride).toBe(true);

    const { summary } = await repo.getDashboardSummary();
    expect(summary.standardOneToOneValid).toBe(false);
    expect(summary.manualDuplicateExceptions).toBe(1);

    // Registration closure blocks new employees
    const lateEmp = await repo.createEmployee({
      employeeCode: "HB-500",
      name: "Late Joiner",
      email: "late@hiddenbrains.in",
      department: "HR",
      active: true,
      invited: true,
      actor: ADMIN_ACTOR,
    });
    await repo.updateEventConfig({
      patch: { registrationOpen: false },
      actor: ADMIN_ACTOR,
    });
    await expect(
      repo.submitOrUpdateResponse({
        employeeId: lateEmp.id,
        availability: "AVAILABLE",
        categoryIds: [categories[0].id],
        notes: "",
        wishlistLinks: [],
        actor: { email: lateEmp.email, uid: "u5", role: "EMPLOYEE" },
      })
    ).rejects.toThrow(/closed/i);
  });
});
