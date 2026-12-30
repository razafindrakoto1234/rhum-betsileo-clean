import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
} from "firebase/firestore";
import { db } from "../../config/firebase";
import { ClientData } from "../../types/client";

const CLIENTS_COLLECTION = "Clients";

function mapClientDoc(id: string, data: Record<string, unknown>): ClientData {
  return {
    idClient: String(data.idClient || id),
    name: String(data.name || ""),
    phone: data.phone ? String(data.phone) : "",
    email: data.email ? String(data.email) : "",
    address: data.address ? String(data.address) : "",
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

/**
 * Récupère tous les clients triés par nom (avec fallback en mémoire si besoin).
 */
export async function getClientsService(): Promise<ClientData[]> {
  const clientsRef = collection(db, CLIENTS_COLLECTION);

  try {
    const q = query(clientsRef, orderBy("name", "asc"));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) =>
      mapClientDoc(d.id, d.data() as Record<string, unknown>),
    );
  } catch {
    const snapshot = await getDocs(clientsRef);
    return snapshot.docs
      .map((d) => mapClientDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  }
}

/**
 * Récupère un client par son identifiant (`idClient` / ID document).
 */
export async function getClientByIdService(
  idClient: string,
): Promise<ClientData | null> {
  if (!idClient || !idClient.trim()) return null;

  const docRef = doc(db, CLIENTS_COLLECTION, idClient.trim());
  const snapshot = await getDoc(docRef);

  if (!snapshot.exists()) return null;

  return mapClientDoc(snapshot.id, snapshot.data() as Record<string, unknown>);
}
