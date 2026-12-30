import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Image,
  ImageSourcePropType,
  Alert,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { X, Share2 } from "lucide-react-native";
import { SaleData } from "../../types/sales";
import { SaleItemData } from "../../types/saleItems";
import { ClientData } from "../../types/client";
import { shareInvoiceAsImageService } from "../../service/sale/shareInvoiceService";
import { getSaleInvoiceService } from "../../service/sale/SaleInvoiceService";
import { getClientByIdService } from "../../service/client/getClientsByIdService";

// Ratio officiel d'une feuille A4 portrait (210 mm x 297 mm)
const A4_ASPECT_RATIO = 210 / 297;

export interface SaleInvoiceModalProps {
  visible: boolean;
  sale: SaleData | null;
  items: SaleItemData[];
  posName?: string;
  /** Source du logo (ex: require("../../../assets/images/images.jpg")) */
  logoSource?: ImageSourcePropType;
  resolveItemLabel?: (line: SaleItemData) => string;
  onClose: () => void;
}

/**
 * Modale d'affichage et de partage de la facture au format A4 en image PNG :
 * - Si sale.idClient existe, affiche nom, adresse et contact du client
 * - Sinon, conserve l'affichage d'origine
 * - Le total général suit directement les lignes du tableau
 */
export default function SaleInvoiceModal({
  visible,
  sale,
  items,
  posName,
  logoSource,
  resolveItemLabel,
  onClose,
}: SaleInvoiceModalProps) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  // Référence vers la feuille A4 à capturer en image
  const invoiceSheetRef = useRef<View | null>(null);

  // États de partage en cours, repli logo et client récupéré par idClient
  const [isSharing, setIsSharing] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [client, setClient] = useState<ClientData | null>(null);

  // Réinitialise l'erreur d'image à chaque ouverture ou changement de vente/logo
  useEffect(() => {
    setImageError(false);
  }, [logoSource, sale, visible]);

  // Récupère les infos du client uniquement si sale.idClient existe
  useEffect(() => {
    let active = true;

    const loadClient = async () => {
      const saleRecord = sale as Record<string, any> | null;
      const idClient = String(saleRecord?.idClient ?? "").trim();

      console.log("[SaleInvoiceModal] loadClient start", {
        visible,
        idSale: saleRecord?.idSale ?? null,
        idClient: idClient || null,
        hasSale: Boolean(sale),
      });

      if (!visible || !sale) {
        if (active) setClient(null);
        return;
      }

      if (!idClient) {
        console.log("[SaleInvoiceModal] aucun idClient sur sale");
        if (active) setClient(null);
        return;
      }

      try {
        const fetched = await getClientByIdService(idClient);
        console.log("[SaleInvoiceModal] client récupéré", {
          idClient,
          fetched,
        });
        if (active) setClient(fetched);
      } catch (err) {
        console.error("[SaleInvoiceModal] erreur getClientByIdService", {
          idClient,
          err,
        });
        if (active) setClient(null);
      }
    };

    loadClient();
    return () => {
      active = false;
    };
  }, [visible, sale]);

  // Calcule la largeur de la feuille A4 pour qu'elle tienne dans l'écran en gardant le ratio
  const a4SheetWidth = useMemo(() => {
    const maxWidthByScreen = screenWidth - 24;
    const maxHeightByScreen = screenHeight * 0.84;
    const widthFromHeight = maxHeightByScreen * A4_ASPECT_RATIO;
    return Math.max(260, Math.min(maxWidthByScreen, widthFromHeight));
  }, [screenWidth, screenHeight]);

  // Prépare les données de la facture à afficher
  const invoiceData = useMemo(() => {
    if (!sale) return null;
    return getSaleInvoiceService({
      sale,
      items,
      posName,
      resolveItemLabel,
    });
  }, [sale, items, posName, resolveItemLabel]);

  const clientName = client?.name?.trim() || "";
  const clientAddress = client?.address?.trim() || "";
  const clientContact = client?.phone?.trim() || client?.email?.trim() || "";
  const hasClientDetails = Boolean(
    clientName || clientAddress || clientContact,
  );

  useEffect(() => {
    if (!visible) return;
    console.log("[SaleInvoiceModal] affichage client", {
      hasClientDetails,
      clientName,
      clientAddress,
      clientContact,
      phone: client?.phone ?? null,
      email: client?.email ?? null,
    });
  }, [
    visible,
    hasClientDetails,
    clientName,
    clientAddress,
    clientContact,
    client,
  ]);

  // Capture la facture en image PNG et ouvre le partage natif
  const handleShareAsImage = async () => {
    if (isSharing) return;

    try {
      setIsSharing(true);

      // Laisse un court délai pour masquer la croix de fermeture avant la capture
      await new Promise((resolve) => setTimeout(resolve, 100));

      await shareInvoiceAsImageService({
        viewRef: invoiceSheetRef,
        dialogTitle: invoiceData?.shareTitle || "Facture",
      });
    } catch (err: any) {
      Alert.alert(
        "Erreur de partage",
        err?.message ||
          "Impossible de générer ou partager l'image de la facture.",
      );
    } finally {
      setIsSharing(false);
    }
  };

  if (!invoiceData) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={[styles.container, { width: a4SheetWidth }]}>
          {/* Feuille de facture au ratio A4 capturée en image PNG */}
          <View
            ref={invoiceSheetRef}
            collapsable={false}
            style={[
              styles.sheet,
              {
                width: a4SheetWidth,
                aspectRatio: A4_ASPECT_RATIO,
              },
            ]}
          >
            {/* Partie haute : fermeture + titre/logo + vendeur/date (+ client si existant) + tableau */}
            <View style={styles.contentGroup}>
              {/* Bouton de fermeture masqué pendant la capture image */}
              {!isSharing && (
                <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                  <X size={16} color="#0f172a" />
                </TouchableOpacity>
              )}

              {/* En-tête : titre "Facture" à gauche + logo à droite */}
              <View style={styles.topRow}>
                <Text style={styles.bigTitle}>Facture</Text>

                {logoSource && !imageError ? (
                  <Image
                    source={logoSource}
                    style={styles.logoImage}
                    resizeMode="cover"
                    onError={() => setImageError(true)}
                  />
                ) : (
                  <View style={styles.logoCircle}>
                    <Text style={styles.logoText}>Logo</Text>
                  </View>
                )}
              </View>

              {/* Informations vendeur / point de vente / date */}
              <View style={styles.metaRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.metaLabel}>Vendeur</Text>
                  <Text style={styles.metaValue}>{invoiceData.vendorName}</Text>
                  {invoiceData.posName ? (
                    <Text style={styles.metaSub}>{invoiceData.posName}</Text>
                  ) : null}
                </View>

                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.metaLabel}>Date</Text>
                  <Text style={styles.metaValue}>{invoiceData.dateLabel}</Text>
                  <Text style={styles.metaSub}>{invoiceData.timeLabel}</Text>
                </View>
              </View>

              {/* Client affiché uniquement si idClient existe et a des infos */}
              {hasClientDetails ? (
                <View style={styles.clientRow}>
                  <Text style={styles.metaLabel}>Client</Text>
                  {clientName ? (
                    <Text style={styles.metaValue}>{clientName}</Text>
                  ) : null}
                  {clientAddress ? (
                    <Text style={styles.metaSub}>{clientAddress}</Text>
                  ) : null}
                  {clientContact ? (
                    <Text style={styles.metaSub}>{clientContact}</Text>
                  ) : null}
                </View>
              ) : null}

              {/* Bloc complet du tableau : en-tête + lignes + ligne Total collée au tableau */}
              <View style={styles.tableWrapper}>
                <View style={styles.tableHeader}>
                  <Text style={[styles.thText, styles.colProd]}>Produit</Text>
                  <Text style={[styles.thText, styles.colQty]}>Quantité</Text>
                  <Text style={[styles.thText, styles.colUnitPrice]}>
                    Prix unitaire
                  </Text>
                  <Text style={[styles.thText, styles.colLineTotal]}>
                    Total
                  </Text>
                </View>

                <ScrollView
                  style={styles.tableScroll}
                  contentContainerStyle={{ paddingBottom: 2 }}
                >
                  {invoiceData.items.map((row) => (
                    <View key={row.id} style={styles.tableRow}>
                      <Text
                        style={[styles.tdText, styles.colProd]}
                        numberOfLines={2}
                      >
                        {row.product}
                      </Text>
                      <Text style={[styles.tdText, styles.colQty]}>
                        {row.quantityLabel}
                      </Text>
                      <Text style={[styles.tdText, styles.colUnitPrice]}>
                        {row.unitPriceLabel}
                      </Text>
                      <Text style={[styles.tdBold, styles.colLineTotal]}>
                        {row.totalLabel}
                      </Text>
                    </View>
                  ))}
                </ScrollView>

                {/* Ligne du Total général placée directement à la suite du tableau */}
                <View style={styles.tableTotalRow}>
                  <Text style={styles.bottomTotalLabel}>Total</Text>
                  <Text style={styles.bottomTotalValue}>
                    {invoiceData.totalLabel}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Bouton Partager en image (hors de la capture) */}
          <TouchableOpacity
            style={styles.shareBtn}
            onPress={handleShareAsImage}
            disabled={isSharing}
            activeOpacity={0.85}
          >
            {isSharing ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Share2 size={15} color="#ffffff" />
            )}
            <Text style={styles.shareBtnText}>
              {isSharing ? "Création de l'image..." : "Partager"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 12,
  },
  container: {
    gap: 10,
    alignItems: "center",
  },
  // Feuille blanche au ratio A4 (210 / 297)
  sheet: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    padding: 14,
  },
  contentGroup: {
    gap: 10,
  },
  closeBtn: {
    alignSelf: "flex-end",
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  bigTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#3b5998",
  },
  logoImage: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  logoCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#d1d5db",
    justifyContent: "center",
    alignItems: "center",
  },
  logoText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 12,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    paddingBottom: 4,
  },
  clientRow: {
    paddingBottom: 4,
    gap: 1,
  },
  metaLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#0f172a",
  },
  metaValue: {
    fontSize: 11,
    fontWeight: "600",
    color: "#1e293b",
    marginTop: 1,
  },
  metaSub: {
    fontSize: 10,
    color: "#64748b",
  },
  // Bloc regroupant l'en-tête, les lignes et le total du tableau
  tableWrapper: {
    gap: 2,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#3b5998",
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  thText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#ffffff",
  },
  // Hauteur limitée pour que le total reste juste sous les lignes sans étirer le bloc
  tableScroll: {
    maxHeight: 190,
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  tdText: {
    fontSize: 10,
    color: "#1e293b",
  },
  tdBold: {
    fontSize: 10,
    fontWeight: "700",
    color: "#0f172a",
  },
  colProd: { flex: 1.4, paddingRight: 4 },
  colQty: { flex: 0.85, textAlign: "right", paddingRight: 4 },
  colUnitPrice: { flex: 1.05, textAlign: "right", paddingRight: 4 },
  colLineTotal: { flex: 1.1, textAlign: "right" },
  // Ligne Total collée directement sous le tableau
  tableTotalRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 16,
    paddingTop: 10,
    paddingHorizontal: 6,
  },
  bottomTotalLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3b5998",
  },
  bottomTotalValue: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0f172a",
  },
  shareBtn: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#3b5998",
    borderRadius: 10,
    paddingVertical: 11,
  },
  shareBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#ffffff",
  },
});
