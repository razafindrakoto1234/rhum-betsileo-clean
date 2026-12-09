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
import {
  Search,
  Store,
  ShoppingCart,
  Image as ImageIcon,
  Plus,
  ReceiptText,
} from "lucide-react-native";
import { usePOS } from "../../src/context/POSContext";
import { ProductData } from "../../src/types/product";
import {
  getPOSStockServiceOverview,
  POSStockItemMap,
} from "../../src/service/stock/getPOSStockService";
import {
  calculateItemSubTotal,
  getBottlesPerCarton,
  SaleUnitType,
} from "../../src/service/saleItem/saleItemService";
import {
  calculateSaleTotal,
  createSaleService,
} from "../../src/service/sale/saleService";
import QuantitySaleModal, {
  SaleTargetItem,
} from "../../src/components/vente/QuantitySaleModal";
import CartSaleModal, {
  CartSaleLine,
} from "../../src/components/vente/CartSaleModal";
import SalesHistoryModal from "../../src/components/vente/SalesHistoryModal";

export default function VenteScreen() {
  // Récupère le point de vente actif et son état de chargement
  const { selectedPOS, isPOSLoading } = usePOS();
  const activePosId = selectedPOS?.idPOS || "";
  const activePosName = selectedPOS?.name || "";

  // États principaux : produits, stocks, recherche, chargement et erreurs
  const [products, setProducts] = useState<ProductData[]>([]);
  const [stockMap, setStockMap] = useState<Record<string, POSStockItemMap>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // États du panier, de l'info-bulle ("Voir liste vente") et des modales
  const [saleTarget, setSaleTarget] = useState<SaleTargetItem | null>(null);
  const [cart, setCart] = useState<CartSaleLine[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [showHistoryTooltip, setShowHistoryTooltip] = useState(false);

  const tooltipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipOpacity = useRef(new Animated.Value(0)).current;

  // Affiche brièvement la bulle "Voir liste vente" sous le bouton circulaire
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

  useEffect(() => {
    return () => {
      if (tooltipTimeoutRef.current) {
        clearTimeout(tooltipTimeoutRef.current);
      }
    };
  }, []);

  // Charge les produits et les stocks associés au point de vente sélectionné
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

  // Résout l'identifiant d'une capacité avec repli sur l'index cap-X
  const resolveCapacityId = (cap: any, capIndex = 0): string =>
    cap?.idCapacity || cap?.id || `cap-${capIndex}`;

  // Retrouve le stock correspondant à un produit et une capacité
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

  // Filtre les produits par nom ou par capacité
  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.capacities?.some((c) => c.capacity?.toLowerCase().includes(q)),
    );
  }, [products, searchTerm]);

  // Ouvre la modale de sélection de quantité pour une capacité donnée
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

    setSaleTarget({
      idProduct: product.idProduct,
      productName: product.name,
      idCapacity,
      capacityLabel: cap?.capacity || "Standard",
      unitPrice: Number(cap?.price || 0),
      cartonStock,
      bottleStock,
      bottlesPerCarton: getBottlesPerCarton(cap?.capacity, cap),
    });
  };

  // Ajoute ou met à jour un article dans le panier
  const handleConfirmQuantity = ({
    target,
    unit,
    quantity,
    unitPrice,
    subTotal,
  }: {
    target: SaleTargetItem;
    unit: SaleUnitType;
    quantity: number;
    unitPrice: number;
    subTotal: number;
  }) => {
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
    const key = `${target.idProduct}_${target.idCapacity}_${unit}`;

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

  // Modifie la quantité d'une ligne du panier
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

  // Supprime une ligne du panier
  const handleRemoveCartItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const totalAmount = useMemo(() => calculateSaleTotal(cart), [cart]);
  const totalQuantity = useMemo(
    () => cart.reduce((sum, i) => sum + i.quantity, 0),
    [cart],
  );

  // Valide la vente dans Firestore et rafraîchit les stocks
  const handleValidateSale = async () => {
    if (!activePosId || cart.length === 0) return;

    try {
      setSubmitting(true);
      await createSaleService({
        idPOS: activePosId,
        items: cart.map((item) => ({
          posStock: item.posStock,
          unit: item.unit,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          bottlesPerCarton: item.bottlesPerCarton,
        })),
      });

      setCart([]);
      setIsCartOpen(false);
      await loadData(true);
      Alert.alert("Succès", "La vente a bien été enregistrée.");
    } catch (err: any) {
      Alert.alert("Erreur", err?.message || "Impossible de valider la vente.");
    } finally {
      setSubmitting(false);
    }
  };

  // Rend une carte produit unique avec ses capacités, stocks, prix et boutons "+"
  const renderProductCard = ({ item: product }: { item: ProductData }) => {
    const caps =
      Array.isArray(product.capacities) && product.capacities.length > 0
        ? product.capacities
        : [{ capacity: "Standard", price: 0 }];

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
            const price = Number(cap?.price || 0);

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
                </View>

                <Text style={styles.priceText} numberOfLines={1}>
                  Ar {price.toLocaleString("fr-FR")}
                </Text>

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
      {/* Bandeau supérieur : titre + nom complet du point de vente à gauche, actions à droite */}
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
            {/* Bouton cercle (uniquement l'icône) avec info-bulle "Voir liste vente" */}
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

            {/* Bouton cercle panier */}
            <TouchableOpacity
              style={styles.iconCircleBtn}
              onPress={() => setIsCartOpen(true)}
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
              onRefresh={() => loadData(true)}
              colors={["#1d4ed8"]}
            />
          }
        />
      )}

      {cart.length > 0 && (
        <TouchableOpacity
          style={styles.floatingCart}
          onPress={() => setIsCartOpen(true)}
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
        onClose={() => setIsCartOpen(false)}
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
  leftColumn: {
    flex: 1,
    gap: 6,
  },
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
  historyCircleWrapper: {
    position: "relative",
    alignItems: "center",
  },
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
  tooltipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#ffffff",
  },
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
  },
  searchInput: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    fontSize: 13,
    color: "#0f172a",
  },
  list: { padding: 16, paddingBottom: 170, gap: 12 },
  gridRow: { gap: 12, alignItems: "flex-start" },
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
    width: "100%",
    height: 112,
    backgroundColor: "#f1f5f9",
  },
  cardImage: {
    width: "100%",
    height: "100%",
  },
  placeholderImage: {
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  nameBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    maxWidth: "85%",
    backgroundColor: "#1d4ed8",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  nameBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: 0.3,
  },
  capacitiesContainer: {
    padding: 8,
    gap: 6,
  },
  capRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  capRowBorder: {
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    paddingTop: 6,
  },
  capLeft: {
    flex: 1,
    gap: 1,
  },
  capacityText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#0f172a",
  },
  stockText: {
    fontSize: 10,
    color: "#64748b",
  },
  priceText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1d4ed8",
  },
  addIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#1d4ed8",
    justifyContent: "center",
    alignItems: "center",
  },
  floatingCart: {
    position: "absolute",
    bottom: 104,
    left: 16,
    right: 16,
    backgroundColor: "#1e293b",
    borderRadius: 20,
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  floatingText: { fontSize: 13, fontWeight: "800", color: "#ffffff" },
  floatingAction: { fontSize: 12, fontWeight: "700", color: "#93c5fd" },
});
