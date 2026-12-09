import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Modal,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import {
  X,
  ReceiptText,
  FileText,
  Calendar,
  Clock,
  Package,
  ChevronDown,
  ChevronUp,
  Search,
} from "lucide-react-native";
import { getSalesByPOSService } from "../../service/sale/getSalesByPOSService";
import { getSaleItemsBySaleService } from "../../service/saleItem/saleItemService";
import { getPOSStockServiceOverview } from "../../service/stock/getPOSStockService";
import {
  filterSalesByDateService,
  formatSaleDateDDMMYYYY,
  getLocalDateKey,
  parseSaleDate,
} from "../../service/sale/filterSalesByDateService";
import { SaleData } from "../../types/sales";
import { SaleItemData } from "../../types/saleItems";
import { ProductCapacityData } from "../../types/productCapacity";
import SaleInvoiceModal from "./SaleInvoiceModal";

// Importation statique du logo Rhum du Betsileo depuis /assets/images/images.jpg
const BETSILEO_LOGO = require("../../../assets/images/images.jpg");

interface SalesHistoryModalProps {
  visible: boolean;
  idPOS: string;
  posName?: string;
  onClose: () => void;
}

interface StockLookupInfo {
  productName: string;
  capacityLabel: string;
  capacities: ProductCapacityData[];
}

interface SaleDayGroup {
  dateKey: string;
  dateLabel: string;
  dayTotal: number;
  sales: SaleData[];
}

/**
 * Formate uniquement l'heure d'une vente (ex: "14:30").
 */
function formatTime(val: any): string {
  const d = parseSaleDate(val);
  return d
    ? d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : "--:--";
}

/**
 * Formate l'unité vendue ("crt" pour carton, "bout." pour bouteille).
 */
function formatUnit(unit: unknown): string {
  const normalized = String(unit ?? "")
    .trim()
    .toLowerCase();
  if (
    normalized === "carton" ||
    normalized === "crt" ||
    normalized === "box" ||
    normalized.startsWith("carton")
  ) {
    return "crt";
  }
  return "bout.";
}

/**
 * Formate un montant numérique en Ariary.
 */
function formatAmountAr(val: number): string {
  return `Ar ${Number(val || 0).toLocaleString("fr-FR")}`;
}

/**
 * Résout le libellé de capacité d'un produit à partir de `idCapacity` et, en repli, de `unitPrice`.
 */
function resolveCapacityFromProduct(
  capacities: ProductCapacityData[] | undefined,
  idCapacity: string,
  unitPrice?: number,
): string {
  if (!Array.isArray(capacities) || capacities.length === 0) return "";

  const cleanId = String(idCapacity || "")
    .trim()
    .toLowerCase();

  // 1. Correspondance sur idCapacity ou sur la valeur de capacity
  if (cleanId) {
    const exact = capacities.find((c) => {
      const cId = String(c?.idCapacity || "")
        .trim()
        .toLowerCase();
      const cVal = String(c?.capacity || "")
        .trim()
        .toLowerCase();
      return (cId && cId === cleanId) || (cVal && cVal === cleanId);
    });
    if (exact?.capacity) {
      return String(exact.capacity).trim();
    }
  }

  // 2. Repli sur le prix unitaire si idCapacity absent ou non trouvé
  if (typeof unitPrice === "number" && unitPrice > 0) {
    const byPrice = capacities.find((c) => Number(c?.price) === unitPrice);
    if (byPrice?.capacity) {
      return String(byPrice.capacity).trim();
    }
  }

  return "";
}

