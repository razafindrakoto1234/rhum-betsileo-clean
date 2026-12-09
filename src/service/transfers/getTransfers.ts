import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  QueryDocumentSnapshot,
  DocumentData,
} from "firebase/firestore";
import { auth, db } from "../../config/firebase";
import { StockTransferStatus } from "../../types/stockTransfers";

export interface StockTransferItem {
  idTransfers: string;
  pointsOfSale: string;
  status: StockTransferStatus | string;
  createdAt?: string;
}

export interface TransfersScreenData {
  idPOS: string;
  transfers: StockTransferItem[];
  transfersMap: Record<string, StockTransferItem>;
}

/**
 * Convertit une date (ISO string, Timestamp, Date ou number) en millisecondes pour le tri.
 */
function toMillis(value: any): number {
  if (!value) return 0;
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (typeof value?.seconds === "number") return value.seconds * 1000;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

/**
 * Résout l'identifiant du point de vente (`idPOS`) depuis le paramètre fourni
 * ou depuis le profil Firestore de l'utilisateur connecté (`users/{uid}`).
 */
export async function resolveUserPOSId(
  providedIdPOS?: string,
): Promise<string> {
  if (providedIdPOS && providedIdPOS.trim()) {
    return providedIdPOS.trim();
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("Utilisateur non connecté.");
  }

  const userSnap = await getDoc(doc(db, "users", currentUser.uid));
  if (userSnap.exists()) {
    const u = userSnap.data() || {};
    const resolved =
      u.idPOS || u.pointsOfSale || u.posId || u.idPointOfSale || "";
    if (resolved) {
      return String(resolved).trim();
    }
  }

  throw new Error(
    "Impossible de déterminer le point de vente de l'utilisateur connecté.",
  );
}

/**
 * Récupère uniquement les transferts (`stockTransfers`) d'un point de vente.
 * Si `idPOS` n'est pas passé, il est résolu automatiquement via l'utilisateur connecté.
 */
export async function getTransfersServiceOverview(
  idPOS?: string,
): Promise<TransfersScreenData> {
  const resolvedPOSId = await resolveUserPOSId(idPOS);

  const snap = await getDocs(
    query(
      collection(db, "stockTransfers"),
      where("pointsOfSale", "==", resolvedPOSId),
    ),
  );

  const transfers: StockTransferItem[] = snap.docs.map(
    (doc: QueryDocumentSnapshot<DocumentData>) => {
      const raw = doc.data() as Partial<StockTransferItem>;
      return {
        idTransfers: raw.idTransfers || doc.id,
        pointsOfSale: raw.pointsOfSale || resolvedPOSId,
        status: raw.status || "PENDING",
        createdAt: raw.createdAt,
      };
    },
  );

  // Tri du plus récent au plus ancien
  transfers.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));

  const transfersMap: Record<string, StockTransferItem> = {};
  for (const transfer of transfers) {
    transfersMap[transfer.idTransfers] = transfer;
  }

  return { idPOS: resolvedPOSId, transfers, transfersMap };
}
