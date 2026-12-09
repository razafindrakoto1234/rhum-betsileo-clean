import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  ArrowLeft,
  Bell,
  ChevronDown,
  ChevronUp,
  PackagePlus,
} from "lucide-react-native";
import { usePOS } from "../src/context/POSContext";
import { NotificationData, NotificationType } from "../src/types/notifications";
import { markNotificationAsReadService } from "../src/service/notification/markNotificationAsReadService";
import { markNotificationAsRestockService } from "../src/service/notification/updateNotificationTypeService";
import {
  getNotificationEffectiveDate,
  subscribeUserAndPOSNotificationsService,
} from "../src/service/notification/getNotificationByUserService";

type TabFilter = "all" | "unread";

interface ShortAndDropdownDetails {
  shortMessage: string;
  items: string[];
  hasDropdown: boolean;
}

/**
 * Conserve une phrase courte en affichage direct et extrait la liste détaillée
 * pour l'afficher dans une liste déroulante si le message contient des détails.
 */
function parseShortMessageAndDropdown(
  rawMessage: string,
): ShortAndDropdownDetails {
  const cleanMsg = String(rawMessage || "").trim();
  const match = cleanMsg.match(/^(.*?)\((.+)\)\.?$/);

  if (match) {
    const shortSentence = `${match[1].trim()}.`;
    const items = match[2]
      .split(/\s*(?:•|,)\s*/)
      .map((part) => part.trim())
      .filter(Boolean);

    if (items.length > 0) {
      return {
        shortMessage: shortSentence,
        items,
        hasDropdown: true,
      };
    }
  }

  return {
    shortMessage: cleanMsg,
    items: [],
    hasDropdown: false,
  };
}

function formatRelativeTime(timestampValue: any): string {
  if (!timestampValue) return "À l'instant";

  let ms = 0;
  if (typeof timestampValue.toMillis === "function") {
    ms = timestampValue.toMillis();
  } else if (typeof timestampValue.seconds === "number") {
    ms = timestampValue.seconds * 1000;
  } else if (timestampValue instanceof Date) {
    ms = timestampValue.getTime();
  } else if (typeof timestampValue === "number") {
    ms = timestampValue;
  } else if (typeof timestampValue === "string") {
    const parsed = Date.parse(timestampValue);
    ms = Number.isNaN(parsed) ? 0 : parsed;
  }

  if (!ms) return "À l'instant";

  const diffSeconds = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSeconds < 60) return "À l'instant";

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `Il y a ${diffMinutes} min`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  return `Il y a ${diffDays} j`;
}

