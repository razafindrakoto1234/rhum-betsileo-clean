import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../../config/firebase";

export interface MarkTransferDeliveredResult {
  idTransfers: string;
  status: "DELIVERED";
  updatedAt: string;
}

/**
 * Met à jour le statut d'un transfert (`stockTransfers`) en `"DELIVERED"`.
 * Recherche le document par `idTransfers` (en vérifiant l'ID du document puis le champ `idTransfers`).
 */
export async function markTransferDeliveredService(
  idTransfers: string,
): Promise<MarkTransferDeliveredResult> {
  const cleanId = String(idTransfers || "").trim();
  if (!cleanId) {
    throw new Error("L'identifiant du transfert (idTransfers) est requis.");
  }

  // 1. Essaie d'abord de cibler directement le document par son ID Firestore
  const directRef = doc(db, "stockTransfers", cleanId);
  const directSnap = await getDoc(directRef);

  let targetRef = directSnap.exists() ? directRef : null;

  // 2. Repli : recherche par le champ `idTransfers` si l'ID du document diffère
  if (!targetRef) {
    const q = query(
      collection(db, "stockTransfers"),
      where("idTransfers", "==", cleanId),
      limit(1),
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      targetRef = snap.docs[0].ref;
    }
  }

  if (!targetRef) {
    throw new Error("Transfert introuvable dans Firestore.");
  }

  const nowIso = new Date().toISOString();

  await updateDoc(targetRef, {
    status: "DELIVERED",
    updatedAt: nowIso,
  });

  return {
    idTransfers: cleanId,
    status: "DELIVERED",
    updatedAt: nowIso,
  };
}
