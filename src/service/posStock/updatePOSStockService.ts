import { doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "../../config/firebase";
import {
  computeReceivedTotalBottles,
  createPOSStockService,
} from "./createPOSStockService";

export interface SyncPOSStockInput {
  idPOS: string;
  idProduct: string;
  idCapacity: string;
  receiveCarton: number;
  receiveBottle: number;
  capacityLabel?: string;
}

/**
 * Met à jour ou crée un document `POSStocks` pour un produit et une capacité donnés :
 * - S'il n'existe pas encore : appelle `createPOSStockService` avec `receiveCarton` et `receiveBottle`.
 * - S'il existe déjà : calcule `receivedTotalBottles` à partir de `receiveCarton` et `receiveBottle`,
 *   puis l'ajoute au `totalBottles` existant (ainsi que `receiveCarton` et `receiveBottle` aux quantités existantes).
 */
export async function updatePOSStockService(
  input: SyncPOSStockInput,
): Promise<void> {
  const idPOS = String(input.idPOS || "").trim();
  const idProduct = String(input.idProduct || "").trim();
  const idCapacity = String(input.idCapacity || "").trim();

  if (!idPOS || !idProduct || !idCapacity) {
    const msg = `[updatePOSStockService] Identifiants manquants: idPOS=${idPOS}, idProduct=${idProduct}, idCapacity=${idCapacity}`;
    console.error(msg, input);
    throw new Error(msg);
  }

  const receiveCarton = Math.max(
    0,
    Math.floor(Number(input.receiveCarton) || 0),
  );
  const receiveBottle = Math.max(
    0,
    Math.floor(Number(input.receiveBottle) || 0),
  );

  const idPOSStock = `${idPOS}_${idProduct}_${idCapacity}`;
  const stockRef = doc(db, "POSStocks", idPOSStock);
  const stockSnap = await getDoc(stockRef);

  // Aucun document existant -> délégation à la création
  if (!stockSnap.exists()) {
    console.log(
      "[updatePOSStockService] Stock inexistant -> création via createPOSStockService:",
      {
        idPOSStock,
        idPOS,
        idProduct,
        idCapacity,
        receiveCarton,
        receiveBottle,
      },
    );
    await createPOSStockService({
      idPOS,
      idProduct,
      idCapacity,
      receiveCarton,
      receiveBottle,
      capacityLabel: input.capacityLabel,
    });
    return;
  }

  // Document existant -> calcul du total reçu pour ce produit et cette capacité, puis ajout au stock restant
  const currentData = stockSnap.data() || {};
  const existingCarton = Number(currentData.cartonQuantity ?? 0);
  const existingBottle = Number(currentData.bottleQuantity ?? 0);

  const { bottlesPerCarton, receivedTotalBottles } =
    await computeReceivedTotalBottles({
      idProduct,
      idCapacity,
      receiveCarton,
      receiveBottle,
      capacityLabel: input.capacityLabel,
    });

  const existingTotalBottles = Number(
    currentData.totalBottles ??
      existingCarton * bottlesPerCarton + existingBottle,
  );

  const nextCarton = existingCarton + receiveCarton;
  const nextBottle = existingBottle + receiveBottle;
  const nextTotalBottles = existingTotalBottles + receivedTotalBottles;

  console.log("[updatePOSStockService] Mise à jour stock existant:", {
    idPOSStock,
    idProduct,
    idCapacity,
    avant: {
      cartonQuantity: existingCarton,
      bottleQuantity: existingBottle,
      totalBottles: existingTotalBottles,
    },
    recu: {
      receiveCarton,
      receiveBottle,
      bottlesPerCarton,
      receivedTotalBottles,
    },
    apres: {
      cartonQuantity: nextCarton,
      bottleQuantity: nextBottle,
      totalBottles: nextTotalBottles,
    },
  });

  await updateDoc(stockRef, {
    cartonQuantity: nextCarton,
    bottleQuantity: nextBottle,
    totalBottles: nextTotalBottles,
    updatedAt: new Date().toISOString(),
  });
}
