import { getAdminDb } from "@/lib/firebase-admin";
import {
  getPostgresConnectionString,
  isFirebaseAdminConfigured,
} from "@/lib/firebase-env";
import {
  FilePersistenceAdapter,
  FirestorePersistenceAdapter,
  PostgresPersistenceAdapter,
} from "./adapters";
import { SecretSantaRepository } from "./repository";

const globalForRepo = globalThis as unknown as {
  __hbRepo?: SecretSantaRepository;
};

export function getRepository(): SecretSantaRepository {
  if (!globalForRepo.__hbRepo) {
    const pgUrl = getPostgresConnectionString();
    const adapter = isFirebaseAdminConfigured()
      ? new FirestorePersistenceAdapter(() => getAdminDb())
      : pgUrl
      ? new PostgresPersistenceAdapter(pgUrl)
      : new FilePersistenceAdapter();
    globalForRepo.__hbRepo = new SecretSantaRepository(adapter);
  }
  return globalForRepo.__hbRepo;
}
