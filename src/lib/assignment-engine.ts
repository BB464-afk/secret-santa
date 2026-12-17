import { randomInt } from "node:crypto";
import type {
  DrawPreflightSummary,
  Employee,
  EmployeeResponse,
  SecretSantaAssignment,
} from "./types";

export interface DrawPair {
  giverEmployeeId: string;
  recipientEmployeeId: string;
}

export interface DrawEngineResult {
  success: boolean;
  pairs: DrawPair[];
  error?: string;
}

/**
 * Cryptographically unbiased Fisher-Yates shuffle using node:crypto randomInt.
 */
export function secureShuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Generates an unbiased random derangement over `ids` (where no element maps to itself).
 * Uses rejection sampling on secure Fisher-Yates (succeeds in ~2.72 tries on average),
 * falling back to Sattolo's single-cycle derangement if 64 rejections occur.
 */
export function generateCompleteDerangement(ids: readonly string[]): DrawEngineResult {
  const n = ids.length;
  if (n < 2) {
    return {
      success: false,
      pairs: [],
      error: "At least 2 eligible employees are required to generate a Secret Santa draw.",
    };
  }

  const unique = new Set(ids);
  if (unique.size !== n) {
    return {
      success: false,
      pairs: [],
      error: "Duplicate participant IDs detected in draw input.",
    };
  }

  // Rejection sampling for uniform distribution over all derangements
  for (let attempt = 0; attempt < 64; attempt++) {
    const shuffled = secureShuffle(ids);
    let valid = true;
    for (let i = 0; i < n; i++) {
      if (shuffled[i] === ids[i]) {
        valid = false;
        break;
      }
    }
    if (valid) {
      return {
        success: true,
        pairs: ids.map((giver, idx) => ({
          giverEmployeeId: giver,
          recipientEmployeeId: shuffled[idx],
        })),
      };
    }
  }

  // Guaranteed O(n) fallback: Sattolo's algorithm creates a single n-cycle (derangement)
  const sattolo = [...ids];
  for (let i = n - 1; i > 0; i--) {
    const j = randomInt(0, i); // strictly < i
    const tmp = sattolo[i];
    sattolo[i] = sattolo[j];
    sattolo[j] = tmp;
  }
  return {
    success: true,
    pairs: ids.map((giver, idx) => ({
      giverEmployeeId: giver,
      recipientEmployeeId: sattolo[idx],
    })),
  };
}

/**
 * Finds a randomized valid perfect bipartite matching between `unassignedGivers`
 * and `availableRecipients` where giver !== recipient.
 * Uses randomized Kuhn's augmenting path algorithm — O(V * E), exact for any constraint graph.
 */
export function findConstrainedBipartiteMatching(
  unassignedGivers: readonly string[],
  availableRecipients: readonly string[]
): DrawEngineResult {
  if (unassignedGivers.length === 0) {
    return { success: true, pairs: [] };
  }

  if (unassignedGivers.length > availableRecipients.length) {
    return {
      success: false,
      pairs: [],
      error: `Impossible assignment: ${unassignedGivers.length} unassigned givers but only ${availableRecipients.length} available recipients.`,
    };
  }

  // Randomize recipient order and giver order so matchings are unbiased
  const givers = secureShuffle(unassignedGivers);
  const recipients = secureShuffle(availableRecipients);

  // matchRecipientToGiver[r] = g
  const matchRecipientToGiver = new Map<string, string>();

  const tryAugment = (giver: string, visitedRecipients: Set<string>): boolean => {
    const candidateRecipients = secureShuffle(
      recipients.filter((r) => r !== giver && !visitedRecipients.has(r))
    );
    for (const recipient of candidateRecipients) {
      visitedRecipients.add(recipient);
      const currentOwner = matchRecipientToGiver.get(recipient);
      if (!currentOwner || tryAugment(currentOwner, visitedRecipients)) {
        matchRecipientToGiver.set(recipient, giver);
        return true;
      }
    }
    return false;
  };

  for (const giver of givers) {
    const visited = new Set<string>();
    if (!tryAugment(giver, visited)) {
      return {
        success: false,
        pairs: [],
        error:
          "Cannot satisfy a valid 1-to-1 assignment for all remaining participants without a self-assignment. Review existing or locked assignments.",
      };
    }
  }

  const pairs: DrawPair[] = [];
  for (const [recipient, giver] of matchRecipientToGiver.entries()) {
    pairs.push({
      giverEmployeeId: giver,
      recipientEmployeeId: recipient,
    });
  }

  return { success: true, pairs };
}

