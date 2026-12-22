import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { usePOS } from "../../src/context/POSContext";
import { getSalesByPOSService } from "../../src/service/sale/getSalesByPOSService";
import {
  getTop4ProductsByPOSService,
  type Top4ProductsResult,
} from "../../src/service/sale/getTop4ProductsByPOSService";
import {
  getMonthlySalesStatsByPOSService,
  type MonthlySalesByYearResult,
} from "../../src/service/sale/getMonthlySalesStatsByPOSService";
import {
  getLocalDateKey,
  parseSaleDate,
} from "../../src/service/sale/filterSalesByDateService";
import { SaleData } from "../../src/types/sales";
import Top4ProductsDonutCard from "../../src/components/dashboard/Top4ProductsDonutCard";
import MonthlySalesBarCard from "../../src/components/dashboard/MonthlySalesBarCard";
import { useFocusEffect } from "expo-router";

type ProfitPeriod = "day" | "week" | "month" | "fromDate";

const PERIODS: { key: ProfitPeriod; label: string }[] = [
  { key: "day", label: "Jour" },
  { key: "week", label: "Semaine" },
  { key: "month", label: "Mois" },
  { key: "fromDate", label: "Depuis date" },
];

const EMPTY_TOP_4: Top4ProductsResult = {
  items: [],
  totalRevenue: 0,
};

const EMPTY_MONTHLY_STATS: MonthlySalesByYearResult = {
  availableYears: [],
  selectedYear: null,
  months: [],
  yearTotalRevenue: 0,
  yearTotalSales: 0,
  statsByYear: {},
};

function formatAmount(value: number): string {
  return `${Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ")} Ar`;
}

function getTodayInputValue(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function parseTargetDateInput(input: string): Date | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const frMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (frMatch) {
    const d = new Date(
      Number(frMatch[3]),
      Number(frMatch[2]) - 1,
      Number(frMatch[1]),
      0,
      0,
      0,
      0,
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const d = new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3]),
      0,
      0,
      0,
      0,
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const fallback = new Date(trimmed);
  if (Number.isNaN(fallback.getTime())) return null;
  fallback.setHours(0, 0, 0, 0);
  return fallback;
}

function getPeriodStart(
  period: ProfitPeriod,
  targetDateInput: string,
): Date | null {
  const start = new Date();

  if (period === "fromDate") {
    return parseTargetDateInput(targetDateInput);
  }

  if (period === "day") {
    start.setHours(0, 0, 0, 0);
    return start;
  }

  if (period === "week") {
    const dayOfWeek = start.getDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    start.setDate(start.getDate() - diffToMonday);
    start.setHours(0, 0, 0, 0);
    return start;
  }

  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  return start;
}

