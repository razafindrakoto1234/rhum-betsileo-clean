import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import type {
  MonthlySalesByYearResult,
  MonthlySalesStat,
} from "../../service/sale/getMonthlySalesStatsByPOSService";

interface MonthlySalesBarCardProps {
  data: MonthlySalesByYearResult;
  loading: boolean;
}

const MONTH_LABELS = [
  "Jan",
  "Fév",
  "Mar",
  "Avr",
  "Mai",
  "Juin",
  "Juil",
  "Aoû",
  "Sep",
  "Oct",
  "Nov",
  "Déc",
] as const;

type YearFilter = number | "ALL";

function formatAmount(value: number): string {
  return `${Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ")} Ar`;
}

function formatCompactAmount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return `${Math.round(value)}`;
}

export default function MonthlySalesBarCard({
  data,
  loading,
}: MonthlySalesBarCardProps) {
  const [selectedFilter, setSelectedFilter] = useState<YearFilter | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);

  // Réinitialise le choix manuel si les années disponibles changent (ex: changement de POS)
  useEffect(() => {
    setSelectedFilter(null);
  }, [data.availableYears]);

  const activeFilter: YearFilter | null = useMemo(() => {
    if (data.availableYears.length === 0) return null;
    if (selectedFilter === "ALL") return "ALL";
    if (
      typeof selectedFilter === "number" &&
      data.availableYears.includes(selectedFilter)
    ) {
      return selectedFilter;
    }
    return data.selectedYear ?? data.availableYears[0];
  }, [data.availableYears, data.selectedYear, selectedFilter]);

  const months: MonthlySalesStat[] = useMemo(() => {
    if (activeFilter === "ALL") {
      const totals = MONTH_LABELS.map((label, idx) => ({
        monthIndex: idx,
        monthLabel: label,
        totalRevenue: 0,
        salesCount: 0,
      }));

      for (const year of data.availableYears) {
        const yearMonths = data.statsByYear[year] ?? [];
        for (const row of yearMonths) {
          if (totals[row.monthIndex]) {
            totals[row.monthIndex].totalRevenue += row.totalRevenue;
            totals[row.monthIndex].salesCount += row.salesCount;
          }
        }
      }
      return totals;
    }

    if (typeof activeFilter === "number" && data.statsByYear[activeFilter]) {
      return data.statsByYear[activeFilter];
    }

    return data.months;
  }, [activeFilter, data.availableYears, data.months, data.statsByYear]);

  const { yearTotalRevenue, yearTotalSales, maxRevenue } = useMemo(() => {
    let totalRev = 0;
    let totalCount = 0;
    let maxRev = 0;

    for (const m of months) {
      totalRev += m.totalRevenue;
      totalCount += m.salesCount;
      if (m.totalRevenue > maxRev) {
        maxRev = m.totalRevenue;
      }
    }

    return {
      yearTotalRevenue: totalRev,
      yearTotalSales: totalCount,
      maxRevenue: maxRev,
    };
  }, [months]);

  const selectorLabel =
    activeFilter === "ALL"
      ? "Toutes les années"
      : activeFilter !== null
        ? `Année ${activeFilter}`
        : "Choisir une année";

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerTextCol}>
          <Text style={styles.title}>Ventes par mois</Text>
          <Text style={styles.subtitle}>
            {activeFilter === "ALL"
              ? `Toutes années · ${yearTotalSales} vente${yearTotalSales > 1 ? "s" : ""}`
              : activeFilter
                ? `Année ${activeFilter} · ${yearTotalSales} vente${yearTotalSales > 1 ? "s" : ""}`
                : "Vision globale mensuelle"}
          </Text>
        </View>
        {activeFilter !== null && (
          <Text style={styles.yearTotal}>{formatAmount(yearTotalRevenue)}</Text>
        )}
      </View>

      {/* Sélecteur explicite de l'année */}
      {data.availableYears.length > 0 && (
        <View style={styles.selectorSection}>
          <TouchableOpacity
            style={styles.dropdownBtn}
            onPress={() => setPickerVisible(true)}
            activeOpacity={0.8}
          >
            <Text style={styles.dropdownLabel}>Année :</Text>
            <Text style={styles.dropdownValue}>{selectorLabel}</Text>
            <Text style={styles.dropdownChevron}>▾</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="small" color="#2563eb" style={styles.loader} />
      ) : data.availableYears.length === 0 ? (
        <Text style={styles.emptyText}>
          Aucune statistique mensuelle disponible pour ce POS.
        </Text>
      ) : (
        <View style={styles.chartContainer}>
          <View style={styles.chartRow}>
            {months.map((m) => {
              const hasSales = m.totalRevenue > 0;
              const ratio = maxRevenue > 0 ? m.totalRevenue / maxRevenue : 0;
              const barHeight = Math.max(
                hasSales ? 12 : 4,
                Math.round(ratio * 114),
              );

              return (
                <View key={m.monthIndex} style={styles.barColumn}>
                  <Text
                    style={[styles.barValue, hasSales && styles.barValueActive]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                  >
                    {hasSales ? formatCompactAmount(m.totalRevenue) : "0"}
                  </Text>

                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: barHeight,
                          backgroundColor: hasSales ? "#2563eb" : "#cbd5e1",
                        },
                      ]}
                    />
                  </View>

                  <Text
                    style={styles.monthLabel}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {m.monthLabel}
                  </Text>
                  <Text style={styles.countLabel}>{m.salesCount}v</Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* Modale de choix explicite de l'année */}
      <Modal
        visible={pickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setPickerVisible(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Choisir une année</Text>

            <TouchableOpacity
              style={[
                styles.modalOption,
                activeFilter === "ALL" && styles.modalOptionActive,
              ]}
              onPress={() => {
                setSelectedFilter("ALL");
                setPickerVisible(false);
              }}
            >
              <Text
                style={[
                  styles.modalOptionText,
                  activeFilter === "ALL" && styles.modalOptionTextActive,
                ]}
              >
                Toutes les années
              </Text>
            </TouchableOpacity>

            {data.availableYears.map((year) => {
              const isSelected = year === activeFilter;
              return (
                <TouchableOpacity
                  key={year}
                  style={[
                    styles.modalOption,
                    isSelected && styles.modalOptionActive,
                  ]}
                  onPress={() => {
                    setSelectedFilter(year);
                    setPickerVisible(false);
                  }}
                >
                  <Text
                    style={[
                      styles.modalOptionText,
                      isSelected && styles.modalOptionTextActive,
                    ]}
                  >
                    {year}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginTop: 16,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 12,
  },
  headerTextCol: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
  },
  subtitle: {
    fontSize: 12,
    color: "#64748b",
    marginTop: 2,
  },
  yearTotal: {
    fontSize: 13,
    fontWeight: "800",
    color: "#2563eb",
  },
  selectorSection: {
    marginBottom: 12,
  },
  dropdownBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  dropdownLabel: {
    fontSize: 12,
    color: "#64748b",
    fontWeight: "600",
  },
  dropdownValue: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13,
    fontWeight: "700",
    color: "#0f172a",
  },
  dropdownChevron: {
    fontSize: 14,
    color: "#334155",
  },
  chartContainer: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  chartRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 2,
  },
  barColumn: {
    flex: 1,
    alignItems: "center",
    minWidth: 0,
  },
  barValue: {
    fontSize: 8,
    fontWeight: "600",
    color: "#94a3b8",
    marginBottom: 4,
  },
  barValueActive: {
    color: "#0f172a",
    fontWeight: "800",
  },
  barTrack: {
    height: 118,
    width: "75%",
    maxWidth: 16,
    justifyContent: "flex-end",
    alignItems: "center",
    backgroundColor: "#eef2f6",
    borderRadius: 6,
    padding: 1.5,
  },
  barFill: {
    width: "100%",
    borderRadius: 4,
  },
  monthLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "#0f172a",
    marginTop: 6,
  },
  countLabel: {
    fontSize: 8,
    color: "#64748b",
  },
  emptyText: {
    textAlign: "center",
    color: "#64748b",
    fontSize: 13,
    paddingVertical: 14,
  },
  loader: {
    marginVertical: 18,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
    marginBottom: 4,
  },
  modalOption: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "#f8fafc",
  },
  modalOptionActive: {
    backgroundColor: "#0f172a",
  },
  modalOptionText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0f172a",
  },
  modalOptionTextActive: {
    color: "#ffffff",
  },
});