/**
 * MODE A: Generate assignments for all eligible unassigned participants while respecting
 * existing valid assignments.
 */
export function generateDrawForRemaining(params: {
  eligibleEmployeeIds: readonly string[];
  existingAssignments: readonly SecretSantaAssignment[];
}): DrawEngineResult {
  const { eligibleEmployeeIds, existingAssignments } = params;
  const eligibleSet = new Set(eligibleEmployeeIds);

  if (eligibleSet.size < 2) {
    return {
      success: false,
      pairs: [],
      error: "At least 2 active, invited, and available employees are required to generate a draw.",
    };
  }

  const assignedGivers = new Set<string>();
  const assignedRecipients = new Set<string>();

  for (const assignment of existingAssignments) {
    if (assignment.giverEmployeeId === assignment.recipientEmployeeId) {
      return {
        success: false,
        pairs: [],
        error: `Existing assignment for ${assignment.giverName} is a self-assignment and must be resolved first.`,
      };
    }
    assignedGivers.add(assignment.giverEmployeeId);
    assignedRecipients.add(assignment.recipientEmployeeId);
  }

  const unassignedGivers = eligibleEmployeeIds.filter((id) => !assignedGivers.has(id));
  const availableRecipients = eligibleEmployeeIds.filter(
    (id) => !assignedRecipients.has(id)
  );

  if (unassignedGivers.length === 0) {
    return {
      success: false,
      pairs: [],
      error: "All eligible employees already have Secret Santa assignments.",
    };
  }

  // Fast path: full fresh draw
  if (
    existingAssignments.length === 0 &&
    unassignedGivers.length === availableRecipients.length
  ) {
    return generateCompleteDerangement(unassignedGivers);
  }

  return findConstrainedBipartiteMatching(unassignedGivers, availableRecipients);
}

/**
 * MODE B: Pick a single random recipient for `targetGiverId` while guaranteeing
 * that all remaining unassigned givers can still be validly matched!
 */
export function selectIndividualRandomRecipient(params: {
  targetGiverId: string;
  eligibleEmployeeIds: readonly string[];
  existingAssignments: readonly SecretSantaAssignment[];
}): { success: boolean; recipientEmployeeId?: string; error?: string } {
  const { targetGiverId, eligibleEmployeeIds, existingAssignments } = params;
  const eligibleSet = new Set(eligibleEmployeeIds);

  if (!eligibleSet.has(targetGiverId)) {
    return {
      success: false,
      error: "Selected employee is not eligible (must be active, invited, and available).",
    };
  }

  if (eligibleSet.size < 2) {
    return {
      success: false,
      error: "At least 2 eligible employees are required.",
    };
  }

  const assignedGivers = new Set(existingAssignments.map((a) => a.giverEmployeeId));
  if (assignedGivers.has(targetGiverId)) {
    return {
      success: false,
      error: "This employee already has an assignment. Use Reassign instead.",
    };
  }

  const assignedRecipients = new Set(
    existingAssignments.map((a) => a.recipientEmployeeId)
  );
  const availableRecipients = eligibleEmployeeIds.filter(
    (id) => !assignedRecipients.has(id) && id !== targetGiverId
  );

  if (availableRecipients.length === 0) {
    return {
      success: false,
      error: "No valid available recipients remain for this employee.",
    };
  }

  const remainingGiversAfter = eligibleEmployeeIds.filter(
    (id) => !assignedGivers.has(id) && id !== targetGiverId
  );

  const shuffledCandidates = secureShuffle(availableRecipients);
  for (const candidate of shuffledCandidates) {
    const remainingRecipientsAfter = eligibleEmployeeIds.filter(
      (id) => !assignedRecipients.has(id) && id !== candidate
    );
    const feasibility = findConstrainedBipartiteMatching(
      remainingGiversAfter,
      remainingRecipientsAfter
    );
    if (feasibility.success) {
      return { success: true, recipientEmployeeId: candidate };
    }
  }

  return {
    success: false,
    error:
      "Assigning any available recipient to this employee would make the remaining draw infeasible. Check existing assignments.",
  };
}

