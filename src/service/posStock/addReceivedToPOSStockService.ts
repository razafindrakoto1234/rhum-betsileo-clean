import { doc, runTransaction } from "firebase/firestore";
import { db } from "../../config/firebase";

export interface AddReceivedToPOSStockInput {
  posStockId?: string;
  idPOS: string;
  idProduct: string;
  idCapacity: string;
  receiveCarton: number;
  receiveBottle: number;
  receiveTotalBottle?: number;
}

/**
 * Ajoute `receiveCarton` sur `cartonQuantity` et `receiveBottle` sur `bottleQuantity`
 * (et `receiveTotalBottle` sur `totalBottles` si fourni) dans la collection `POSStocks`.
 */
export async function addReceivedToPOSStockService(
  input: AddReceivedToPOSStockInput,
): Promise<void> {
  const cleanIdPOS = String(input.idPOS || "").trim();
  const cleanIdProduct = String(input.idProduct || "").trim();
  const cleanIdCapacity = String(input.idCapacity || "").trim();

  // Résout l'ID composite `${idPOS}_${idProduct}_${idCapacity}` si `posStockId` n'est pas fourni
  const compositeId =
    String(input.posStockId || "").trim() ||
    `${cleanIdPOS}_${cleanIdProduct}_${cleanIdCapacity}`;

  if (!compositeId) {
    throw new Error("Identifiant POSStock manquant pour la mise à jour.");
  }

  const addCartons = Math.max(0, Math.floor(Number(input.receiveCarton) || 0));
  const addBottles = Math.max(0, Math.floor(Number(input.receiveBottle) || 0));
  const addTotalBottles = Math.max(
    0,
    Math.floor(Number(input.receiveTotalBottle) || 0),
  );

  const stockRef = doc(db, "POSStocks", compositeId);
  const nowIso = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(stockRef);
    const current = snap.exists() ? snap.data() || {} : {};

    // Reste actuel dans le stock du point de vente
    const currentCartons = Number(current.cartonQuantity ?? 0);
    const currentBottles = Number(current.bottleQuantity ?? 0);
    const currentTotalBottles = Number(current.totalBottles ?? 0);

    // Addition directe des quantités reçues sur le reste existant
    const nextCartons = currentCartons + addCartons;
    const nextBottles = currentBottles + addBottles;
    const nextTotalBottles = currentTotalBottles + addTotalBottles;

    tx.set(
      stockRef,
      {
        idPOSStock: compositeId,
        ...(cleanIdPOS ? { idPOS: cleanIdPOS } : {}),
        ...(cleanIdProduct ? { idProduct: cleanIdProduct } : {}),
        ...(cleanIdCapacity ? { idCapacity: cleanIdCapacity } : {}),
        cartonQuantity: nextCartons,
        bottleQuantity: nextBottles,
        totalBottles: nextTotalBottles,
        updatedAt: nowIso,
      },
      { merge: true },
    );
  });
}
