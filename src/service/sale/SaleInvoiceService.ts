import { SaleData } from "../../types/sales";
import { SaleItemData } from "../../types/saleItems";
import {
  BuildInvoiceInput,
  InvoiceData,
  InvoiceLineItem,
} from "../../types/invoice";
import {
  formatSaleDateDDMMYYYY,
  parseSaleDate,
} from "./filterSalesByDateService";

function formatTime(createdAt: any): string {
  const date = parseSaleDate(createdAt);
  if (!date) return "--:--";

  return date.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Détermine si la ligne est vendue en carton ("crt") ou en bouteille ("bout.").
 */
function resolveUnitLabel(line: any): string {
  if (line?.isCarton === true || line?.isBox === true) {
    return "crt";
  }

  const raw =
    line?.unit ??
    line?.saleUnit ??
    line?.unitType ??
    line?.typeUnite ??
    line?.unite ??
    line?.mode ??
    line?.format ??
    "";

  const normalized = String(raw).trim().toLowerCase();

  if (
    normalized === "carton" ||
    normalized === "crt" ||
    normalized === "box" ||
    normalized.includes("carton") ||
    normalized.includes("crt")
  ) {
    return "crt";
  }

  return "bout.";
}

function formatAr(amount: unknown): string {
  return `Ar ${Number(amount || 0).toLocaleString("fr-FR")}`;
}

/**
 * Construit le libellé produit avec sa capacité (ex: "Betsy · 750 ml").
 */
function buildProductLabel(
  line: SaleItemData,
  resolveItemLabel?: (line: SaleItemData) => string,
): string {
  const anyLine = line as any;
  const capacity =
    anyLine.capacityLabel ??
    anyLine.capacity ??
    anyLine.volume ??
    anyLine.size ??
    anyLine.contenance ??
    "";

  const capacityStr = String(capacity ?? "").trim();

  if (resolveItemLabel) {
    const resolved = resolveItemLabel(line).trim();
    if (
      capacityStr &&
      !resolved.toLowerCase().includes(capacityStr.toLowerCase())
    ) {
      return `${resolved} · ${capacityStr}`;
    }
    return resolved || "Produit";
  }

  const baseName =
    String(anyLine.productName || anyLine.name || "Produit").trim() ||
    "Produit";
  return capacityStr ? `${baseName} · ${capacityStr}` : baseName;
}

export function getSaleInvoiceService(params: BuildInvoiceInput): InvoiceData {
  const {
    sale,
    items,
    posName,
    vendorName = "Rhum du Betsileo",
    resolveItemLabel,
  } = params;

  const dateLabel = formatSaleDateDDMMYYYY(sale.createdAt);
  const timeLabel = formatTime(sale.createdAt);

  const invoiceItems: InvoiceLineItem[] = items.map((line, index) => {
    const anyLine = line as any;

    const product = buildProductLabel(line, resolveItemLabel);
    const quantity = Number(line.quantity || 0);
    const unitLabel = resolveUnitLabel(anyLine);
    const quantityLabel = `${quantity} ${unitLabel}`;

    const unitPrice = Number(line.unitPrice || 0);
    const unitPriceLabel = formatAr(unitPrice);
    const total = Number(line.subTotal || 0);
    const totalLabel = formatAr(total);

    const shareLineText = `- ${product} : ${quantityLabel} × ${unitPriceLabel} = ${totalLabel}`;

    return {
      id: line.idSaleItem || `item-${index}`,
      product,
      quantity,
      unit: unitLabel === "crt" ? "carton" : "bottle",
      quantityLabel,
      unitPrice,
      unitPriceLabel,
      total,
      totalLabel,
      shareLineText,
    };
  });

  const totalAmount = Number(sale.totalAmount || 0);
  const totalLabel = formatAr(totalAmount);

  const shareTitle = `Facture - ${vendorName}`;
  const shareMessage = [
    `FACTURE — ${vendorName.toUpperCase()}`,
    posName ? `Point de vente : ${posName}` : "",
    `Date : ${dateLabel} ${timeLabel}`,
    "----------------------------------------",
    invoiceItems.map((item) => item.shareLineText).join("\n"),
    "----------------------------------------",
    `Total : ${totalLabel}`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    saleId: sale.idSale,
    vendorName,
    posName,
    dateLabel,
    timeLabel,
    items: invoiceItems,
    totalAmount,
    totalLabel,
    shareTitle,
    shareMessage,
  };
}
