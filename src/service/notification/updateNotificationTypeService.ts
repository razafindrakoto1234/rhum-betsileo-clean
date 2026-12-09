import { doc, updateDoc } from "firebase/firestore";
import { db } from "../../config/firebase";
import { NotificationType } from "../../types/notifications";

export async function updateNotificationTypeService(
  idNotification: string,
  type: NotificationType,
  extraFields?: Record<string, unknown>,
): Promise<void> {
  const cleanId = String(idNotification || "").trim();
  if (!cleanId) {
    throw new Error("Identifiant de notification manquant.");
  }

  const notifRef = doc(db, "notifications", cleanId);
  await updateDoc(notifRef, {
    type,
    ...(extraFields ?? {}),
  });
}

export async function markNotificationAsRestockService(
  idNotification: string,
): Promise<void> {
  await updateNotificationTypeService(idNotification, "RESTOCK", {
    restockRequested: true,
  });
}
