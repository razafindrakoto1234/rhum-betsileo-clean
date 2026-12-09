import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { CheckCircle2, Package, Warehouse, X } from "lucide-react-native";
import { TransferItemForReception } from "../service/transfers/getTransferItemsByTransferId";
import {
  confirmTransferReceptionService,
  ConfirmTransferReceptionLineInput,
  ConfirmTransferReceptionResult,
} from "../service/transfers/confirmTransferReceptionService";

interface TransferReceptionModalProps {
  visible: boolean;
  transferId: string;
  items: TransferItemForReception[];
  loadingItems: boolean;
  onClose: () => void;
  onUpdated?: (result: ConfirmTransferReceptionResult) => void;
}

interface LineInputState {
  receiveCarton: string;
  receiveBottle: string;
}

export function TransferReceptionModal({
  visible,
  transferId,
  items,
  loadingItems,
  onClose,
  onUpdated,
}: TransferReceptionModalProps) {
  const [inputs, setInputs] = useState<Record<string, LineInputState>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string>("");

  useEffect(() => {
    if (!visible) return;
    setLocalError("");
    setSubmitting(false);

    const initial: Record<string, LineInputState> = {};
    for (const item of items) {
      initial[item.idTransferItem] = {
        receiveCarton: "",
        receiveBottle: "",
      };
    }
    setInputs(initial);
  }, [visible, items]);

  const handleChangeValue = (
    idTransferItem: string,
    field: "receiveCarton" | "receiveBottle",
    rawValue: string,
  ) => {
    const cleaned = rawValue.replace(/[^0-9]/g, "");
    setInputs((prev) => ({
      ...prev,
      [idTransferItem]: {
        receiveCarton: prev[idTransferItem]?.receiveCarton ?? "",
        receiveBottle: prev[idTransferItem]?.receiveBottle ?? "",
        [field]: cleaned,
      },
    }));
  };

  const handleConfirmTransfer = async () => {
    setLocalError("");

    if (!transferId) {
      setLocalError("Identifiant du transfert manquant.");
      return;
    }

    if (items.length === 0) {
      setLocalError("Aucune ligne de transfert à confirmer.");
      return;
    }

    const lines: ConfirmTransferReceptionLineInput[] = items.map(
      (item: any) => {
        const current = inputs[item.idTransferItem] || {
          receiveCarton: "0",
          receiveBottle: "0",
        };
        const receiveCarton = Number(current.receiveCarton || 0);
        const receiveBottle = Number(current.receiveBottle || 0);

        return {
          idTransferItem: item.idTransferItem,
          posStock: item.posStock || item.idPOSStock || "",
          idPOS: item.idPOS || "",
          idProduct: item.idProduct || "",
          productName: item.productName || "",
          idCapacity: item.idCapacity || "",
          capacityLabel: item.capacityLabel || "",
          cartonQuantity: Number(item.cartonQuantity ?? 0),
          bottleQuantity: Number(item.bottleQuantity ?? 0),
          receiveCarton: Number.isNaN(receiveCarton) ? 0 : receiveCarton,
          receiveBottle: Number.isNaN(receiveBottle) ? 0 : receiveBottle,
        };
      },
    );

    try {
      setSubmitting(true);
      console.log("[TransferReceptionModal] Envoi confirmation:", {
        transferId,
        lines,
      });

      const result = await confirmTransferReceptionService({
        idTransfers: transferId,
        items: lines,
      });

      onUpdated?.(result);
      onClose();

      Alert.alert(
        "Réception confirmée",
        result.status === "COMPLETED"
          ? "Le transfert a été marqué comme complété et l'admin a été notifié."
          : "Le transfert a été enregistré avec le statut incomplet et une anomalie a été signalée à l'admin.",
      );
    } catch (err: any) {
      console.error("[TransferReceptionModal] Erreur confirmation:", err);
      setLocalError(
        err?.message || "Impossible de confirmer la réception du transfert.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeTransferRef = items[0]?.transfers || transferId || "—";

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.overlay}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerTitleBox}>
              <Text style={styles.title}>Détails du transfert</Text>
              <Text style={styles.subtitle}>
                Transfert #{activeTransferRef.slice(0, 8)} • {activeTransferRef}
              </Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              disabled={submitting}
              style={styles.closeBtn}
            >
              <X size={18} color="#475569" />
            </TouchableOpacity>
          </View>

          {localError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{localError}</Text>
            </View>
          ) : null}

          {loadingItems ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="small" color="#2563EB" />
              <Text style={styles.loadingText}>
                Chargement des produits transférés...
              </Text>
            </View>
          ) : (
            <ScrollView
              style={styles.scrollArea}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
            >
              {items.length === 0 ? (
                <Text style={styles.emptyText}>
                  Aucun produit associé à ce transfert.
                </Text>
              ) : (
                items.map((item) => {
                  const val = inputs[item.idTransferItem] || {
                    receiveCarton: "",
                    receiveBottle: "",
                  };
                  const warehouseLabel =
                    item.warehouseName || item.warehouse || "—";

                  return (
                    <View key={item.idTransferItem} style={styles.itemCard}>
                      <View style={styles.itemHeader}>
                        <View style={styles.iconCircle}>
                          <Package size={16} color="#2563EB" />
                        </View>
                        <View style={styles.itemInfo}>
                          <Text style={styles.productName}>
                            {item.productName}
                          </Text>
                          <Text style={styles.capacityText}>
                            Capacité : {item.capacityLabel}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.warehouseRow}>
                        <Warehouse size={14} color="#475569" />
                        <Text style={styles.warehouseText} numberOfLines={1}>
                          Entrepôt : {warehouseLabel}
                        </Text>
                      </View>

                      <View style={styles.inputsRow}>
                        <View style={styles.inputGroup}>
                          <Text style={styles.inputLabel}>Cartons reçus</Text>
                          <TextInput
                            style={styles.input}
                            keyboardType="number-pad"
                            value={val.receiveCarton}
                            onChangeText={(txt) =>
                              handleChangeValue(
                                item.idTransferItem,
                                "receiveCarton",
                                txt,
                              )
                            }
                            placeholder="0"
                            placeholderTextColor="#94A3B8"
                            editable={!submitting}
                          />
                        </View>

                        <View style={styles.inputGroup}>
                          <Text style={styles.inputLabel}>
                            Bouteilles reçues
                          </Text>
                          <TextInput
                            style={styles.input}
                            keyboardType="number-pad"
                            value={val.receiveBottle}
                            onChangeText={(txt) =>
                              handleChangeValue(
                                item.idTransferItem,
                                "receiveBottle",
                                txt,
                              )
                            }
                            placeholder="0"
                            placeholderTextColor="#94A3B8"
                            editable={!submitting}
                          />
                        </View>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          )}

          <View style={styles.footer}>
            <TouchableOpacity
              onPress={handleConfirmTransfer}
              disabled={submitting || loadingItems || items.length === 0}
              style={[
                styles.confirmButton,
                (submitting || loadingItems || items.length === 0) &&
                  styles.buttonDisabled,
              ]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <CheckCircle2 size={16} color="#FFFFFF" />
              )}
              <Text style={styles.confirmButtonText}>
                {submitting ? "Confirmation..." : "Confirmer"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "88%",
    paddingTop: 16,
    paddingBottom: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  headerTitleBox: {
    flex: 1,
    paddingRight: 10,
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  subtitle: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  errorBox: {
    marginHorizontal: 18,
    marginTop: 10,
    padding: 10,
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
  centerBox: {
    paddingVertical: 40,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: "#64748B",
  },
  emptyText: {
    textAlign: "center",
    fontSize: 13,
    color: "#64748B",
    paddingVertical: 24,
  },
  scrollArea: {
    maxHeight: 460,
  },
  scrollContent: {
    padding: 18,
    gap: 12,
  },
  itemCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 10,
  },
  itemHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  itemInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  capacityText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#2563EB",
    marginTop: 1,
  },
  warehouseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  warehouseText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  inputsRow: {
    flexDirection: "row",
    gap: 10,
  },
  inputGroup: {
    flex: 1,
    gap: 4,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  confirmButton: {
    flexDirection: "row",
    gap: 6,
    paddingVertical: 13,
    borderRadius: 999,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  confirmButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
