import {
  collection,
  doc,
  getDocs,
  query,
  where,
  serverTimestamp,
  Transaction,
} from "firebase/firestore";
import { db } from "../../config/firebase";
import { CreateSaleItemInput, SaleItemData } from "../../types/saleItems";

// Unité de vente : carton ou bouteille
export type SaleUnitType = "carton" | "bottle";

// Données d'entrée pour une ligne de vente
export interface SaleItemLineInput {
  posStock: string; // ID du document POSStocks concerné
  unit: SaleUnitType; // "carton" ou "bottle"
  quantity: number; // Quantité vendue
  unitPrice: number; // Prix unitaire (prix bouteille ou prix carton selon l'unité)
  bottlesPerCarton?: number; // Nombre de bouteilles dans 1 carton
}

const SALE_ITEMS_COLLECTION = "SaleItems";

// Détermine combien de bouteilles contient 1 carton selon la capacité
export function getBottlesPerCarton(
  capacityLabel?: string,
  cap?: Record<string, any>,
): number {
  const explicitValue = Number(
    cap?.bottlesPerCarton ??
      cap?.unitsPerCarton ??
      cap?.bottlePerCarton ??
      cap?.nbBottlesPerCarton ??
      0,
  );

  if (Number.isFinite(explicitValue) && explicitValue > 0) {
    return explicitValue;
  }

  const normalized = (capacityLabel || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");

  if (normalized === "75cl") return 9;
  if (normalized === "25cl") return 30;

  return 12;
}

// Calcule le sous-total d'une ligne (quantité * prix unitaire)
export function calculateItemSubTotal(
  quantity: number,
  unitPrice: number,
): number {
  return (
    Math.max(0, Number(quantity) || 0) * Math.max(0, Number(unitPrice) || 0)
  );
}

// Normalise l'unité vers "carton" ou "bottle"
function normalizeSaleUnit(rawUnit: unknown): SaleUnitType {
  const v = String(rawUnit || "")
    .trim()
    .toLowerCase();
  if (v === "carton" || v === "crt" || v === "box") {
    return "carton";
  }
  return "bottle";
}

// Crée chaque document SaleItems à l'intérieur d'une transaction Firestore
export function createSaleItemsInTransaction(
  transaction: Transaction,
  saleId: string,
  lines: SaleItemLineInput[],
): SaleItemData[] {
  return lines.map((line) => {
    const qty = Number(line.quantity);
    const unitPrice = Number(line.unitPrice);
    const unit = normalizeSaleUnit(line.unit);
    const subTotal = calculateItemSubTotal(qty, unitPrice);

    const saleItemDocRef = doc(collection(db, SALE_ITEMS_COLLECTION));
    const saleItemId = saleItemDocRef.id;

    const saleItemPayload: SaleItemData = {
      idSaleItem: saleItemId,
      quantity: qty,
      unitPrice,
      unit,
      subTotal,
      sale: saleId,
      posStock: line.posStock,
    };

    const firestoreDoc: CreateSaleItemInput & {
      idSaleItem: string;
      unit: SaleUnitType;
      createdAt: ReturnType<typeof serverTimestamp>;
    } = {
      idSaleItem: saleItemId,
      quantity: qty,
      unitPrice,
      unit,
      subTotal,
      sale: saleId,
      posStock: line.posStock,
      createdAt: serverTimestamp(),
    };

    transaction.set(saleItemDocRef, firestoreDoc);

    return saleItemPayload;
  });
}

// Récupère toutes les lignes SaleItems rattachées à une vente (sale === idSale)
export async function getSaleItemsBySaleService(
  idSale: string,
): Promise<SaleItemData[]> {
  if (!idSale) return [];

  const q = query(
    collection(db, SALE_ITEMS_COLLECTION),
    where("sale", "==", idSale),
  );

  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data() as Record<string, any>;
    return {
      idSaleItem: data.idSaleItem || d.id,
      quantity: Number(data.quantity) || 0,
      unitPrice: Number(data.unitPrice) || 0,
      unit: normalizeSaleUnit(data.unit),
      subTotal: Number(data.subTotal) || 0,
      sale: data.sale || idSale,
      posStock: data.posStock || "",
    };
  });
}