export default function DashboardScreen() {
  const { selectedPOS } = usePOS();

  const [period, setPeriod] = useState<ProfitPeriod>("day");
  const [targetDateInput, setTargetDateInput] =
    useState<string>(getTodayInputValue());
  const [sales, setSales] = useState<SaleData[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // État indépendant pour le Top 4 produits
  const [top4Data, setTop4Data] = useState<Top4ProductsResult>(EMPTY_TOP_4);
  const [loadingTop4, setLoadingTop4] = useState<boolean>(false);

  // État indépendant pour les statistiques mensuelles par année
  const [monthlyData, setMonthlyData] =
    useState<MonthlySalesByYearResult>(EMPTY_MONTHLY_STATS);
  const [loadingMonthly, setLoadingMonthly] = useState<boolean>(false);

  const [refreshing, setRefreshing] = useState<boolean>(false);

  const requestIdRef = useRef<number>(0);
  const hasLoadedOnceRef = useRef<boolean>(false);

  const posId = String(
    (selectedPOS as any)?.id ||
      (selectedPOS as any)?.idPOS ||
      (selectedPOS as any)?.posId ||
      "",
  ).trim();

  const syncDashboard = useCallback(
    async (options?: { isPullToRefresh?: boolean }) => {
      const currentRequestId = ++requestIdRef.current;

      if (!posId) {
        setSales([]);
        setTop4Data(EMPTY_TOP_4);
        setMonthlyData(EMPTY_MONTHLY_STATS);
        setLoading(false);
        setLoadingTop4(false);
        setLoadingMonthly(false);
        setRefreshing(false);
        hasLoadedOnceRef.current = false;
        return;
      }

      const isPull = Boolean(options?.isPullToRefresh);
      const showSkeleton = !hasLoadedOnceRef.current && !isPull;

      if (isPull) {
        setRefreshing(true);
      } else if (showSkeleton) {
        setLoading(true);
        setLoadingTop4(true);
        setLoadingMonthly(true);
      }

      try {
        const [salesRes, top4Res, monthlyRes] = await Promise.allSettled([
          getSalesByPOSService(posId),
          getTop4ProductsByPOSService(posId),
          getMonthlySalesStatsByPOSService(posId),
        ]);

        if (currentRequestId !== requestIdRef.current) return;

        if (salesRes.status === "fulfilled") {
          setSales(salesRes.value ?? []);
        } else {
          console.error("Erreur chargement ventes :", salesRes.reason);
        }

        if (top4Res.status === "fulfilled") {
          setTop4Data(top4Res.value ?? EMPTY_TOP_4);
        } else {
          console.error("Erreur chargement Top 4 produits :", top4Res.reason);
        }

        if (monthlyRes.status === "fulfilled") {
          setMonthlyData(monthlyRes.value ?? EMPTY_MONTHLY_STATS);
        } else {
          console.error(
            "Erreur chargement statistiques mensuelles :",
            monthlyRes.reason,
          );
        }

        hasLoadedOnceRef.current = true;
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setLoading(false);
          setLoadingTop4(false);
          setLoadingMonthly(false);
          setRefreshing(false);
        }
      }
    },
    [posId],
  );

  // Réinitialise l'indicateur de premier chargement quand le POS change
  useEffect(() => {
    hasLoadedOnceRef.current = false;
    syncDashboard();
  }, [posId, syncDashboard]);

  // Synchronisation automatique à chaque retour sur l'écran Dashboard
  useFocusEffect(
    useCallback(() => {
      syncDashboard();
    }, [syncDashboard]),
  );

  const handleRefresh = useCallback(() => {
    syncDashboard({ isPullToRefresh: true });
  }, [syncDashboard]);

  const { totalProfit, salesCount } = useMemo(() => {
    const startDate = getPeriodStart(period, targetDateInput);
    const todayKey = getLocalDateKey(new Date());
    let total = 0;
    let count = 0;

    for (const sale of sales) {
      const saleDate = parseSaleDate(sale.createdAt);
      if (!saleDate) continue;

      if (period === "day") {
        if (getLocalDateKey(sale.createdAt) !== todayKey) continue;
      } else if (startDate && saleDate < startDate) {
        continue;
      }

      total += Number(sale.totalAmount || 0);
      count += 1;
    }

    return { totalProfit: total, salesCount: count };
  }, [sales, period, targetDateInput]);

  const currentLabel =
    period === "fromDate"
      ? `À partir du ${targetDateInput || "..."}`
      : PERIODS.find((p) => p.key === period)?.label;

  return (
    <SafeAreaView style={styles.container} edges={["left", "right"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#2563eb"
            colors={["#2563eb"]}
          />
        }
      >
        <Text style={styles.title}>Tableau de bord</Text>

        <View style={styles.filterRow}>
          {PERIODS.map((item) => {
            const isActive = item.key === period;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.filterBtn, isActive && styles.filterBtnActive]}
                onPress={() => setPeriod(item.key)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.filterText,
                    isActive && styles.filterTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {period === "fromDate" && (
          <View style={styles.dateBox}>
            <Text style={styles.dateLabel}>
              Date cible (AAAA-MM-JJ ou JJ/MM/AAAA) :
            </Text>
            <TextInput
              style={styles.dateInput}
              value={targetDateInput}
              onChangeText={setTargetDateInput}
              placeholder="2026-12-01"
              placeholderTextColor="#94a3b8"
              autoCapitalize="none"
            />
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardLabel}>
            Bénéfices entrants ({currentLabel})
          </Text>

          {loading ? (
            <ActivityIndicator
              size="small"
              color="#ffffff"
              style={styles.loader}
            />
          ) : (
            <>
              <Text style={styles.amount}>{formatAmount(totalProfit)}</Text>
              <Text style={styles.subInfo}>
                {salesCount} vente{salesCount > 1 ? "s" : ""} enregistrée
                {salesCount > 1 ? "s" : ""}
              </Text>
            </>
          )}
        </View>

        {/* Graphe donut 4 couleurs + indices des 4 produits les plus vendus */}
        <Top4ProductsDonutCard data={top4Data} loading={loadingTop4} />

        {/* Graphe mensuel (Jan - Déc) avec filtre par années existantes */}
        <MonthlySalesBarCard data={monthlyData} loading={loadingMonthly} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 96,
  },
  title: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#0f172a",
    marginBottom: 16,
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  filterBtn: {
    flexGrow: 1,
    minWidth: "22%",
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: "#e2e8f0",
    alignItems: "center",
  },
  filterBtnActive: {
    backgroundColor: "#1e293b",
  },
  filterText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },
  filterTextActive: {
    color: "#ffffff",
  },
  dateBox: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 14,
  },
  dateLabel: {
    fontSize: 12,
    color: "#475569",
    marginBottom: 6,
  },
  dateInput: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: "#0f172a",
    backgroundColor: "#f8fafc",
  },
  card: {
    backgroundColor: "#2563eb",
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#1d4ed8",
  },
  cardLabel: {
    fontSize: 13,
    color: "#ffffff",
    opacity: 0.9,
    marginBottom: 8,
  },
  amount: {
    fontSize: 26,
    fontWeight: "800",
    color: "#ffffff",
    marginBottom: 6,
  },
  subInfo: {
    fontSize: 13,
    color: "#ffffff",
    opacity: 0.9,
  },
  loader: {
    marginVertical: 14,
  },
});
