import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ArrowLeft,
  Search,
  Store,
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Wallet,
  ShoppingBag,
  Pencil,
} from "lucide-react-native";
import { SaleData } from "../src/types/sales";
import { ClientData } from "../src/types/client";
import { getDebtSalesByPOSService } from "../src/service/sale/getDebtSalesByPOSService";
import { getClientByIdService } from "../src/service/client/getClientsByIdService";
import {
  formatSaleDateDDMMYYYY,
  parseSaleDate,
} from "../src/service/sale/filterSalesByDateService";
import EditDebtSaleModal from "../src/components/vente/EditDebtSaleModal";

function formatAr(amount: unknown): string {
  return `Ar ${Number(amount || 0).toLocaleString("fr-FR")}`;
}

function formatSaleDateTime(createdAt: any): string {
  const dateLabel = formatSaleDateDDMMYYYY(createdAt);
  const parsed = parseSaleDate(createdAt);
  if (!parsed) return dateLabel;
  const timeLabel = parsed.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${dateLabel} · ${timeLabel}`;
}

function getStatusBadge(sale: SaleData): {
  label: string;
  bg: string;
  color: string;
} {
  const total = Number(sale.totalAmount || 0);
  const remaining = Number(sale.remainingAmount || 0);
  const paid =
    sale.paidAmount != null
      ? Number(sale.paidAmount)
      : Math.max(0, total - remaining);

  if (paid > 0 && remaining > 0) {
    return { label: "Partiel", bg: "#fef3c7", color: "#b45309" };
  }
  return { label: "Impayé", bg: "#fee2e2", color: "#b91c1c" };
}

export default function DebtSalesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ idPOS?: string; posName?: string }>();
  const idPOS = String(params.idPOS ?? "").trim();
  const posName = String(params.posName ?? "").trim();

  const [editingSale, setEditingSale] = useState<SaleData | null>(null);

  const [sales, setSales] = useState<SaleData[]>([]);
  const [clientsMap, setClientsMap] = useState<
    Record<string, ClientData | null>
  >({});
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDebts = useCallback(
    async (isRefresh = false) => {
      if (!idPOS) {
        setSales([]);
        setClientsMap({});
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const list = await getDebtSalesByPOSService(idPOS);
        setSales(list);

        const uniqueClientIds = Array.from(
          new Set(
            list
              .map((s) => String((s as any).idClient ?? "").trim())
              .filter(Boolean),
          ),
        );

        if (uniqueClientIds.length > 0) {
          const entries = await Promise.all(
            uniqueClientIds.map(async (idClient) => {
              try {
                const client = await getClientByIdService(idClient);
                return [idClient, client] as const;
              } catch {
                return [idClient, null] as const;
              }
            }),
          );
          setClientsMap(Object.fromEntries(entries));
        } else {
          setClientsMap({});
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [idPOS],
  );

  useEffect(() => {
    loadDebts(false);
  }, [loadDebts]);

  const totalDebt = useMemo(
    () =>
      sales.reduce(
        (sum, s) => sum + Math.max(0, Number(s.remainingAmount || 0)),
        0,
      ),
    [sales],
  );

  const filteredSales = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return sales;

    return sales.filter((sale) => {
      const idClient = String((sale as any).idClient ?? "").trim();
      const client = idClient ? clientsMap[idClient] : null;
      const hay = [
        sale.idSale,
        client?.name,
        client?.phone,
        client?.email,
        client?.address,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [sales, clientsMap, searchTerm]);

  const renderSaleCard = ({ item }: { item: SaleData }) => {
    const idClient = String((item as any).idClient ?? "").trim();
    const client = idClient ? clientsMap[idClient] : null;
    const total = Number(item.totalAmount || 0);
    const remaining = Math.max(0, Number(item.remainingAmount || 0));
    const paid =
      item.paidAmount != null
        ? Number(item.paidAmount)
        : Math.max(0, total - remaining);
    const badge = getStatusBadge(item);

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.clientBlock}>
            <View style={styles.clientNameRow}>
              <User size={15} color="#1d4ed8" />
              <Text style={styles.clientName} numberOfLines={1}>
                {client?.name?.trim() || "Client non renseigné"}
              </Text>
            </View>

            <View style={styles.dateRow}>
              <Calendar size={12} color="#64748b" />
              <Text style={styles.dateText}>
                {formatSaleDateTime(item.createdAt)} · #
                {item.idSale.slice(0, 8)}
              </Text>
            </View>
          </View>

          <View style={styles.topRightGroup}>
            <TouchableOpacity
              style={styles.editBtn}
              onPress={() => setEditingSale(item)}
              activeOpacity={0.85}
            >
              <Pencil size={13} color="#1d4ed8" />
              <Text style={styles.editBtnText}>Modifier</Text>
            </TouchableOpacity>
          </View>
        </View>

        {(client?.phone || client?.email || client?.address) && (
          <View style={styles.contactBox}>
            {client?.phone ? (
              <View style={styles.contactRow}>
                <Phone size={12} color="#475569" />
                <Text style={styles.contactText}>{client.phone}</Text>
              </View>
            ) : null}
            {client?.email ? (
              <View style={styles.contactRow}>
                <Mail size={12} color="#475569" />
                <Text style={styles.contactText} numberOfLines={1}>
                  {client.email}
                </Text>
              </View>
            ) : null}
            {client?.address ? (
              <View style={styles.contactRow}>
                <MapPin size={12} color="#475569" />
                <Text style={styles.contactText} numberOfLines={1}>
                  {client.address}
                </Text>
              </View>
            ) : null}
          </View>
        )}

        <View style={styles.amountsRow}>
          <View style={styles.amountCol}>
            <Text style={styles.amountLabel}>Total</Text>
            <Text style={styles.amountValue}>{formatAr(total)}</Text>
          </View>
          <View style={styles.amountCol}>
            <Text style={styles.amountLabel}>Payé</Text>
            <Text style={styles.paidValue}>{formatAr(paid)}</Text>
          </View>
          <View style={[styles.amountCol, styles.amountColRight]}>
            <Text style={styles.amountLabel}>Reste</Text>
            <Text style={styles.debtValue}>{formatAr(remaining)}</Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <View style={styles.container}>
        <View style={styles.heroCard}>
          <View style={styles.headerRow}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => router.back()}
              activeOpacity={0.85}
            >
              <ArrowLeft size={19} color="#ffffff" />
            </TouchableOpacity>

            <View style={styles.headerTitles}>
              <Text style={styles.title}>Ventes à crédit</Text>
              {posName ? (
                <View style={styles.posBadge}>
                  <Store size={12} color="#dbeafe" />
                  <Text style={styles.posText} numberOfLines={1}>
                    {posName}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.countPill}>
              <Wallet size={14} color="#fef08a" />
              <Text style={styles.countText}>{sales.length}</Text>
            </View>
          </View>

          <View style={styles.summaryStrip}>
            <Text style={styles.summaryLabel}>Dette totale du POS</Text>
            <Text style={styles.summaryAmount}>{formatAr(totalDebt)}</Text>
          </View>

          <View style={styles.searchBox}>
            <Search size={16} color="#1d4ed8" />
            <TextInput
              style={styles.searchInput}
              value={searchTerm}
              onChangeText={setSearchTerm}
              placeholder="Rechercher client, téléphone, vente..."
              placeholderTextColor="#64748b"
            />
          </View>
        </View>

        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color="#1d4ed8" />
          </View>
        ) : (
          <FlatList
            data={filteredSales}
            keyExtractor={(item) => item.idSale}
            renderItem={renderSaleCard}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadDebts(true)}
                colors={["#1d4ed8"]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>Aucune vente avec dette</Text>
                <Text style={styles.emptySub}>
                  Toutes les ventes de ce point de vente sont soldées.
                </Text>
              </View>
            }
          />
        )}

        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.bottomBtnPrimary}
            onPress={() => router.back()}
            activeOpacity={0.88}
          >
            <ShoppingBag size={16} color="#ffffff" />
            <Text style={styles.bottomBtnText}>Retour à la vente</Text>
          </TouchableOpacity>
        </View>
      </View>

      <EditDebtSaleModal
        visible={Boolean(editingSale)}
        sale={editingSale}
        clientName={
          editingSale
            ? clientsMap[String((editingSale as any).idClient ?? "").trim()]
                ?.name
            : undefined
        }
        onClose={() => setEditingSale(null)}
        onSuccess={() => loadDebts(true)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#1d4ed8",
  },
  container: {
    flex: 1,
    backgroundColor: "#f1f5f9",
  },
  heroCard: {
    backgroundColor: "#1d4ed8",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#1e40af",
    borderWidth: 1,
    borderColor: "#93c5fd",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitles: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: "#ffffff",
  },
  posBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    backgroundColor: "#1e40af",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  posText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#eff6ff",
  },
  countPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#0f172a",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  countText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#ffffff",
  },
  summaryStrip: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "rgba(15, 23, 42, 0.25)",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#dbeafe",
  },
  summaryAmount: {
    fontSize: 15,
    fontWeight: "900",
    color: "#fecaca",
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 14,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 9,
    fontSize: 13,
    color: "#0f172a",
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    padding: 16,
    paddingBottom: 24,
    gap: 12,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    gap: 10,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  clientBlock: {
    flex: 1,
    gap: 3,
  },
  clientNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  clientName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0f172a",
    flex: 1,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  dateText: {
    fontSize: 11,
    color: "#64748b",
    fontWeight: "600",
  },
  topRightGroup: {
    alignItems: "flex-end",
    gap: 6,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "800",
  },
  editBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },
  editBtnText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1d4ed8",
  },
  contactBox: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  contactText: {
    fontSize: 12,
    color: "#334155",
    flex: 1,
  },
  amountsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    paddingTop: 10,
  },
  amountCol: {
    gap: 2,
  },
  amountColRight: {
    alignItems: "flex-end",
  },
  amountLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748b",
    textTransform: "uppercase",
  },
  amountValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0f172a",
  },
  paidValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#15803d",
  },
  debtValue: {
    fontSize: 14,
    fontWeight: "900",
    color: "#dc2626",
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 48,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0f172a",
  },
  emptySub: {
    fontSize: 12,
    color: "#64748b",
  },
  bottomBar: {
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  bottomBtnPrimary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#1d4ed8",
    borderRadius: 14,
    paddingVertical: 12,
  },
  bottomBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#ffffff",
  },
});