/**
 * Computes pre-draw and post-draw validation metrics for Santa's Workshop.
 */
export function buildDrawPreflightSummary(params: {
  employees: readonly Employee[];
  responses: readonly EmployeeResponse[];
  assignments: readonly SecretSantaAssignment[];
}): DrawPreflightSummary {
  const { employees, responses, assignments } = params;
  const responseByEmp = new Map(responses.map((r) => [r.employeeId, r]));

  const eligibleEmployees = employees.filter((emp) => {
    if (!emp.active || !emp.invited) return false;
    const resp = responseByEmp.get(emp.id);
    return resp?.availability === "AVAILABLE";
  });

  const eligibleIds = eligibleEmployees.map((e) => e.id);
  const eligibleSet = new Set(eligibleIds);
  const employeeById = new Map(employees.map((e) => [e.id, e]));

  const assignedGiverIds = new Set(assignments.map((a) => a.giverEmployeeId));
  const recipientCounts = new Map<string, number>();
  const validationIssues: string[] = [];

  for (const a of assignments) {
    recipientCounts.set(
      a.recipientEmployeeId,
      (recipientCounts.get(a.recipientEmployeeId) || 0) + 1
    );

    if (a.giverEmployeeId === a.recipientEmployeeId) {
      validationIssues.push(
        `Self-assignment detected for ${a.giverName} (${a.giverEmail}).`
      );
    }
    if (!eligibleSet.has(a.giverEmployeeId)) {
      validationIssues.push(
        `Giver ${a.giverName} is no longer eligible (inactive, uninvited, or unavailable).`
      );
    }
    if (!eligibleSet.has(a.recipientEmployeeId)) {
      validationIssues.push(
        `Recipient ${a.recipientName} is no longer eligible (inactive, uninvited, or unavailable).`
      );
    }
    if (a.status === "NEEDS_REVIEW") {
      validationIssues.push(
        `Assignment for ${a.giverName} → ${a.recipientName} is flagged for organizer review.`
      );
    }
  }

  const duplicateRecipients: DrawPreflightSummary["duplicateRecipients"] = [];
  for (const [recId, count] of recipientCounts.entries()) {
    if (count > 1) {
      const emp = employeeById.get(recId);
      duplicateRecipients.push({
        recipientEmployeeId: recId,
        recipientName: emp?.name || "Unknown",
        recipientEmail: emp?.email || "",
        count,
      });
      validationIssues.push(
        `Duplicate recipient exception: ${emp?.name || recId} is assigned to ${count} Secret Santas.`
      );
    }
  }

  const missingRecipients = eligibleEmployees
    .filter((e) => !recipientCounts.has(e.id))
    .map((e) => ({ employeeId: e.id, name: e.name, email: e.email }));

  const unassignedGivers = eligibleIds.filter((id) => !assignedGiverIds.has(id));
  const availableRecipients = eligibleIds.filter((id) => !recipientCounts.has(id));

  if (eligibleIds.length < 2) {
    validationIssues.push(
      `Only ${eligibleIds.length} eligible participant(s). At least 2 are required to run a Secret Santa draw.`
    );
  }

  let canGenerateStandardDraw = false;
  if (eligibleIds.length >= 2 && unassignedGivers.length > 0) {
    const check = generateDrawForRemaining({
      eligibleEmployeeIds: eligibleIds,
      existingAssignments: assignments,
    });
    canGenerateStandardDraw = check.success;
    if (!check.success && check.error) {
      validationIssues.push(check.error);
    }
  }

  return {
    eligibleParticipantCount: eligibleIds.length,
    existingAssignmentCount: assignments.length,
    lockedAssignmentCount: assignments.filter((a) => a.locked).length,
    unassignedGiverCount: unassignedGivers.length,
    availableRecipientCount: availableRecipients.length,
    duplicateRecipients,
    missingRecipients,
    validationIssues,
    canGenerateStandardDraw,
  };
}
