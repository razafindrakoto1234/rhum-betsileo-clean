import { doc, runTransaction, serverTimestamp } from "firebase/firestore";
import { db } from "../../config/firebase";

const SALES_COLLECTION = "Sales";

export interface UpdateSaleDebtPaymentInput {
  idSale: string;
  /** Montant versé maintenant (en Ar) pour réduire la dette */
  paymentAmount: number;
  /** Optionnel : note ou référence de versement */
  note?: string;
}

export interface SetSaleRemainingDebtInput {
  idSale: string;
  /** Nouveau reste à payer cible (en Ar) */
  remainingAmount: number;
  /** Optionnel : note ou référence de mise à jour */
  note?: string;
}

export interface UpdateSaleDebtResult {
  idSale: string;
  idClient: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
}

/**
 * Enregistre un versement sur une vente à crédit (client obligatoire)
 * et met à jour paidAmount et remainingAmount dans Firestore.
 */
export async function recordSaleDebtPaymentService(
  input: UpdateSaleDebtPaymentInput,
): Promise<UpdateSaleDebtResult> {
  const idSale = String(input.idSale ?? "").trim();
  const paymentAmount = Number(input.paymentAmount);

  if (!idSale) {
    throw new Error("Identifiant de vente manquant.");
  }
  if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    throw new Error("Le montant du versement doit être supérieur à 0.");
  }

  const saleRef = doc(db, SALES_COLLECTION, idSale);

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(saleRef);
    if (!snap.exists()) {
      throw new Error(`Vente introuvable (${idSale}).`);
    }

    const data = snap.data() as Record<string, any>;
    const idClient = String(data.idClient ?? "").trim();
    if (!idClient) {
      throw new Error(
        "Cette vente n'est associée à aucun client ; impossible de gérer une dette.",
      );
    }

    const totalAmount = Math.max(0, Number(data.totalAmount) || 0);
    const currentRemaining =
      data.remainingAmount != null && data.remainingAmount !== ""
        ? Math.max(0, Number(data.remainingAmount) || 0)
        : Math.max(0, totalAmount - (Number(data.paidAmount) || 0));

    if (currentRemaining <= 0) {
      throw new Error("Cette vente n'a plus de dette à régler.");
    }

    if (paymentAmount > currentRemaining) {
      throw new Error(
        `Le versement (${paymentAmount}) dépasse le reste à payer (${currentRemaining}).`,
      );
    }

    const nextRemaining = Math.max(0, currentRemaining - paymentAmount);
    const currentPaid =
      data.paidAmount != null && data.paidAmount !== ""
        ? Math.max(0, Number(data.paidAmount) || 0)
        : Math.max(0, totalAmount - currentRemaining);
    const nextPaid = Math.min(totalAmount, currentPaid + paymentAmount);

    const payload: Record<string, any> = {
      paidAmount: nextPaid,
      remainingAmount: nextRemaining,
      updatedAt: serverTimestamp(),
      lastPaymentAt: serverTimestamp(),
    };

    if (input.note && input.note.trim()) {
      payload.lastPaymentNote = input.note.trim();
    }

    tx.update(saleRef, payload);

    return {
      idSale,
      idClient,
      totalAmount,
      paidAmount: nextPaid,
      remainingAmount: nextRemaining,
    };
  });
}

/**
 * Définit directement le nouveau reste à payer d'une vente à crédit
 * (vérifie la présence d'un idClient et recalcule paidAmount).
 */
export async function setSaleRemainingDebtService(
  input: SetSaleRemainingDebtInput,
): Promise<UpdateSaleDebtResult> {
  const idSale = String(input.idSale ?? "").trim();
  const targetRemaining = Number(input.remainingAmount);

  if (!idSale) {
    throw new Error("Identifiant de vente manquant.");
  }
  if (!Number.isFinite(targetRemaining) || targetRemaining < 0) {
    throw new Error("Le reste à payer doit être un nombre positif ou nul.");
  }

  const saleRef = doc(db, SALES_COLLECTION, idSale);

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(saleRef);
    if (!snap.exists()) {
      throw new Error(`Vente introuvable (${idSale}).`);
    }

    const data = snap.data() as Record<string, any>;
    const idClient = String(data.idClient ?? "").trim();
    if (!idClient) {
      throw new Error(
        "Cette vente n'est associée à aucun client ; impossible de gérer une dette.",
      );
    }

    const totalAmount = Math.max(0, Number(data.totalAmount) || 0);
    const nextRemaining = Math.min(totalAmount, targetRemaining);
    const nextPaid = Math.max(0, totalAmount - nextRemaining);

    const payload: Record<string, any> = {
      paidAmount: nextPaid,
      remainingAmount: nextRemaining,
      updatedAt: serverTimestamp(),
    };

    if (input.note && input.note.trim()) {
      payload.lastPaymentNote = input.note.trim();
    }

    tx.update(saleRef, payload);

    return {
      idSale,
      idClient,
      totalAmount,
      paidAmount: nextPaid,
      remainingAmount: nextRemaining,
    };
  });
}
