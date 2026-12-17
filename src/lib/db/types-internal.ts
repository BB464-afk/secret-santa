import type {
  AssignmentHistoryEntry,
  AuditLogEntry,
  Employee,
  EmployeeResponse,
  EventConfig,
  GiftCategory,
  ResponseHistoryEntry,
  SecretSantaAssignment,
  UserProfile,
} from "@/lib/types";

export interface RecipientReservation {
  id: string; // `${eventId}__${recipientEmployeeId}`
  eventId: string;
  recipientEmployeeId: string;
  giverEmployeeId: string;
  updatedAt: string;
}

export interface EmailIndexRecord {
  email: string;
  employeeId: string;
}

export interface CollectionMap {
  events: EventConfig;
  giftCategories: GiftCategory;
  employees: Employee;
  employeeEmails: EmailIndexRecord;
  users: UserProfile;
  responses: EmployeeResponse;
  responseHistory: ResponseHistoryEntry;
  assignments: SecretSantaAssignment;
  recipientReservations: RecipientReservation;
  assignmentHistory: AssignmentHistoryEntry;
  auditLogs: AuditLogEntry;
}

export type CollectionName = keyof CollectionMap;

export interface TxContext {
  get<K extends CollectionName>(
    col: K,
    id: string
  ): Promise<CollectionMap[K] | null>;
  listByEvent<K extends CollectionName>(
    col: K,
    eventId: string
  ): Promise<CollectionMap[K][]>;
  listAll<K extends CollectionName>(col: K): Promise<CollectionMap[K][]>;
  set<K extends CollectionName>(
    col: K,
    id: string,
    data: CollectionMap[K]
  ): void;
  delete<K extends CollectionName>(col: K, id: string): void;
}

export interface PersistenceAdapter {
  get<K extends CollectionName>(
    col: K,
    id: string
  ): Promise<CollectionMap[K] | null>;
  listAll<K extends CollectionName>(col: K): Promise<CollectionMap[K][]>;
  listByEvent<K extends CollectionName>(
    col: K,
    eventId: string
  ): Promise<CollectionMap[K][]>;
  set<K extends CollectionName>(
    col: K,
    id: string,
    data: CollectionMap[K]
  ): Promise<void>;
  runTransaction<T>(fn: (tx: TxContext) => Promise<T>): Promise<T>;
}