export default function SalesHistoryModal({
  visible,
  idPOS,
  posName,
  onClose,
}: SalesHistoryModalProps) {
  // Liste des ventes et caches des articles / correspondances stock
  const [sales, setSales] = useState<SaleData[]>([]);
  const [itemsBySale, setItemsBySale] = useState<
    Record<string, SaleItemData[]>
  >({});
  const [stockLookup, setStockLookup] = useState<
    Record<string, StockLookupInfo>
  >({});

  // États de chargement, filtre par date, accordéon produits et facture ouverte
  const [loading, setLoading] = useState(false);
  const [dateFilter, setDateFilter] = useState("");
  const [visibleProductsSaleId, setVisibleProductsSaleId] = useState<
    string | null
  >(null);
  const [loadingSaleId, setLoadingSaleId] = useState<string | null>(null);
  const [invoiceSale, setInvoiceSale] = useState<SaleData | null>(null);

  /**
   * Charge toutes les ventes du point de vente et résout produit + capacité via overview.
   */
  const loadData = useCallback(async () => {
    if (!idPOS) return;
    setLoading(true);
    setVisibleProductsSaleId(null);

    try {
      const [salesList, overview] = await Promise.all([
        getSalesByPOSService(idPOS),
        getPOSStockServiceOverview(idPOS).catch(() => null),
      ]);

      const lookup: Record<string, StockLookupInfo> = {};

      if (overview?.products && overview?.stockMap) {
        const productById = new Map(
          overview.products.map((prod) => [String(prod.idProduct), prod]),
        );

        for (const [key, entry] of Object.entries(overview.stockMap)) {
          const prod = productById.get(String(entry.idProduct));
          const capLabel = resolveCapacityFromProduct(
            prod?.capacities,
            entry.idCapacity,
          );

          const info: StockLookupInfo = {
            productName: prod?.name || "Produit",
            capacityLabel: capLabel,
            capacities: Array.isArray(prod?.capacities) ? prod.capacities : [],
          };

          if (entry.idPOSStock) {
            lookup[String(entry.idPOSStock)] = info;
          }
          lookup[String(key)] = info;
          if (entry.idProduct && entry.idCapacity) {
            lookup[`${entry.idProduct}_${entry.idCapacity}`] = info;
          }
        }
      }

      setStockLookup(lookup);
      setSales(salesList);
    } catch (err: any) {
      Alert.alert("Erreur", err?.message || "Chargement impossible.");
    } finally {
      setLoading(false);
    }
  }, [idPOS]);

  useEffect(() => {
    if (visible) loadData();
  }, [visible, loadData]);

  /**
   * Filtre les ventes par date puis les regroupe par jour
   * (date à l'extérieur du cadre, ventes de la journée réunies à l'intérieur).
   */
  const groupedByDate = useMemo<SaleDayGroup[]>(() => {
    const filtered = filterSalesByDateService(sales, dateFilter);
    const map = new Map<string, SaleDayGroup>();

    for (const sale of filtered) {
      const dateKey = getLocalDateKey(sale.createdAt) || "unknown";
      if (!map.has(dateKey)) {
        map.set(dateKey, {
          dateKey,
          dateLabel: formatSaleDateDDMMYYYY(sale.createdAt),
          dayTotal: 0,
          sales: [],
        });
      }
      const group = map.get(dateKey)!;
      group.sales.push(sale);
      group.dayTotal += Number(sale.totalAmount) || 0;
    }

    return Array.from(map.values());
  }, [sales, dateFilter]);

  /**
   * Extrait les dates uniques présentes dans l'historique pour le filtre rapide.
   */
  const availableDates = useMemo(() => {
    const unique = new Map<string, string>();
    for (const s of sales) {
      const key = getLocalDateKey(s.createdAt);
      if (key && !unique.has(key)) {
        unique.set(key, formatSaleDateDDMMYYYY(s.createdAt));
      }
    }
    return Array.from(unique.values());
  }, [sales]);

  /**
   * Ouvre un sélecteur rapide de date au clic sur l'icône calendrier.
   */
  const handleOpenDatePicker = () => {
    if (availableDates.length === 0) return;
    Alert.alert("Filtrer par date", "Sélectionnez une date :", [
      ...availableDates.slice(0, 5).map((d) => ({
        text: d,
        onPress: () => setDateFilter(d),
      })),
      { text: "Toutes les dates", onPress: () => setDateFilter("") },
      { text: "Annuler", style: "cancel" },
    ]);
  };

  /**
   * Récupère les lignes d'articles d'une vente (avec mise en cache).
   */
  const fetchItems = async (idSale: string): Promise<SaleItemData[]> => {
    if (itemsBySale[idSale]) return itemsBySale[idSale];
    setLoadingSaleId(idSale);
    try {
      const rows = await getSaleItemsBySaleService(idSale);
      setItemsBySale((prev) => ({ ...prev, [idSale]: rows }));
      return rows;
    } catch {
      return [];
    } finally {
      setLoadingSaleId(null);
    }
  };

  /**
   * Affiche ou masque le détail des produits vendus pour une vente.
   */
  const handleToggleProducts = async (idSale: string) => {
    if (visibleProductsSaleId === idSale) {
      setVisibleProductsSaleId(null);
      return;
    }
    setVisibleProductsSaleId(idSale);
    await fetchItems(idSale);
  };

  /**
   * Prépare les articles de la vente puis ouvre SaleInvoiceModal.
   */
  const handleOpenInvoice = async (sale: SaleData) => {
    await fetchItems(sale.idSale);
    setInvoiceSale(sale);
  };

  /**
   * Retourne le libellé lisible du produit et de sa capacité (ex: "Vodka · 25Cl").
   */
  const resolveItemLabel = useCallback(
    (line: SaleItemData): string => {
      const l = line as any;
      const stockEntry =
        stockLookup[String(line.posStock || "")] ||
        stockLookup[String(l.idPOSStock || "")] ||
        stockLookup[String(l.idStock || "")];

      const name =
        l.productName || l.name || stockEntry?.productName || "Produit";

      const capFromPrice = resolveCapacityFromProduct(
        stockEntry?.capacities,
        "",
        Number(line.unitPrice || 0),
      );

      const cap =
        l.capacityLabel ||
        l.capacity ||
        stockEntry?.capacityLabel ||
        capFromPrice ||
        "";

      return cap ? `${name} · ${cap}` : name;
    },
    [stockLookup],
  );

  /**
   * Rend une vente à l'intérieur du cadre de sa journée.
   */
  const renderSaleRow = (item: SaleData, isFirst: boolean) => {
    const open = visibleProductsSaleId === item.idSale;
    const details = itemsBySale[item.idSale] || [];
    const time = formatTime(item.createdAt);

    return (
      <View
        key={item.idSale}
        style={[styles.saleBlock, !isFirst && styles.divider]}
      >
        <View style={styles.saleTop}>
          <View style={styles.rowGap}>
            <Clock size={13} color="#1d4ed8" />
            <Text style={styles.timeText}>{time}</Text>
          </View>
          <Text style={styles.amountText}>
            {formatAmountAr(Number(item.totalAmount || 0))}
          </Text>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={styles.btnLight}
            onPress={() => handleToggleProducts(item.idSale)}
          >
            <Package size={14} color="#1d4ed8" />
            <Text style={styles.btnLightText}>
              {open ? "Masquer produit" : "Produit vendu"}
            </Text>
            {open ? (
              <ChevronUp size={15} color="#1d4ed8" />
            ) : (
              <ChevronDown size={15} color="#1d4ed8" />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnPrimary}
            onPress={() => handleOpenInvoice(item)}
          >
            <FileText size={14} color="#fff" />
            <Text style={styles.btnPrimaryText}>Générer facture</Text>
          </TouchableOpacity>
        </View>

        {open && (
          <View style={styles.productsBox}>
            {loadingSaleId === item.idSale ? (
              <ActivityIndicator size="small" color="#1d4ed8" />
            ) : details.length === 0 ? (
              <Text style={styles.mutedText}>Aucun produit trouvé.</Text>
            ) : (
              details.map((line) => (
                <View key={line.idSaleItem} style={styles.productRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.prodName} numberOfLines={1}>
                      {resolveItemLabel(line)}
                    </Text>
                    <Text style={styles.mutedText}>
                      {line.quantity} {formatUnit((line as any).unit)} · {time}
                    </Text>
                  </View>
                  <Text style={styles.prodSub}>
                    {formatAmountAr(Number(line.subTotal || 0))}
                  </Text>
                </View>
              ))
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <>
      <Modal
        visible={visible}
        animationType="slide"
        transparent
        onRequestClose={onClose}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.header}>
              <View style={styles.rowGap}>
                <ReceiptText size={18} color="#1d4ed8" />
                <View>
                  <Text style={styles.title}>Liste des ventes</Text>
                  {posName ? (
                    <Text style={styles.subtitle}>{posName}</Text>
                  ) : null}
                </View>
              </View>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <X size={20} color="#0f172a" />
              </TouchableOpacity>
            </View>

            {/* Barre de filtre par date avec icône calendrier */}
            <View style={styles.filterBox}>
              <Search size={16} color="#1d4ed8" />
              <TextInput
                style={styles.filterInput}
                value={dateFilter}
                onChangeText={setDateFilter}
                placeholder="Filtrer par date (ex: 22/11/2026)"
                placeholderTextColor="#64748b"
              />
              {dateFilter.length > 0 && (
                <TouchableOpacity onPress={() => setDateFilter("")}>
                  <Text style={styles.clearText}>Effacer</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={handleOpenDatePicker}
                style={styles.calBtn}
              >
                <Calendar size={17} color="#1d4ed8" />
              </TouchableOpacity>
            </View>

            {loading ? (
              <ActivityIndicator
                size="large"
                color="#1d4ed8"
                style={{ marginVertical: 32 }}
              />
            ) : groupedByDate.length === 0 ? (
              <Text style={styles.emptyText}>Aucune vente trouvée.</Text>
            ) : (
              <FlatList
                data={groupedByDate}
                keyExtractor={(g) => g.dateKey}
                contentContainerStyle={styles.list}
                renderItem={({ item: group }) => (
                  <View style={styles.dayGroup}>
                    {/* Date affichée en dehors du cadre */}
                    <View style={styles.outsideDate}>
                      <View style={styles.rowGap}>
                        <Calendar size={14} color="#1d4ed8" />
                        <Text style={styles.dateLabel}>{group.dateLabel}</Text>
                      </View>
                      <Text style={styles.dayTotal}>
                        {formatAmountAr(group.dayTotal)}
                      </Text>
                    </View>

                    {/* Toutes les ventes de cette date réunies à l'intérieur du cadre */}
                    <View style={styles.salesFrame}>
                      {group.sales.map((s, i) => renderSaleRow(s, i === 0))}
                    </View>
                  </View>
                )}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Appel du composant dédié d'affichage et de partage de la facture */}
      <SaleInvoiceModal
        visible={Boolean(invoiceSale)}
        sale={invoiceSale}
        items={invoiceSale ? itemsBySale[invoiceSale.idSale] || [] : []}
        posName={posName}
        logoSource={BETSILEO_LOGO}
        resolveItemLabel={resolveItemLabel}
        onClose={() => setInvoiceSale(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.55)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#f8fafc",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "86%",
    minHeight: "55%",
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { fontSize: 17, fontWeight: "800", color: "#0f172a" },
  subtitle: { fontSize: 12, fontWeight: "600", color: "#1d4ed8" },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#e2e8f0",
    justifyContent: "center",
    alignItems: "center",
  },
  filterBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 14,
    paddingLeft: 12,
    paddingRight: 6,
    gap: 8,
  },
  filterInput: {
    flex: 1,
    paddingVertical: 9,
    fontSize: 13,
    color: "#0f172a",
  },
  clearText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1d4ed8",
    paddingHorizontal: 4,
  },
  calBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#eff6ff",
    justifyContent: "center",
    alignItems: "center",
  },
  emptyText: {
    textAlign: "center",
    color: "#64748b",
    paddingVertical: 32,
    fontSize: 13,
  },
  list: { paddingBottom: 24, gap: 14 },
  dayGroup: { gap: 6 },
  outsideDate: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  dateLabel: { fontSize: 13, fontWeight: "800", color: "#1e3a8a" },
  dayTotal: { fontSize: 12, fontWeight: "800", color: "#1d4ed8" },
  salesFrame: {
    backgroundColor: "#fff",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 12,
  },
  saleBlock: { paddingVertical: 10, gap: 10 },
  divider: { borderTopWidth: 1, borderTopColor: "#e2e8f0" },
  saleTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  timeText: { fontSize: 13, fontWeight: "800", color: "#0f172a" },
  amountText: { fontSize: 14, fontWeight: "800", color: "#1d4ed8" },
  actionsRow: { flexDirection: "row", gap: 8 },
  btnLight: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    borderRadius: 11,
    paddingVertical: 8,
  },
  btnLightText: { fontSize: 12, fontWeight: "700", color: "#1d4ed8" },
  btnPrimary: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#1d4ed8",
    borderRadius: 11,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  btnPrimaryText: { fontSize: 12, fontWeight: "700", color: "#fff" },
  productsBox: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 10,
    gap: 8,
  },
  productRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  prodName: { fontSize: 12, fontWeight: "700", color: "#0f172a" },
  prodSub: { fontSize: 12, fontWeight: "800", color: "#0f172a" },
  mutedText: { fontSize: 11, color: "#64748b" },
});
