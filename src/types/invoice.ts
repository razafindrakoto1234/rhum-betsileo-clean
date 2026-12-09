import { SaleData } from "./sales";
import { SaleItemData } from "./saleItems";

/**
 * Unité de vente utilisée sur une ligne de facture :
 * - "carton" -> affiché "crt"
 * - "bottle" / "bouteille" -> affiché "bout."
 */
export type InvoiceUnitType = "carton" | "bottle" | string;

/**
 * Données d'entrée nécessaires pour construire une facture à partir d'une vente.
 */
export interface BuildInvoiceInput {
  sale: SaleData;
  items: SaleItemData[];
  posName?: string;
  vendorName?: string;
  resolveItemLabel?: (line: SaleItemData) => string;
}

/**
 * Une ligne du tableau de facture (Produit, Quantité, Prix unitaire, Total).
 */
export interface InvoiceLineItem {
  id: string;
  product: string;
  quantity: number;
  unit: InvoiceUnitType;
  quantityLabel: string; // ex: "2 crt" ou "6 bout."
  unitPrice: number;
  unitPriceLabel: string; // ex: "Ar 45 000"
  total: number;
  totalLabel: string; // ex: "Ar 90 000"
  shareLineText: string;
}

/**
 * Structure complète de la facture prête pour l'affichage et le partage.
 */
export interface InvoiceData {
  saleId: string;
  vendorName: string;
  posName?: string;
  dateLabel: string; // ex: "22/11/2026"
  timeLabel: string; // ex: "08:52"
  items: InvoiceLineItem[];
  totalAmount: number;
  totalLabel: string; // ex: "Ar 90 000"
  shareTitle: string;
  shareMessage: string;
}
