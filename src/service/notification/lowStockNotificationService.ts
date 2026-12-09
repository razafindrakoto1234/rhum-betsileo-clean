import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../../config/firebase";
import { NotificationData } from "../../types/notifications";

// Seuil fixe en nombre total de bouteilles (déjà calculé dans POSStocks)
export const LOW_STOCK_THRESHOLD = 50;

// Noms des collections Firestore
const NOTIFICATIONS_COLLECTION = "notifications";
const POS_COLLECTION = "pointsOfSale";
const PRODUCTS_COLLECTION = "products";

export interface LowStockNotificationParams {
  idPOS: string;
  idProduct: string;
  idCapacity: string;
  totalBottles: number;
}

/**
 * Extrait le libellé lisible d'une capacité (ex: "75Cl", "50Cl", "1L")
 * à partir d'un objet capacité ou d'une chaîne.
 */
function extractCapacityLabel(cap: any): string {
  if (!cap) return "";
  if (typeof cap === "string") return cap.trim();

  return String(
    cap.capacity ||
      cap.label ||
      cap.name ||
      cap.volume ||
      cap.size ||
      cap.title ||
      "",
  ).trim();
}

/**
 * Recherche la capacité correspondant à `idCapacity` dans le produit.
 * Gère différents noms de clés ainsi que les identifiants de type "cap-0" ou index numérique.
 */
function resolveCapacityLabel(
  prodData: Record<string, any>,
  idCapacity: string,
): string {
  const rawIdCap = String(idCapacity || "").trim();
  if (!rawIdCap) return "";

  const capacities = prodData.capacities;

  // Cas 1 : `capacities` est un tableau
  if (Array.isArray(capacities)) {
    const targetLower = rawIdCap.toLowerCase();

    const matchedCap = capacities.find((cap: any, index: number) => {
      if (!cap) return false;

      if (typeof cap === "string") {
        return (
          cap.trim().toLowerCase() === targetLower ||
          `cap-${index}` === targetLower ||
          String(index) === targetLower
        );
      }

      const candidates = [
        cap.idCapacity,
        cap.id,
        cap.code,
        cap.capacityId,
        cap.capacity,
        cap.label,
        cap.name,
        `cap-${index}`,
        String(index),
      ]
        .filter((v) => v !== undefined && v !== null && String(v).trim() !== "")
        .map((v) => String(v).trim().toLowerCase());

      return candidates.includes(targetLower);
    });

    if (matchedCap) {
      return extractCapacityLabel(matchedCap);
    }
  }

  // Cas 2 : `capacities` est un objet dictionnaire (ex: { "cap-0": { capacity: "75Cl" } })
  if (capacities && typeof capacities === "object") {
    const matchedEntry = capacities[rawIdCap];
    if (matchedEntry) {
      return extractCapacityLabel(matchedEntry);
    }
  }

  // Si `idCapacity` ressemble à un identifiant technique comme "cap-0", on évite de l'afficher tel quel
  if (/^cap[-_ ]?\d+$/i.test(rawIdCap)) {
    return "";
  }

  return rawIdCap;
}

/**
 * Crée automatiquement une notification de rappel de stock faible pour le POS concerné
 * lorsque `totalBottles` (déjà calculé dans `POSStocks`) est strictement inférieur à 50.
 * Enregistre `pos` et `isReadWeb: false` en plus des champs de notification.
 */
export async function triggerLowStockNotificationService({
  idPOS,
  idProduct,
  idCapacity,
  totalBottles,
}: LowStockNotificationParams): Promise<NotificationData | null> {
  // 1. Vérifier que l'idPOS est valide et que le stock total en bouteilles est < 50
  const numericTotal = Number(totalBottles);
  const cleanPosId = String(idPOS || "").trim();

  if (
    !cleanPosId ||
    Number.isNaN(numericTotal) ||
    numericTotal >= LOW_STOCK_THRESHOLD
  ) {
    return null;
  }

  // 2. Récupérer le point de vente pour identifier l'utilisateur destinataire (`user`) et le nom du POS
  const posSnap = await getDoc(doc(db, POS_COLLECTION, cleanPosId));
  if (!posSnap.exists()) {
    return null;
  }

  const posData = posSnap.data() as Record<string, any>;
  const targetUserId = String(
    posData.user || posData.idUser || posData.userId || "",
  ).trim();
  if (!targetUserId) {
    return null;
  }

  const posName = String(posData.name || cleanPosId).trim();

  // 3. Récupérer le nom du produit et le libellé lisible de sa capacité
  let productName = idProduct || "Produit";
  let capacityLabel = "";

  if (idProduct) {
    const prodSnap = await getDoc(doc(db, PRODUCTS_COLLECTION, idProduct));
    if (prodSnap.exists()) {
      const prodData = prodSnap.data() as Record<string, any>;
      productName = String(
        prodData.name || prodData.title || prodData.productName || productName,
      ).trim();

      capacityLabel = resolveCapacityLabel(prodData, idCapacity);
    }
  }

  // 4. Construire le libellé produit + capacité (sans afficher "cap-0")
  const itemLabel = capacityLabel
    ? `${productName} · ${capacityLabel}`
    : productName;

  const title = "Stock faible";
  const message = `${posName} : stock faible pour ${itemLabel} (${numericTotal} bouteilles restantes).`;
  const type = "LOW_STOCK";

  // 5. Éviter de créer plusieurs notifications non lues identiques pour le même article
  const existingQuery = query(
    collection(db, NOTIFICATIONS_COLLECTION),
    where("user", "==", targetUserId),
    where("type", "==", type),
    where("isRead", "==", false),
  );
  const existingSnap = await getDocs(existingQuery);

  const alreadyExists = existingSnap.docs.some((d) => {
    const existingMsg = String(d.data()?.message || "");
    return existingMsg.startsWith(
      `${posName} : stock faible pour ${itemLabel}`,
    );
  });

  if (alreadyExists) {
    return null;
  }

  // 6. Enregistrer la notification dans Firestore avec `pos` et `isReadWeb: false`
  const docRef = await addDoc(collection(db, NOTIFICATIONS_COLLECTION), {
    title,
    message,
    type,
    isRead: false,
    isReadWeb: false,
    user: targetUserId,
    pos: cleanPosId,
    createdAt: serverTimestamp(),
  });

  // 7. Enregistrer l'identifiant généré dans `idNotification`
  await updateDoc(docRef, {
    idNotification: docRef.id,
  });

  return {
    idNotification: docRef.id,
    title,
    message,
    type,
    isRead: false,
    isReadWeb: false,
    user: targetUserId,
    pos: cleanPosId,
  };
}
