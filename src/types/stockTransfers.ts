import { FieldValue, Timestamp } from "firebase/firestore";

export type StockTransferStatus =
  | "PENDING"
  | "DELIVERED"
  | "COMPLETED"
  | "INCOMPLETED";

// Type de date compatible avec Firestore (lecture et écriture)
export type FirestoreDateValue = Timestamp | Date | string | FieldValue | null;

// Représentation complète d'un transfert de stock (`stockTransfers`)
export interface StockTransfersData {
  idTransfers: string;
  status: StockTransferStatus;
  createdAt?: FirestoreDateValue;
  pointsOfSale: string;
}

// Payload pour créer un transfert de stock
export interface CreateStockTransfersInput {
  status?: StockTransferStatus;
  pointsOfSale: string;
  createdAt?: FirestoreDateValue;
}

// Payload pour mettre à jour un transfert de stock existant
export interface UpdateStockTransferInput {
  status?: StockTransferStatus;
  pointsOfSale?: string;
}
