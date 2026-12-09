import { SaleData } from "../../types/sales";

/**
 * Convertit une valeur de date (Timestamp Firestore, Date, seconde ou chaîne)
 * en un objet Date natif valide, ou retourne null si invalide.
 */
export function parseSaleDate(value: any): Date | null {
  if (!value) return null;

  // Cas 1 : Timestamp Firestore (possède la méthode .toDate())
  if (typeof value?.toDate === "function") {
    const date = value.toDate();
    return Number.isNaN(date.getTime()) ? null : date;
  }

  // Cas 2 : Instance directe de Date
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  // Cas 3 : Objet de type { seconds: number }
  if (typeof value?.seconds === "number") {
    const date = new Date(value.seconds * 1000);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  // Cas 4 : Chaîne de caractères au format JJ/MM/AAAA ou AAAA-MM-JJ
  if (typeof value === "string") {
    const trimmed = value.trim();

    const frMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
    if (frMatch) {
      const day = Number(frMatch[1]);
      const month = Number(frMatch[2]) - 1;
      const year = Number(frMatch[3]);
      const date = new Date(year, month, day);
      return Number.isNaN(date.getTime()) ? null : date;
    }

    const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
    if (isoMatch) {
      const year = Number(isoMatch[1]);
      const month = Number(isoMatch[2]) - 1;
      const day = Number(isoMatch[3]);
      const date = new Date(year, month, day);
      return Number.isNaN(date.getTime()) ? null : date;
    }
  }

  return null;
}

/**
 * Formate une date au format JJ/MM/AAAA (ex: "22/11/2026").
 */
export function formatSaleDateDDMMYYYY(value: any): string {
  const date = parseSaleDate(value);
  if (!date) return "Date inconnue";

  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Retourne la clé de tri/regroupement locale au format AAAA-MM-JJ.
 */
export function getLocalDateKey(value: any): string | null {
  const date = parseSaleDate(value);
  if (!date) return null;

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Filtre une liste de ventes selon une date ou une saisie de filtre (ex: "22/11/2026",
 * "22/11", "2026", ou un objet Date). Si aucun filtre n'est fourni, toutes les ventes
 * sont retournées.
 */
export function filterSalesByDateService(
  sales: SaleData[],
  dateFilter: Date | string | null | undefined,
): SaleData[] {
  if (!Array.isArray(sales) || sales.length === 0) return [];
  if (!dateFilter) return sales;

  // Filtrage sur une date exacte si un objet Date est passé
  if (dateFilter instanceof Date) {
    const targetKey = getLocalDateKey(dateFilter);
    if (!targetKey) return sales;
    return sales.filter(
      (sale) => getLocalDateKey(sale.createdAt) === targetKey,
    );
  }

  const query = String(dateFilter).trim().toLowerCase();
  if (!query) return sales;

  // Vérifie si la saisie correspond à une date complète (JJ/MM/AAAA ou AAAA-MM-JJ)
  const exactTargetKey = getLocalDateKey(query);

  return sales.filter((sale) => {
    const saleDate = parseSaleDate(sale.createdAt);
    if (!saleDate) return false;

    const saleKey = getLocalDateKey(saleDate);

    // Correspondance exacte sur le jour si une date complète a été saisie
    if (exactTargetKey && saleKey === exactTargetKey) {
      return true;
    }

    // Sinon, correspondance partielle sur JJ/MM/AAAA ou AAAA-MM-JJ (jour, mois ou année)
    const formattedFr = formatSaleDateDDMMYYYY(saleDate).toLowerCase();
    const formattedIso = (saleKey || "").toLowerCase();

    return formattedFr.includes(query) || formattedIso.includes(query);
  });
}
