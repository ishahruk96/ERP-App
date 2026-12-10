import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

const API_BASE_URL = "http://erp.byteheart.com";

type Props = {
  title: string;
  description?: string;
  endpoint?: string;
  comingSoon?: boolean;
};

function unwrap(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.Data)) return payload.Data;
  if (Array.isArray(payload?.data)) return payload.data;
  if (payload && typeof payload === "object") return [payload];
  return [];
}

export default function ModuleStatusScreen({ title, description, endpoint, comingSoon }: Props) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(!comingSoon);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (comingSoon || !endpoint) return;
    setError("");
    try {
      const token = await AsyncStorage.getItem("token") || await AsyncStorage.getItem("user_token");
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.Message || payload?.message || `Request failed (${response.status})`);
      setRows(unwrap(payload));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [comingSoon, endpoint]);

  useEffect(() => { load(); }, [load]);

  if (comingSoon) {
    return (
      <View style={styles.center}>
        <Text style={styles.icon}>◌</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.comingSoon}>Coming soon</Text>
        <Text style={styles.description}>{description || "This page is not available through the MVC API yet."}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
      <Text style={styles.title}>{title}</Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}
      {loading ? <ActivityIndicator size="large" color="#1565c0" style={styles.loader} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!loading && !error && rows.length === 0 ? <Text style={styles.empty}>No data returned by the API.</Text> : null}
      {rows.map((row, index) => (
        <View key={String(row?.id ?? row?.ID ?? row?.Id ?? index)} style={styles.card}>
          {Object.entries(row || {}).slice(0, 12).map(([key, value]) => (
            <View key={key} style={styles.field}>
              <Text style={styles.label}>{key}</Text>
              <Text style={styles.value}>{typeof value === "object" ? JSON.stringify(value) : String(value ?? "-")}</Text>
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f7f8fa" },
  content: { padding: 18, paddingBottom: 40 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, backgroundColor: "#f7f8fa" },
  icon: { fontSize: 52, color: "#1565c0", marginBottom: 12 },
  title: { fontSize: 24, fontWeight: "800", color: "#172033", marginBottom: 6 },
  comingSoon: { fontSize: 20, fontWeight: "700", color: "#1565c0", marginVertical: 8 },
  description: { fontSize: 14, color: "#6b7280", lineHeight: 21, textAlign: "center" },
  loader: { marginTop: 32 },
  error: { marginTop: 22, color: "#b91c1c", backgroundColor: "#fee2e2", padding: 12, borderRadius: 8 },
  empty: { marginTop: 24, color: "#6b7280" },
  card: { backgroundColor: "#fff", borderRadius: 10, padding: 14, marginTop: 14, borderWidth: 1, borderColor: "#e5e7eb" },
  field: { marginBottom: 9 },
  label: { fontSize: 11, color: "#6b7280", textTransform: "uppercase", fontWeight: "700" },
  value: { marginTop: 2, fontSize: 14, color: "#172033" },
});
