import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { db } from "../../config/firebase";

const SALES_COLLECTION = "Sales";
const SALE_ITEMS_COLLECTION = "SaleItems";
const POS_STOCKS_COLLECTION = "POSStocks";
const PRODUCTS_COLLECTION = "products";

export const TOP_4_COLORS = [
  "#6366f1", // Indigo / Violet
  "#f43f5e", // Rose
  "#f59e0b", // Orange
  "#14b8a6", // Teal
] as const;

export interface Top4ProductItem {
  key: string;
  productName: string;
  capacityLabel: string;
  totalRevenue: number;
  totalQuantity: number;
  sharePercent: number;
  color: string;
}

export interface Top4ProductsResult {
  items: Top4ProductItem[];
  totalRevenue: number;
}

interface RawSaleItemDoc {
  id: string;
  sale?: string;
  idSale?: string;
  posStock?: string;
  idPOSStock?: string;
  idStock?: string;
  idProduct?: string;
  idCapacity?: string;
  productName?: string;
  name?: string;
  capacityLabel?: string;
  capacity?: string;
  quantity?: number | string;
  unitPrice?: number | string;
  subTotal?: number | string;
}

interface RawStockDoc {
  idProduct?: string;
  productId?: string;
  idCapacity?: string;
  productName?: string;
}

