import { collection, onSnapshot, query, where } from "firebase/firestore";
import { NotificationData, NotificationType } from "../../types/notifications";
import { db } from "../../config/firebase";

const NOTIFICATIONS_COLLECTION = "notifications";

// Types gérés par l'écran de notifications
const SUPPORTED_TYPES: NotificationType[] = [
  "LOW_STOCK",
  "RESTOCK",
  "TRANSFER",
  "TRANSFER_COMPLETE",
  "TRANSFER_INCOMPLETE",
  "INFO",
];

// Types liés à un transfert, filtrés strictement sur le POS sélectionné
const TRANSFER_TYPES: string[] = [
  "TRANSFER",
  "TRANSFER_COMPLETE",
  "TRANSFER_INCOMPLETE",
];

/**
 * Convertit un timestamp Firestore (Timestamp, objet { seconds }, Date ou chaîne/nombre)
 * en millisecondes afin de comparer ou trier des dates proprement.
 */
function getTimestampMillis(value: any): number {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (typeof value.seconds === "number") return value.seconds * 1000;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

/**
 * Retourne la date effective à utiliser pour l'affichage et le tri :
 * `updatedAt` si présent, sinon `createdAt`.
 */
export function getNotificationEffectiveDate(
  item: Pick<NotificationData, "createdAt"> & { updatedAt?: any },
): any {
  return item.updatedAt ?? item.createdAt;
}

function mapSnapshotDoc(
  docSnap: any,
  fallbackUser: string,
  fallbackPos: string,
): NotificationData & { updatedAt?: any } {
  const data = docSnap.data() as Record<string, any>;
  return {
    idNotification: data.idNotification || docSnap.id,
    title: String(data.title || "Notification"),
    message: String(data.message || ""),
    type: (data.type as NotificationType) || "INFO",
    isRead: Boolean(data.isRead),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    user: String(data.user || fallbackUser),
    pos: data.pos ?? (fallbackPos || undefined),
  };
}

/**
 * Écoute en temps réel les notifications d'un utilisateur (`user`) ET d'un point de vente (`pos`) :
 * - Les notifications de transfert (`TRANSFER`, `TRANSFER_COMPLETE`, `TRANSFER_INCOMPLETE`)
 *   sont filtrées strictement sur `pos === cleanPosId`.
 * - Les autres notifications (`LOW_STOCK`, `RESTOCK`, `INFO`) sont récupérées pour `user` et/ou `pos`.
 * - Fusion sans doublon par `idNotification` et tri de la plus récente à la plus ancienne.
 */
export function subscribeUserAndPOSNotificationsService(
  userId: string,
  posId: string,
  onDataChange: (notifications: NotificationData[]) => void,
  onError?: (error: Error) => void,
): () => void {
  const cleanUserId = String(userId || "").trim();
  const cleanPosId = String(posId || "").trim();

  if (!cleanUserId && !cleanPosId) {
    onDataChange([]);
    return () => {};
  }

  let userDocs: (NotificationData & { updatedAt?: any })[] = [];
  let posDocs: (NotificationData & { updatedAt?: any })[] = [];

  const emitMerged = () => {
    const mergedMap = new Map<string, NotificationData & { updatedAt?: any }>();

    for (const item of [...userDocs, ...posDocs]) {
      const itemType = String(item.type || "").toUpperCase();
      if (!SUPPORTED_TYPES.includes(itemType as NotificationType)) {
        continue;
      }

      if (TRANSFER_TYPES.includes(itemType)) {
        const itemPos = String(item.pos || "").trim();
        if (!cleanPosId || itemPos !== cleanPosId) {
          continue;
        }
      }

      mergedMap.set(item.idNotification, {
        ...item,
        type: itemType as NotificationType,
      });
    }

    const mergedList = Array.from(mergedMap.values()).sort(
      (a, b) =>
        getTimestampMillis(getNotificationEffectiveDate(b)) -
        getTimestampMillis(getNotificationEffectiveDate(a)),
    );

    onDataChange(mergedList);
  };

  const unsubscribers: (() => void)[] = [];

  if (cleanUserId) {
    const qUser = query(
      collection(db, NOTIFICATIONS_COLLECTION),
      where("user", "==", cleanUserId),
    );

    const unsubUser = onSnapshot(
      qUser,
      (snapshot) => {
        userDocs = snapshot.docs.map((d) =>
          mapSnapshotDoc(d, cleanUserId, cleanPosId),
        );
        emitMerged();
      },
      (error) => {
        console.warn("Erreur écoute notifications (user) :", error.message);
        onError?.(error);
      },
    );
    unsubscribers.push(unsubUser);
  }

  if (cleanPosId) {
    const qPos = query(
      collection(db, NOTIFICATIONS_COLLECTION),
      where("pos", "==", cleanPosId),
    );

    const unsubPos = onSnapshot(
      qPos,
      (snapshot) => {
        posDocs = snapshot.docs.map((d) =>
          mapSnapshotDoc(d, cleanUserId, cleanPosId),
        );
        emitMerged();
      },
      (error) => {
        console.warn("Erreur écoute notifications (pos) :", error.message);
        onError?.(error);
      },
    );
    unsubscribers.push(unsubPos);
  }

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}
