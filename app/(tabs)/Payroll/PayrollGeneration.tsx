import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

// ============================
// API CONFIG
// ============================
const BASE = "http://erp.byteheart.com/api";
const PERIODS_URL = `${BASE}/payroll/periods`;
const EMPLOYEES_URL = `${BASE}/hr/employees`;
const GENERATE_URL = `${BASE}/payroll/generate`;
const REGENERATE_URL = (periodId: number) =>
  `${BASE}/payroll/regenerate/${periodId}`;
const LOCK_PERIOD_URL = (periodId: number) =>
  `${BASE}/payroll/lock-period/${periodId}`;
const REFRESH_TOKEN_URL = `${BASE}/auth/refresh-token`;

const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

// ============================
// TYPES
// ============================
type PayrollPeriod = {
  PeriodId: number;
  Name: string;
  StartDate: string;
  EndDate: string;
  Status: string;
  IsLocked: boolean;
};

type Employee = {
  EmployeeID: number;
  EmployeeCode: string;
  FirstName: string;
  LastName: string;
  IsActive: boolean;
  DepartmentName?: string;
};

type GenerateResult = {
  Success: boolean;
  Message: string;
  GeneratedCount: number;
  FailedCount: number;
  Errors: any[];
  PeriodId: number;
};

// ============================
// HELPERS
// ============================
const formatDate = (s?: string) => {
  if (!s) return "-";
  try {
    const d = new Date(s);
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "2-digit",
    });
  } catch {
    return "-";
  }
};

