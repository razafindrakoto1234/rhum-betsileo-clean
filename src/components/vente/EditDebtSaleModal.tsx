import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from "react-native";
import { X, Wallet, CheckCircle2 } from "lucide-react-native";
import { SaleData } from "../../types/sales";
import {
  recordSaleDebtPaymentService,
  setSaleRemainingDebtService,
} from "../../service/sale/updateSaleDebtService";

type EditMode = "payment" | "remaining";

interface EditDebtSaleModalProps {
  visible: boolean;
  sale: SaleData | null;
  clientName?: string;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

function formatAr(amount: unknown): string {
  return `Ar ${Number(amount || 0).toLocaleString("fr-FR")}`;
}

function parseDigits(value: string): number {
  const cleaned = String(value ?? "").replace(/[^\d]/g, "");
  return cleaned === "" ? 0 : Number(cleaned);
}

export default function EditDebtSaleModal({
  visible,
  sale,
  clientName,
  onClose,
  onSuccess,
}: EditDebtSaleModalProps) {
  const [mode, setMode] = useState<EditMode>("payment");
  const [amountText, setAmountText] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const totalAmount = useMemo(
    () => Math.max(0, Number(sale?.totalAmount || 0)),
    [sale],
  );
  const currentRemaining = useMemo(
    () => Math.max(0, Number(sale?.remainingAmount || 0)),
    [sale],
  );
  const currentPaid = useMemo(() => {
    if (!sale) return 0;
    return sale.paidAmount != null
      ? Math.max(0, Number(sale.paidAmount) || 0)
      : Math.max(0, totalAmount - currentRemaining);
  }, [sale, totalAmount, currentRemaining]);

  useEffect(() => {
    if (!visible || !sale) return;
    if (currentRemaining <= 0) {
      setMode("remaining");
      setAmountText("0");
    } else {
      setMode("payment");
      setAmountText("");
    }
    setNote("");
  }, [visible, sale, currentRemaining]);

  const numericInput = parseDigits(amountText);

  const preview = useMemo(() => {
    if (mode === "payment") {
      const payment = Math.min(currentRemaining, Math.max(0, numericInput));
      const nextRemaining = Math.max(0, currentRemaining - payment);
      const nextPaid = Math.min(totalAmount, currentPaid + payment);
      return { nextPaid, nextRemaining };
    }
    const nextRemaining = Math.min(totalAmount, Math.max(0, numericInput));
    const nextPaid = Math.max(0, totalAmount - nextRemaining);
    return { nextPaid, nextRemaining };
  }, [mode, numericInput, currentRemaining, currentPaid, totalAmount]);

  const handleSubmit = async () => {
    if (!sale) return;

    const idClient = String((sale as any).idClient ?? "").trim();
    if (!idClient) {
      Alert.alert(
        "Client manquant",
        "Cette vente n'a pas de client associé ; la dette ne peut pas être modifiée.",
      );
      return;
    }

    if (mode === "payment") {
      if (numericInput <= 0) {
        Alert.alert("Montant invalide", "Entrez un versement supérieur à 0.");
        return;
      }
      if (numericInput > currentRemaining) {
        Alert.alert(
          "Montant trop élevé",
          `Le versement ne peut pas dépasser le reste (${formatAr(currentRemaining)}).`,
        );
        return;
      }
    }

    try {
      setSaving(true);

      if (mode === "payment") {
        await recordSaleDebtPaymentService({
          idSale: sale.idSale,
          paymentAmount: numericInput,
          note: note.trim() || undefined,
        });
      } else {
        await setSaleRemainingDebtService({
          idSale: sale.idSale,
          remainingAmount: numericInput,
          note: note.trim() || undefined,
        });
      }

      await onSuccess();
      onClose();
      Alert.alert("Succès", "La dette de la vente a bien été mise à jour.");
    } catch (err: any) {
      Alert.alert(
        "Erreur",
        err?.message || "Impossible de mettre à jour la dette.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!saving) onClose();
      }}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.backdrop}
      >
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Wallet size={18} color="#1d4ed8" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Modifier la dette</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {clientName?.trim() || "Client"} · #{sale?.idSale?.slice(0, 8)}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              disabled={saving}
            >
              <X size={18} color="#0f172a" />
            </TouchableOpacity>
          </View>

          <View style={styles.metricsBox}>
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Total</Text>
              <Text style={styles.metricValue}>{formatAr(totalAmount)}</Text>
            </View>
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Payé</Text>
              <Text style={[styles.metricValue, { color: "#15803d" }]}>
                {formatAr(currentPaid)}
              </Text>
            </View>
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Reste actuel</Text>
              <Text style={[styles.metricValue, { color: "#dc2626" }]}>
                {formatAr(currentRemaining)}
              </Text>
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>
              {mode === "payment"
                ? "Montant versé (Ar)"
                : "Nouveau reste à payer (Ar)"}
            </Text>
            <TextInput
              style={styles.input}
              value={amountText}
              onChangeText={(v) => setAmountText(v.replace(/[^\d]/g, ""))}
              keyboardType="numeric"
              placeholder={mode === "payment" ? "Ex: 5000" : "Ex: 0"}
              placeholderTextColor="#94a3b8"
              editable={!saving}
            />

            <View style={styles.quickRow}>
              {mode === "payment" && currentRemaining > 0 && (
                <TouchableOpacity
                  style={styles.quickChip}
                  onPress={() => setAmountText(String(currentRemaining))}
                  disabled={saving}
                >
                  <Text style={styles.quickChipText}>
                    Tout solder ({formatAr(currentRemaining)})
                  </Text>
                </TouchableOpacity>
              )}
              {mode === "remaining" && (
                <TouchableOpacity
                  style={styles.quickChip}
                  onPress={() => setAmountText("0")}
                  disabled={saving}
                >
                  <Text style={styles.quickChipText}>Mettre à 0 Ar</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Note (optionnel)</Text>
            <TextInput
              style={styles.input}
              value={note}
              onChangeText={setNote}
              placeholder="Ex: Espèces, MVola, Orange Money..."
              placeholderTextColor="#94a3b8"
              editable={!saving}
            />
          </View>

          <View style={styles.previewBox}>
            <CheckCircle2 size={15} color="#1d4ed8" />
            <Text style={styles.previewText}>
              Après validation : Payé {formatAr(preview.nextPaid)} · Reste{" "}
              <Text style={styles.previewDebt}>
                {formatAr(preview.nextRemaining)}
              </Text>
            </Text>
          </View>

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onClose}
              disabled={saving}
            >
              <Text style={styles.cancelText}>Annuler</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitBtn, saving && styles.disabled]}
              onPress={handleSubmit}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.submitText}>Enregistrer</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    padding: 18,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 22,
    padding: 18,
    gap: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#eff6ff",
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0f172a",
  },
  subtitle: {
    fontSize: 12,
    color: "#64748b",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  metricsBox: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#f8fafc",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  metricItem: {
    gap: 2,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748b",
    textTransform: "uppercase",
  },
  metricValue: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0f172a",
  },
  modeSwitch: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: "center",
  },
  modeBtnActive: {
    backgroundColor: "#1d4ed8",
  },
  modeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  modeTextActive: {
    color: "#ffffff",
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
  },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#0f172a",
    backgroundColor: "#f8fafc",
  },
  quickRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
  },
  quickChip: {
    backgroundColor: "#dcfce7",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  quickChipText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#15803d",
  },
  previewBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "#eff6ff",
    borderRadius: 12,
    padding: 10,
  },
  previewText: {
    fontSize: 12,
    color: "#1e3a8a",
    fontWeight: "600",
    flex: 1,
  },
  previewDebt: {
    fontWeight: "900",
    color: "#dc2626",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
  },
  cancelText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
  },
  submitBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#1d4ed8",
    alignItems: "center",
  },
  disabled: {
    opacity: 0.65,
  },
  submitText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#ffffff",
  },
});
