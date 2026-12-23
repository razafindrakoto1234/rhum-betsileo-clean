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

// Unité de vente POS : carton ou bouteille
export type SaleUnitType = "carton" | "bottle";

// Tarif POS : détail (retailPrice) ou gros (wholesalePrice)
export type SalePricingMode = "retail" | "wholesale";

// Données d'entrée pour une ligne de vente POS
export interface SaleItemLineInput {
  posStock: string; // ID du document POSStocks concerné
  unit: SaleUnitType; // "carton" ou "bottle"
  quantity: number; // Quantité vendue
  pricingMode?: SalePricingMode; // Tarif POS choisi ("retail" par défaut)
  retailPrice?: number; // Prix détail POS (bouteille)
  wholesalePrice?: number; // Prix gros POS (bouteille)
  unitPrice?: number; // Prix unitaire POS déjà résolu si fourni
  bottlesPerCarton?: number; // Nombre de bouteilles dans 1 carton
  idProduct?: string; // Identifiant produit pour suivi
  idCapacity?: string; // Identifiant capacité pour isolation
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

// Calcule le prix unitaire POS selon le tarif choisi (retail/wholesale) et l'unité
export function resolvePOSUnitPrice(params: {
  unit: SaleUnitType;
  pricingMode: SalePricingMode;
  retailPrice?: number;
  wholesalePrice?: number;
  bottlesPerCarton?: number;
}): number {
  const {
    unit,
    pricingMode,
    retailPrice = 0,
    wholesalePrice = 0,
    bottlesPerCarton = 12,
  } = params;

  const baseBottlePrice =
    pricingMode === "wholesale"
      ? Math.max(0, Number(wholesalePrice) || 0)
      : Math.max(0, Number(retailPrice) || 0);

  if (unit === "carton") {
    const perCarton =
      Number.isFinite(Number(bottlesPerCarton)) && Number(bottlesPerCarton) > 0
        ? Number(bottlesPerCarton)
        : 12;
    return baseBottlePrice * perCarton;
  }

  return baseBottlePrice;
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

// Normalise le tarif POS vers "retail" ou "wholesale"
export function normalizePricingMode(rawMode: unknown): SalePricingMode {
  return String(rawMode || "")
    .trim()
    .toLowerCase() === "wholesale"
    ? "wholesale"
    : "retail";
}

// Crée chaque document SaleItems à l'intérieur d'une transaction Firestore
export function createSaleItemsInTransaction(
  transaction: Transaction,
  saleId: string,
  lines: SaleItemLineInput[],
): SaleItemData[] {
  return lines.map((line) => {
    const qty = Number(line.quantity);
    const unit = normalizeSaleUnit(line.unit);
    const pricingMode = normalizePricingMode(line.pricingMode);
    const perCarton =
      Number(line.bottlesPerCarton) > 0 ? Number(line.bottlesPerCarton) : 12;

    const unitPrice =
      line.unitPrice !== undefined &&
      line.unitPrice !== null &&
      Number.isFinite(Number(line.unitPrice)) &&
      Number(line.unitPrice) >= 0
        ? Number(line.unitPrice)
        : resolvePOSUnitPrice({
            unit,
            pricingMode,
            retailPrice: line.retailPrice,
            wholesalePrice: line.wholesalePrice,
            bottlesPerCarton: perCarton,
          });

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
      pricingMode: SalePricingMode;
      idProduct?: string;
      idCapacity?: string;
      createdAt: ReturnType<typeof serverTimestamp>;
    } = {
      idSaleItem: saleItemId,
      quantity: qty,
      unitPrice,
      unit,
      pricingMode,
      ...(line.idProduct ? { idProduct: line.idProduct } : {}),
      ...(line.idCapacity ? { idCapacity: line.idCapacity } : {}),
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
