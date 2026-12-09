import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { auth, db } from "../../config/firebase";
import { StockTransferStatus } from "../../types/stockTransfers";

export type ReceptionFinalStatus = Extract<
  StockTransferStatus,
  "COMPLETED" | "INCOMPLETED"
>;

export interface ConfirmTransferReceptionLineInput {
  idTransferItem: string;
  posStock: string;
  idPOS: string;
  idProduct: string;
  productName?: string;
  idCapacity: string;
  capacityLabel: string;
  cartonQuantity: number;
  bottleQuantity: number;
  receiveCarton: number;
  receiveBottle: number;
}

export interface ConfirmTransferReceptionInput {
  idTransfers: string;
  items: ConfirmTransferReceptionLineInput[];
  idNotification?: string;
}

export interface ConfirmTransferReceptionResult {
  idTransfers: string;
  status: ReceptionFinalStatus;
  pointsOfSale: string;
  updatedItemsCount: number;
  updatedNotificationId?: string;
}

function getBottlesPerCarton(capacityStr: string): number {
  const cap = String(capacityStr || "").toLowerCase();
  if (cap.includes("75") || cap.includes("75cl")) return 9;
  if (cap.includes("25") || cap.includes("25cl")) return 30;
  if (cap.includes("1l") || cap.includes("100cl")) return 6;
  return 1;
}

/**
 * Confirme la réception d'un transfert de stock de manière atomique :
 * - Met à jour chaque ligne de transfert (`transfersItem`) avec `receiveCarton` et `receiveBottle`
 * - Incrémente le stock du point de vente (`POSStocks`)
 * - Passe le transfert (`stockTransfers`) en `COMPLETED` ou `INCOMPLETED`
 * - Met à jour le `type` de la notification existante (`TRANSFER_COMPLETE` / `TRANSFER_INCOMPLETE`)
 */