// ============================
// MAIN COMPONENT
// ============================
const PayrollGenerationScreen = () => {
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Selections
  const [selectedPeriod, setSelectedPeriod] = useState<PayrollPeriod | null>(null);
  const [selectedEmpIds, setSelectedEmpIds] = useState<number[]>([]);

  // Search
  const [empSearch, setEmpSearch] = useState("");

  // Result
  const [generateResult, setGenerateResult] = useState<GenerateResult | null>(null);
  const [showResultModal, setShowResultModal] = useState(false);
  const [resultTitle, setResultTitle] = useState("Result");
  const [resultMessage, setResultMessage] = useState("");
  const [resultSuccess, setResultSuccess] = useState(true);

  // Pickers
  type PickerType = "period" | null;
  const [pickerType, setPickerType] = useState<PickerType>(null);
  const [showEmpModal, setShowEmpModal] = useState(false);

  // ============================
  // TOKEN
  // ============================
  const getToken = async (): Promise<string | null> => {
    try {
      let token = await AsyncStorage.getItem(TOKEN_KEY);
      if (!token) token = await AsyncStorage.getItem("user_token");
      return token;
    } catch {
      return null;
    }
  };

  const getRefreshToken = async (): Promise<string | null> => {
    try {
      return await AsyncStorage.getItem(REFRESH_TOKEN_KEY);
    } catch {
      return null;
    }
  };

  const saveToken = async (newToken: string) => {
    try {
      await AsyncStorage.setItem(TOKEN_KEY, newToken);
      await AsyncStorage.setItem("user_token", newToken);
      return true;
    } catch {
      return false;
    }
  };

  const refreshAccessToken = async (): Promise<string | null> => {
    try {
      const rt = await getRefreshToken();
      if (!rt) return null;
      const res = await fetch(REFRESH_TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ RefreshToken: rt }),
      });
      const data = await res.json();
      if (res.ok && (data.Success || data.success)) {
        const newTok = data.Token || data.token;
        if (newTok) {
          await saveToken(newTok);
          if (data.RefreshToken || data.refreshToken) {
            await AsyncStorage.setItem(
              REFRESH_TOKEN_KEY,
              data.RefreshToken || data.refreshToken
            );
          }
          return newTok;
        }
      }
      return null;
    } catch {
      return null;
    }
  };

  const getHeaders = async (): Promise<Record<string, string>> => {
    const token = await getToken();
    if (!token) throw new Error("No token found in AsyncStorage");
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  };

  const apiCall = async (
    url: string,
    options: RequestInit = {}
  ): Promise<Response> => {
    const headers = await getHeaders();
    let response = await fetch(url, {
      ...options,
      headers: { ...headers, ...(options.headers || {}) },
    });
    if (response.status === 401) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        const retryHeaders = await getHeaders();
        response = await fetch(url, {
          ...options,
          headers: { ...retryHeaders, ...(options.headers || {}) },
        });
      } else {
        Alert.alert("Session Expired", "Please login again.");
      }
    }
    return response;
  };

  const normalizeList = (data: any): any[] => {
    if (Array.isArray(data)) return data;
    if (data?.Data && Array.isArray(data.Data)) return data.Data;
    if (data?.data && Array.isArray(data.data)) return data.data;
    if (data?.Items && Array.isArray(data.Items)) return data.Items;
    if (data?.items && Array.isArray(data.items)) return data.items;
    return [];
  };

  // ============================
  // LOAD PERIODS
  // ============================
  const loadPeriods = useCallback(async () => {
    try {
      const res = await apiCall(PERIODS_URL, { method: "GET" });
      if (!res.ok) return;
      const data = await res.json();
      const list = normalizeList(data);
      list.sort((a, b) => (b.PeriodId || 0) - (a.PeriodId || 0));
      setPeriods(list);
    } catch (err) {
      console.log("loadPeriods error:", err);
    }
  }, []);

  // ============================
  // LOAD EMPLOYEES
  // ============================
  const loadEmployees = useCallback(async () => {
    try {
      const res = await apiCall(EMPLOYEES_URL, { method: "GET" });
      if (!res.ok) return;
      const data = await res.json();
      const list = normalizeList(data);
      list.sort((a, b) => (a.EmployeeID || 0) - (b.EmployeeID || 0));
      setEmployees(list);
    } catch (err) {
      console.log("loadEmployees error:", err);
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await Promise.all([loadPeriods(), loadEmployees()]);
      setLoading(false);
    })();
  }, [loadPeriods, loadEmployees]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadPeriods(), loadEmployees()]);
    setRefreshing(false);
  }, [loadPeriods, loadEmployees]);

  // ============================
  // EMPLOYEE SELECTION
  // ============================
  const filteredEmployees = employees.filter((e) => {
    const s = empSearch.toLowerCase();
    return (
      e.FirstName?.toLowerCase().includes(s) ||
      e.LastName?.toLowerCase().includes(s) ||
      e.EmployeeCode?.toLowerCase().includes(s)
    );
  });

  const toggleEmp = (id: number) => {
    setSelectedEmpIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const isAllSelected =
    filteredEmployees.length > 0 &&
    filteredEmployees.every((e) => selectedEmpIds.includes(e.EmployeeID));

  const toggleAll = () => {
    if (isAllSelected) {
      // Unselect all filtered
      setSelectedEmpIds((prev) =>
        prev.filter((id) => !filteredEmployees.some((e) => e.EmployeeID === id))
      );
    } else {
      // Select all filtered
      const ids = filteredEmployees.map((e) => e.EmployeeID);
      setSelectedEmpIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const getEmpName = (id: number) => {
    const e = employees.find((x) => x.EmployeeID === id);
    if (!e) return `#${id}`;
    return `${e.FirstName || ""} ${e.LastName || ""}`.trim();
  };

  // ============================
  // GENERATE PAYROLL
  // ============================
  const generatePayroll = async () => {
    if (!selectedPeriod) {
      Alert.alert("Validation", "Please select a payroll period.");
      return;
    }
    if (selectedEmpIds.length === 0) {
      Alert.alert("Validation", "Please select at least one employee.");
      return;
    }

    const body = {
      PeriodId: selectedPeriod.PeriodId,
      EmployeeID: selectedEmpIds,
    };

    try {
      setLoading(true);
      console.log("📤 POST generate body:", JSON.stringify(body));
      const res = await apiCall(GENERATE_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });
      const txt = await res.text();
      console.log("📥 Response:", res.status, txt);

      let json: any = null;
      try {
        json = JSON.parse(txt);
      } catch {}

      const data = json?.Data || json?.data || json;
      const success = json?.Success === true || data?.Success === true;
      const message =
        data?.Message || json?.Message || json?.message || "Unknown response";

      if (success) {
        setGenerateResult({
          Success: true,
          Message: message,
          GeneratedCount: data?.GeneratedCount || 0,
          FailedCount: data?.FailedCount || 0,
          Errors: data?.Errors || [],
          PeriodId: data?.PeriodId || selectedPeriod.PeriodId,
        });
        setResultTitle("Generation Successful");
        setResultMessage(message);
        setResultSuccess(true);
        setShowResultModal(true);
        await loadPeriods();
      } else {
        setGenerateResult({
          Success: false,
          Message: message,
          GeneratedCount: data?.GeneratedCount || 0,
          FailedCount: data?.FailedCount || 0,
          Errors: data?.Errors || [],
          PeriodId: data?.PeriodId || selectedPeriod.PeriodId,
        });
        setResultTitle("Generation Failed");
        setResultMessage(message);
        setResultSuccess(false);
        setShowResultModal(true);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to generate payroll.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // REGENERATE PAYROLL
  // ============================
  const regeneratePayroll = () => {
    if (!selectedPeriod) {
      Alert.alert("Validation", "Please select a payroll period.");
      return;
    }
    Alert.alert(
      "Regenerate Payroll",
      `Regenerate payroll for "${selectedPeriod.Name}"?\n\nThis will replace existing generated payroll for this period.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Regenerate",
          style: "destructive",
          onPress: async () => {
            try {
              setLoading(true);
              const url = REGENERATE_URL(selectedPeriod.PeriodId);
              console.log("📤 POST regenerate:", url);
              const res = await apiCall(url, { method: "POST" });
              const txt = await res.text();
              console.log("📥 Response:", res.status, txt);

              let json: any = null;
              try {
                json = JSON.parse(txt);
              } catch {}

              const success = json?.Success === true;
              const message =
                json?.Message || json?.message || "Unknown response";

              setResultTitle(success ? "Regenerate Successful" : "Regenerate Failed");
              setResultMessage(message);
              setResultSuccess(success);
              setGenerateResult(null);
              setShowResultModal(true);

              if (success) await loadPeriods();
            } catch (err: any) {
              Alert.alert("Error", err?.message || "Unable to regenerate.");
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  // ============================
  // LOCK PERIOD
  // ============================
  const lockPeriod = () => {
    if (!selectedPeriod) {
      Alert.alert("Validation", "Please select a payroll period.");
      return;
    }
    Alert.alert(
      "Lock Payroll Period",
      `Lock "${selectedPeriod.Name}"?\n\nNo further changes will be allowed.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Lock",
          style: "destructive",
          onPress: async () => {
            try {
              setLoading(true);
              const url = LOCK_PERIOD_URL(selectedPeriod.PeriodId);
              console.log("📤 POST lock-period:", url);
              const res = await apiCall(url, { method: "POST" });
              const txt = await res.text();
              console.log("📥 Response:", res.status, txt);

              let json: any = null;
              try {
                json = JSON.parse(txt);
              } catch {}

              const success = json?.Success === true;
              const message =
                json?.Message || json?.message || "Unknown response";

              setResultTitle(success ? "Period Locked" : "Lock Failed");
              setResultMessage(message);
              setResultSuccess(success);
              setGenerateResult(null);
              setShowResultModal(true);

              if (success) await loadPeriods();
            } catch (err: any) {
              Alert.alert("Error", err?.message || "Unable to lock period.");
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  // ============================
  // UI
  // ============================
  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>PAYROLL GENERATION</Text>
          <Text style={styles.subtitle}>Generate, regenerate & lock payroll</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        keyboardShouldPersistTaps="handled"
      >
        {/* STEP 1 — SELECT PERIOD */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.stepBadge}>
              <Text style={styles.stepBadgeText}>1</Text>
            </View>
            <Text style={styles.cardTitle}>Select Payroll Period</Text>
          </View>

          <TouchableOpacity
            style={styles.dropdownSelector}
            onPress={() => setPickerType("period")}
            activeOpacity={0.7}
          >
            <Text style={styles.dropdownText} numberOfLines={1}>
              {selectedPeriod
                ? `${selectedPeriod.Name} (${selectedPeriod.Status})`
                : "Select payroll period"}
            </Text>
            <Text style={styles.dropdownArrow}>▼</Text>
          </TouchableOpacity>

          {selectedPeriod && (
  <View style={styles.periodInfo}>
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>Period Name</Text>
      <Text style={styles.infoValue}>{selectedPeriod.Name}</Text>
    </View>
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>Date Range</Text>
      <Text style={styles.infoValue}>
        {formatDate(selectedPeriod.StartDate)} →{" "}
        {formatDate(selectedPeriod.EndDate)}
      </Text>
    </View>
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>Status</Text>
      <View
        style={[
          styles.statusBadge,
          selectedPeriod.IsLocked
            ? styles.badgeLocked
            : selectedPeriod.Status === "Generated"
            ? styles.badgeGenerated
            : selectedPeriod.Status === "Open"
            ? styles.badgeOpen
            : styles.badgeDraft,
        ]}
      >
        <Text style={styles.statusBadgeText}>
          {selectedPeriod.IsLocked ? "Locked" : selectedPeriod.Status}
        </Text>
      </View>
    </View>
  </View>
)}
        </View>

        {/* STEP 2 — SELECT EMPLOYEES */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.stepBadge}>
              <Text style={styles.stepBadgeText}>2</Text>
            </View>
            <Text style={styles.cardTitle}>Select Employees</Text>
            <TouchableOpacity
              style={styles.selectAllBtn}
              onPress={toggleAll}
            >
              <Text style={styles.selectAllText}>
                {isAllSelected ? "Unselect All" : "Select All"}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.empSelector}
            onPress={() => setShowEmpModal(true)}
            activeOpacity={0.7}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.empSelectorLabel}>Selected Employees</Text>
              <Text style={styles.empSelectorValue}>
                {selectedEmpIds.length > 0
                  ? `${selectedEmpIds.length} employee(s) selected`
                  : "Tap to select employees"}
              </Text>
            </View>
            <Text style={styles.dropdownArrow}>▼</Text>
          </TouchableOpacity>

          {selectedEmpIds.length > 0 && (
            <View style={styles.chipsWrap}>
              {selectedEmpIds.slice(0, 8).map((id) => (
                <View key={id} style={styles.chip}>
                  <Text style={styles.chipText}>{getEmpName(id)}</Text>
                  <TouchableOpacity onPress={() => toggleEmp(id)}>
                    <Text style={styles.chipRemove}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))}
              {selectedEmpIds.length > 8 && (
                <View style={styles.chip}>
                  <Text style={styles.chipText}>
                    +{selectedEmpIds.length - 8} more
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* STEP 3 — ACTIONS */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.stepBadge}>
              <Text style={styles.stepBadgeText}>3</Text>
            </View>
            <Text style={styles.cardTitle}>Actions</Text>
          </View>

          {/* Generate */}
          <TouchableOpacity
            style={[
              styles.actionBtn,
              styles.primaryBtn,
              (loading || !selectedPeriod || selectedEmpIds.length === 0) &&
                styles.disabledBtn,
            ]}
            onPress={generatePayroll}
            disabled={loading || !selectedPeriod || selectedEmpIds.length === 0}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Text style={styles.actionBtnIcon}>⚡</Text>
                <Text style={styles.primaryBtnText}>Generate Payroll</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Regenerate */}
          <TouchableOpacity
            style={[
              styles.actionBtn,
              styles.warnBtn,
              (loading || !selectedPeriod) && styles.disabledBtn,
            ]}
            onPress={regeneratePayroll}
            disabled={loading || !selectedPeriod}
          >
            <Text style={styles.actionBtnIcon}>🔄</Text>
            <Text style={styles.warnBtnText}>Regenerate Payroll</Text>
          </TouchableOpacity>

          {/* Lock */}
          <TouchableOpacity
            style={[
              styles.actionBtn,
              styles.dangerBtn,
              (loading || !selectedPeriod || selectedPeriod.IsLocked) &&
                styles.disabledBtn,
            ]}
            onPress={lockPeriod}
            disabled={loading || !selectedPeriod || selectedPeriod.IsLocked}
          >
            <Text style={styles.actionBtnIcon}>🔒</Text>
            <Text style={styles.dangerBtnText}>
              {selectedPeriod?.IsLocked ? "Period Locked" : "Lock Payroll Period"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* PERIOD PICKER MODAL */}
      <Modal
        visible={pickerType === "period"}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerType(null)}
      >
        <TouchableOpacity
          style={styles.pickerOverlay}
          activeOpacity={1}
          onPress={() => setPickerType(null)}
        >
          <View style={styles.pickerContent}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>Select Payroll Period</Text>
              <TouchableOpacity onPress={() => setPickerType(null)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={periods}
              keyExtractor={(item) => String(item.PeriodId)}
              style={styles.pickerList}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const selected = selectedPeriod?.PeriodId === item.PeriodId;
                return (
                  <TouchableOpacity
                    style={[
                      styles.pickerItem,
                      selected && styles.pickerItemSelected,
                    ]}
                    onPress={() => {
                      setSelectedPeriod(item);
                      setPickerType(null);
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.pickerItemText,
                          selected && styles.pickerItemActive,
                        ]}
                      >
                        {item.Name}
                      </Text>
                      <Text style={styles.pickerItemSub}>
                        {formatDate(item.StartDate)} → {formatDate(item.EndDate)}{" "}
                        • {item.Status}
                        {item.IsLocked ? " • Locked" : ""}
                      </Text>
                    </View>
                    {selected && <Text style={styles.pickerCheck}>✓</Text>}
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <View style={{ padding: 30, alignItems: "center" }}>
                  <Text style={{ color: "#9ca3af" }}>No periods available</Text>
                </View>
              }
            />
          </View>
        </TouchableOpacity>
      </Modal>

      {/* EMPLOYEE SELECT MODAL */}
      <Modal
        visible={showEmpModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEmpModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.empModal}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>Select Employees</Text>
              <TouchableOpacity onPress={() => setShowEmpModal(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Search + SelectAll */}
            <View style={styles.empToolbar}>
              <View style={styles.empSearchBox}>
                <TextInput
                  value={empSearch}
                  onChangeText={setEmpSearch}
                  placeholder="Search employee..."
                  placeholderTextColor="#9ca3af"
                  style={styles.empSearchInput}
                />
              </View>
              <TouchableOpacity
                style={styles.selectAllBtnSm}
                onPress={toggleAll}
              >
                <Text style={styles.selectAllTextSm}>
                  {isAllSelected ? "Unselect All" : "Select All"}
                </Text>
              </TouchableOpacity>
            </View>

            <FlatList
              data={filteredEmployees}
              keyExtractor={(item) => String(item.EmployeeID)}
              style={{ maxHeight: 420 }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const checked = selectedEmpIds.includes(item.EmployeeID);
                return (
                  <TouchableOpacity
                    style={styles.empRow}
                    onPress={() => toggleEmp(item.EmployeeID)}
                    activeOpacity={0.7}
                  >
                    <View
                      style={[styles.checkbox, checked && styles.checkboxOn]}
                    >
                      {checked && <Text style={styles.checkboxTick}>✓</Text>}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.empRowName}>
                        {`${item.FirstName || ""} ${item.LastName || ""}`.trim()}
                      </Text>
                      <Text style={styles.empRowSub}>
                        {item.EmployeeCode}
                        {item.DepartmentName ? ` • ${item.DepartmentName}` : ""}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <View style={{ padding: 30, alignItems: "center" }}>
                  <Text style={{ color: "#9ca3af" }}>No employees</Text>
                </View>
              }
            />

            <View style={styles.empModalFooter}>
              <Text style={styles.empSelectedCount}>
                {selectedEmpIds.length} selected
              </Text>
              <TouchableOpacity
                style={styles.doneBtn}
                onPress={() => setShowEmpModal(false)}
              >
                <Text style={styles.doneBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* RESULT MODAL */}
      <Modal
        visible={showResultModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowResultModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.resultModal}>
            <View style={styles.resultIconWrap}>
              <View
                style={[
                  styles.resultIconCircle,
                  resultSuccess ? styles.resultIconOk : styles.resultIconFail,
                ]}
              >
                <Text style={styles.resultIconText}>
                  {resultSuccess ? "✓" : "✕"}
                </Text>
              </View>
            </View>

            <Text style={styles.resultTitle}>{resultTitle}</Text>
            <Text style={styles.resultMessage}>{resultMessage}</Text>

            {generateResult && (
              <View style={styles.resultStats}>
                <View style={styles.resultStatItem}>
                  <Text style={styles.resultStatLabel}>Generated</Text>
                  <Text
                    style={[styles.resultStatValue, { color: "#16a34a" }]}
                  >
                    {generateResult.GeneratedCount}
                  </Text>
                </View>
                <View style={styles.resultStatDivider} />
                <View style={styles.resultStatItem}>
                  <Text style={styles.resultStatLabel}>Failed</Text>
                  <Text
                    style={[styles.resultStatValue, { color: "#dc2626" }]}
                  >
                    {generateResult.FailedCount}
                  </Text>
                </View>
                <View style={styles.resultStatDivider} />
                <View style={styles.resultStatItem}>
  <Text style={styles.resultStatLabel}>Period</Text>
  <Text style={styles.resultStatValue}>
    {periods.find(p => p.PeriodId === generateResult.PeriodId)?.Name || "-"}
  </Text>
</View>
              </View>
            )}

            {generateResult?.Errors && generateResult.Errors.length > 0 && (
              <ScrollView style={{ maxHeight: 140, marginTop: 12 }}>
                {generateResult.Errors.map((e, i) => (
                  <Text key={i} style={styles.resultErrText}>
                    • {typeof e === "string" ? e : JSON.stringify(e)}
                  </Text>
                ))}
              </ScrollView>
            )}

            <TouchableOpacity
              style={styles.resultCloseBtn}
              onPress={() => setShowResultModal(false)}
            >
              <Text style={styles.resultCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

// ============================
// STYLES
// ============================
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f7f8fa" },

  header: {
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  title: { fontSize: 22, fontWeight: "800", color: "#172033" },
  subtitle: { marginTop: 4, fontSize: 13, color: "#6b7280" },

  scrollContent: { padding: 12, paddingBottom: 60 },

  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#111827",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  stepBadgeText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  cardTitle: { fontSize: 16, fontWeight: "800", color: "#172033", flex: 1 },

  selectAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: "#111827",
  },
  selectAllText: { color: "#fff", fontSize: 11, fontWeight: "700" },

  dropdownSelector: {
    height: 46,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
  },
  dropdownText: { fontSize: 14, color: "#111827", flex: 1 },
  dropdownArrow: { fontSize: 12, color: "#6b7280", marginLeft: 8 },

  periodInfo: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#f3f4f6",
    paddingTop: 10,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 5,
  },
  infoLabel: { fontSize: 12, color: "#6b7280", fontWeight: "600" },
  infoValue: { fontSize: 13, color: "#111827", fontWeight: "600" },

  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusBadgeText: { fontSize: 11, fontWeight: "700", color: "#fff" },
  badgeOpen: { backgroundColor: "#16a34a" },
  badgeDraft: { backgroundColor: "#d97706" },
  badgeGenerated: { backgroundColor: "#4f46e5" },
  badgeLocked: { backgroundColor: "#374151" },

  empSelector: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
  },
  empSelectorLabel: { fontSize: 11, color: "#6b7280", fontWeight: "600" },
  empSelectorValue: { fontSize: 14, color: "#111827", fontWeight: "600", marginTop: 2 },

  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 6,
  },
  chipText: { fontSize: 11, color: "#1e40af", fontWeight: "600" },
  chipRemove: { fontSize: 12, color: "#1e40af", fontWeight: "800" },

  actionBtn: {
    minHeight: 52,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 10,
  },
  actionBtnIcon: { fontSize: 18 },
  primaryBtn: { backgroundColor: "#16a34a" },
  primaryBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  warnBtn: { backgroundColor: "#f59e0b" },
  warnBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  dangerBtn: { backgroundColor: "#dc2626" },
  dangerBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  disabledBtn: { opacity: 0.4 },

  // Picker
  pickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  pickerContent: {
    width: "100%",
    maxWidth: 460,
    maxHeight: "75%",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
  },
  pickerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  pickerTitle: { fontSize: 17, fontWeight: "800", color: "#172033" },
  closeText: { fontSize: 22, color: "#6b7280", padding: 3 },
  pickerList: { maxHeight: 450 },
  pickerItem: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 6,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f9fafb",
    borderWidth: 1,
    borderColor: "#f3f4f6",
  },
  pickerItemSelected: {
    backgroundColor: "#dcfce7",
    borderColor: "#86efac",
  },
  pickerItemText: { fontSize: 14, color: "#374151", fontWeight: "600" },
  pickerItemActive: { color: "#16a34a", fontWeight: "800" },
  pickerItemSub: { fontSize: 11, color: "#6b7280", marginTop: 3 },
  pickerCheck: { fontSize: 16, color: "#16a34a", fontWeight: "800" },

  // Employee modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 18,
  },
  empModal: {
    width: "100%",
    maxWidth: 520,
    maxHeight: "90%",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
  },
  empToolbar: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  empSearchBox: { flex: 1 },
  empSearchInput: {
    height: 40,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 13,
    color: "#111827",
    backgroundColor: "#fff",
  },
  selectAllBtnSm: {
    paddingHorizontal: 12,
    height: 40,
    justifyContent: "center",
    backgroundColor: "#111827",
    borderRadius: 8,
  },
  selectAllTextSm: { color: "#fff", fontSize: 12, fontWeight: "700" },

  empRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 8,
    marginBottom: 4,
    backgroundColor: "#f9fafb",
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: "#d1d5db",
    marginRight: 10,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
  },
  checkboxOn: { backgroundColor: "#16a34a", borderColor: "#16a34a" },
  checkboxTick: { color: "#fff", fontWeight: "900", fontSize: 13 },
  empRowName: { fontSize: 14, color: "#111827", fontWeight: "600" },
  empRowSub: { fontSize: 11, color: "#6b7280", marginTop: 2 },

  empModalFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
  },
  empSelectedCount: { fontSize: 13, color: "#374151", fontWeight: "600" },
  doneBtn: {
    backgroundColor: "#16a34a",
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 8,
  },
  doneBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },

  // Result modal
  resultModal: {
    width: "100%",
    maxWidth: 460,
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 22,
    alignItems: "center",
  },
  resultIconWrap: { marginBottom: 12 },
  resultIconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    justifyContent: "center",
    alignItems: "center",
  },
  resultIconOk: { backgroundColor: "#dcfce7" },
  resultIconFail: { backgroundColor: "#fee2e2" },
  resultIconText: { fontSize: 32, fontWeight: "900" },
  resultTitle: { fontSize: 19, fontWeight: "800", color: "#172033", marginBottom: 6 },
  resultMessage: {
    fontSize: 13,
    color: "#4b5563",
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 14,
  },
  resultStats: {
    flexDirection: "row",
    backgroundColor: "#f9fafb",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    paddingVertical: 12,
    width: "100%",
    marginBottom: 8,
  },
  resultStatItem: { flex: 1, alignItems: "center" },
  resultStatLabel: { fontSize: 11, color: "#6b7280", fontWeight: "600", marginBottom: 4 },
  resultStatValue: { fontSize: 17, fontWeight: "800", color: "#111827" },
  resultStatDivider: { width: 1, backgroundColor: "#e5e7eb" },
  resultErrText: {
    fontSize: 12,
    color: "#b91c1c",
    marginBottom: 3,
  },
  resultCloseBtn: {
    marginTop: 16,
    backgroundColor: "#111827",
    paddingVertical: 12,
    paddingHorizontal: 26,
    borderRadius: 8,
  },
  resultCloseText: { color: "#fff", fontWeight: "800", fontSize: 13 },
});

// MISSING IMPORT — TextInput
import { TextInput } from "react-native";

export default PayrollGenerationScreen;