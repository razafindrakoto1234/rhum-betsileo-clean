import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  Image,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Animated,
} from "react-native";
import { useRouter } from "expo-router";
import {
  Search,
  Store,
  ShoppingCart,
  Image as ImageIcon,
  Plus,
  ReceiptText,
  Wallet,
} from "lucide-react-native";
import { usePOS } from "../../src/context/POSContext";
import { ProductData } from "../../src/types/product";
import { ClientData } from "../../src/types/client";
import { getClientsService } from "../../src/service/client/getClientsService";
import {
  getPOSStockServiceOverview,
  POSStockItemMap,
} from "../../src/service/stock/getPOSStockService";
import {
  calculateItemSubTotal,
  getBottlesPerCarton,
  SalePricingMode,
  SaleUnitType,
} from "../../src/service/saleItem/saleItemService";
import {
  calculateSaleTotal,
  createSaleService,
} from "../../src/service/sale/saleService";
import QuantitySaleModal, {
  QuantitySaleConfirmPayload,
  SaleTargetItem,
} from "../../src/components/vente/QuantitySaleModal";
import CartSaleModal, {
  CartSaleLine,
} from "../../src/components/vente/CartSaleModal";
import SalesHistoryModal from "../../src/components/vente/SalesHistoryModal";

export default function VenteScreen() {
  const router = useRouter();
  const { selectedPOS, isPOSLoading } = usePOS();
  const activePosId = selectedPOS?.idPOS || "";
  const activePosName = selectedPOS?.name || "";

  const [products, setProducts] = useState<ProductData[]>([]);
  const [stockMap, setStockMap] = useState<Record<string, POSStockItemMap>>({});
  const [clients, setClients] = useState<ClientData[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const [selectedClient, setSelectedClient] = useState<ClientData | null>(null);
  const [paidAmountText, setPaidAmountText] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [saleTarget, setSaleTarget] = useState<SaleTargetItem | null>(null);
  const [cart, setCart] = useState<CartSaleLine[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [showHistoryTooltip, setShowHistoryTooltip] = useState(false);
  const [showDebtTooltip, setShowDebtTooltip] = useState(false);

  const tooltipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debtTooltipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const tooltipOpacity = useRef(new Animated.Value(0)).current;
  const debtTooltipOpacity = useRef(new Animated.Value(0)).current;

  const triggerHistoryTooltip = useCallback(() => {
    setShowHistoryTooltip(true);
    Animated.timing(tooltipOpacity, {
      toValue: 1,
      duration: 150,
      useNativeDriver: true,
    }).start();

    if (tooltipTimeoutRef.current) {
      clearTimeout(tooltipTimeoutRef.current);
    }
    tooltipTimeoutRef.current = setTimeout(() => {
      Animated.timing(tooltipOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start(() => setShowHistoryTooltip(false));
    }, 1800);
  }, [tooltipOpacity]);

  const triggerDebtTooltip = useCallback(() => {
    setShowDebtTooltip(true);
    Animated.timing(debtTooltipOpacity, {
      toValue: 1,
      duration: 150,
      useNativeDriver: true,
    }).start();

    if (debtTooltipTimeoutRef.current) {
      clearTimeout(debtTooltipTimeoutRef.current);
    }
    debtTooltipTimeoutRef.current = setTimeout(() => {
      Animated.timing(debtTooltipOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start(() => setShowDebtTooltip(false));
    }, 1800);
  }, [debtTooltipOpacity]);

  useEffect(() => {
    return () => {
      if (tooltipTimeoutRef.current) {
        clearTimeout(tooltipTimeoutRef.current);
      }
      if (debtTooltipTimeoutRef.current) {
        clearTimeout(debtTooltipTimeoutRef.current);
      }
    };
  }, []);

  const handleOpenDebtSalesPage = useCallback(() => {
    triggerDebtTooltip();
    if (!activePosId) {
      Alert.alert("Info", "Aucun point de vente sélectionné.");
      return;
    }

    router.push({
      pathname: "/debt-sales" as any,
      params: {
        idPOS: activePosId,
        posName: activePosName,
      },
    });
  }, [activePosId, activePosName, router, triggerDebtTooltip]);

  const loadClients = useCallback(async () => {
    setLoadingClients(true);
    try {
      const list = await getClientsService();
      setClients(list);
    } catch (err) {
      console.error("Erreur chargement clients :", err);
      setClients([]);
    } finally {
      setLoadingClients(false);
    }
  }, []);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isPOSLoading) return;

      if (!activePosId) {
        setErrorMsg("Aucun point de vente sélectionné.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);

      try {
        const data = await getPOSStockServiceOverview(activePosId);
        setProducts(data.products);
        setStockMap(data.stockMap);
      } catch (err: any) {
        setErrorMsg(
          err?.message || "Impossible de charger les produits et stocks.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activePosId, isPOSLoading],
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const resolveCapacityId = (cap: any, capIndex = 0): string =>
    cap?.idCapacity || cap?.id || `cap-${capIndex}`;

  const getStock = useCallback(
    (
      idProduct: string,
      idCapacity?: string,
      capacityLabel?: string,
      capIndex = 0,
    ) => {
      const fallbackId = idCapacity || `cap-${capIndex}`;
      if (stockMap[`${idProduct}_${fallbackId}`]) {
        return stockMap[`${idProduct}_${fallbackId}`];
      }

      const normalizedLabel = (capacityLabel || "").trim().toLowerCase();

      return Object.values(stockMap).find((s) => {
        if (s.idProduct !== idProduct) return false;
        if (idCapacity && s.idCapacity === idCapacity) return true;
        if (
          normalizedLabel &&
          String((s as any).capacity || (s as any).capacityLabel || "")
            .trim()
            .toLowerCase() === normalizedLabel
        ) {
          return true;
        }
        return false;
      });
    },
    [stockMap],
  );

  const getPOSCapacityPricing = useCallback((cap: any) => {
    const retailPrice =
      cap?.retailPrice !== undefined && cap?.retailPrice !== null
        ? Number(cap.retailPrice) || 0
        : 0;
    const wholesalePrice =
      cap?.wholesalePrice !== undefined && cap?.wholesalePrice !== null
        ? Number(cap.wholesalePrice) || 0
        : retailPrice;
    return { retailPrice, wholesalePrice };
  }, []);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.capacities?.some((c) => c.capacity?.toLowerCase().includes(q)),
    );
  }, [products, searchTerm]);

  const handleOpenSellModal = (
    product: ProductData,
    cap: any,
    capIndex = 0,
  ) => {
    const idCapacity = resolveCapacityId(cap, capIndex);
    const stock = getStock(
      product.idProduct,
      idCapacity,
      cap?.capacity,
      capIndex,
    );
    const cartonStock = Number(stock?.carton ?? 0);
    const bottleStock = Number(stock?.bottle ?? 0);
    const { retailPrice, wholesalePrice } = getPOSCapacityPricing(cap);

    setSaleTarget({
      idProduct: product.idProduct,
      productName: product.name,
      idCapacity,
      capacityLabel: cap?.capacity || "Standard",
      unitPrice: retailPrice,
      retailPrice,
      wholesalePrice,
      pricingMode: "retail",
      cartonStock,
      bottleStock,
      bottlesPerCarton: getBottlesPerCarton(cap?.capacity, cap),
    });
  };

  const handleConfirmQuantity = ({
    target,
    unit,
    pricingMode,
    quantity,
    unitPrice,
    subTotal,
  }: QuantitySaleConfirmPayload) => {
    const mapped = getStock(
      target.idProduct,
      target.idCapacity,
      target.capacityLabel,
    ) as any;
    const posStockId =
      mapped?.idPOSStock ||
      mapped?.id ||
      `${activePosId}_${target.idProduct}_${target.idCapacity}`;
    const available =
      unit === "carton" ? target.cartonStock : target.bottleStock;
    const key = `${target.idProduct}_${target.idCapacity}_${unit}_${pricingMode}`;

    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        const nextQty = existing.quantity + quantity;
        return prev.map((c) =>
          c.key === key
            ? {
                ...c,
                quantity: nextQty,
                unitPrice,
                subTotal: calculateItemSubTotal(nextQty, unitPrice),
              }
            : c,
        );
      }

      return [
        ...prev,
        {
          key,
          posStock: posStockId,
          idProduct: target.idProduct,
          productName: target.productName,
          idCapacity: target.idCapacity,
          capacityLabel: target.capacityLabel,
          unit,
          quantity,
          unitPrice,
          subTotal,
          availableStock: available,
          bottlesPerCarton: target.bottlesPerCarton,
        },
      ];
    });

    setSaleTarget(null);
  };

  const handleChangeCartQuantity = (key: string, delta: number) => {
    setCart(
      (prev) =>
        prev
          .map((item) => {
            if (item.key !== key) return item;
            const nextQty = item.quantity + delta;
            if (nextQty <= 0) return null;
            return {
              ...item,
              quantity: nextQty,
              subTotal: calculateItemSubTotal(nextQty, item.unitPrice),
            };
          })
          .filter(Boolean) as CartSaleLine[],
    );
  };

  const handleRemoveCartItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const totalAmount = useMemo(() => calculateSaleTotal(cart), [cart]);
  const totalQuantity = useMemo(
    () => cart.reduce((sum, i) => sum + i.quantity, 0),
    [cart],
  );

  const handleValidateSale = async () => {
    if (!activePosId || cart.length === 0) return;

    const saleItems = cart.map((item) => {
      const mode: SalePricingMode = item.key.endsWith("_wholesale")
        ? "wholesale"
        : "retail";
      return {
        posStock: item.posStock,
        idProduct: item.idProduct,
        idCapacity: item.idCapacity,
        unit: item.unit as SaleUnitType,
        pricingMode: mode,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        bottlesPerCarton: item.bottlesPerCarton,
      };
    });

    try {
      setSubmitting(true);

      const cleanedPaid = String(paidAmountText ?? "").replace(/[^\d]/g, "");
      const paidAmount = selectedClient
        ? cleanedPaid === ""
          ? totalAmount
          : Math.min(totalAmount, Math.max(0, Number(cleanedPaid)))
        : totalAmount;
      const remainingAmount = selectedClient
        ? Math.max(0, totalAmount - paidAmount)
        : 0;
      const paymentStatus = !selectedClient
        ? "PAID"
        : remainingAmount === 0
          ? "PAID"
          : paidAmount > 0
            ? "PARTIAL"
            : "UNPAID";

      await createSaleService({
        idPOS: activePosId,
        idClient: selectedClient ? selectedClient.idClient : null,
        paidAmount,
        remainingAmount,
        paymentStatus,
        items: saleItems,
      } as any);

      setCart([]);
      setSelectedClient(null);
      setPaidAmountText("");
      setIsCartOpen(false);
      await loadData(true);
      Alert.alert("Succès", "La vente a bien été enregistrée.");
    } catch (err: any) {
      Alert.alert("Erreur", err?.message || "Impossible de valider la vente.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderProductCard = ({ item: product }: { item: ProductData }) => {
    const caps =
      Array.isArray(product.capacities) && product.capacities.length > 0
        ? product.capacities
        : [{ capacity: "Standard", retailPrice: 0, wholesalePrice: 0 }];

    return (
      <View style={styles.card}>
        <View style={styles.imageWrapper}>
          {product.imageURL ? (
            <Image
              source={{ uri: product.imageURL }}
              style={styles.cardImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.placeholderImage}>
              <ImageIcon size={28} color="#94a3b8" />
            </View>
          )}

          <View style={styles.nameBadge}>
            <Text style={styles.nameBadgeText} numberOfLines={1}>
              {product.name}
            </Text>
          </View>
        </View>

        <View style={styles.capacitiesContainer}>
          {caps.map((cap: any, idx: number) => {
            const idCapacity = resolveCapacityId(cap, idx);
            const stock = getStock(
              product.idProduct,
              idCapacity,
              cap?.capacity,
              idx,
            );
            const carton = Number(stock?.carton ?? 0);
            const bottle = Number(stock?.bottle ?? 0);
            const { retailPrice, wholesalePrice } = getPOSCapacityPricing(cap);

            return (
              <View
                key={idCapacity}
                style={[styles.capRow, idx > 0 && styles.capRowBorder]}
              >
                <View style={styles.capLeft}>
                  <Text style={styles.capacityText} numberOfLines={1}>
                    {cap?.capacity || "Standard"}
                  </Text>
                  <Text style={styles.stockText} numberOfLines={1}>
                    {bottle} bout. · {carton} crt
                  </Text>
                  <Text style={styles.priceLine} numberOfLines={1}>
                    Détail : Ar {retailPrice.toLocaleString("fr-FR")}
                  </Text>
                  <Text style={styles.priceLine} numberOfLines={1}>
                    Gros : Ar {wholesalePrice.toLocaleString("fr-FR")}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.addIconBtn}
                  onPress={() => handleOpenSellModal(product, cap, idx)}
                  activeOpacity={0.85}
                >
                  <Plus size={17} color="#ffffff" strokeWidth={2.6} />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  if (loading || isPOSLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1d4ed8" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.heroCard}>
        <View style={styles.topBar}>
          <View style={styles.leftColumn}>
            <Text style={styles.title}>Vente</Text>
            {activePosName ? (
              <View style={styles.posBadge}>
                <Store size={13} color="#dbeafe" />
                <Text style={styles.posText}>{activePosName}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.rightBar}>
            <View style={styles.historyCircleWrapper}>
              <TouchableOpacity
                style={styles.iconCircleBtn}
                onPress={handleOpenDebtSalesPage}
                onLongPress={triggerDebtTooltip}
                activeOpacity={0.85}
              >
                <Wallet size={19} color="#ffffff" />
              </TouchableOpacity>

              {showDebtTooltip && (
                <Animated.View
                  style={[
                    styles.tooltipBubble,
                    { opacity: debtTooltipOpacity },
                  ]}
                  pointerEvents="none"
                >
                  <Text style={styles.tooltipText} numberOfLines={1}>
                    Ventes à crédit
                  </Text>
                </Animated.View>
              )}
            </View>

            <View style={styles.historyCircleWrapper}>
              <TouchableOpacity
                style={styles.iconCircleBtn}
                onPress={() => {
                  triggerHistoryTooltip();
                  setIsHistoryOpen(true);
                }}
                onLongPress={triggerHistoryTooltip}
                activeOpacity={0.85}
              >
                <ReceiptText size={19} color="#ffffff" />
              </TouchableOpacity>

              {showHistoryTooltip && (
                <Animated.View
                  style={[styles.tooltipBubble, { opacity: tooltipOpacity }]}
                  pointerEvents="none"
                >
                  <Text style={styles.tooltipText} numberOfLines={1}>
                    Voir liste vente
                  </Text>
                </Animated.View>
              )}
            </View>

            <TouchableOpacity
              style={styles.iconCircleBtn}
              onPress={() => {
                loadClients();
                setIsCartOpen(true);
              }}
            >
              <ShoppingCart size={19} color="#ffffff" />
              {cart.length > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{totalQuantity}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Search size={17} color="#1d4ed8" />
          <TextInput
            style={styles.searchInput}
            value={searchTerm}
            onChangeText={setSearchTerm}
            placeholder="Rechercher un produit ou capacité..."
            placeholderTextColor="#64748b"
          />
        </View>
      </View>

      {errorMsg ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => item.idProduct}
          renderItem={renderProductCard}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                loadClients();
                loadData(true);
              }}
              colors={["#1d4ed8"]}
            />
          }
        />
      )}

      {cart.length > 0 && (
        <TouchableOpacity
          style={styles.floatingCart}
          onPress={() => {
            loadClients();
            setIsCartOpen(true);
          }}
        >
          <Text style={styles.floatingText}>
            Panier ({totalQuantity}) · Ar {totalAmount.toLocaleString("fr-FR")}
          </Text>
          <Text style={styles.floatingAction}>Voir le panier</Text>
        </TouchableOpacity>
      )}

      <QuantitySaleModal
        visible={Boolean(saleTarget)}
        target={saleTarget}
        onClose={() => setSaleTarget(null)}
        onConfirm={handleConfirmQuantity}
      />

      <CartSaleModal
        visible={isCartOpen}
        items={cart}
        totalAmount={totalAmount}
        submitting={submitting}
        clients={clients}
        loadingClients={loadingClients}
        selectedClient={selectedClient}
        paidAmountText={paidAmountText}
        onSelectClient={setSelectedClient}
        onChangePaidAmountText={setPaidAmountText}
        onClose={() => {
          setIsCartOpen(false);
          setSelectedClient(null);
          setPaidAmountText("");
        }}
        onChangeQuantity={handleChangeCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onValidateSale={handleValidateSale}
      />

      <SalesHistoryModal
        visible={isHistoryOpen}
        idPOS={activePosId}
        posName={activePosName}
        onClose={() => setIsHistoryOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  errorText: { fontSize: 13, fontWeight: "600", color: "#dc2626" },
  heroCard: {
    margin: 16,
    marginBottom: 6,
    backgroundColor: "#1d4ed8",
    borderRadius: 22,
    padding: 16,
    gap: 12,
    zIndex: 10,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  leftColumn: { flex: 1, gap: 6 },
  title: { fontSize: 18, fontWeight: "800", color: "#ffffff" },
  rightBar: { flexDirection: "row", alignItems: "center", gap: 8 },
  posBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    backgroundColor: "#1e40af",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  posText: { fontSize: 11, fontWeight: "700", color: "#eff6ff" },
  historyCircleWrapper: { position: "relative", alignItems: "center" },
  iconCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#1e40af",
    borderWidth: 1,
    borderColor: "#93c5fd",
    justifyContent: "center",
    alignItems: "center",
  },
  tooltipBubble: {
    position: "absolute",
    top: 46,
    right: 0,
    backgroundColor: "#0f172a",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#334155",
    zIndex: 30,
    elevation: 6,
  },
  tooltipText: { fontSize: 11, fontWeight: "700", color: "#ffffff" },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#f59e0b",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  badgeText: { fontSize: 10, fontWeight: "800", color: "#0f172a" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 16,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13, color: "#0f172a" },
  list: { padding: 16, paddingBottom: 96, gap: 12 },
  gridRow: { gap: 12 },
  card: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    overflow: "hidden",
  },
  imageWrapper: {
    position: "relative",
    height: 105,
    backgroundColor: "#f1f5f9",
  },
  cardImage: { width: "100%", height: "100%" },
  placeholderImage: { flex: 1, justifyContent: "center", alignItems: "center" },
  nameBadge: {
    position: "absolute",
    bottom: 6,
    left: 6,
    right: 6,
    backgroundColor: "rgba(15, 23, 42, 0.78)",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  nameBadgeText: { fontSize: 11, fontWeight: "700", color: "#ffffff" },
  capacitiesContainer: { padding: 8 },
  capRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    paddingVertical: 6,
  },
  capRowBorder: { borderTopWidth: 1, borderTopColor: "#f1f5f9" },
  capLeft: { flex: 1, minWidth: 0, gap: 1 },
  capacityText: { fontSize: 12, fontWeight: "700", color: "#0f172a" },
  stockText: { fontSize: 10, color: "#64748b" },
  priceLine: { fontSize: 10, fontWeight: "700", color: "#1d4ed8" },
  addIconBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: "#1d4ed8",
    justifyContent: "center",
    alignItems: "center",
  },
  floatingCart: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 18,
    backgroundColor: "#0f172a",
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  floatingText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  floatingAction: { color: "#38bdf8", fontSize: 13, fontWeight: "800" },
});
