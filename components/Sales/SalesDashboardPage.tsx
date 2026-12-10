import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { salesRequest } from "../../lib/salesApi";

type AnyRecord = Record<string, any>;
const unwrap = (value: any): AnyRecord => {
  if (!value || typeof value !== "object") return {};
  const nested = value.data ?? value.Data ?? value.result ?? value.Result;
  return nested && typeof nested === "object" && !Array.isArray(nested) ? nested : value;
};
const pick = (row: AnyRecord, names: string[], fallback: any = 0) => {
  for (const name of names) if (row[name] !== undefined && row[name] !== null) return row[name];
  return fallback;
};
const money = (n: any) => Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function SalesDashboardPage() {
  const [data, setData] = useState<AnyRecord>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setLoading(true); setError(""); setData(unwrap(await salesRequest("/api/sales/dashboard"))); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to load dashboard"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };
  const cards = [
    ["Sales this month", pick(data, ["salesThisMonth", "SalesThisMonth"]), "trending-up", "#1976d2"],
    ["Received this month", pick(data, ["receiptsThisMonth", "ReceiptsThisMonth"]), "wallet-outline", "#15803d"],
    ["Total receivable", pick(data, ["totalReceivable", "TotalReceivable"]), "card-outline", "#7c3aed"],
    ["Overdue amount", pick(data, ["overdueReceivable", "OverdueReceivable"]), "warning-outline", "#c2410c"],
    ["Last month sales", pick(data, ["salesLastMonth", "SalesLastMonth"]), "calendar-outline", "#0369a1"],
    ["Overdue invoices", pick(data, ["overdueInvoices", "OverdueInvoices"]), "alert-circle-outline", "#be123c"],
  ];
  const top = (pick(data, ["topCustomers", "TopCustomers"], []) || []) as AnyRecord[];
  const monthly = (pick(data, ["monthlySales", "MonthlySales"], []) || []) as AnyRecord[];
  const maxMonthly = Math.max(1, ...monthly.map((r) => Number(pick(r, ["netSales", "NetSales", "totalAmount", "TotalAmount"], 0))));

  return (
    <ScrollView style={styles.safe} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={["#1976d2"]} />}>
      <View style={styles.header}>
        <View style={styles.icon}><Ionicons name="speedometer-outline" size={25} color="#fff" /></View>
        <View style={{ flex: 1 }}><Text style={styles.title}>Sales Dashboard</Text><Text style={styles.subtitle}>Sales, receivables and open document overview</Text></View>
        <TouchableOpacity onPress={refresh}><Ionicons name="refresh-outline" size={21} color="#fff" /></TouchableOpacity>
      </View>
      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#1976d2" /><Text style={styles.muted}>Loading dashboard...</Text></View>
      ) : error ? (
        <View style={styles.error}><Text style={styles.errorText}>{error}</Text><TouchableOpacity onPress={load}><Text style={styles.retry}>Retry</Text></TouchableOpacity></View>
      ) : (
        <View style={styles.content}>
          <View style={styles.grid}>
            {cards.map(([label, amount, icon, color]) => (
              <View key={String(label)} style={styles.card}>
                <View style={[styles.cardIcon, { backgroundColor: `${color}18` }]}><Ionicons name={icon as any} size={19} color={color as string} /></View>
                <Text style={styles.cardLabel}>{label}</Text>
                <Text style={[styles.cardValue, { color: color as string }]}>{label === "Overdue invoices" ? String(amount) : money(amount)}</Text>
              </View>
            ))}
          </View>
          <View style={styles.pipeline}><Text style={styles.sectionTitle}>Open pipeline</Text>
            {[["Open quotations", "openQuotations", "OpenQuotations"], ["Orders to fulfil", "openOrders", "OpenOrders"], ["Draft invoices", "draftInvoices", "DraftInvoices"]].map(([label, lower, upper]) => <View key={label} style={styles.pipelineRow}><Text style={styles.pipelineLabel}>{label}</Text><Text style={styles.pipelineValue}>{pick(data, [lower, upper])}</Text></View>)}
          </View>
          <View style={styles.panel}><Text style={styles.sectionTitle}>12-month net sales</Text>
            {monthly.length ? monthly.map((row, i) => {
              const amount = Number(pick(row, ["netSales", "NetSales", "totalAmount", "TotalAmount"], 0));
              const name = String(pick(row, ["groupName", "GroupName", "groupKey", "GroupKey", "month", "Month"], `Month ${i + 1}`));
              return <View key={`${i}-${name}`} style={styles.barRow}><Text style={styles.barLabel}>{name}</Text><View style={styles.track}><View style={[styles.bar, { width: `${Math.max(2, amount / maxMonthly * 100)}%` }]} /></View><Text style={styles.barAmount}>{money(amount)}</Text></View>;
            }) : <Text style={styles.muted}>No monthly sales data returned.</Text>}
          </View>
          <View style={styles.panel}><Text style={styles.sectionTitle}>Top customers</Text>
            {top.length ? top.slice(0, 5).map((row, i) => {
              const name = pick(row, ["customerName", "CustomerName", "groupName", "GroupName"], "Customer");
              return <View key={`${i}-${name}`} style={styles.customerRow}><View style={styles.rank}><Text style={styles.rankText}>{i + 1}</Text></View><View style={{ flex: 1 }}><Text style={styles.customerName}>{name}</Text><Text style={styles.muted}>{pick(row, ["documentCount", "DocumentCount"], 0)} documents</Text></View><Text style={styles.customerAmount}>{money(pick(row, ["netSales", "NetSales", "totalAmount", "TotalAmount"], 0))}</Text></View>;
            }) : <Text style={styles.muted}>No top customer data returned.</Text>}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f5f7fb" }, header: { backgroundColor: "#1565c0", padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }, icon: { width: 44, height: 44, borderRadius: 12, backgroundColor: "rgba(255,255,255,.16)", alignItems: "center", justifyContent: "center" }, title: { color: "#fff", fontSize: 21, fontWeight: "800" }, subtitle: { color: "#d6eaff", fontSize: 12, marginTop: 3 }, content: { padding: 14, paddingBottom: 32 }, grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 }, card: { width: "48.5%", backgroundColor: "#fff", borderRadius: 11, borderWidth: 1, borderColor: "#e2e9f1", padding: 12 }, cardIcon: { width: 34, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center", marginBottom: 8 }, cardLabel: { color: "#71839a", fontSize: 11 }, cardValue: { fontSize: 17, fontWeight: "800", marginTop: 4 }, pipeline: { backgroundColor: "#fff", borderRadius: 11, borderWidth: 1, borderColor: "#e2e9f1", padding: 14, marginTop: 12 }, pipelineRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: "#edf1f5" }, pipelineLabel: { color: "#526b88", fontSize: 13 }, pipelineValue: { color: "#193451", fontWeight: "800" }, panel: { backgroundColor: "#fff", borderRadius: 11, borderWidth: 1, borderColor: "#e2e9f1", padding: 14, marginTop: 12 }, sectionTitle: { color: "#193451", fontSize: 16, fontWeight: "800", marginBottom: 10 }, barRow: { flexDirection: "row", alignItems: "center", gap: 7, marginVertical: 6 }, barLabel: { width: 58, color: "#71839a", fontSize: 10 }, track: { flex: 1, height: 9, backgroundColor: "#edf2f7", borderRadius: 5, overflow: "hidden" }, bar: { height: "100%", backgroundColor: "#1976d2", borderRadius: 5 }, barAmount: { width: 68, textAlign: "right", color: "#526b88", fontSize: 10 }, customerRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: "#edf1f5" }, rank: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#e8f3ff", alignItems: "center", justifyContent: "center" }, rankText: { color: "#1261a6", fontWeight: "800" }, customerName: { color: "#193451", fontWeight: "700" }, customerAmount: { color: "#15803d", fontWeight: "800" }, muted: { color: "#71839a", fontSize: 12 }, center: { alignItems: "center", padding: 50, gap: 10 }, error: { margin: 16, padding: 14, backgroundColor: "#fff1ef", borderRadius: 10, flexDirection: "row", justifyContent: "space-between" }, errorText: { color: "#b42318", flex: 1 }, retry: { color: "#b42318", fontWeight: "800" }
});