interface RawProductDoc {
  name?: string;
  nom?: string;
  capacities?: Array<{
    idCapacity?: string;
    capacity?: string;
    price?: number | string;
  }>;
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

function resolveCapacityLabel(
  capacities: RawProductDoc["capacities"] | undefined,
  idCapacity: string,
  unitPrice?: number,
): string {
  if (!Array.isArray(capacities) || capacities.length === 0) return "";
  const cleanId = String(idCapacity || "")
    .trim()
    .toLowerCase();

  if (cleanId) {
    const exact = capacities.find((c) => {
      const cId = String(c?.idCapacity || "")
        .trim()
        .toLowerCase();
      const cVal = String(c?.capacity || "")
        .trim()
        .toLowerCase();
      return (cId && cId === cleanId) || (cVal && cVal === cleanId);
    });
    if (exact?.capacity) return String(exact.capacity).trim();
  }

  if (typeof unitPrice === "number" && unitPrice > 0) {
    const byPrice = capacities.find((c) => Number(c?.price) === unitPrice);
    if (byPrice?.capacity) return String(byPrice.capacity).trim();
  }

  return "";
}

/**
 * Calcule les 4 produits les plus vendus d'un POS (toutes périodes confondues)
 * via un service dédié, sans passer par getSalesByPOSService.
 */
export async function getTop4ProductsByPOSService(
  posId: string,
): Promise<Top4ProductsResult> {
  const cleanPosId = String(posId || "").trim();
  if (!cleanPosId) {
    return { items: [], totalRevenue: 0 };
  }

  // 1. Récupère uniquement les IDs de ventes du POS (pas d'index composite)
  const salesSnap = await getDocs(
    query(collection(db, SALES_COLLECTION), where("idPOS", "==", cleanPosId)),
  );

  const saleIds = salesSnap.docs.map((d) => d.id);
  if (saleIds.length === 0) {
    return { items: [], totalRevenue: 0 };
  }

  // 2. Récupère les SaleItems par paquets de 10 (limite Firestore "in")
  const saleChunks = chunkArray(saleIds, 10);
  const itemDocsList = await Promise.all(
    saleChunks.map((ids) =>
      getDocs(
        query(collection(db, SALE_ITEMS_COLLECTION), where("sale", "in", ids)),
      ),
    ),
  );

  const rawItems: RawSaleItemDoc[] = itemDocsList.flatMap((snap) =>
    snap.docs.map((docSnap) => {
      const data = (docSnap.data() ?? {}) as Omit<RawSaleItemDoc, "id">;
      return {
        ...data,
        id: docSnap.id,
      };
    }),
  );

  if (rawItems.length === 0) {
    return { items: [], totalRevenue: 0 };
  }

  // 3. Charge les métadonnées POSStocks + products nécessaires
  const stockIds = Array.from(
    new Set(
      rawItems
        .map((row) =>
          String(row.posStock ?? row.idPOSStock ?? row.idStock ?? "").trim(),
        )
        .filter(Boolean),
    ),
  );

  const stockMap = new Map<string, RawStockDoc>();
  for (const chunk of chunkArray(stockIds, 10)) {
    const snap = await getDocs(
      query(
        collection(db, POS_STOCKS_COLLECTION),
        where(documentId(), "in", chunk),
      ),
    );
    for (const d of snap.docs) {
      stockMap.set(d.id, (d.data() ?? {}) as RawStockDoc);
    }
  }

  const productIds = Array.from(
    new Set(
      [
        ...rawItems.map((row) => String(row.idProduct ?? "").trim()),
        ...Array.from(stockMap.values()).map((s) =>
          String(s.idProduct ?? s.productId ?? "").trim(),
        ),
      ].filter(Boolean),
    ),
  );

  const productMap = new Map<string, RawProductDoc>();
  await Promise.all(
    productIds.map(async (prodId) => {
      try {
        const pSnap = await getDoc(doc(db, PRODUCTS_COLLECTION, prodId));
        if (pSnap.exists()) {
          productMap.set(prodId, (pSnap.data() ?? {}) as RawProductDoc);
        }
      } catch {
        // Ignore une lecture produit isolée en erreur
      }
    }),
  );

  // 4. Agrège par produit + capacité
  const grouped = new Map<
    string,
    Omit<Top4ProductItem, "sharePercent" | "color">
  >();

  for (const row of rawItems) {
    const stockId = String(
      row.posStock ?? row.idPOSStock ?? row.idStock ?? "",
    ).trim();
    const stockDoc = stockId ? stockMap.get(stockId) : undefined;

    const prodId = String(
      row.idProduct ?? stockDoc?.idProduct ?? stockDoc?.productId ?? "",
    ).trim();
    const prodDoc = prodId ? productMap.get(prodId) : undefined;

    const unitPriceNum = Number(row.unitPrice ?? 0);
    const productName = String(
      prodDoc?.name ??
        prodDoc?.nom ??
        stockDoc?.productName ??
        row.productName ??
        row.name ??
        "Produit",
    ).trim();

    const resolvedCapacity = resolveCapacityLabel(
      prodDoc?.capacities,
      String(row.idCapacity ?? stockDoc?.idCapacity ?? ""),
      Number.isFinite(unitPriceNum) ? unitPriceNum : undefined,
    );

    const capacityLabel = String(
      row.capacityLabel ?? row.capacity ?? resolvedCapacity ?? "",
    ).trim();

    const key = `${prodId || productName.toLowerCase()}__${capacityLabel.toLowerCase()}`;
    const qty = Number(row.quantity ?? 0);
    const fallbackRevenue =
      (Number.isFinite(qty) ? qty : 0) *
      (Number.isFinite(unitPriceNum) ? unitPriceNum : 0);
    const revenue = Number(row.subTotal ?? fallbackRevenue);

    const existing = grouped.get(key);
    if (existing) {
      existing.totalQuantity += Number.isFinite(qty) ? qty : 0;
      existing.totalRevenue += Number.isFinite(revenue) ? revenue : 0;
    } else {
      grouped.set(key, {
        key,
        productName,
        capacityLabel,
        totalQuantity: Number.isFinite(qty) ? qty : 0,
        totalRevenue: Number.isFinite(revenue) ? revenue : 0,
      });
    }
  }

  // 5. Trie par revenu décroissant et garde le Top 4
  const top4Raw = Array.from(grouped.values())
    .sort(
      (a, b) =>
        b.totalRevenue - a.totalRevenue || b.totalQuantity - a.totalQuantity,
    )
    .slice(0, 4);

  const totalRevenue = top4Raw.reduce(
    (sum, item) => sum + item.totalRevenue,
    0,
  );

  const items: Top4ProductItem[] = top4Raw.map((item, idx) => ({
    ...item,
    color: TOP_4_COLORS[idx] ?? "#6366f1",
    sharePercent:
      totalRevenue > 0
        ? Math.round((item.totalRevenue / totalRevenue) * 100)
        : 0,
  }));

  return { items, totalRevenue };
}
