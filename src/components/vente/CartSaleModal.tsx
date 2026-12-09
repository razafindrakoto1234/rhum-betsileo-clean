import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import {
  X,
  Minus,
  Plus,
  Trash2,
  CheckCircle2,
  ShoppingCart,
} from "lucide-react-native";
import { SaleUnitType } from "../../service/saleItem/saleItemService";

// Représente une ligne présente dans le panier avant validation de la vente
export interface CartSaleLine {
  key: string;
  posStock: string;
  idProduct: string;
  productName: string;
  idCapacity: string;
  capacityLabel: string;
  unit: SaleUnitType;
  quantity: number;
  unitPrice: number;
  subTotal: number;
  availableStock: number;
  bottlesPerCarton: number;
}

interface CartSaleModalProps {
  visible: boolean;
  items: CartSaleLine[];
  totalAmount: number;
  submitting: boolean;
  onClose: () => void;
  onChangeQuantity: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onValidateSale: () => void;
}

// Modale du panier : liste les articles, sous-totaux, total général et bouton de validation
export default function CartSaleModal({
  visible,
  items,
  totalAmount,
  submitting,
  onClose,
  onChangeQuantity,
  onRemoveItem,
  onValidateSale,
}: CartSaleModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Panier de vente</Text>
            <TouchableOpacity onPress={onClose} disabled={submitting}>
              <X size={22} color="#334155" />
            </TouchableOpacity>
          </View>

          {items.length === 0 ? (
            <View style={styles.emptyBox}>
              <ShoppingCart size={34} color="#94a3b8" />
              <Text style={styles.emptyText}>Votre panier est vide.</Text>
            </View>
          ) : (
            <>
              {/* Liste des produits ajoutés au panier */}
              <ScrollView style={styles.scroll}>
                {items.map((item) => (
                  <View key={item.key} style={styles.lineCard}>
                    <View style={styles.lineTop}>
                      <View style={styles.lineMeta}>
                        <Text style={styles.lineName}>{item.productName}</Text>
                        <Text style={styles.lineDetail}>
                          Capacité : {item.capacityLabel} ·{" "}
                          {item.unit === "carton" ? "Carton" : "Bouteille"}
                        </Text>
                        <Text style={styles.lineDetail}>
                          Prix : Ar {item.unitPrice.toLocaleString("fr-FR")} ×{" "}
                          {item.quantity}
                        </Text>
                      </View>
                      <Text style={styles.lineSubTotal}>
                        Ar {item.subTotal.toLocaleString("fr-FR")}
                      </Text>
                    </View>

                    {/* Modification de quantité ou suppression de la ligne */}
                    <View style={styles.lineActions}>
                      <TouchableOpacity
                        style={styles.miniBtn}
                        onPress={() => onChangeQuantity(item.key, -1)}
                        disabled={submitting}
                      >
                        <Minus size={14} color="#0f172a" />
                      </TouchableOpacity>
                      <Text style={styles.miniQty}>{item.quantity}</Text>
                      <TouchableOpacity
                        style={styles.miniBtn}
                        onPress={() => onChangeQuantity(item.key, 1)}
                        disabled={submitting}
                      >
                        <Plus size={14} color="#0f172a" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.deleteBtn}
                        onPress={() => onRemoveItem(item.key)}
                        disabled={submitting}
                      >
                        <Trash2 size={15} color="#dc2626" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </ScrollView>

              {/* Montant total et validation finale de la vente */}
              <View style={styles.footer}>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total</Text>
                  <Text style={styles.totalValue}>
                    Ar {totalAmount.toLocaleString("fr-FR")}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.validateBtn, submitting && styles.disabled]}
                  onPress={onValidateSale}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <>
                      <CheckCircle2 size={18} color="#ffffff" />
                      <Text style={styles.validateText}>Valider la vente</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "flex-end",
  },
  card: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    maxHeight: "84%",
    gap: 12,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0f172a",
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 32,
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    color: "#64748b",
  },
  scroll: {
    maxHeight: 340,
  },
  lineCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 10,
    gap: 8,
  },
  lineTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  lineMeta: {
    flex: 1,
    gap: 2,
  },
  lineName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0f172a",
  },
  lineDetail: {
    fontSize: 11,
    color: "#475569",
  },
  lineSubTotal: {
    fontSize: 13,
    fontWeight: "800",
    color: "#1d4ed8",
  },
  lineActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
  },
  miniBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: "#e2e8f0",
    justifyContent: "center",
    alignItems: "center",
  },
  miniQty: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0f172a",
    minWidth: 20,
    textAlign: "center",
  },
  deleteBtn: {
    padding: 6,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingTop: 12,
    gap: 12,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: "#334155",
  },
  totalValue: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1d4ed8",
  },
  validateBtn: {
    backgroundColor: "#1d4ed8",
    borderRadius: 14,
    paddingVertical: 13,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  validateText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#ffffff",
  },
  disabled: {
    opacity: 0.45,
  },
});
