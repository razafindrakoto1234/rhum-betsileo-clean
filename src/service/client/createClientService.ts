import { collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { ClientData } from "../../types/client";
import { db } from "../../config/firebase";

const CLIENTS_COLLECTION = "Clients";

export interface CreateClientInput {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
}

/**
 * Ajoute un client dans la collection Firestore "Clients"
 * et renseigne idClient avec l'ID généré du document.
 */
export async function createClientService(
  input: CreateClientInput,
): Promise<ClientData> {
  const name = String(input.name ?? "").trim();
  if (!name) {
    throw new Error("Le nom du client est obligatoire.");
  }

  const phone = String(input.phone ?? "").trim();
  const email = String(input.email ?? "").trim();
  const address = String(input.address ?? "").trim();

  const clientRef = doc(collection(db, CLIENTS_COLLECTION));
  const idClient = clientRef.id;

  const payload = {
    idClient,
    name,
    phone,
    email,
    address,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(clientRef, payload);

  return {
    idClient,
    name,
    phone,
    email,
    address,
  } as ClientData;
}
