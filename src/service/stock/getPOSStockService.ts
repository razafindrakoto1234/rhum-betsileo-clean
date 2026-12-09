import {
  collection,
  getDocs,
  query,
  where,
  QueryDocumentSnapshot,
  DocumentData,
} from "firebase/firestore";
import { ProductData } from "../../types/product";
import { db } from "../../config/firebase";

export interface POSStockItemMap {
  idPOSStock: string;
  idProduct: string;
  idCapacity: string;
  carton: number;
  bottle: number;
  total: number;
}

export interface StockScreenData {
  products: ProductData[];
  stockMap: Record<string, POSStockItemMap>;
}

export async function getPOSStockServiceOverview(
  idPOS: string,
): Promise<StockScreenData> {
  if (!idPOS) {
    throw new Error("L'identifiant du point de vente (idPOS) est requis.");
  }

  const [productsSnap, stockSnap] = await Promise.all([
    getDocs(collection(db, "products")),
    getDocs(query(collection(db, "POSStocks"), where("idPOS", "==", idPOS))),
  ]);

  const products: ProductData[] = productsSnap.docs.map(
    (doc: QueryDocumentSnapshot<DocumentData>) => {
      const raw = doc.data() as Omit<ProductData, "idProduct">;
      return {
        idProduct: (raw as any).idProduct || doc.id,
        name: raw.name || "Produit sans nom",
        description: raw.description,
        imageURL: raw.imageURL,
        capacities: Array.isArray(raw.capacities) ? raw.capacities : [],
        createdAt: raw.createdAt,
        updatedAt: raw.updatedAt,
      };
    },
  );

  products.sort((a, b) => a.name.localeCompare(b.name, "fr"));

  const stockMap: Record<string, POSStockItemMap> = {};

  stockSnap.docs.forEach((doc: QueryDocumentSnapshot<DocumentData>) => {
    const item = doc.data() as any;
    const pId = item.idProduct || item.productId;
    const cId = item.idCapacity || item.capacityId;

    if (pId && cId) {
      stockMap[`${pId}_${cId}`] = {
        idPOSStock: doc.id,
        idProduct: pId,
        idCapacity: cId,
        carton: Number(item.cartonQuantity ?? item.carton ?? 0),
        bottle: Number(item.bottleQuantity ?? item.bottle ?? 0),
        total: Number(item.totalBottles ?? item.total ?? 0),
      };
    }
  });

  return { products, stockMap };
}
