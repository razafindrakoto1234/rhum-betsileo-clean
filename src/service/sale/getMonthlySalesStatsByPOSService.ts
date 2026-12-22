import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../../config/firebase";
import { parseSaleDate } from "./filterSalesByDateService";

const SALES_COLLECTION = "Sales";

// Libellés courts des 12 mois pour l'affichage sur le graphique mobile
const MONTH_LABELS = [
  "Jan",
  "Fév",
  "Mar",
  "Avr",
  "Mai",
  "Juin",
  "Juil",
  "Août",
  "Sep",
  "Oct",
  "Nov",
  "Déc",
] as const;

export interface MonthlySalesStat {
  monthIndex: number; // 0 = Janvier ... 11 = Décembre
  monthLabel: string;
  totalRevenue: number;
  salesCount: number;
}

export interface MonthlySalesByYearResult {
  availableYears: number[]; // Années existantes triées du plus récent au plus ancien
  selectedYear: number | null; // Année active (par défaut la plus récente)
  months: MonthlySalesStat[]; // Agrégats des 12 mois pour l'année sélectionnée
  yearTotalRevenue: number; // Chiffre d'affaires total de l'année sélectionnée
  yearTotalSales: number; // Nombre total de ventes de l'année sélectionnée
  statsByYear: Record<number, MonthlySalesStat[]>; // Cache mémoire par année pour un filtrage instantané
}

interface RawSaleDoc {
  createdAt?: unknown;
  totalAmount?: number | string;
}

/**
 * Initialise un tableau de 12 mois à zéro afin de conserver
 * une structure constante (Jan -> Déc) même sans vente sur certains mois.
 */
function createEmptyMonths(): MonthlySalesStat[] {
  return MONTH_LABELS.map((label, index) => ({
    monthIndex: index,
    monthLabel: label,
    totalRevenue: 0,
    salesCount: 0,
  }));
}

/**
 * Convertit `createdAt` en `Date` en prenant en charge :
 * - un objet `Date` natif,
 * - un `Timestamp` Firestore (`toDate()` ou `{ seconds }`),
 * - le helper existant `parseSaleDate` en secours.
 */
function extractSaleDate(value: unknown): Date | null {
  if (!value) return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === "object" && value !== null) {
    const maybeTimestamp = value as {
      toDate?: () => Date;
      seconds?: number;
      _seconds?: number;
    };

    if (typeof maybeTimestamp.toDate === "function") {
      const date = maybeTimestamp.toDate();
      return Number.isNaN(date.getTime()) ? null : date;
    }

    const seconds = maybeTimestamp.seconds ?? maybeTimestamp._seconds;
    if (typeof seconds === "number" && Number.isFinite(seconds)) {
      const date = new Date(seconds * 1000);
      return Number.isNaN(date.getTime()) ? null : date;
    }
  }

  const parsed = parseSaleDate(value as any);
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
}

/**
 * Construit la réponse finale pour l'année demandée (ou la plus récente
 * disponible si aucune année n'est précisée ou si elle n'existe pas).
 */
function buildResultForYear(
  statsByYear: Record<number, MonthlySalesStat[]>,
  availableYears: number[],
  requestedYear?: number,
): MonthlySalesByYearResult {
  if (availableYears.length === 0) {
    return {
      availableYears: [],
      selectedYear: null,
      months: createEmptyMonths(),
      yearTotalRevenue: 0,
      yearTotalSales: 0,
      statsByYear: {},
    };
  }

  const selectedYear =
    requestedYear !== undefined && availableYears.includes(requestedYear)
      ? requestedYear
      : availableYears[0];

  const months = statsByYear[selectedYear] ?? createEmptyMonths();
  const yearTotalRevenue = months.reduce((sum, m) => sum + m.totalRevenue, 0);
  const yearTotalSales = months.reduce((sum, m) => sum + m.salesCount, 0);

  return {
    availableYears,
    selectedYear,
    months,
    yearTotalRevenue,
    yearTotalSales,
    statsByYear,
  };
}

/**
 * Récupère les statistiques mensuelles des ventes (Jan -> Déc) pour un POS donné,
 * extrait dynamiquement les années existantes dans `Sales.createdAt` et prépare
 * l'agrégation par année pour permettre un filtre instantané côté Dashboard.
 */
export async function getMonthlySalesStatsByPOSService(
  posId: string,
  requestedYear?: number,
): Promise<MonthlySalesByYearResult> {
  const cleanPosId = String(posId || "").trim();
  if (!cleanPosId) {
    return buildResultForYear({}, []);
  }

  // 1. Récupère toutes les ventes rattachées au point de vente actif
  const snap = await getDocs(
    query(collection(db, SALES_COLLECTION), where("idPOS", "==", cleanPosId)),
  );

  // 2. Sépare chaque vente par année et mois à partir de `createdAt`
  const statsByYear: Record<number, MonthlySalesStat[]> = {};
  const yearsSet = new Set<number>();

  for (const docSnap of snap.docs) {
    const data = (docSnap.data() ?? {}) as RawSaleDoc;
    const saleDate = extractSaleDate(data.createdAt);
    if (!saleDate) continue;

    const year = saleDate.getFullYear();
    const monthIndex = saleDate.getMonth(); // 0..11
    const rawAmount = Number(data.totalAmount ?? 0);
    const amount = Number.isFinite(rawAmount) ? rawAmount : 0;

    if (!statsByYear[year]) {
      statsByYear[year] = createEmptyMonths();
      yearsSet.add(year);
    }

    const monthRow = statsByYear[year][monthIndex];
    monthRow.totalRevenue += amount;
    monthRow.salesCount += 1;
  }

  // 3. Trie les années existantes de la plus récente à la plus ancienne (ex: [2026, 2025])
  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  // 4. Retourne la vue de l'année sélectionnée + le dictionnaire complet `statsByYear`
  return buildResultForYear(statsByYear, availableYears, requestedYear);
}
