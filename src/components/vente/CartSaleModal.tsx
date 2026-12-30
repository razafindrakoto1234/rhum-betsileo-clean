import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  ScrollView,
  TextInput,
  ActivityIndicator,
  StyleSheet,
  Alert,
} from "react-native";
import {
  X,
  Minus,
  Plus,
  Trash2,
  CheckCircle2,
  ShoppingCart,
  User,
  UserPlus,
  ChevronDown,
  Search,
  UserX,
} from "lucide-react-native";
import { SaleUnitType } from "../../service/saleItem/saleItemService";
import { ClientData } from "../../types/client";
import { createClientService } from "../../service/client/createClientService";
import CreateClientModal from "../clients/CreateClientModal";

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
  clients: ClientData[];
  loadingClients?: boolean;
  selectedClient: ClientData | null;
  paidAmountText: string;
  onSelectClient: (client: ClientData | null) => void;
  onClientCreated?: (client: ClientData) => void;
  onChangePaidAmountText: (value: string) => void;
  onClose: () => void;
  onChangeQuantity: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onValidateSale: () => void;
}

// Modale du panier : sélecteur client optionnel (+ ajout rapide), total, payé, dette et validation
export default function CartSaleModal({
  visible,
  items,
  totalAmount,
  submitting,
  clients,
  loadingClients = false,
  selectedClient,
  paidAmountText,
  onSelectClient,
  onClientCreated,
  onChangePaidAmountText,
  onClose,
  onChangeQuantity,
  onRemoveItem,
  onValidateSale,
}: CartSaleModalProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [createClientOpen, setCreateClientOpen] = useState(false);

  // Mini-formulaire d'ajout rapide de client
  const [addClientOpen, setAddClientOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [creatingClient, setCreatingClient] = useState(false);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) => {
      const nameMatch = (c.name || "").toLowerCase().includes(q);
      const phoneMatch = (c.phone || "").toLowerCase().includes(q);
      const addressMatch = (c.address || "").toLowerCase().includes(q);
      return nameMatch || phoneMatch || addressMatch;
    });
  }, [clients, searchQuery]);

  const parsedPaid = useMemo(() => {
    const cleaned = String(paidAmountText ?? "").replace(/[^\d]/g, "");
    if (!cleaned) return 0;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : 0;
  }, [paidAmountText]);

  const hasPaidInput =
    String(paidAmountText ?? "").replace(/[^\d]/g, "").length > 0;
  const effectivePaid = selectedClient
    ? hasPaidInput
      ? Math.min(totalAmount, Math.max(0, parsedPaid))
      : totalAmount
    : totalAmount;
  const remainingDebt = selectedClient
    ? Math.max(0, totalAmount - effectivePaid)
    : 0;

  const handleCreateClient = async () => {
    const trimmedName = newName.trim();
    if (!trimmedName) {
      Alert.alert("Champ requis", "Veuillez saisir le nom du client.");
      return;
    }

    try {
      setCreatingClient(true);
      const created = await createClientService({
        name: trimmedName,
        phone: newPhone.trim(),
        email: newEmail.trim(),
        address: newAddress.trim(),
      });

      onClientCreated?.(created);
      onSelectClient(created);
      setPickerOpen(false);
      setAddClientOpen(false);
      setNewName("");
      setNewPhone("");
      setNewEmail("");
      setNewAddress("");
      Alert.alert("Succès", "Client ajouté et sélectionné.");
    } catch (err: any) {
      Alert.alert("Erreur", err?.message || "Impossible d'ajouter le client.");
    } finally {
      setCreatingClient(false);
    }
  };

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
            <TouchableOpacity
              onPress={onClose}
              disabled={submitting || creatingClient}
            >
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
              {/* Sélection optionnelle du client + bouton d'ajout rapide */}
              <View style={styles.clientSection}>
                <View style={styles.clientLabelRow}>
                  <Text style={styles.sectionLabel}>Client (optionnel)</Text>
                  <View style={styles.clientHeaderActions}>
                    {selectedClient ? (
                      <TouchableOpacity
                        onPress={() => {
                          onSelectClient(null);
                          onChangePaidAmountText("");
                          setPickerOpen(false);
                        }}
                        disabled={submitting || creatingClient}
                      >
                        <Text style={styles.clearLink}>Retirer</Text>
                      </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                      style={styles.addClientBtn}
                      onPress={() => setCreateClientOpen(true)}
                      disabled={submitting || creatingClient}
                      activeOpacity={0.85}
                    >
                      <Plus size={14} color="#1d4ed8" strokeWidth={2.6} />
                      <Text style={styles.addClientText}>Client</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {addClientOpen ? (
                  <View style={styles.addClientBox}>
                    <View style={styles.addClientHeader}>
                      <View style={styles.addClientTitleRow}>
                        <UserPlus size={15} color="#1d4ed8" />
                        <Text style={styles.addClientTitle}>
                          Nouveau client
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setAddClientOpen(false)}
                        disabled={creatingClient}
                      >
                        <X size={16} color="#64748b" />
                      </TouchableOpacity>
                    </View>

                    <TextInput
                      value={newName}
                      onChangeText={setNewName}
                      placeholder="Nom complet *"
                      placeholderTextColor="#94a3b8"
                      editable={!creatingClient}
                      style={styles.formInput}
                    />
                    <TextInput
                      value={newPhone}
                      onChangeText={setNewPhone}
                      placeholder="Téléphone"
                      placeholderTextColor="#94a3b8"
                      keyboardType="phone-pad"
                      editable={!creatingClient}
                      style={styles.formInput}
                    />
                    <TextInput
                      value={newEmail}
                      onChangeText={setNewEmail}
                      placeholder="Email"
                      placeholderTextColor="#94a3b8"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      editable={!creatingClient}
                      style={styles.formInput}
                    />
                    <TextInput
                      value={newAddress}
                      onChangeText={setNewAddress}
                      placeholder="Adresse"
                      placeholderTextColor="#94a3b8"
                      editable={!creatingClient}
                      style={styles.formInput}
                    />

                    <TouchableOpacity
                      style={[
                        styles.saveClientBtn,
                        creatingClient && styles.disabled,
                      ]}
                      onPress={handleCreateClient}
                      disabled={creatingClient}
                    >
                      {creatingClient ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <Text style={styles.saveClientText}>
                          Enregistrer le client
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                ) : null}

                <TouchableOpacity
                  style={styles.clientSelector}
                  onPress={() => {
                    setAddClientOpen(false);
                    setPickerOpen((prev) => !prev);
                  }}
                  disabled={submitting || loadingClients || creatingClient}
                >
                  <View style={styles.clientSelectorLeft}>
                    {selectedClient ? (
                      <User size={16} color="#1d4ed8" />
                    ) : (
                      <UserX size={16} color="#64748b" />
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.clientSelectorText} numberOfLines={1}>
                        {loadingClients
                          ? "Chargement des clients..."
                          : selectedClient
                            ? selectedClient.name
                            : "Aucun client (vente directe)"}
                      </Text>
                      {selectedClient?.phone ? (
                        <Text style={styles.clientSubText}>
                          {selectedClient.phone}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <ChevronDown size={18} color="#475569" />
                </TouchableOpacity>

                {pickerOpen ? (
                  <View style={styles.pickerBox}>
                    <View style={styles.searchRow}>
                      <Search size={14} color="#64748b" />
                      <TextInput
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        placeholder="Rechercher un client..."
                        placeholderTextColor="#94a3b8"
                        style={styles.searchInput}
                      />
                    </View>

                    <ScrollView
                      style={styles.pickerList}
                      nestedScrollEnabled
                      keyboardShouldPersistTaps="handled"
                    >
                      <TouchableOpacity
                        style={[
                          styles.pickerItem,
                          !selectedClient && styles.pickerItemActive,
                        ]}
                        onPress={() => {
                          onSelectClient(null);
                          onChangePaidAmountText("");
                          setPickerOpen(false);
                        }}
                      >
                        <Text style={styles.pickerItemName}>
                          Aucun client (null)
                        </Text>
                        <Text style={styles.pickerItemMeta}>Sans dette</Text>
                      </TouchableOpacity>

                      {filteredClients.map((client) => {
                        const isSelected =
                          selectedClient?.idClient === client.idClient;
                        return (
                          <TouchableOpacity
                            key={client.idClient}
                            style={[
                              styles.pickerItem,
                              isSelected && styles.pickerItemActive,
                            ]}
                            onPress={() => {
                              onSelectClient(client);
                              setPickerOpen(false);
                            }}
                          >
                            <Text style={styles.pickerItemName}>
                              {client.name}
                            </Text>
                            {client.phone ? (
                              <Text style={styles.pickerItemMeta}>
                                {client.phone}
                              </Text>
                            ) : null}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : null}

                {/* Montant payé & reste si un client est sélectionné */}
                {selectedClient ? (
                  <View style={styles.debtRow}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.paidHeaderRow}>
                        <Text style={styles.miniLabel}>Montant payé (Ar)</Text>
                        <TouchableOpacity
                          onPress={() =>
                            onChangePaidAmountText(String(totalAmount))
                          }
                          disabled={submitting}
                        >
                          <Text style={styles.fillFullLink}>Tout payer</Text>
                        </TouchableOpacity>
                      </View>
                      <TextInput
                        value={String(paidAmountText ?? "")}
                        onChangeText={(txt) =>
                          onChangePaidAmountText(txt.replace(/[^\d]/g, ""))
                        }
                        keyboardType="numeric"
                        placeholder={String(totalAmount)}
                        placeholderTextColor="#94a3b8"
                        editable={!submitting}
                        style={styles.paidInput}
                      />
                    </View>
                    <View style={styles.debtSummary}>
                      <Text style={styles.miniLabel}>Reste / Dette</Text>
                      <Text
                        style={[
                          styles.debtValue,
                          remainingDebt > 0 ? styles.debtDanger : styles.debtOk,
                        ]}
                      >
                        Ar {remainingDebt.toLocaleString("fr-FR")}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>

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

              {/* Récapitulatif prix total, prix payé, dette et validation */}
              <View style={styles.footer}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Prix total</Text>
                  <Text style={styles.totalValue}>
                    Ar {totalAmount.toLocaleString("fr-FR")}
                  </Text>
                </View>

                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Prix payé</Text>
                  <Text style={styles.paidValue}>
                    Ar {effectivePaid.toLocaleString("fr-FR")}
                  </Text>
                </View>

                {selectedClient ? (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>
                      Reste à payer (dette)
                    </Text>
                    <Text
                      style={[
                        styles.remainingValue,
                        remainingDebt > 0 ? styles.debtDanger : styles.debtOk,
                      ]}
                    >
                      Ar {remainingDebt.toLocaleString("fr-FR")}
                    </Text>
                  </View>
                ) : null}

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

      <CreateClientModal
        visible={createClientOpen}
        onClose={() => setCreateClientOpen(false)}
        onCreated={(created) => {
          onClientCreated?.(created);
          onSelectClient(created);
        }}
      />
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
    maxHeight: "88%",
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
  clientSection: {
    backgroundColor: "#f8fafc",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 10,
    gap: 8,
  },
  clientLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  clientHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#475569",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  clearLink: {
    fontSize: 11,
    fontWeight: "700",
    color: "#dc2626",
  },
  addClientBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#dbeafe",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  addClientText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1d4ed8",
  },
  addClientBox: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#bfdbfe",
    padding: 10,
    gap: 8,
  },
  addClientHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  addClientTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  addClientTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#0f172a",
  },
  formInput: {
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: "#0f172a",
  },
  saveClientBtn: {
    backgroundColor: "#1d4ed8",
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: "center",
  },
  saveClientText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#ffffff",
  },
  clientSelector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  clientSelectorLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  clientSelectorText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0f172a",
  },
  clientSubText: {
    fontSize: 11,
    color: "#64748b",
    marginTop: 1,
  },
  pickerBox: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    overflow: "hidden",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  searchInput: {
    flex: 1,
    fontSize: 12,
    color: "#0f172a",
    paddingVertical: 0,
  },
  pickerList: {
    maxHeight: 150,
  },
  pickerItem: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  pickerItemActive: {
    backgroundColor: "#eff6ff",
  },
  pickerItemName: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0f172a",
  },
  pickerItemMeta: {
    fontSize: 11,
    color: "#64748b",
  },
  debtRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-end",
  },
  paidHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  fillFullLink: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1d4ed8",
  },
  miniLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
  paidInput: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    fontWeight: "700",
    color: "#0f172a",
  },
  debtSummary: {
    minWidth: 115,
    alignItems: "flex-end",
  },
  debtValue: {
    fontSize: 13,
    fontWeight: "800",
    paddingVertical: 8,
  },
  debtDanger: {
    color: "#dc2626",
  },
  debtOk: {
    color: "#15803d",
  },
  scroll: {
    maxHeight: 240,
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
    gap: 8,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
  totalValue: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1d4ed8",
  },
  paidValue: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0f172a",
  },
  remainingValue: {
    fontSize: 14,
    fontWeight: "800",
  },
  validateBtn: {
    marginTop: 4,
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
