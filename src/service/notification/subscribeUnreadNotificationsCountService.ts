import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../../config/firebase";

const NOTIFICATIONS_COLLECTION = "notifications";
/**
 * Écoute en temps réel le nombre de notifications non lues (`isRead == false`)
 * pour un utilisateur donné (`user`) et retourne la fonction de désabonnement.
 */
export function subscribeUnreadNotificationsCountService(
  userId: string,
  onCountChange: (count: number) => void,
  onError?: (error: Error) => void,
): () => void {
  const cleanUserId = String(userId || "").trim();

  if (!cleanUserId) {
    onCountChange(0);
    return () => {};
  }

  const q = query(
    collection(db, NOTIFICATIONS_COLLECTION),
    where("user", "==", cleanUserId),
    where("isRead", "==", false),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      onCountChange(snapshot.size);
    },
    (error) => {
      console.error("Erreur écoute compteur notifications :", error);
      onError?.(error);
    },
  );
}
