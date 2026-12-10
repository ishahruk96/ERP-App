import { ThemedText } from "@/components/themed-text";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Picker } from "@react-native-picker/picker";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";

const PERIOD_KEY = "dashboard_selected_period";

// ---------- Mock data (replace with your API calls) ----------
const STATS = [
  {
    id: "sales",
    label: "Today's Sales",
    value: "$15,420",
    delta: "+12.5% from yesterday",
    positive: true,
    icon: "cash-outline",
    color: "#4F46E5",
  },
  {
    id: "total",
    label: "Total Sales",
    value: "$245,680",
    delta: "+8.2% from last month",
    positive: true,
    icon: "bag-handle-outline",
    color: "#0EA5E9",
  },
  {
    id: "profit",
    label: "Profit",
    value: "$45,230",
    delta: "+15.3% from last month",
    positive: true,
    icon: "trending-up-outline",
    color: "#16A34A",
  },
  {
    id: "loss",
    label: "Loss",
    value: "$2,340",
    delta: "-2.1% from last month",
    positive: false,
    icon: "trending-down-outline",
    color: "#DC2626",
  },
];

const SALES_TREND = [
  { label: "Jan", value: 64 },
  { label: "Feb", value: 76 },
  { label: "Mar", value: 81 },
  { label: "Apr", value: 72 },
  { label: "May", value: 88 },
  { label: "Jun", value: 94 },
];

const CATEGORY_BREAKDOWN = [
  { label: "Cow", pct: 28, color: "#7C6CF0" },
  { label: "Fish", pct: 20, color: "#3FBF9F" },
  { label: "Vegetables", pct: 14, color: "#F5C15B" },
  { label: "Fruits", pct: 12, color: "#F0883E" },
  { label: "Dairy", pct: 18, color: "#3B9FF0" },
  { label: "Poultry", pct: 8, color: "#25B08B" },
];

const TOP_PRODUCTS = [
  { name: "Quran (Arabic Text)", sub: "120 units sold", value: "$24,000" },
  { name: "Islamic Books (Hadith, Tafsir)", sub: "65 units sold", value: "$19,500" },
  { name: "Attar (Non-alcoholic Perfume)", sub: "70 units sold", value: "$10,500" },
  { name: "Hijab & Islamic Clothing", sub: "55 units sold", value: "$22,000" },
];

const LOW_STOCK = [
  { name: "iPhone 14 Pro", sub: "Reorder level: 10", tag: "5 left", tone: "danger" },
  { name: "AirPods Pro", sub: "Reorder level: 15", tag: "3 left", tone: "danger" },
  { name: "Apple Watch Series 8", sub: "Reorder level: 12", tag: "7 left", tone: "danger" },
];

const RECENT_ORDERS = [
  { id: "ORD-001", name: "John Doe", time: "2 min ago", amount: "$1299", status: "Completed", tone: "success" },
  { id: "ORD-002", name: "Jane Smith", time: "15 min ago", amount: "$899", status: "Processing", tone: "warning" },
  { id: "ORD-003", name: "Mike Johnson", time: "1 hour ago", amount: "$2499", status: "Shipped", tone: "info" },
  { id: "ORD-004", name: "Sarah Wilson", time: "2 hours ago", amount: "$599", status: "Pending", tone: "warning" },
];

const NOTIFICATIONS = [
  { text: "New order #12345 received", time: "5 min ago", tone: "info" },
  { text: "Payment overdue for Invoice #INV-001", time: "1 hour ago", tone: "danger" },
  { text: "Inventory restocked successfully", time: "2 hours ago", tone: "success" },
  { text: "Server maintenance scheduled for tonight", time: "3 hours ago", tone: "info" },
];

const TONE_COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  success: { bg: "#DCFCE7", text: "#16A34A", dot: "#16A34A" },
  warning: { bg: "#FEF3C7", text: "#B45309", dot: "#F59E0B" },
  info: { bg: "#DBEAFE", text: "#2563EB", dot: "#3B82F6" },
  danger: { bg: "#FEE2E2", text: "#DC2626", dot: "#DC2626" },
};

