export type NotificationType =
  | "LOW_STOCK"
  | "RESTOCK"
  | "TRANSFER"
  | "TRANSFER_COMPLETE"
  | "TRANSFER_INCOMPLETE"
  | "INFO";

export interface NotificationData {
  idNotification: string;
  title: string;
  message: string;
  type: NotificationType | string;
  isRead: boolean;
  isReadWeb: boolean;
  createdAt?: any;
  user: string;
  pos?: string;
}

export interface CreateNotificationInput {
  title: string;
  message: string;
  type: NotificationType | string;
  isRead?: boolean;
  user: string;
  pos?: string;
}
