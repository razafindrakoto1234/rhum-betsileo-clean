import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { CheckCircle2 } from "lucide-react-native";
import { usePOS } from "../../src/context/POSContext";
import {
  getTransfersServiceOverview,
  StockTransferItem,
} from "../../src/service/transfers/getTransfers";
import { markTransferDeliveredService } from "../../src/service/transfers/markTransferDelivered";
import {
  getTransferItemsByTransferId,
  TransferItemForReception,
} from "../../src/service/transfers/getTransferItemsByTransferId";
import { TransferReceptionModal } from "../../src/components/TransferReceptionModal";

interface TransfersScreenProps {
  /** Identifiant optionnel du point de vente (priorité à `selectedPOS.idPOS` du contexte) */
  idPOS?: string;
  /** Callback optionnel si l'utilisateur appuie sur un transfert (ex: ouvrir ses lignes) */
  onSelectTransfer?: (transfer: StockTransferItem) => void;
}

type StatusFilter =
  | "ALL"
  | "PENDING"
  | "DELIVERED"
  | "COMPLETED"
  | "INCOMPLETED";

/**
 * Formate une date ISO / Timestamp en date et heure lisibles.
 */
function formatDate(value: any): string {
  if (!value) return "—";

  let ms = 0;
  if (typeof value?.toMillis === "function") {
    ms = value.toMillis();
  } else if (typeof value?.seconds === "number") {
    ms = value.seconds * 1000;
  } else if (value instanceof Date) {
    ms = value.getTime();
  } else if (typeof value === "number") {
    ms = value;
  } else if (typeof value === "string") {
    const parsed = Date.parse(value);
    ms = Number.isNaN(parsed) ? 0 : parsed;
  }

  if (!ms) return "—";

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}

/**
 * Retourne le libellé, les couleurs et la phrase descriptive associés à un statut.
 */
function getStatusMeta(status: string): {
  label: string;
  description: string;
  bgColor: string;
  textColor: string;
  borderColor: string;
} {
  switch (String(status || "").toUpperCase()) {
    case "PENDING":
      return {
        label: "En attente",
        description:
          "Transfert programmé en attente d'arrivée sur votre point de vente.",
        bgColor: "#FFFBEB",
        textColor: "#B45309",
        borderColor: "#FDE68A",
      };
    case "DELIVERED":
      return {
        label: "Livré",
        description:
          "Colis acheminé vers le point de vente, prêt pour vérification des articles.",
        bgColor: "#F0F9FF",
        textColor: "#0369A1",
        borderColor: "#BAE6FD",
      };
    case "COMPLETED":
      return {
        label: "Complété",
        description:
          "Réception validée et intégrée au stock du point de vente.",
        bgColor: "#ECFDF5",
        textColor: "#047857",
        borderColor: "#A7F3D0",
      };
    case "INCOMPLETED":
      return {
        label: "Incomplet",
        description:
          "Transfert réceptionné avec un écart de quantités à vérifier.",
        bgColor: "#FFF1F2",
        textColor: "#BE123C",
        borderColor: "#FECDD3",
      };
    default:
      return {
        label: status || "Inconnu",
        description: "Suivi de l'acheminement vers votre point de vente.",
        bgColor: "#F1F5F9",
        textColor: "#334155",
        borderColor: "#E2E8F0",
      };
  }
}

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "ALL", label: "Tous" },
  { key: "PENDING", label: "En attente" },
  { key: "DELIVERED", label: "Livré" },
  { key: "COMPLETED", label: "Complété" },
  { key: "INCOMPLETED", label: "Incomplet" },
];

