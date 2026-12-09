import {
  addDoc,
  collection,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import {
  FirestoreDateValue,
  StockTransfersData,
  StockTransferStatus,
} from "../../types/stockTransfers";
import { db } from "../../config/firebase";

// Nom de la collection Firestore correspondant à la classe `stockTransfers`
const STOCK_TRANSFERS_COLLECTION = "stockTransfers";

// Statut initial par défaut lors de la création d'un transfert / demande
export const DEFAULT_TRANSFER_STATUS: StockTransferStatus = "PENDING";

export interface CreateStockTransfersServiceInput {
  pointsOfSale: string;
  warehouse: string;
  status?: StockTransferStatus;
  createdAt?: FirestoreDateValue;
}

/**
 * Crée un nouveau document dans la collection `stockTransfers`
 * avec les attributs du diagramme de classes :
 * `idTransfers`, `status`, `createdAt`, `pointsOfSale`, `warehouse`.
 */
export async function createStockTransfersService(
  input: CreateStockTransfersServiceInput,
): Promise<StockTransfersData> {
  const cleanPOS = String(input.pointsOfSale || "").trim();
  const cleanWarehouse = String(input.warehouse ?? "").trim();
  const status: StockTransferStatus = input.status || DEFAULT_TRANSFER_STATUS;

  // 1. Contrôles de validité des identifiants requis
  if (!cleanPOS) {
    throw new Error("Le point de vente (pointsOfSale) est obligatoire.");
  }

  

  // 2. Préparation du document Firestore
  const payload: CreateStockTransfersServiceInput = {
    status,
    pointsOfSale: cleanPOS,
    warehouse: cleanWarehouse,
    createdAt: serverTimestamp(),
  };

  // 3. Création dans Firestore et enregistrement de `idTransfers`
  const docRef = await addDoc(
    collection(db, STOCK_TRANSFERS_COLLECTION),
    payload,
  );

  await updateDoc(docRef, {
    idTransfers: docRef.id,
  });

  // 4. Retourne l'objet typé prêt à être utilisé (ex. pour créer les `transfersItem`)
  return {
    idTransfers: docRef.id,
    status,
    pointsOfSale: cleanPOS,
    warehouse: cleanWarehouse,
  };
}
