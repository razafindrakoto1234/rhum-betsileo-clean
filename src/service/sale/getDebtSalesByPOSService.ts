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

// Calcule le reste à payer (dette) de manière cohérente selon les champs présents
export function computeSaleRemainingAmount(data: Record<string, any>): number {
  const totalAmount = Number(data.totalAmount) || 0;

  if (data.remainingAmount != null && data.remainingAmount !== "") {
    return Math.max(0, Number(data.remainingAmount) || 0);
  }

  if (data.paidAmount != null && data.paidAmount !== "") {
    return Math.max(0, totalAmount - (Number(data.paidAmount) || 0));
  }

  const status = String(data.paymentStatus ?? data.status ?? "").toLowerCase();
  if (status === "credit" || status === "unpaid" || status === "partial") {
    return Math.max(0, totalAmount);
  }

  return 0;
}

/**
 * Récupère toutes les ventes d'un point de vente (POS) ayant encore une dette
 * (`remainingAmount > 0`), triées de la plus récente à la plus ancienne.
 */
export async function getDebtSalesByPOSService(
  idPOS: string,
): Promise<SaleData[]> {
  const cleanIdPOS = String(idPOS ?? "").trim();
  if (!cleanIdPOS) {
    return [];
  }

  const q = query(
    collection(db, SALES_COLLECTION),
    where("idPOS", "==", cleanIdPOS),
  );

  const snapshot = await getDocs(q);

  const debtSales: SaleData[] = [];

  snapshot.docs.forEach((docSnap) => {
    const data = docSnap.data() as Record<string, any>;
    const totalAmount = Number(data.totalAmount) || 0;
    const paidAmount =
      data.paidAmount != null && data.paidAmount !== ""
        ? Number(data.paidAmount) || 0
        : undefined;
    const remainingAmount = computeSaleRemainingAmount(data);

    if (remainingAmount <= 0) {
      return;
    }

    debtSales.push({
      idSale: data.idSale || docSnap.id,
      idPOS: data.idPOS || cleanIdPOS,
      idClient: data.idClient ?? null,
      idWarehouse: data.idWarehouse ?? null,
      paidAmount,
      remainingAmount,
      totalAmount,
      createdAt: data.createdAt,
    });
  });

  // Tri côté client du plus récent au plus ancien pour éviter l'index composite
  return debtSales.sort(
    (a, b) => getSaleTimestamp(b.createdAt) - getSaleTimestamp(a.createdAt),
  );
}