export default function DashboardScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState("this_month");

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(PERIOD_KEY);
        if (saved) setPeriod(saved);
      } catch (e) {
        // ignore cache errors, fall back to default
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const onChangePeriod = async (value: string) => {
    setPeriod(value);
    try {
      await AsyncStorage.setItem(PERIOD_KEY, value);
    } catch (e) {
      Alert.alert("Couldn't save preference", "Your period filter will reset next time.");
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  const maxTrend = Math.max(...SALES_TREND.map((p) => p.value));

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.logoBox}>
            <Ionicons name="grid" size={18} color="#FFFFFF" />
          </View>
          <ThemedText style={styles.headerTitle}>Dashboard</ThemedText>
        </View>
        <TouchableOpacity
          style={styles.avatar}
          onPress={() => router.push("/profile")}
        >
          <ThemedText style={styles.avatarText}>BH</ThemedText>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <ThemedText style={styles.title}>Dashboard</ThemedText>
        <ThemedText style={styles.subtitle}>
         {" Welcome back! Here's what's happening with your store today."}
        </ThemedText>

        {/* Period filter */}
        <View style={styles.pickerWrap}>
          <Ionicons name="calendar-outline" size={16} color="#6B7280" />
          <Picker
            selectedValue={period}
            onValueChange={onChangePeriod}
            style={styles.picker}
            dropdownIconColor="#6B7280"
          >
            <Picker.Item label="Today" value="today" />
            <Picker.Item label="This Week" value="this_week" />
            <Picker.Item label="This Month" value="this_month" />
            <Picker.Item label="This Year" value="this_year" />
          </Picker>
        </View>

        {/* Stat cards */}
        <View style={styles.statsGrid}>
          {STATS.map((s) => (
            <View key={s.id} style={styles.statCard}>
              <View style={styles.statCardTop}>
                <ThemedText style={styles.statLabel}>{s.label}</ThemedText>
                <View style={[styles.iconCircle, { backgroundColor: s.color + "1A" }]}>
                  <Ionicons name={s.icon as any} size={16} color={s.color} />
                </View>
              </View>
              <ThemedText style={styles.statValue}>{s.value}</ThemedText>
              <View style={styles.deltaRow}>
                <Ionicons
                  name={s.positive ? "arrow-up" : "arrow-down"}
                  size={12}
                  color={s.positive ? "#16A34A" : "#DC2626"}
                />
                <ThemedText
                  style={[
                    styles.deltaText,
                    { color: s.positive ? "#16A34A" : "#DC2626" },
                  ]}
                >
                  {s.delta}
                </ThemedText>
              </View>
            </View>
          ))}
        </View>

        {/* Sales Summary */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="bar-chart-outline" size={18} color="#4F46E5" />
            <View style={{ marginLeft: 8 }}>
              <ThemedText style={styles.cardTitle}>Sales Summary</ThemedText>
              <ThemedText style={styles.cardSubtitle}>Monthly sales performance</ThemedText>
            </View>
          </View>
          <View style={styles.trendRow}>
            {SALES_TREND.map((p) => (
              <View key={p.label} style={styles.trendBarWrap}>
                <View
                  style={[
                    styles.trendBar,
                    { height: `${(p.value / maxTrend) * 100}%` },
                  ]}
                />
                <ThemedText style={styles.trendLabel}>{p.label}</ThemedText>
              </View>
            ))}
          </View>
        </View>

        {/* Purchase distribution */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="pie-chart-outline" size={18} color="#4F46E5" />
            <View style={{ marginLeft: 8 }}>
              <ThemedText style={styles.cardTitle}>Purchase Summary</ThemedText>
              <ThemedText style={styles.cardSubtitle}>Distribution by category</ThemedText>
            </View>
          </View>
          {CATEGORY_BREAKDOWN.map((c) => (
            <View key={c.label} style={styles.legendRow}>
              <View style={[styles.legendDot, { backgroundColor: c.color }]} />
              <ThemedText style={styles.legendLabel}>{c.label}</ThemedText>
              <View style={styles.legendBarTrack}>
                <View
                  style={[
                    styles.legendBarFill,
                    { width: `${c.pct * 2}%`, backgroundColor: c.color },
                  ]}
                />
              </View>
              <ThemedText style={styles.legendPct}>{c.pct}%</ThemedText>
            </View>
          ))}
        </View>

        {/* Mini metrics */}
        <View style={styles.statsGrid}>
          <View style={styles.miniCard}>
            <ThemedText style={styles.statLabel}>Total Employees</ThemedText>
            <ThemedText style={styles.statValue}>145</ThemedText>
            <ThemedText style={styles.miniHint}>+5 new hires this month</ThemedText>
          </View>
          <View style={styles.miniCard}>
            <ThemedText style={styles.statLabel}>Attendance Today</ThemedText>
            <ThemedText style={styles.statValue}>138/145</ThemedText>
            <ThemedText style={styles.miniHint}>95.2% attendance rate</ThemedText>
          </View>
          <View style={styles.miniCard}>
            <ThemedText style={styles.statLabel}>Monthly Income</ThemedText>
            <ThemedText style={[styles.statValue, { color: "#16A34A" }]}>$125,400</ThemedText>
            <ThemedText style={styles.miniHint}>+18.2% from last month</ThemedText>
          </View>
          <View style={styles.miniCard}>
            <ThemedText style={styles.statLabel}>Monthly Expense</ThemedText>
            <ThemedText style={[styles.statValue, { color: "#DC2626" }]}>$78,200</ThemedText>
            <ThemedText style={styles.miniHint}>Net Profit: $47,200</ThemedText>
          </View>
        </View>

        {/* Top Products */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="cube-outline" size={18} color="#4F46E5" />
            <View style={{ marginLeft: 8 }}>
              <ThemedText style={styles.cardTitle}>Top Products</ThemedText>
              <ThemedText style={styles.cardSubtitle}>Best performing this month</ThemedText>
            </View>
          </View>
          {TOP_PRODUCTS.map((p) => (
            <View key={p.name} style={styles.listRow}>
              <View style={{ flex: 1 }}>
                <ThemedText style={styles.listTitle}>{p.name}</ThemedText>
                <ThemedText style={styles.listSub}>{p.sub}</ThemedText>
              </View>
              <ThemedText style={styles.listValue}>{p.value}</ThemedText>
            </View>
          ))}
        </View>

        {/* Low Stock */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />
            <View style={{ marginLeft: 8 }}>
              <ThemedText style={styles.cardTitle}>Low Stock Alerts</ThemedText>
              <ThemedText style={styles.cardSubtitle}>Products that need restocking</ThemedText>
            </View>
          </View>
          {LOW_STOCK.map((p) => {
            const tone = TONE_COLORS[p.tone];
            return (
              <View key={p.name} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <ThemedText style={styles.listTitle}>{p.name}</ThemedText>
                  <ThemedText style={styles.listSub}>{p.sub}</ThemedText>
                </View>
                <View style={[styles.pill, { backgroundColor: tone.bg }]}>
                  <ThemedText style={[styles.pillText, { color: tone.text }]}>
                    {p.tag}
                  </ThemedText>
                </View>
              </View>
            );
          })}
        </View>

        {/* Recent Orders */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="receipt-outline" size={18} color="#16A34A" />
            <View style={{ marginLeft: 8 }}>
              <ThemedText style={styles.cardTitle}>Recent Orders</ThemedText>
              <ThemedText style={styles.cardSubtitle}>Latest customer orders</ThemedText>
            </View>
          </View>
          {RECENT_ORDERS.map((o) => {
            const tone = TONE_COLORS[o.tone];
            return (
              <View key={o.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <ThemedText style={styles.listTitle}>{o.id}</ThemedText>
                  <ThemedText style={styles.listSub}>{o.name} · {o.time}</ThemedText>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <ThemedText style={styles.listValue}>{o.amount}</ThemedText>
                  <View style={[styles.pill, { backgroundColor: tone.bg, marginTop: 4 }]}>
                    <ThemedText style={[styles.pillText, { color: tone.text }]}>
                      {o.status}
                    </ThemedText>
                  </View>
                </View>
              </View>
            );
          })}
        </View>

        {/* Notifications */}
        <View style={[styles.card, { marginBottom: 24 }]}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="notifications-outline" size={18} color="#4F46E5" />
            <View style={{ marginLeft: 8 }}>
              <ThemedText style={styles.cardTitle}>Notifications</ThemedText>
              <ThemedText style={styles.cardSubtitle}>Recent alerts and updates</ThemedText>
            </View>
          </View>
          {NOTIFICATIONS.map((n, idx) => {
            const tone = TONE_COLORS[n.tone];
            return (
              <View key={idx} style={styles.notifRow}>
                <View style={[styles.notifDot, { backgroundColor: tone.dot }]} />
                <View style={{ flex: 1 }}>
                  <ThemedText style={styles.listTitle}>{n.text}</ThemedText>
                  <ThemedText style={styles.listSub}>{n.time}</ThemedText>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F3F4F6" },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 54,
    paddingBottom: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  headerLeft: { flexDirection: "row", alignItems: "center" },
  logoBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: "#4F46E5",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  headerTitle: { fontSize: 17, fontWeight: "700" },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 13, fontWeight: "700", color: "#4F46E5" },
  scroll: { flex: 1 },
  scrollContent: { padding: 16 },
  title: { fontSize: 24, fontWeight: "800", marginBottom: 2 },
  subtitle: { fontSize: 13, color: "#6B7280", marginBottom: 12 },
  pickerWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingLeft: 10,
    marginBottom: 16,
  },
  picker: { flex: 1, height: 44 },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  statCard: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#F0F0F0",
  },
  miniCard: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#F0F0F0",
  },
  miniHint: { fontSize: 11, color: "#9CA3AF", marginTop: 4 },
  statCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  statLabel: { fontSize: 12, color: "#6B7280", fontWeight: "500" },
  iconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  statValue: { fontSize: 19, fontWeight: "800", marginBottom: 4 },
  deltaRow: { flexDirection: "row", alignItems: "center" },
  deltaText: { fontSize: 11, marginLeft: 4, fontWeight: "500" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#F0F0F0",
  },
  cardHeaderRow: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  cardTitle: { fontSize: 15, fontWeight: "700" },
  cardSubtitle: { fontSize: 11, color: "#9CA3AF", marginTop: 1 },
  trendRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: 130,
    justifyContent: "space-between",
  },
  trendBarWrap: { flex: 1, alignItems: "center", height: "100%", justifyContent: "flex-end" },
  trendBar: {
    width: 14,
    borderRadius: 6,
    backgroundColor: "#4F46E5",
    minHeight: 6,
  },
  trendLabel: { fontSize: 10, color: "#9CA3AF", marginTop: 6 },
  legendRow: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  legendDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  legendLabel: { fontSize: 12, color: "#374151", width: 74 },
  legendBarTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#F3F4F6",
    marginHorizontal: 8,
    overflow: "hidden",
  },
  legendBarFill: { height: "100%", borderRadius: 3 },
  legendPct: { fontSize: 11, color: "#6B7280", width: 32, textAlign: "right" },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  listTitle: { fontSize: 13, fontWeight: "600", color: "#111827" },
  listSub: { fontSize: 11, color: "#9CA3AF", marginTop: 2 },
  listValue: { fontSize: 13, fontWeight: "700", color: "#111827" },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontSize: 10, fontWeight: "700" },
  notifRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  notifDot: { width: 6, height: 6, borderRadius: 3, marginTop: 6, marginRight: 10 },
});