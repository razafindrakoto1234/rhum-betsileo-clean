import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  Image,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import {
  Search,
  Package,
  Store,
  Image as ImageIcon,
} from "lucide-react-native";
import { ProductData } from "../../src/types/product";
import {
  getPOSStockServiceOverview,
  POSStockItemMap,
} from "../../src/service/stock/getPOSStockService";
import { usePOS } from "../../src/context/POSContext";

const NUM_COLUMNS = 3;

export default function StockScreen() {
  const { selectedPOS, isPOSLoading } = usePOS();
  const activePosId = selectedPOS?.idPOS || "";
  const activePosName = selectedPOS?.name || "";

  const [products, setProducts] = useState<ProductData[]>([]);
  const [stockMap, setStockMap] = useState<Record<string, POSStockItemMap>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchStockData = useCallback(
    async (isRefresh = false) => {
      if (isPOSLoading) return;

      if (!activePosId) {
        setErrorMsg("Aucun point de vente sélectionné.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);

      try {
        const data = await getPOSStockServiceOverview(activePosId);
        setProducts(data.products);
        setStockMap(data.stockMap);
      } catch (err: any) {
        console.error("Erreur récupération stock mobile :", err);
        setErrorMsg(
          err?.message || "Impossible de récupérer les stocks depuis Firebase.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activePosId, isPOSLoading],
  );

  useEffect(() => {
    fetchStockData(false);
  }, [fetchStockData]);

  const filteredProducts = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return products;

    return products.filter(
      (product) =>
        product.name.toLowerCase().includes(query) ||
        product.idProduct.toLowerCase().includes(query) ||
        product.capacities?.some((cap) =>
          cap.capacity?.toLowerCase().includes(query),
        ),
    );
  }, [products, searchTerm]);

  const renderProductCard = ({ item: product }: { item: ProductData }) => {
    return (
      <View style={styles.gridCard}>
        {/* Image du produit */}
        <View style={styles.imageBox}>
          {product.imageURL ? (
            <Image
              source={{ uri: product.imageURL }}
              style={styles.productImage}
              resizeMode="cover"
            />
          ) : (
            <ImageIcon size={20} color="#94a3b8" />
          )}
        </View>

        {/* Nom du produit */}
        <Text style={styles.productName} numberOfLines={2}>
          {product.name}
        </Text>

        {/* Capacités & Stock par capacité (sans prix) */}
        <View style={styles.capacitiesContainer}>
          {product.capacities && product.capacities.length > 0 ? (
            product.capacities.map((cap, cIdx) => {
              const capacityId =
                cap.idCapacity || (cap as any).id || `cap-${cIdx}`;
              const stockKey = `${product.idProduct}_${capacityId}`;

              const currentPOSStock =
                stockMap[stockKey] ||
                Object.values(stockMap).find(
                  (s) =>
                    s.idProduct === product.idProduct &&
                    s.idCapacity === capacityId,
                );

              return (
                <View key={capacityId} style={styles.capacityRow}>
                  <Text style={styles.capacityLabel} numberOfLines={1}>
                    {cap.capacity}
                  </Text>

                  {currentPOSStock ? (
                    <View style={styles.stockLines}>
                      <Text style={styles.stockMiniText} numberOfLines={1}>
                        {currentPOSStock.carton} ctn · {currentPOSStock.bottle}{" "}
                        btl
                      </Text>
                      <Text style={styles.stockTotalText} numberOfLines={1}>
                        {currentPOSStock.total} btl
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.noStockText} numberOfLines={1}>
                      0 btl
                    </Text>
                  )}
                </View>
              );
            })
          ) : (
            <Text style={styles.noStockText}>—</Text>
          )}
        </View>
      </View>
    );
  };

  if (loading || isPOSLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1d4ed8" />
        <Text style={styles.loadingText}>Chargement des produits...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Carte bleue roi (#1d4ed8) */}
      <View style={styles.heroCard}>
        <View style={styles.titleRow}>
          <Text style={styles.screenTitle}>Stock Point de Vente</Text>
          {activePosName ? (
            <View style={styles.posBadge}>
              <Store size={13} color="#dbeafe" />
              <Text style={styles.posBadgeText}>{activePosName}</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.screenSubtitle}>
          Consultez tous les produits et leurs disponibilités pour ce point
          d'encaissement
        </Text>

        <View style={styles.searchBox}>
          <Search size={17} color="#1d4ed8" />
          <TextInput
            style={styles.searchInput}
            value={searchTerm}
            onChangeText={setSearchTerm}
            placeholder="Rechercher un produit..."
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
          key={`stock-grid-${NUM_COLUMNS}`}
          data={filteredProducts}
          keyExtractor={(item) => item.idProduct}
          renderItem={renderProductCard}
          numColumns={NUM_COLUMNS}
          columnWrapperStyle={styles.rowWrapper}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchStockData(true)}
              colors={["#1d4ed8"]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Package size={24} color="#1d4ed8" />
              </View>
              <Text style={styles.emptyTitle}>Aucun produit trouvé</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: "500",
    color: "#64748b",
  },
  errorText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#dc2626",
    textAlign: "center",
  },
  heroCard: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 4,
    backgroundColor: "#1d4ed8",
    borderWidth: 1.5,
    borderColor: "#3b82f6",
    borderRadius: 22,
    padding: 16,
    shadowColor: "#1e3a8a",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  screenTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#ffffff",
  },
  posBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#1e40af",
    borderWidth: 1,
    borderColor: "#60a5fa",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    flexShrink: 1,
  },
  posBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#eff6ff",
    flexShrink: 1,
  },
  screenSubtitle: {
    fontSize: 12,
    color: "#dbeafe",
    marginTop: 6,
    lineHeight: 17,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    borderRadius: 16,
    paddingHorizontal: 12,
    marginTop: 14,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    fontSize: 13,
    fontWeight: "500",
    color: "#0f172a",
  },
  listContent: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 110,
  },
  rowWrapper: {
    gap: 8,
    marginBottom: 10,
    alignItems: "stretch",
  },
  gridCard: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    elevation: 2,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    alignItems: "center",
  },
  imageBox: {
    width: "100%",
    aspectRatio: 1.15,
    borderRadius: 12,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
    marginBottom: 6,
  },
  productImage: {
    width: "100%",
    height: "100%",
  },
  productName: {
    fontSize: 11,
    fontWeight: "700",
    color: "#0f172a",
    textAlign: "center",
    marginBottom: 6,
  },
  capacitiesContainer: {
    width: "100%",
    gap: 5,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    paddingTop: 6,
  },
  capacityRow: {
    backgroundColor: "#f8fafc",
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 5,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  capacityLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#1d4ed8",
  },
  stockLines: {
    marginTop: 2,
  },
  stockMiniText: {
    fontSize: 9,
    fontWeight: "600",
    color: "#475569",
  },
  stockTotalText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#0f172a",
    marginTop: 1,
  },
  noStockText: {
    fontSize: 9,
    fontStyle: "italic",
    color: "#94a3b8",
    marginTop: 1,
  },
  emptyContainer: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#e2e8f0",
    borderRadius: 24,
    paddingVertical: 44,
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 10,
    marginHorizontal: 4,
  },
  emptyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#eff6ff",
    justifyContent: "center",
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1e293b",
  },
});
