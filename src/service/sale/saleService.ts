import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  getDocs,
  query,
  where,
  orderBy,
} from "firebase/firestore";
import { db } from "../../config/firebase";
import {
  calculateItemSubTotal,
  createSaleItemsInTransaction,
  normalizePricingMode,
  resolvePOSUnitPrice,
  SaleItemLineInput,
  SalePricingMode,
} from "../saleItem/saleItemService";
import { triggerLowStockNotificationService } from "../notification/lowStockNotificationService";
import { SaleData } from "../../types/sales";
import { SaleItemData } from "../../types/saleItems";

// Payload complet pour créer une vente POS (avec client et paiement/dette optionnels)
export interface CreateMultiProductSaleInput {
  idPOS: string;
  idClient?: string | null;
  paidAmount?: number | null;
  pricingMode?: SalePricingMode; // Tarif POS par défaut ("retail" ou "wholesale")
  items: SaleItemLineInput[];
}

// Ligne enrichie avec son prix unitaire POS et son sous-total
type SaleItemComputedLine = SaleItemLineInput & {
  pricingMode: SalePricingMode;
  unitPrice: number;
  subTotal: number;
};

// Résultat retourné après validation de la vente
export interface CreateSaleResult {
  sale: SaleData;
  items: SaleItemData[];
}

const SALES_COLLECTION = "Sales";
const POS_STOCK_COLLECTION = "POSStocks";

// Calcule le montant total de la vente à partir des sous-totaux de chaque ligne
export function calculateSaleTotal(lines: { subTotal?: number }[]): number {
  return lines.reduce((sum, line) => sum + (Number(line.subTotal) || 0), 0);
}

