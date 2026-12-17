export type UserRole = "EMPLOYEE" | "SUPER_ADMIN";

export type AvailabilityStatus = "AVAILABLE" | "UNAVAILABLE";
export type ResponseStatus = "SUBMITTED" | "UPDATED";
export type AssignmentMethod = "RANDOM" | "MANUAL";
export type AssignmentStatus = "ACTIVE" | "NEEDS_REVIEW";
export type MessageStatus =
  | "NOT_COPIED"
  | "COPIED"
  | "MARKED_SHARED"
  | "REQUIRES_UPDATE";

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  photoURL: string | null;
  role: UserRole;
  employeeId: string | null;
  lastLoginAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionUser {
  uid: string;
  email: string;
  name: string;
  photoURL: string | null;
  role: UserRole;
  emailVerified: boolean;
  employee: Employee | null;
}

export interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  department: string | null;
  active: boolean;
  invited: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface EventConfig {
  id: string;
  name: string;
  tagline: string;
  eventDate: string;
  timezone: string;
  organizerEmail: string;
  giftBudgetInr: number | null;
  submissionDeadline: string | null;
  registrationOpen: boolean;
  editingOpen: boolean;
  invitedOnlyMode: boolean;
  messageTemplate: string;
  instructions: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface GiftCategory {
  id: string;
  eventId: string;
  name: string;
  description: string;
  iconKey: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface WishlistLink {
  title: string;
  url: string;
}

export interface EmployeeResponse {
  id: string; // `${eventId}__${employeeId}`
  eventId: string;
  employeeId: string;
  employeeEmail: string;
  employeeName: string;
  department: string | null;
  availability: AvailabilityStatus;
  status: ResponseStatus;
  categoryIds: string[];
  categoryNames: string[];
  notes: string;
  wishlistLinks: WishlistLink[];
  revision: number;
  submittedAt: string;
  updatedAt: string;
  needsOrganizerReview: boolean;
  reviewReason: string | null;
  createdBy: string;
  updatedBy: string;
}

export interface ResponseHistoryEntry {
  id: string;
  eventId: string;
  employeeId: string;
  responseId: string;
  revision: number;
  availability: AvailabilityStatus;
  categoryIds: string[];
  categoryNames: string[];
  notes: string;
  wishlistLinks: WishlistLink[];
  changedAt: string;
  changedBy: string;
  changeSummary: string;
}

export interface SecretSantaAssignment {
  id: string; // `${eventId}__${giverEmployeeId}`
  eventId: string;
  giverEmployeeId: string;
  giverName: string;
  giverEmail: string;
  recipientEmployeeId: string;
  recipientName: string;
  recipientEmail: string;
  method: AssignmentMethod;
  status: AssignmentStatus;
  locked: boolean;
  manualOverride: boolean;
  overrideReason: string | null;
  messageStatus: MessageStatus;
  messageCopiedAt: string | null;
  messageSharedAt: string | null;
  assignedAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface AssignmentHistoryEntry {
  id: string;
  eventId: string;
  assignmentId: string;
  giverEmployeeId: string;
  giverEmail: string;
  previousRecipientId: string | null;
  newRecipientId: string | null;
  action:
    | "CREATED"
    | "REASSIGNED"
    | "LOCKED"
    | "UNLOCKED"
    | "REMOVED"
    | "RESET"
    | "FLAGGED_FOR_REVIEW"
    | "MESSAGE_COPIED"
    | "MESSAGE_SHARED";
  method: AssignmentMethod | null;
  reason: string | null;
  performedBy: string;
  performedAt: string;
}

export interface AuditLogEntry {
  id: string;
  eventId: string;
  actorEmail: string;
  actorUid: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface DashboardSummary {
  totalInvitedEmployees: number;
  totalActiveEmployees: number;
  totalResponsesReceived: number;
  pendingResponses: number;
  availableEmployees: number;
  unavailableEmployees: number;
  participationPercentage: number;
  responseCompletionPercentage: number;
  assignedSecretSantas: number;
  unassignedSecretSantas: number;
  recipientsAwaitingAssignment: number;
  messagesMarkedAsShared: number;
  messagesCopiedNotShared: number;
  assignmentsRequiringReview: number;
  manualDuplicateExceptions: number;
  standardOneToOneValid: boolean;
}

export interface DrawPreflightSummary {
  eligibleParticipantCount: number;
  existingAssignmentCount: number;
  lockedAssignmentCount: number;
  unassignedGiverCount: number;
  availableRecipientCount: number;
  duplicateRecipients: Array<{
    recipientEmployeeId: string;
    recipientName: string;
    recipientEmail: string;
    count: number;
  }>;
  missingRecipients: Array<{
    employeeId: string;
    name: string;
    email: string;
  }>;
  validationIssues: string[];
  canGenerateStandardDraw: boolean;
}
