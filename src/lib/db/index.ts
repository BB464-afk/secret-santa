import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase-admin";
import {
  FilePersistenceAdapter,
  FirestorePersistenceAdapter,
} from "./adapters";
import { SecretSantaRepository } from "./repository";

const globalForRepo = globalThis as unknown as {
  __hbRepo?: SecretSantaRepository;
};

export function getRepository(): SecretSantaRepository {
  if (!globalForRepo.__hbRepo) {
    const adapter = isFirebaseAdminConfigured()
      ? new FirestorePersistenceAdapter(() => getAdminDb())
      : new FilePersistenceAdapter();
    globalForRepo.__hbRepo = new SecretSantaRepository(adapter);
  }
  return globalForRepo.__hbRepo;
}
