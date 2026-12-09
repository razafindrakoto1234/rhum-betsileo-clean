import React, { useMemo, useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
} from "react-native";
import { X, Minus, Plus, ShoppingCart } from "lucide-react-native";
import {
  SaleUnitType,
  calculateItemSubTotal,
} from "../../service/saleItem/saleItemService";

// Informations d'un produit/capacité sélectionné au clic sur "Vendre"
export interface SaleTargetItem {
  idProduct: string;
  productName: string;
  idCapacity: string;
  capacityLabel: string;
  unitPrice: number; // Prix d'une bouteille
  cartonStock: number;
  bottleStock: number;
  bottlesPerCarton: number; // Ex: 9 pour 75Cl, 30 pour 25Cl
}

interface QuantitySaleModalProps {
  visible: boolean;
  target: SaleTargetItem | null;
  onClose: () => void;
  onConfirm: (payload: {
    target: SaleTargetItem;
    unit: SaleUnitType;
    quantity: number;
    unitPrice: number;
    subTotal: number;
  }) => void;
}

// Modale permettant de choisir l'unité (Bouteille ou Carton) et la quantité
export default function QuantitySaleModal({
  visible,
  target,
  onClose,
  onConfirm,
}: QuantitySaleModalProps) {
  const [selectedUnit, setSelectedUnit] = useState<SaleUnitType>("bottle");
  const [quantityText, setQuantityText] = useState("1");

  // Réinitialise l'unité par défaut et la quantité à 1 à l'ouverture
  useEffect(() => {
    if (!target) return;
    setSelectedUnit(target.bottleStock > 0 ? "bottle" : "carton");
    setQuantityText("1");
  }, [target]);

  // Stock indicatif selon l'unité sélectionnée
  const availableStock = useMemo(() => {
    if (!target) return 0;
    return selectedUnit === "carton" ? target.cartonStock : target.bottleStock;
  }, [target, selectedUnit]);

  // Prix unitaire réel : prix bouteille ou (prix bouteille * nb bouteilles par carton)
  const effectiveUnitPrice = useMemo(() => {
    if (!target) return 0;
    if (selectedUnit === "carton") {
      return target.unitPrice * (target.bottlesPerCarton || 12);
    }
    return target.unitPrice;
  }, [target, selectedUnit]);

  // Quantité saisie (sans plafond max)
  const quantity = useMemo(() => {
    const parsed = parseInt(quantityText, 10);
    return Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;
  }, [quantityText]);

  // Sous-total calculé avec le prix unitaire de l'unité choisie
  const subTotal = useMemo(() => {
    return calculateItemSubTotal(quantity, effectiveUnitPrice);
  }, [quantity, effectiveUnitPrice]);

  // Confirme l'ajout au panier
  const handleSubmit = () => {
    if (!target || quantity <= 0) return;

    onConfirm({
      target,
      unit: selectedUnit,
      quantity,
      unitPrice: effectiveUnitPrice,
      subTotal,
    });
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Quantité à vendre</Text>
            <TouchableOpacity onPress={onClose}>
              <X size={22} color="#334155" />
            </TouchableOpacity>
          </View>

          {target && (
            <>
              <View style={styles.infoBox}>
                <Text style={styles.productName}>{target.productName}</Text>
                <Text style={styles.subInfo}>
                  Capacité : {target.capacityLabel} · Prix unitaire : Ar{" "}
                  {effectiveUnitPrice.toLocaleString("fr-FR")}
                </Text>
                {selectedUnit === "carton" && (
                  <Text style={styles.cartonHint}>
                    1 carton = {target.bottlesPerCarton} bouteilles (Ar{" "}
                    {target.unitPrice.toLocaleString("fr-FR")} / bout.)
                  </Text>
                )}
              </View>

              {/* Sélecteur d'unité : Bouteille ou Carton */}
              <View style={styles.unitRow}>
                <TouchableOpacity
                  style={[
                    styles.unitBtn,
                    selectedUnit === "bottle" && styles.unitBtnActive,
                  ]}
                  onPress={() => setSelectedUnit("bottle")}
                >
                  <Text
                    style={[
                      styles.unitText,
                      selectedUnit === "bottle" && styles.unitTextActive,
                    ]}
                  >
                    Bouteille ({target.bottleStock})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.unitBtn,
                    selectedUnit === "carton" && styles.unitBtnActive,
                  ]}
                  onPress={() => setSelectedUnit("carton")}
                >
                  <Text
                    style={[
                      styles.unitText,
                      selectedUnit === "carton" && styles.unitTextActive,
                    ]}
                  >
                    Carton ({target.cartonStock})
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Saisie de quantité sans limite max */}
              <Text style={styles.label}>
                Quantité (stock actuel : {availableStock})
              </Text>
              <View style={styles.qtyRow}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() =>
                    setQuantityText(String(Math.max(1, quantity - 1)))
                  }
                >
                  <Minus size={18} color="#0f172a" />
                </TouchableOpacity>

                <TextInput
                  style={styles.qtyInput}
                  value={quantityText}
                  onChangeText={(val) =>
                    setQuantityText(val.replace(/[^0-9]/g, ""))
                  }
                  keyboardType="numeric"
                  selectTextOnFocus
                />

                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setQuantityText(String(quantity + 1))}
                >
                  <Plus size={18} color="#0f172a" />
                </TouchableOpacity>
              </View>

              <View style={styles.subTotalRow}>
                <Text style={styles.subTotalLabel}>Sous-total</Text>
                <Text style={styles.subTotalValue}>
                  Ar {subTotal.toLocaleString("fr-FR")}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.confirmBtn, quantity <= 0 && styles.disabled]}
                disabled={quantity <= 0}
                onPress={handleSubmit}
              >
                <ShoppingCart size={18} color="#ffffff" />
                <Text style={styles.confirmText}>Ajouter au panier</Text>
              </TouchableOpacity>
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
    gap: 14,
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
  infoBox: {
    backgroundColor: "#f8fafc",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    gap: 4,
  },
  productName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0f172a",
  },
  subInfo: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1d4ed8",
  },
  cartonHint: {
    fontSize: 11,
    color: "#64748b",
  },
  unitRow: {
    flexDirection: "row",
    gap: 10,
  },
  unitBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
    alignItems: "center",
  },
  unitBtnActive: {
    backgroundColor: "#eff6ff",
    borderColor: "#1d4ed8",
  },
  unitText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  unitTextActive: {
    color: "#1d4ed8",
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
  },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  qtyInput: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 12,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "800",
    color: "#0f172a",
  },
  subTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
  },
  subTotalLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
  subTotalValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0f172a",
  },
  confirmBtn: {
    backgroundColor: "#1d4ed8",
    borderRadius: 14,
    paddingVertical: 13,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  confirmText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#ffffff",
  },
  disabled: {
    opacity: 0.45,
  },
});
