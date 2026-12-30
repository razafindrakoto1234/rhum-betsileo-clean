import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../../config/firebase";
import { SaleData } from "../../types/sales";

const SALES_COLLECTION = "Sales";

// Extrait un timestamp en millisecondes depuis un Timestamp Firestore ou une Date
function getSaleTimestamp(createdAt: any): number {
  if (!createdAt) return 0;
  if (typeof createdAt?.toMillis === "function") {
    return createdAt.toMillis();
  }
  if (typeof createdAt?.seconds === "number") {
    return (
      createdAt.seconds * 1000 + Math.floor((createdAt.nanoseconds || 0) / 1e6)
    );
  }
  if (createdAt instanceof Date) {
    return createdAt.getTime();
  }
  return 0;
}

// Récupère toutes les ventes d'un point de vente et les trie du plus récent au plus ancien
export async function getSalesByPOSService(idPOS: string): Promise<SaleData[]> {
  if (!idPOS || !idPOS.trim()) {
    return [];
  }

  const q = query(
    collection(db, SALES_COLLECTION),
    where("idPOS", "==", idPOS),
  );

  const snapshot = await getDocs(q);

  const sales: SaleData[] = snapshot.docs.map((docSnap) => {
    const data = docSnap.data() as Record<string, any>;
    return {
      idSale: data.idSale || docSnap.id,
      idPOS: data.idPOS || idPOS,
      idClient: data.idClient ?? null,
      idWarehouse: data.idWarehouse ?? null,
      paidAmount: data.paidAmount != null ? Number(data.paidAmount) : undefined,
      remainingAmount:
        data.remainingAmount != null ? Number(data.remainingAmount) : undefined,
      pricingMode: data.pricingMode ?? undefined,
      totalAmount: Number(data.totalAmount) || 0,
      createdAt: data.createdAt,
    };
  });

  // Tri côté client du plus récent au plus ancien pour éviter l'index composite
  return sales.sort(
    (a, b) => getSaleTimestamp(b.createdAt) - getSaleTimestamp(a.createdAt),
  );
}
