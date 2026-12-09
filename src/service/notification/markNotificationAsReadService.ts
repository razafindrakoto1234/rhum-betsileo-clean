import { doc, updateDoc } from "firebase/firestore";
import { db } from "../../config/firebase";

const NOTIFICATIONS_COLLECTION = "notifications";

/**
 * Marque une notification comme lue (`isRead: true`).
 */
export async function markNotificationAsReadService(
  idNotification: string,
): Promise<void> {
  const cleanId = String(idNotification || "").trim();
  if (!cleanId) return;

  await updateDoc(doc(db, NOTIFICATIONS_COLLECTION, cleanId), {
    isRead: true,
  });
}