export async function confirmTransferReceptionService(
  input: ConfirmTransferReceptionInput,
): Promise<ConfirmTransferReceptionResult> {
  if (!auth.currentUser) {
    throw new Error("Utilisateur non authentifié sur Firebase.");
  }

  const idTransfers = String(input.idTransfers || "").trim();
  if (!idTransfers) {
    throw new Error("Identifiant du transfert (idTransfers) manquant.");
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("Aucune ligne de transfert à confirmer.");
  }

  // 1. Localise le document du transfert parent dans `stockTransfers`
  let transferRef = doc(db, "stockTransfers", idTransfers);
  const transferSnapCheck = await getDoc(transferRef);
  if (!transferSnapCheck.exists()) {
    const q = query(
      collection(db, "stockTransfers"),
      where("idTransfers", "==", idTransfers),
      limit(1),
    );
    const qSnap = await getDocs(q);
    if (!qSnap.empty) {
      transferRef = qSnap.docs[0].ref;
    }
  }

  const initialTransferData = transferSnapCheck.exists()
    ? transferSnapCheck.data() || {}
    : {};
  const fallbackPosId = String(
    initialTransferData.pointsOfSale || input.items[0]?.idPOS || "",
  ).trim();

  // 2. Localise la notification `TRANSFER` existante à mettre à jour (sans créer de doublon)
  let existingNotifRef = input.idNotification
    ? doc(db, "notifications", String(input.idNotification).trim())
    : null;

  if (existingNotifRef) {
    const checkNotif = await getDoc(existingNotifRef);
    if (!checkNotif.exists()) {
      existingNotifRef = null;
    }
  }

  if (!existingNotifRef && fallbackPosId) {
    const notifQuery = query(
      collection(db, "notifications"),
      where("pos", "==", fallbackPosId),
      where("type", "==", "TRANSFER"),
    );
    const notifSnap = await getDocs(notifQuery);

    if (!notifSnap.empty) {
      const exactMatch = notifSnap.docs.find((d) =>
        String(d.data()?.message || "").includes(idTransfers),
      );
      if (exactMatch) {
        existingNotifRef = exactMatch.ref;
      } else {
        const sortedDocs = [...notifSnap.docs].sort((a, b) => {
          const aSec = Number(a.data()?.createdAt?.seconds ?? 0);
          const bSec = Number(b.data()?.createdAt?.seconds ?? 0);
          return bSec - aSec;
        });
        existingNotifRef = sortedDocs[0].ref;
      }
    }
  }

  // 3. Résout les références `transfersItem` et calcule les quantités reçues par ligne
  const resolvedLines = await Promise.all(
    input.items.map(async (line) => {
      let itemRef = doc(db, "transfersItem", line.idTransferItem);
      const snap = await getDoc(itemRef);
      if (!snap.exists()) {
        const q = query(
          collection(db, "transfersItem"),
          where("idTransferItem", "==", line.idTransferItem),
          limit(1),
        );
        const qSnap = await getDocs(q);
        if (!qSnap.empty) {
          itemRef = qSnap.docs[0].ref;
        }
      }

      const receiveCarton = Math.max(
        0,
        Math.floor(Number(line.receiveCarton) || 0),
      );
      const receiveBottle = Math.max(
        0,
        Math.floor(Number(line.receiveBottle) || 0),
      );
      const sentCarton = Math.max(
        0,
        Math.floor(Number(line.cartonQuantity) || 0),
      );
      const sentBottle = Math.max(
        0,
        Math.floor(Number(line.bottleQuantity) || 0),
      );

      const bottlesPerCarton = getBottlesPerCarton(line.capacityLabel);
      const receiveTotalBottle =
        receiveCarton * bottlesPerCarton + receiveBottle;

      const isLineComplete =
        receiveCarton === sentCarton && receiveBottle === sentBottle;

      return {
        ...line,
        productName: String(
          line.productName || line.idProduct || "Produit",
        ).trim(),
        itemRef,
        receiveCarton,
        receiveBottle,
        receiveTotalBottle,
        isLineComplete,
      };
    }),
  );

  // 4. Détermine le statut global et le détail des lignes incomplètes (Produit + Capacité)
  const isAllComplete = resolvedLines.every((l) => l.isLineComplete);
  const finalStatus: ReceptionFinalStatus = isAllComplete
    ? "COMPLETED"
    : "INCOMPLETED";

  const incompleteDetails = resolvedLines
    .filter((l) => !l.isLineComplete)
    .map((l) => {
      const capName = String(l.capacityLabel || l.idCapacity || "").trim();
      const itemLabel = capName
        ? `${l.productName} (${capName})`
        : l.productName;
      return `${itemLabel} : reçu ${l.receiveCarton}c/${l.receiveBottle}b au lieu de ${l.cartonQuantity}c/${l.bottleQuantity}b`;
    })
    .join(" • ");

  const nowIso = new Date().toISOString();
  let pointsOfSale = fallbackPosId;

  // 5. Exécute toutes les écritures dans une transaction Firestore unique
  await runTransaction(db, async (tx) => {
    const transferSnap = await tx.get(transferRef);
    if (!transferSnap.exists()) {
      throw new Error(`Transfert introuvable (${idTransfers}).`);
    }

    const transferData = transferSnap.data() || {};
    pointsOfSale = String(
      transferData.pointsOfSale || fallbackPosId || "",
    ).trim();

    const posStockEntries = resolvedLines.map((line) => {
      const targetPosId = String(line.idPOS || pointsOfSale).trim();
      const compositeId =
        String(line.posStock || "").trim() ||
        `${targetPosId}_${line.idProduct}_${line.idCapacity}`;
      return {
        compositeId,
        targetPosId,
        ref: doc(db, "POSStocks", compositeId),
      };
    });

    const posStockSnaps = await Promise.all(
      posStockEntries.map((entry) => tx.get(entry.ref)),
    );

    for (let i = 0; i < resolvedLines.length; i++) {
      const line = resolvedLines[i];
      const posEntry = posStockEntries[i];
      const posSnap = posStockSnaps[i];

      tx.update(line.itemRef, {
        receiveCarton: line.receiveCarton,
        receiveBottle: line.receiveBottle,
        receiveTotalBottle: line.receiveTotalBottle,
        updatedAt: nowIso,
      });

      const current = posSnap.exists() ? posSnap.data() || {} : {};
      const nextCartons =
        Number(current.cartonQuantity ?? 0) + line.receiveCarton;
      const nextBottles =
        Number(current.bottleQuantity ?? 0) + line.receiveBottle;
      const nextTotalBottles =
        Number(current.totalBottles ?? 0) + line.receiveTotalBottle;

      tx.set(
        posEntry.ref,
        {
          idPOSStock: posEntry.compositeId,
          idPOS: posEntry.targetPosId,
          idProduct: line.idProduct,
          idCapacity: line.idCapacity,
          cartonQuantity: nextCartons,
          bottleQuantity: nextBottles,
          totalBottles: nextTotalBottles,
          updatedAt: nowIso,
        },
        { merge: true },
      );
    }

    tx.update(transferRef, {
      status: finalStatus,
      updatedAt: nowIso,
    });

    if (existingNotifRef) {
      const isCompleted = finalStatus === "COMPLETED";
      tx.update(existingNotifRef, {
        type: isCompleted ? "TRANSFER_COMPLETE" : "TRANSFER_INCOMPLETE",
        title: isCompleted
          ? "Transfert réceptionné (Complet)"
          : "Transfert réceptionné (Incomplet)",
        message: isCompleted
          ? `Le transfert #${idTransfers} a été confirmé comme complété.`
          : `Réception incomplète sur le transfert #${idTransfers}${incompleteDetails ? ` (${incompleteDetails})` : ""}.`,
        isRead: false,
        updatedAt: serverTimestamp(),
      });
    }
  });

  return {
    idTransfers,
    status: finalStatus,
    pointsOfSale,
    updatedItemsCount: resolvedLines.length,
    ...(existingNotifRef ? { updatedNotificationId: existingNotifRef.id } : {}),
  };
}
