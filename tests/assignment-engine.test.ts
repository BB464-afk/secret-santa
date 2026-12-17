import { describe, expect, it } from "vitest";
import {
  findConstrainedBipartiteMatching,
  generateCompleteDerangement,
  generateDrawForRemaining,
  selectIndividualRandomRecipient,
} from "@/lib/assignment-engine";
import type { SecretSantaAssignment } from "@/lib/types";

function makeParticipantIds(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `emp-${i + 1}`);
}

function assertValidCompleteOneToOne(
  ids: string[],
  pairs: Array<{ giverEmployeeId: string; recipientEmployeeId: string }>
) {
  expect(pairs.length).toBe(ids.length);
  const givers = new Set(pairs.map((p) => p.giverEmployeeId));
  const recipients = new Set(pairs.map((p) => p.recipientEmployeeId));
  expect(givers.size).toBe(ids.length);
  expect(recipients.size).toBe(ids.length);

  for (const id of ids) {
    expect(givers.has(id)).toBe(true);
    expect(recipients.has(id)).toBe(true);
  }
  for (const p of pairs) {
    expect(p.giverEmployeeId).not.toBe(p.recipientEmployeeId);
  }
}

describe("Secret Santa Assignment Engine", () => {
  it("rejects 0 and 1 participant draws cleanly", () => {
    const zero = generateCompleteDerangement([]);
    expect(zero.success).toBe(false);
    expect(zero.pairs).toEqual([]);

    const one = generateCompleteDerangement(["emp-1"]);
    expect(one.success).toBe(false);
    expect(one.pairs).toEqual([]);
  });

  it.each([2, 3, 5, 10, 50, 100])(
    "produces a complete valid 1-to-1 derangement for %i participants",
    (count) => {
      const ids = makeParticipantIds(count);
      for (let trial = 0; trial < 5; trial++) {
        const result = generateCompleteDerangement(ids);
        expect(result.success).toBe(true);
        assertValidCompleteOneToOne(ids, result.pairs);
      }
    }
  );

  it("handles MODE A partial draw respecting existing locked assignments", () => {
    const ids = makeParticipantIds(7);
    const existing: SecretSantaAssignment[] = [
      {
        id: "e__emp-1",
        eventId: "e",
        giverEmployeeId: "emp-1",
        giverName: "Emp 1",
        giverEmail: "emp1@hiddenbrains.in",
        recipientEmployeeId: "emp-2",
        recipientName: "Emp 2",
        recipientEmail: "emp2@hiddenbrains.in",
        method: "MANUAL",
        status: "ACTIVE",
        locked: true,
        manualOverride: false,
        overrideReason: null,
        messageStatus: "NOT_COPIED",
        messageCopiedAt: null,
        messageSharedAt: null,
        assignedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: "admin",
        updatedBy: "admin",
      },
    ];

    const res = generateDrawForRemaining({
      eligibleEmployeeIds: ids,
      existingAssignments: existing,
    });
    expect(res.success).toBe(true);
    const allPairs = [
      { giverEmployeeId: "emp-1", recipientEmployeeId: "emp-2" },
      ...res.pairs,
    ];
    assertValidCompleteOneToOne(ids, allPairs);
  });

  it("detects impossible remaining constraint (self-only left) without partial output", () => {
    // Remaining giver = emp-3, remaining recipient = emp-3 (because emp-1->emp-2 and emp-2->emp-1)
    const impossible = findConstrainedBipartiteMatching(["emp-3"], ["emp-3"]);
    expect(impossible.success).toBe(false);
    expect(impossible.pairs).toEqual([]);
  });

  it("supports MODE B individual random selection while guaranteeing remaining feasibility", () => {
    const ids = ["emp-1", "emp-2", "emp-3"];
    // Suppose emp-1 is already assigned to emp-2.
    // Remaining givers: emp-2, emp-3. Remaining recipients: emp-1, emp-3.
    // If we pick a recipient for emp-2, choosing emp-1 would leave emp-3 -> emp-3 (impossible!).
    // So MODE B MUST choose emp-3 for emp-2!
    const existing: SecretSantaAssignment[] = [
      {
        id: "e__emp-1",
        eventId: "e",
        giverEmployeeId: "emp-1",
        giverName: "Emp 1",
        giverEmail: "emp1@hiddenbrains.in",
        recipientEmployeeId: "emp-2",
        recipientName: "Emp 2",
        recipientEmail: "emp2@hiddenbrains.in",
        method: "MANUAL",
        status: "ACTIVE",
        locked: true,
        manualOverride: false,
        overrideReason: null,
        messageStatus: "NOT_COPIED",
        messageCopiedAt: null,
        messageSharedAt: null,
        assignedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: "admin",
        updatedBy: "admin",
      },
    ];

    const pick = selectIndividualRandomRecipient({
      targetGiverId: "emp-2",
      eligibleEmployeeIds: ids,
      existingAssignments: existing,
    });
    expect(pick.success).toBe(true);
    expect(pick.recipientEmployeeId).toBe("emp-3");
  });
});
