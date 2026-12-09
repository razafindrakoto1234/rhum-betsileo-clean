import {
  collection,
  getDocs,
  query,
  where,
  QueryDocumentSnapshot,
  DocumentData,
} from "firebase/firestore";
import { db } from "../../config/firebase";
import { ProductData } from "../../types/product";
import { TransferItemData } from "../../types/transfersItem";

export interface TransferItemForReception extends TransferItemData {
  productName: string;
  capacityLabel: string;
  warehouseName: string;
}

/**
 * Extrait un identifiant propre depuis une valeur string ou objet.
 */
function extractId(val: any): string {
  if (!val) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "object") {
    if (typeof val.id === "string") return val.id.trim();
    if (typeof val.idProduct === "string") return val.idProduct.trim();
    if (typeof val.idCapacity === "string") return val.idCapacity.trim();
    if (typeof val.idWarehouse === "string") return val.idWarehouse.trim();
  }
  return String(val).trim();
}

/**
 * Résout le libellé d'une capacité depuis la liste `capacities` d'un produit.
 */
function resolveCapacityLabel(
  capacitiesList: any[],
  capacityKey: string,
): string {
  if (!Array.isArray(capacitiesList) || capacitiesList.length === 0) {
    return capacityKey || "—";
  }

  if (capacityKey) {
    for (const cap of capacitiesList) {
      if (!cap) continue;
      if (typeof cap === "string" && cap === capacityKey) return cap;
      if (typeof cap === "object") {
        const capId = extractId(cap.idCapacity || cap.id);
        if (capId === capacityKey || String(cap.capacity) === capacityKey) {
          return String(cap.capacity || cap.label || cap.name || capId);
        }
      }
    }

    const capMatch = /^cap[-_]?(\d+)$/i.exec(capacityKey);
    if (capMatch) {
      const idx = Number(capMatch[1]);
      const target = capacitiesList[idx];
      if (target) {
        if (typeof target === "string") return target;
        return String(
          target.capacity || target.label || target.name || capacityKey,
        );
      }
    }
  }

  return capacityKey || "—";
}

/**
 * Récupère toutes les lignes `transfersItem` associées à un `idTransfers`
 * avec le nom du produit, le libellé de la capacité, l'entrepôt (`warehouse`) et le transfert (`transfers`).
 */
export async function getTransferItemsByTransferId(
  idTransfers: string,
  idPOS?: string,
): Promise<TransferItemForReception[]> {
  const cleanTransferId = String(idTransfers || "").trim();
  if (!cleanTransferId) {
    throw new Error("L'identifiant du transfert (idTransfers) est requis.");
  }

  const [itemsSnap, productsSnap, warehousesSnap, posStocksSnap] =
    await Promise.all([
      getDocs(
        query(
          collection(db, "transfersItem"),
          where("transfers", "==", cleanTransferId),
        ),
      ),
      getDocs(collection(db, "products")),
      getDocs(collection(db, "warehouses")),
      idPOS
        ? getDocs(
            query(collection(db, "POSStocks"), where("idPOS", "==", idPOS)),
          )
        : getDocs(collection(db, "POSStocks")),
    ]);

  // Index des entrepôts (`warehouses`)
  const warehouseMap = new Map<string, string>();
  warehousesSnap.docs.forEach((doc: QueryDocumentSnapshot<DocumentData>) => {
    const d = doc.data() || {};
    const label = String(d.name || d.warehouseName || doc.id);
    warehouseMap.set(doc.id, label);
    if (d.idWarehouse) warehouseMap.set(String(d.idWarehouse), label);
    if (d.id) warehouseMap.set(String(d.id), label);
  });

  // Index des produits et de leurs capacités
  const productMap = new Map<string, ProductData>();
  productsSnap.docs.forEach((doc: QueryDocumentSnapshot<DocumentData>) => {
    const raw = doc.data() as Omit<ProductData, "idProduct">;
    const product: ProductData = {
      idProduct: (raw as any).idProduct || doc.id,
      name: raw.name || "Produit sans nom",
      description: raw.description,
      imageURL: raw.imageURL,
      capacities: Array.isArray(raw.capacities) ? raw.capacities : [],
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    };
    productMap.set(doc.id, product);
    if (product.idProduct) {
      productMap.set(String(product.idProduct), product);
    }
  });

  // Index de secours depuis `POSStocks` si `idProduct` / `idCapacity` manquent sur la ligne
  const posStockMap = new Map<
    string,
    { productId: string; capacityKey: string; warehouseId: string }
  >();
  posStocksSnap.docs.forEach((doc: QueryDocumentSnapshot<DocumentData>) => {
    const d = doc.data() || {};
    const info = {
      productId: extractId(d.idProduct || d.productId),
      capacityKey: extractId(d.idCapacity || d.capacityId),
      warehouseId: extractId(d.warehouse || d.idWarehouse),
    };
    posStockMap.set(doc.id, info);
    if (d.idPOSStock) {
      posStockMap.set(String(d.idPOSStock), info);
    }
  });

  const items: TransferItemForReception[] = itemsSnap.docs.map(
    (doc: QueryDocumentSnapshot<DocumentData>) => {
      const d = doc.data() || {};
      const transferId = extractId(d.transfers) || cleanTransferId;
      const posStockId = extractId(d.posStock);
      const stockInfo = posStockId ? posStockMap.get(posStockId) : undefined;

      let productId = extractId(d.idProduct) || stockInfo?.productId || "";
      let capacityKey = extractId(d.idCapacity) || stockInfo?.capacityKey || "";

      if ((!productId || !capacityKey) && posStockId) {
        const capMatch = /^.+?_([^_]+)_(cap[-_]?\d+)$/i.exec(posStockId);
        if (capMatch) {
          if (!productId) productId = capMatch[1];
          if (!capacityKey) capacityKey = capMatch[2];
        }
      }

      const product = productId ? productMap.get(productId) : undefined;
      const productName = product?.name || productId || "Produit inconnu";
      const capacityLabel = product
        ? resolveCapacityLabel(product.capacities || [], capacityKey)
        : capacityKey || "—";

      const warehouseId =
        extractId(d.warehouse || d.idWarehouse) || stockInfo?.warehouseId || "";
      const warehouseName = warehouseMap.get(warehouseId) || warehouseId || "—";

      const cartonQuantity = Number(d.cartonQuantity ?? 0);
      const bottleQuantity = Number(d.bottleQuantity ?? 0);

      return {
        idTransferItem: String(d.idTransferItem || doc.id),
        cartonQuantity,
        bottleQuantity,
        receiveCarton:
          d.receiveCarton !== undefined && d.receiveCarton !== null
            ? Number(d.receiveCarton)
            : cartonQuantity,
        receiveBottle:
          d.receiveBottle !== undefined && d.receiveBottle !== null
            ? Number(d.receiveBottle)
            : bottleQuantity,
        transfers: transferId,
        posStock: posStockId,
        warehouse: warehouseId,
        warehouseName,
        idProduct: productId,
        idCapacity: capacityKey,
        productName,
        capacityLabel,
      };
    },
  );

  return items;
}