export default function TransfersScreen({
  idPOS,
  onSelectTransfer,
}: TransfersScreenProps) {
  // Source du point de vente sélectionnée après la connexion via `select-pos`
  const { selectedPOS } = usePOS();
  const activePOSId = selectedPOS?.idPOS || idPOS || "";

  // Liste complète des transferts (`stockTransfers`) du point de vente
  const [transfers, setTransfers] = useState<StockTransferItem[]>([]);
  // Filtre actif par statut
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  // États de chargement, rafraîchissement et erreur
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  // États pour le passage en DELIVERED + modale d'affichage des `transfersItem`
  const [processingTransferId, setProcessingTransferId] = useState<
    string | null
  >(null);
  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [activeTransferId, setActiveTransferId] = useState<string>("");
  const [modalItems, setModalItems] = useState<TransferItemForReception[]>([]);
  const [loadingModalItems, setLoadingModalItems] = useState<boolean>(false);

  // Charge les transferts depuis le service Firestore
  const fetchTransfers = useCallback(
    async (isRefresh = false) => {
      if (!activePOSId) {
        setTransfers([]);
        setError("Aucun point de vente sélectionné.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");

      try {
        const result = await getTransfersServiceOverview(activePOSId);
        setTransfers(result.transfers || []);
      } catch (err: any) {
        setError(err?.message || "Impossible de charger les transferts.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activePOSId],
  );

  useEffect(() => {
    fetchTransfers(false);
  }, [fetchTransfers]);

  // Au clic sur "Arrivé au point de vente" : met à jour le statut en DELIVERED puis ouvre la modale
  const handleArrivalPress = async (transfer: StockTransferItem) => {
    if (!transfer.idTransfers || processingTransferId) return;

    const currentStatus = String(transfer.status || "").toUpperCase();

    try {
      setProcessingTransferId(transfer.idTransfers);
      setError("");

      if (currentStatus === "PENDING") {
        const delivered = await markTransferDeliveredService(
          transfer.idTransfers,
        );
        setTransfers((prev) =>
          prev.map((item) =>
            item.idTransfers === transfer.idTransfers
              ? { ...item, status: delivered.status }
              : item,
          ),
        );
      }

      setActiveTransferId(transfer.idTransfers);
      setModalItems([]);
      setModalVisible(true);
      setLoadingModalItems(true);

      const items = await getTransferItemsByTransferId(
        transfer.idTransfers,
        activePOSId,
      );
      setModalItems(items);
    } catch (err: any) {
      setModalVisible(false);
      setError(
        err?.message ||
          "Impossible de mettre à jour le transfert ou de charger ses articles.",
      );
    } finally {
      setProcessingTransferId(null);
      setLoadingModalItems(false);
    }
  };

  // Liste filtrée selon l'onglet de statut sélectionné
  const filteredTransfers =
    statusFilter === "ALL"
      ? transfers
      : transfers.filter(
          (t) => String(t.status || "").toUpperCase() === statusFilter,
        );

  // Rendu d'une carte de transfert (`stockTransfers`)
  const renderTransferItem = ({ item }: { item: StockTransferItem }) => {
    const statusMeta = getStatusMeta(item.status);
    const normalizedStatus = String(item.status || "").toUpperCase();
    const canShowArrivalButton =
      normalizedStatus === "PENDING" || normalizedStatus === "DELIVERED";
    const isBusy = processingTransferId === item.idTransfers;

    return (
      <TouchableOpacity
        activeOpacity={onSelectTransfer ? 0.75 : 1}
        onPress={() => onSelectTransfer?.(item)}
        style={styles.card}
      >
        <View style={styles.cardTopRow}>
          <Text style={styles.transferCode}>
            #{item.idTransfers.slice(0, 8)}
          </Text>

          <View
            style={[
              styles.badge,
              {
                backgroundColor: statusMeta.bgColor,
                borderColor: statusMeta.borderColor,
              },
            ]}
          >
            <Text style={[styles.badgeText, { color: statusMeta.textColor }]}>
              {statusMeta.label}
            </Text>
          </View>
        </View>

        {/* Phrase explicative sur l'état du transfert */}
        <Text style={styles.statusPhrase}>{statusMeta.description}</Text>

        <View style={styles.cardBottomRow}>
          <Text style={styles.dateText}>
            Créé le : {formatDate(item.createdAt)}
          </Text>
          {onSelectTransfer ? (
            <Text style={styles.actionText}>Voir →</Text>
          ) : null}
        </View>

        {/* Bouton d'arrivée au point de vente */}
        {canShowArrivalButton ? (
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={isBusy}
            onPress={() => handleArrivalPress(item)}
            style={styles.arrivalButton}
          >
            {isBusy ? (
              <ActivityIndicator size="small" color="#2563EB" />
            ) : (
              <CheckCircle2 size={15} color="#2563EB" />
            )}
            <Text style={styles.arrivalButtonText}>
              {isBusy ? "Chargement..." : "Arrivé au point de vente"}
            </Text>
          </TouchableOpacity>
        ) : null}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* En-tête de l'écran */}
      <View style={styles.header}>
        <Text style={styles.title}>Transferts de stock</Text>
        <Text style={styles.subtitle}>
          {selectedPOS?.name
            ? `Point de vente : ${selectedPOS.name}`
            : "Suivi des transferts destinés à votre point de vente"}
        </Text>
      </View>

      {/* Barre de filtres par statut */}
      <View style={styles.filtersRow}>
        {FILTERS.map((f) => {
          const active = statusFilter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              onPress={() => setStatusFilter(f.key)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  active && styles.filterChipTextActive,
                ]}
              >
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Message d'erreur */}
      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {/* Contenu principal : chargement ou liste */}
      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color="#2563EB" />
          <Text style={styles.loadingText}>Chargement des transferts...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredTransfers}
          keyExtractor={(item) => item.idTransfers}
          renderItem={renderTransferItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchTransfers(true)}
              tintColor="#2563EB"
            />
          }
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Text style={styles.emptyText}>
                Aucun transfert trouvé pour ce filtre.
              </Text>
            </View>
          }
        />
      )}

      {/* Modale d'affichage des `transfersItem` et champs `receiveCarton` / `receiveBottle` */}
      <TransferReceptionModal
        visible={modalVisible}
        transferId={activeTransferId}
        items={modalItems}
        loadingItems={loadingModalItems}
        onClose={() => setModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 10,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  subtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  filtersRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  filterChipActive: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  filterChipTextActive: {
    color: "#FFFFFF",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 10,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 10,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  transferCode: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  statusPhrase: {
    fontSize: 12,
    lineHeight: 17,
    color: "#475569",
  },
  cardBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dateText: {
    fontSize: 12,
    color: "#64748B",
  },
  actionText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2563EB",
  },
  arrivalButton: {
    marginTop: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  arrivalButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2563EB",
  },
  centerBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: "#64748B",
  },
  emptyText: {
    fontSize: 13,
    color: "#64748B",
  },
  errorBox: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECDD3",
  },
  errorText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#BE123C",
  },
});
