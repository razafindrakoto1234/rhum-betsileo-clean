import { doc, getDoc } from "firebase/firestore";
import { db } from "../../config/firebase";
import { ClientData } from "../../types/client";

const CLIENTS_COLLECTION = "Clients";

// Cache mémoire léger pour éviter les lectures répétées du même client
const clientByIdCache = new Map<string, ClientData>();

export async function getClientByIdService(
  idClient: string,
  options?: { bypassCache?: boolean },
): Promise<ClientData | null> {
  const key = String(idClient ?? "").trim();
  if (!key) return null;

  if (!options?.bypassCache && clientByIdCache.has(key)) {
    return clientByIdCache.get(key) ?? null;
  }

  const snap = await getDoc(doc(db, CLIENTS_COLLECTION, key));
  if (!snap.exists()) {
    return null;
  }

  const data = snap.data() as Record<string, any>;
  const client: ClientData = {
    idClient: String(data.idClient || snap.id),
    name: String(data.name ?? data.fullName ?? "").trim(),
    phone: data.phone ?? null,
    address: data.address ?? null,
    email: data.email ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };

  clientByIdCache.set(key, client);
  return client;
}

export function clearClientByIdCache(): void {
  clientByIdCache.clear();
}