function getTypeBadgeStyle(type: NotificationType | string) {
  switch (type) {
    case "TRANSFER":
      return {
        label: "Transfert",
        bg: "#dcfce7",
        text: "#15803d",
      };
    case "TRANSFER_COMPLETE":
      return {
        label: "Transfert complet",
        bg: "#dcfce7",
        text: "#15803d",
      };
    case "TRANSFER_INCOMPLETE":
      return {
        label: "Transfert incomplet",
        bg: "#fef3c7",
        text: "#b45309",
      };
    case "RESTOCK":
      return {
        label: "Réapprovisionnement",
        bg: "#fef3c7",
        text: "#b45309",
      };
    case "LOW_STOCK":
      return {
        label: "Stock faible",
        bg: "#fee2e2",
        text: "#b91c1c",
      };
    case "INFO":
      return {
        label: "Info",
        bg: "#e0f2fe",
        text: "#0369a1",
      };
    default:
      return {
        label: String(type || "Info"),
        bg: "#e2e8f0",
        text: "#334155",
      };
  }
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { selectedPOS } = usePOS();

  const [notifications, setNotifications] = useState<NotificationData[]>([]);
  const [activeTab, setActiveTab] = useState<TabFilter>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [requestingId, setRequestingId] = useState<string | null>(null);
  const [requestedIds, setRequestedIds] = useState<string[]>([]);
  // IDs des notifications dont la liste déroulante des détails est ouverte
  const [openDropdownIds, setOpenDropdownIds] = useState<string[]>([]);

  const { targetUserId, targetPosId } = useMemo(() => {
    const posAny = selectedPOS as any;
    return {
      targetUserId: String(
        posAny?.user || posAny?.idUser || posAny?.userId || "",
      ).trim(),
      targetPosId: String(
        posAny?.idPOS ||
          posAny?.id ||
          posAny?.posId ||
          posAny?.idPointOfSale ||
          "",
      ).trim(),
    };
  }, [selectedPOS]);

  useEffect(() => {
    setIsLoading(true);
    const unsubscribe = subscribeUserAndPOSNotificationsService(
      targetUserId,
      targetPosId,
      (items) => {
        setNotifications(items);
        setIsLoading(false);
      },
      () => {
        setIsLoading(false);
      },
    );

    return () => unsubscribe();
  }, [targetUserId, targetPosId]);

  const toggleDropdown = (idNotification: string) => {
    setOpenDropdownIds((prev) =>
      prev.includes(idNotification)
        ? prev.filter((id) => id !== idNotification)
        : [...prev, idNotification],
    );
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const filteredNotifications = useMemo(() => {
    if (activeTab === "unread") {
      return notifications.filter((n) => !n.isRead);
    }
    return notifications;
  }, [notifications, activeTab]);

  const handleMarkAsRead = async (idNotification: string) => {
    if (!idNotification || markingId) return;
    try {
      setMarkingId(idNotification);
      await markNotificationAsReadService(idNotification);
      setNotifications((prev) =>
        prev.map((n) =>
          n.idNotification === idNotification ? { ...n, isRead: true } : n,
        ),
      );
    } catch (error) {
      console.error("Erreur marquage comme lu :", error);
    } finally {
      setMarkingId(null);
    }
  };

  const handleRequestRestock = async (item: NotificationData) => {
    if (!item?.idNotification || requestingId) return;

    try {
      setRequestingId(item.idNotification);

      setRequestedIds((prev) =>
        prev.includes(item.idNotification)
          ? prev
          : [...prev, item.idNotification],
      );

      await markNotificationAsRestockService(item.idNotification);
      const now = new Date();
      setNotifications((prev) =>
        prev.map((n) =>
          n.idNotification === item.idNotification
            ? ({
                ...n,
                type: "RESTOCK" as NotificationType,
                restockRequested: true,
                updatedAt: now,
              } as NotificationData)
            : n,
        ),
      );

      if (!item.isRead) {
        try {
          await markNotificationAsReadService(item.idNotification);
          setNotifications((prev) =>
            prev.map((n) =>
              n.idNotification === item.idNotification
                ? { ...n, isRead: true }
                : n,
            ),
          );
        } catch (readError) {
          console.warn(
            "Statut RESTOCK enregistré, mais échec du marquage comme lu :",
            readError,
          );
        }
      }

      Alert.alert(
        "Demande envoyée",
        "La demande de réapprovisionnement a bien été enregistrée.",
      );
    } catch (error) {
      console.error(
        "Erreur mise à jour demande de réapprovisionnement :",
        error,
      );
      setRequestedIds((prev) =>
        prev.filter((id) => id !== item.idNotification),
      );
      Alert.alert(
        "Erreur",
        "Impossible d'enregistrer la demande de réapprovisionnement.",
      );
    } finally {
      setRequestingId(null);
    }
  };

  const renderItem = ({ item }: { item: NotificationData }) => {
    const itemAny = item as any;
    const isUnread = !item.isRead;
    const isMarking = markingId === item.idNotification;
    const isRequesting = requestingId === item.idNotification;
    const isDropdownOpen = openDropdownIds.includes(item.idNotification);

    const isAlreadyRequested =
      item.type === "RESTOCK" ||
      Boolean(itemAny?.restockRequested) ||
      requestedIds.includes(item.idNotification);
    const showRestockButton = item.type === "LOW_STOCK" && !isAlreadyRequested;

    const displayDate = getNotificationEffectiveDate(itemAny);
    const badge = getTypeBadgeStyle(item.type);
    const parsed = parseShortMessageAndDropdown(item.message);

    return (
      <View style={[styles.card, isUnread && styles.unreadCard]}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleGroup}>
            <Bell
              size={18}
              color={isUnread ? "#1d4ed8" : "#64748b"}
              fill={isUnread ? "#1d4ed8" : "none"}
              style={styles.cardBellIcon}
            />
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.title}
            </Text>
          </View>
          <Text style={styles.timeText}>{formatRelativeTime(displayDate)}</Text>
        </View>

        <View style={styles.metaRow}>
          <View style={[styles.typeBadge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.typeBadgeText, { color: badge.text }]}>
              {badge.label}
            </Text>
          </View>
        </View>

        {/* Phrase courte affichée directement */}
        <Text style={styles.cardMessage}>{parsed.shortMessage}</Text>

        {/* Liste déroulante détaillée pour les transferts incomplets / anomalies */}
        {parsed.hasDropdown && (
          <View style={styles.dropdownContainer}>
            <TouchableOpacity
              onPress={() => toggleDropdown(item.idNotification)}
              style={styles.dropdownTrigger}
              activeOpacity={0.75}
            >
              <Text style={styles.dropdownTriggerText}>
                {isDropdownOpen
                  ? "Masquer la liste des détails"
                  : `Liste des détails (${parsed.items.length})`}
              </Text>
              {isDropdownOpen ? (
                <ChevronUp size={16} color="#92400e" />
              ) : (
                <ChevronDown size={16} color="#92400e" />
              )}
            </TouchableOpacity>

            {isDropdownOpen && (
              <View style={styles.dropdownMenu}>
                {parsed.items.map((detailLine, idx) => (
                  <View
                    key={`${item.idNotification}-line-${idx}`}
                    style={[
                      styles.dropdownRow,
                      idx < parsed.items.length - 1 && styles.dropdownRowBorder,
                    ]}
                  >
                    <Text style={styles.dropdownRowText}>• {detailLine}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {(showRestockButton || isUnread) && (
          <View style={styles.cardActionsRow}>
            {showRestockButton && (
              <TouchableOpacity
                onPress={() => handleRequestRestock(item)}
                disabled={isRequesting}
                style={[styles.restockButton, isRequesting && { opacity: 0.7 }]}
                activeOpacity={0.8}
              >
                {isRequesting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <PackagePlus size={15} color="#ffffff" />
                )}
                <Text style={styles.restockButtonText}>
                  {isRequesting ? "Envoi..." : "Demander réapprovisionnement"}
                </Text>
              </TouchableOpacity>
            )}

            {isUnread && (
              <TouchableOpacity
                onPress={() => handleMarkAsRead(item.idNotification)}
                disabled={isMarking || isRequesting}
                style={styles.markAsReadButton}
                activeOpacity={0.75}
              >
                <Text style={styles.markAsReadText}>
                  {isMarking ? "Mise à jour..." : "Marquer comme lu"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          activeOpacity={0.75}
        >
          <ArrowLeft size={20} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
      </View>

      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={styles.tabButton}
          onPress={() => setActiveTab("all")}
          activeOpacity={0.75}
        >
          <Text
            style={[
              styles.tabLabel,
              activeTab === "all" && styles.activeTabLabel,
            ]}
          >
            Tout
          </Text>
          {activeTab === "all" && <View style={styles.activeTabIndicator} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabButton}
          onPress={() => setActiveTab("unread")}
          activeOpacity={0.75}
        >
          <Text
            style={[
              styles.tabLabel,
              activeTab === "unread" && styles.activeTabLabel,
            ]}
          >
            Non lues{unreadCount > 0 ? ` (${unreadCount})` : ""}
          </Text>
          {activeTab === "unread" && <View style={styles.activeTabIndicator} />}
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color="#1d4ed8" />
        </View>
      ) : filteredNotifications.length === 0 ? (
        <View style={styles.centeredState}>
          <Bell size={36} color="#94a3b8" />
          <Text style={styles.emptyTitle}>
            {activeTab === "unread"
              ? "Aucune notification non lue"
              : "Aucune notification"}
          </Text>
          <Text style={styles.emptySubtitle}>
            Les alertes de stock et les transferts apparaîtront ici
            automatiquement.
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredNotifications}
          keyExtractor={(item) => item.idNotification}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 14,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0f172a",
  },
  tabsRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    paddingHorizontal: 16,
    gap: 24,
  },
  tabButton: {
    paddingVertical: 10,
    position: "relative",
  },
  tabLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: "#64748b",
  },
  activeTabLabel: {
    color: "#1d4ed8",
  },
  activeTabIndicator: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 2.5,
    backgroundColor: "#1d4ed8",
    borderRadius: 2,
  },
  listContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  unreadCard: {
    backgroundColor: "#f8faff",
    borderColor: "#dbeafe",
    shadowColor: "#1e3a8a",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
    gap: 8,
  },
  cardTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  cardBellIcon: {
    marginRight: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
    flexShrink: 1,
  },
  timeText: {
    fontSize: 12,
    color: "#64748b",
    fontWeight: "500",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginLeft: 26,
    marginBottom: 6,
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  cardMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: "#475569",
    marginLeft: 26,
  },
  dropdownContainer: {
    marginTop: 10,
    marginLeft: 26,
  },
  dropdownTrigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#fef3c7",
    borderWidth: 1,
    borderColor: "#fde68a",
  },
  dropdownTriggerText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#92400e",
  },
  dropdownMenu: {
    marginTop: 6,
    borderRadius: 10,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    overflow: "hidden",
  },
  dropdownRow: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dropdownRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  dropdownRowText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: "#334155",
  },
  cardActionsRow: {
    marginTop: 12,
    marginLeft: 26,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },
  restockButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1d4ed8",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 6,
  },
  restockButtonText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#ffffff",
  },
  markAsReadButton: {
    paddingVertical: 6,
    marginLeft: "auto",
  },
  markAsReadText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1d4ed8",
  },
  centeredState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
    marginTop: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#64748b",
    textAlign: "center",
    lineHeight: 19,
  },
});
