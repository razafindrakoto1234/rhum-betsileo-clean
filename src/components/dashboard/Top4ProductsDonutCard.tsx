import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import type { Top4ProductsResult } from "../../service/sale/getTop4ProductsByPOSService";

interface Top4ProductsDonutCardProps {
  data: Top4ProductsResult;
  loading: boolean;
}

function formatAmount(value: number): string {
  return `${Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ")} Ar`;
}

export default function Top4ProductsDonutCard({
  data,
  loading,
}: Top4ProductsDonutCardProps) {
  const size = 132;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const total = data.totalRevenue || 0;
  let accumulatedLength = 0;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Top 4 produits vendus</Text>

      {loading ? (
        <ActivityIndicator size="small" color="#2563eb" style={styles.loader} />
      ) : data.items.length === 0 || total <= 0 ? (
        <Text style={styles.emptyText}>Aucune donnée produit disponible.</Text>
      ) : (
        <View style={styles.contentRow}>
          {/* Anneau à gauche sans texte au centre */}
          <View style={styles.chartWrapper}>
            <Svg width={size} height={size}>
              {/* Piste de fond */}
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke="#e2e8f0"
                strokeWidth={strokeWidth}
                fill="none"
              />

              {/* 4 segments */}
              {data.items.map((item) => {
                const ratio = item.totalRevenue / total;
                const segmentLength = ratio * circumference;
                const dashOffset = -accumulatedLength;
                accumulatedLength += segmentLength;

                return (
                  <Circle
                    key={item.key}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={item.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${segmentLength} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="butt"
                    fill="none"
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  />
                );
              })}
            </Svg>
          </View>

          {/* Indices / légende des 4 produits à droite */}
          <View style={styles.legend}>
            {data.items.map((item, index) => (
              <View key={item.key} style={styles.legendRow}>
                <View style={styles.legendTop}>
                  <View style={styles.legendLeft}>
                    <View
                      style={[styles.dot, { backgroundColor: item.color }]}
                    />
                    <Text style={styles.productName} numberOfLines={1}>
                      #{index + 1} {item.productName}
                      {item.capacityLabel ? ` · ${item.capacityLabel}` : ""}
                    </Text>
                  </View>
                  <Text style={styles.percentText}>{item.sharePercent}%</Text>
                </View>

                <View style={styles.legendBottom}>
                  <Text style={styles.qtyText}>
                    {item.totalQuantity} vendu
                    {item.totalQuantity > 1 ? "s" : ""}
                  </Text>
                  <Text style={styles.revenueText} numberOfLines={1}>
                    {formatAmount(item.totalRevenue)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginTop: 16,
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
    marginBottom: 14,
  },
  contentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  chartWrapper: {
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  legend: {
    flex: 1,
    gap: 8,
    minWidth: 0,
  },
  legendRow: {
    gap: 2,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  legendTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  legendLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    flexShrink: 0,
  },
  productName: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#0f172a",
    flexShrink: 1,
  },
  percentText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1e293b",
    flexShrink: 0,
  },
  legendBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 15,
    gap: 6,
  },
  qtyText: {
    fontSize: 10,
    color: "#64748b",
  },
  revenueText: {
    fontSize: 10.5,
    fontWeight: "600",
    color: "#475569",
  },
  emptyText: {
    textAlign: "center",
    color: "#64748b",
    fontSize: 13,
    paddingVertical: 14,
  },
  loader: {
    marginVertical: 16,
  },
});