// Crée la vente POS (Sales), ses lignes (SaleItems) et met à jour les stocks (POSStocks)
export async function createSaleService(
  input: CreateMultiProductSaleInput,
): Promise<CreateSaleResult> {
  const {
    idPOS,
    idClient = null,
    paidAmount,
    items,
    pricingMode = "retail",
  } = input;

  if (!idPOS || !idPOS.trim()) {
    throw new Error("Aucun point de vente sélectionné (idPOS manquant).");
  }

  if (!items || items.length === 0) {
    throw new Error("Le panier est vide : impossible de créer une vente.");
  }

  for (const item of items) {
    if (!item.posStock) {
      throw new Error("Chaque article du panier doit référencer un posStock.");
    }
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      throw new Error("La quantité d'un article doit être supérieure à 0.");
    }
  }

  // Regroupe les quantités à déduire par posStock et calcule chaque ligne selon son tarif POS
  const stockDeductions = new Map<
    string,
    {
      cartonsToDeduct: number;
      bottlesToDeduct: number;
      totalBottlesToDeduct: number;
      bottlesPerCarton: number;
    }
  >();

  const linesWithSubTotal: SaleItemComputedLine[] = items.map((item) => {
    const qty = Number(item.quantity);
    const perCarton =
      Number(item.bottlesPerCarton) > 0 ? Number(item.bottlesPerCarton) : 12;
    const itemPricingMode = normalizePricingMode(
      item.pricingMode ?? pricingMode,
    );

    const unitPrice =
      item.unitPrice !== undefined &&
      item.unitPrice !== null &&
      Number.isFinite(Number(item.unitPrice)) &&
      Number(item.unitPrice) >= 0
        ? Number(item.unitPrice)
        : resolvePOSUnitPrice({
            unit: item.unit,
            pricingMode: itemPricingMode,
            retailPrice: item.retailPrice,
            wholesalePrice: item.wholesalePrice,
            bottlesPerCarton: perCarton,
          });

    const subTotal = calculateItemSubTotal(qty, unitPrice);

    const current = stockDeductions.get(item.posStock) || {
      cartonsToDeduct: 0,
      bottlesToDeduct: 0,
      totalBottlesToDeduct: 0,
      bottlesPerCarton: perCarton,
    };

    current.bottlesPerCarton = perCarton;

    if (item.unit === "carton") {
      current.cartonsToDeduct += qty;
      current.totalBottlesToDeduct += qty * perCarton;
    } else {
      current.bottlesToDeduct += qty;
      current.totalBottlesToDeduct += qty;
    }

    stockDeductions.set(item.posStock, current);

    return {
      ...item,
      pricingMode: itemPricingMode,
      quantity: qty,
      unitPrice,
      subTotal,
    };
  });

  const totalAmount = calculateSaleTotal(linesWithSubTotal);

  const clientId = idClient && idClient.trim() ? idClient.trim() : null;
  const rawPaid =
    paidAmount !== undefined && paidAmount !== null
      ? Math.max(0, Number(paidAmount) || 0)
      : totalAmount;
  const finalPaidAmount = clientId
    ? Math.min(totalAmount, rawPaid)
    : totalAmount;
  const remainingAmount = clientId
    ? Math.max(0, totalAmount - finalPaidAmount)
    : 0;

  const result = await runTransaction(db, async (transaction) => {
    const stockUpdates: {
      ref: ReturnType<typeof doc>;
      idPOS: string;
      idProduct: string;
      idCapacity: string;
      nextCarton: number;
      nextBottle: number;
      nextTotalBottles: number;
    }[] = [];

    for (const [posStockId, deduction] of stockDeductions.entries()) {
      const stockRef = doc(db, POS_STOCK_COLLECTION, posStockId);
      const stockSnap = await transaction.get(stockRef);

      if (!stockSnap.exists()) {
        throw new Error(`Le stock POSStocks (${posStockId}) est introuvable.`);
      }

      const data = stockSnap.data() as Record<string, any>;
      const currentCarton = Number(data.cartonQuantity ?? 0);
      const currentBottle = Number(data.bottleQuantity ?? 0);
      const perCarton = deduction.bottlesPerCarton;

      const currentTotal =
        data.totalBottles !== undefined && data.totalBottles !== null
          ? Number(data.totalBottles)
          : currentCarton * perCarton + currentBottle;

      if (deduction.cartonsToDeduct > currentCarton) {
        throw new Error(
          `Stock cartons insuffisant (${currentCarton} disponible, ${deduction.cartonsToDeduct} demandé).`,
        );
      }

      let remainingCartons = currentCarton - deduction.cartonsToDeduct;
      let availableLooseBottles = currentBottle;

      if (deduction.bottlesToDeduct > availableLooseBottles) {
        const missingBottles =
          deduction.bottlesToDeduct - availableLooseBottles;
        const cartonsToOpen = Math.ceil(missingBottles / perCarton);

        if (cartonsToOpen > remainingCartons) {
          const maxSellableBottles =
            remainingCartons * perCarton + availableLooseBottles;
          throw new Error(
            `Stock insuffisant (${maxSellableBottles} bouteille(s) disponibles au total, ${deduction.bottlesToDeduct} demandée(s)).`,
          );
        }

        remainingCartons -= cartonsToOpen;
        availableLooseBottles += cartonsToOpen * perCarton;
      }

      const nextBottle = availableLooseBottles - deduction.bottlesToDeduct;
      const nextCarton = remainingCartons;
      const nextTotalBottles = Math.max(
        0,
        currentTotal - deduction.totalBottlesToDeduct,
      );

      stockUpdates.push({
        ref: stockRef,
        idPOS: String(data.idPOS || idPOS).trim(),
        idProduct: String(data.idProduct || "").trim(),
        idCapacity: String(data.idCapacity || "").trim(),
        nextCarton,
        nextBottle,
        nextTotalBottles,
      });
    }

    for (const upd of stockUpdates) {
      transaction.update(upd.ref, {
        cartonQuantity: upd.nextCarton,
        bottleQuantity: upd.nextBottle,
        totalBottles: upd.nextTotalBottles,
        updatedAt: serverTimestamp(),
      });
    }

    const saleDocRef = doc(collection(db, SALES_COLLECTION));
    const saleId = saleDocRef.id;

    const saleFirestoreDoc: Record<string, any> = {
      idSale: saleId,
      idPOS,
      idClient: clientId,
      idWarehouse: null,
      totalAmount,
      paidAmount: finalPaidAmount,
      remainingAmount,
      pricingMode: normalizePricingMode(pricingMode),
      createdAt: serverTimestamp(),
    };

    transaction.set(saleDocRef, saleFirestoreDoc);

    const createdItems = createSaleItemsInTransaction(
      transaction,
      saleId,
      linesWithSubTotal,
    );

    return {
      sale: {
        idSale: saleId,
        idPOS,
        idClient: clientId,
        totalAmount,
        paidAmount: finalPaidAmount,
        remainingAmount,
      } as SaleData,
      items: createdItems,
      updatedStocks: stockUpdates.map((s) => ({
        idPOS: s.idPOS,
        idProduct: s.idProduct,
        idCapacity: s.idCapacity,
        totalBottles: s.nextTotalBottles,
      })),
    };
  });

  for (const stockInfo of result.updatedStocks) {
    try {
      await triggerLowStockNotificationService({
        idPOS: stockInfo.idPOS,
        idProduct: stockInfo.idProduct,
        idCapacity: stockInfo.idCapacity,
        totalBottles: stockInfo.totalBottles,
      });
    } catch (err) {
      console.error(
        "Erreur lors de la création de la notification de stock faible :",
        err,
      );
    }
  }

  return {
    sale: result.sale,
    items: result.items,
  };
}

// Récupère l'historique des ventes d'un point de vente trié du plus récent au plus ancien
export async function getSalesByPOSService(idPOS: string): Promise<SaleData[]> {
  if (!idPOS) return [];

  const q = query(
    collection(db, SALES_COLLECTION),
    where("idPOS", "==", idPOS),
    orderBy("createdAt", "desc"),
  );

  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data() as Record<string, any>;
    return {
      idSale: data.idSale || d.id,
      idPOS: data.idPOS,
      idClient: data.idClient ?? null,
      paidAmount: Number(data.paidAmount ?? data.totalAmount) || 0,
      remainingAmount: Number(data.remainingAmount ?? 0) || 0,
      totalAmount: Number(data.totalAmount) || 0,
      createdAt: data.createdAt,
    };
  });
}
