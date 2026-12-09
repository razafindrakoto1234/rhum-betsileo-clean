import React, { useEffect, useState } from "react";
import { Redirect, Tabs, useRouter } from "expo-router";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  ArrowLeftRight,
  Bell,
  Store,
} from "lucide-react-native";
import {
  View,
  Image,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { usePOS } from "../../src/context/POSContext";
import { subscribeUnreadNotificationsCountService } from "../../src/service/notification/subscribeUnreadNotificationsCountService";

const rhumLogo = require("../../assets/images/images.jpg");

export default function TabLayout() {
  const router = useRouter();
  const { selectedPOS, isPOSLoading } = usePOS();
  const [unreadCount, setUnreadCount] = useState(0);

  // Appel du service dédié pour suivre le nombre de notifications non lues
  useEffect(() => {
    const posAny = selectedPOS as any;
    const targetUserId = String(
      posAny?.user || posAny?.idUser || posAny?.userId || "",
    ).trim();

    if (!selectedPOS) {
      setUnreadCount(0);
      return;
    }

    return subscribeUnreadNotificationsCountService(
      targetUserId,
      setUnreadCount,
    );
  }, [selectedPOS]);

  if (isPOSLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  if (!selectedPOS) {
    return <Redirect href="/select-pos" />;
  }

  const handleSelectPos = () => {
    router.replace("/select-pos");
  };

  const handleNotifications = () => {
    router.push("/notifications");
  };

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerStyle: {
          backgroundColor: "#ffffff",
          elevation: 0,
          shadowOpacity: 0,
          borderBottomWidth: 1,
          borderBottomColor: "#f1f5f9",
        },
        headerTitleAlign: "left",
        headerTitle: () => (
          <View style={styles.headerLogoWrapper}>
            <Image source={rhumLogo} style={styles.headerLogo} />
          </View>
        ),
        headerRight: () => (
          <View style={styles.headerRightContainer}>
            <TouchableOpacity
              onPress={handleNotifications}
              style={styles.iconButton}
              activeOpacity={0.75}
            >
              <View style={styles.bellWrapper}>
                <Bell size={20} color="#334155" />
                {unreadCount > 0 && <View style={styles.unreadDot} />}
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleSelectPos}
              style={[styles.iconButton, styles.logoutButton]}
              activeOpacity={0.75}
            >
              <Store size={20} color="#1d4ed8" />
            </TouchableOpacity>
          </View>
        ),
        tabBarStyle: styles.tabBar,
        tabBarItemStyle: styles.tabBarItem,
        tabBarActiveTintColor: "#ffffff",
        tabBarInactiveTintColor: "#94a3b8",
        tabBarLabelStyle: styles.tabBarLabel,
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Tableau de bord",
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.iconContainer,
                focused && styles.activeIconContainer,
              ]}
            >
              <LayoutDashboard size={20} color={color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="stock"
        options={{
          title: "Stock",
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.iconContainer,
                focused && styles.activeIconContainer,
              ]}
            >
              <Package size={20} color={color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="vente"
        options={{
          title: "Vente",
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.iconContainer,
                focused && styles.activeIconContainer,
              ]}
            >
              <ShoppingCart size={20} color={color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="transfert"
        options={{
          title: "Transfert",
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.iconContainer,
                focused && styles.activeIconContainer,
              ]}
            >
              <ArrowLeftRight size={20} color={color} />
            </View>
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8fafc",
  },
  headerLogoWrapper: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: "#2563eb",
    backgroundColor: "#eff6ff",
    justifyContent: "center",
    alignItems: "center",
  },
  headerLogo: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  headerRightContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 16,
    gap: 12,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#f8fafc",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  bellWrapper: {
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
  },
  unreadDot: {
    position: "absolute",
    top: -1,
    right: -1,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#ef4444",
    borderWidth: 1,
    borderColor: "#ffffff",
  },
  logoutButton: {
    backgroundColor: "#fef2f2",
    borderColor: "#fee2e2",
  },
  tabBar: {
    position: "absolute",
    bottom: 18,
    left: 16,
    right: 16,
    elevation: 10,
    backgroundColor: "#1e293b",
    borderRadius: 32,
    height: 76,
    paddingBottom: 10,
    paddingTop: 10,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    borderWidth: 1.5,
    borderColor: "#334155",
  },
  tabBarItem: {
    justifyContent: "center",
    alignItems: "center",
  },
  tabBarLabel: {
    fontSize: 10,
    fontWeight: "600",
    marginTop: 2,
  },
  iconContainer: {
    alignItems: "center",
    justifyContent: "center",
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  activeIconContainer: {
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    transform: [{ translateY: -5 }],
    marginBottom: 2,
  },
});
