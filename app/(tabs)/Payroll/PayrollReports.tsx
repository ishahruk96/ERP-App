import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
const COMPONENTS_URL = `${BASE}/payroll/components`;
const PAYSLIP_URL = (id: number) => `${BASE}/payroll/reports/payslip/${id}`;
const SALARY_SHEET_URL = (id: number) =>
  `${BASE}/payroll/reports/salary-sheet/${id}`;
const DEPT_SUMMARY_URL = (id: number) =>
  `${BASE}/payroll/reports/department-summary/${id}`;
const TAX_REPORT_URL = (id: number) =>
  `${BASE}/payroll/reports/tax-report/${id}`;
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
};

type Component = {
  ComponentId: number;
  Name: string;
  Type?: string;
};

type Payroll = {
  PayrollId: number;
  PeriodId: number;
  EmployeeId: number;
  GrossSalary: number;
  TotalDeduction: number;
  NetSalary: number;
  Status: string;
  GeneratedOn: string;
};

type PayrollDetail = {
  Id: number;
  PayrollId: number;
  ComponentId: number;
  ComponentType: "Earning" | "Deduction" | string;
  Amount: number;
  IsManual: boolean;
  Reference?: string | null;
  CreatedDate?: string;
};

type PayslipData = {
  Payroll: Payroll;
  Details: PayrollDetail[];
};

type SheetPeriod = PayrollPeriod & {
  CreatedOn?: string;
  UpdatedDate?: string;
};

type SheetSummary = {
  PeriodId: number;
  PeriodName: string;
  TotalEmployees: number;
  TotalGrossSalary: number;
  TotalDeduction: number;
  TotalNetSalary: number;
  Status?: string | null;
  GeneratedCount: number;
  ReviewedCount: number;
  ApprovedCount: number;
  PaidCount: number;
};

type SalarySheetData = {
  Period: SheetPeriod;
  Summary: SheetSummary;
  Payrolls: Payroll[];
};

// ============================
// HELPERS
// ============================
const fmtMoney = (n?: number) => {
  if (n === undefined || n === null || isNaN(Number(n))) return "-";
  return Number(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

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
const PayrollReportsScreen = () => {
  // Master data
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [components, setComponents] = useState<Component[]>([]);

  const [selectedPeriod, setSelectedPeriod] = useState<PayrollPeriod | null>(null);

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Tabs
  type TabKey = "payslip" | "sheet" | "department" | "tax";
  const [activeTab, setActiveTab] = useState<TabKey>("payslip");

  // Report data
  const [payslip, setPayslip] = useState<PayslipData | null>(null);
  const [salarySheet, setSalarySheet] = useState<SalarySheetData | null>(null);
  const [deptSummary, setDeptSummary] = useState<SheetSummary | null>(null);
  const [taxReport, setTaxReport] = useState<PayrollDetail[]>([]);

  // Picker
  const [showPeriodPicker, setShowPeriodPicker] = useState(false);
  const [periodSearch, setPeriodSearch] = useState("");

  // ============================
  // AUTH
  // ============================
  const getToken = async (): Promise<string | null> => {
    try {
      let t = await AsyncStorage.getItem(TOKEN_KEY);
      if (!t) t = await AsyncStorage.getItem("user_token");
      return t;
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

  const saveToken = async (t: string) => {
    try {
      await AsyncStorage.setItem(TOKEN_KEY, t);
      await AsyncStorage.setItem("user_token", t);
    } catch {}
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
        const nt = data.Token || data.token;
        if (nt) {
          await saveToken(nt);
          if (data.RefreshToken || data.refreshToken)
            await AsyncStorage.setItem(
              REFRESH_TOKEN_KEY,
              data.RefreshToken || data.refreshToken
            );
          return nt;
        }
      }
      return null;
    } catch {
      return null;
    }
  };

  const getHeaders = async (): Promise<Record<string, string>> => {
    const t = await getToken();
    if (!t) throw new Error("No token found in AsyncStorage");
    return {
      Authorization: `Bearer ${t}`,
      "Content-Type": "application/json",
    };
  };

  const apiCall = async (
    url: string,
    options: RequestInit = {}
  ): Promise<Response> => {
    const h = await getHeaders();
    let res = await fetch(url, {
      ...options,
      headers: { ...h, ...(options.headers || {}) },
    });
    if (res.status === 401) {
      const nt = await refreshAccessToken();
      if (nt) {
        const h2 = await getHeaders();
        res = await fetch(url, {
          ...options,
          headers: { ...h2, ...(options.headers || {}) },
        });
      } else {
        Alert.alert("Session Expired", "Please login again.");
      }
    }
    return res;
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
  // LOAD MASTER DATA
  // ============================
  const loadPeriods = useCallback(async () => {
    try {
      const res = await apiCall(PERIODS_URL, { method: "GET" });
      if (!res.ok) return;
      const data = await res.json();
      const list = normalizeList(data);
      list.sort((a, b) => (b.PeriodId || 0) - (a.PeriodId || 0));
      setPeriods(list);
      if (list.length > 0) {
        setSelectedPeriod((prev) => prev || list[0]);
      }
    } catch (err) {
      console.log("loadPeriods error:", err);
    }
  }, []);

  const loadEmployees = useCallback(async () => {
    try {
      const res = await apiCall(EMPLOYEES_URL, { method: "GET" });
      if (!res.ok) return;
      const data = await res.json();
      setEmployees(normalizeList(data));
    } catch (err) {
      console.log("loadEmployees error:", err);
    }
  }, []);

  const loadComponents = useCallback(async () => {
    try {
      const res = await apiCall(COMPONENTS_URL, { method: "GET" });
      if (!res.ok) return;
      const data = await res.json();
      const list = normalizeList(data);
      // Ensure it has ComponentId
      const normalized = list.map((c: any) => ({
        ComponentId: c.ComponentId ?? c.ComponentID ?? c.Id ?? c.id,
        Name: c.Name ?? c.ComponentName ?? c.name ?? `Component #${c.ComponentId}`,
        Type: c.Type ?? c.ComponentType,
      }));
      setComponents(normalized);
    } catch (err) {
      console.log("loadComponents error:", err);
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await Promise.all([loadPeriods(), loadEmployees(), loadComponents()]);
      setLoading(false);
    })();
  }, [loadPeriods, loadEmployees, loadComponents]);

  // ============================
  // LOOKUPS
  // ============================
  const getPeriodName = useCallback(
    (periodId?: number) => {
      if (!periodId) return "-";
      return periods.find((p) => p.PeriodId === periodId)?.Name || "-";
    },
    [periods]
  );

  const getEmployeeName = useCallback(
    (empId?: number) => {
      if (!empId) return "-";
      const e = employees.find((x) => x.EmployeeID === empId);
      if (!e) return "-";
      return `${e.FirstName || ""} ${e.LastName || ""}`.trim() || "-";
    },
    [employees]
  );

  const getComponentName = useCallback(
    (componentId?: number) => {
      if (!componentId) return "-";
      return (
        components.find((c) => c.ComponentId === componentId)?.Name ||
        `Component #${componentId}`
      );
    },
    [components]
  );

  // ============================
  // LOAD REPORTS
  // ============================
  const loadPayslip = useCallback(async (periodId: number) => {
    try {
      setLoading(true);
      const res = await apiCall(PAYSLIP_URL(periodId), { method: "GET" });
      const txt = await res.text();
      console.log("📥 Payslip:", res.status, txt);
      if (!res.ok) {
        setPayslip(null);
        return;
      }
      const json = JSON.parse(txt);
      const data = json?.Data || json?.data || json;
      setPayslip({
        Payroll: data?.Payroll || null,
        Details: data?.Details || [],
      });
    } catch (err) {
      console.log("loadPayslip error:", err);
      setPayslip(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSalarySheet = useCallback(async (periodId: number) => {
    try {
      setLoading(true);
      const res = await apiCall(SALARY_SHEET_URL(periodId), { method: "GET" });
      const txt = await res.text();
      console.log("📥 Salary Sheet:", res.status, txt);
      if (!res.ok) {
        setSalarySheet(null);
        return;
      }
      const json = JSON.parse(txt);
      const data = json?.Data || json?.data || json;
      setSalarySheet({
        Period: data?.Period || null,
        Summary: data?.Summary || null,
        Payrolls: data?.Payrolls || [],
      });
    } catch (err) {
      console.log("loadSalarySheet error:", err);
      setSalarySheet(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDeptSummary = useCallback(async (periodId: number) => {
    try {
      setLoading(true);
      const res = await apiCall(DEPT_SUMMARY_URL(periodId), { method: "GET" });
      const txt = await res.text();
      console.log("📥 Dept Summary:", res.status, txt);
      if (!res.ok) {
        setDeptSummary(null);
        return;
      }
      const json = JSON.parse(txt);
      const data = json?.Data || json?.data || json;
      setDeptSummary(data || null);
    } catch (err) {
      console.log("loadDeptSummary error:", err);
      setDeptSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTaxReport = useCallback(async (periodId: number) => {
    try {
      setLoading(true);
      const res = await apiCall(TAX_REPORT_URL(periodId), { method: "GET" });
      const txt = await res.text();
      console.log("📥 Tax Report:", res.status, txt);
      if (!res.ok) {
        setTaxReport([]);
        return;
      }
      const json = JSON.parse(txt);
      const data = json?.Data || json?.data || json;
      setTaxReport(Array.isArray(data) ? data : []);
    } catch (err) {
      console.log("loadTaxReport error:", err);
      setTaxReport([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedPeriod) return;
    const pid = selectedPeriod.PeriodId;
    if (activeTab === "payslip") loadPayslip(pid);
    else if (activeTab === "sheet") loadSalarySheet(pid);
    else if (activeTab === "department") loadDeptSummary(pid);
    else if (activeTab === "tax") loadTaxReport(pid);
  }, [
    activeTab,
    selectedPeriod,
    loadPayslip,
    loadSalarySheet,
    loadDeptSummary,
    loadTaxReport,
  ]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (selectedPeriod) {
      const pid = selectedPeriod.PeriodId;
      if (activeTab === "payslip") await loadPayslip(pid);
      else if (activeTab === "sheet") await loadSalarySheet(pid);
      else if (activeTab === "department") await loadDeptSummary(pid);
      else await loadTaxReport(pid);
    }
    setRefreshing(false);
  }, [
    activeTab,
    selectedPeriod,
    loadPayslip,
    loadSalarySheet,
    loadDeptSummary,
    loadTaxReport,
  ]);

  // ============================
  // PICKER
  // ============================
  const filteredPeriods = useMemo(() => {
    if (!periodSearch.trim()) return periods;
    const s = periodSearch.toLowerCase();
    return periods.filter(
      (p) =>
        p.Name?.toLowerCase().includes(s) ||
        String(p.PeriodId).includes(s)
    );
  }, [periods, periodSearch]);

  // ============================
  // SPLIT COMPONENTS
  // ============================
  const earnings =
    payslip?.Details?.filter((d) => d.ComponentType === "Earning") || [];
  const deductions =
    payslip?.Details?.filter((d) => d.ComponentType === "Deduction") || [];

  // ============================
  // RENDER — PAYSLIP
  // ============================
  const renderPayslip = () => {
    if (!payslip || !payslip.Payroll) {
      return (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>No payslip data available.</Text>
        </View>
      );
    }

    const p = payslip.Payroll;

    return (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 30 }}
        showsVerticalScrollIndicator
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.payslipHeader}>
          <Text style={styles.payslipCompany}>PAYSLIP</Text>
          <Text style={styles.payslipPeriod}>
            {getPeriodName(p.PeriodId)}
          </Text>
        </View>

        {/* Employee Info — NO IDs shown */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Employee Info</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Employee</Text>
            <Text style={styles.infoValue}>
              {getEmployeeName(p.EmployeeId)}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Period</Text>
            <Text style={styles.infoValue}>{getPeriodName(p.PeriodId)}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Status</Text>
            <View style={[styles.badge, styles.badgeDraft]}>
              <Text style={styles.badgeText}>{p.Status}</Text>
            </View>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Generated On</Text>
            <Text style={styles.infoValue}>{formatDate(p.GeneratedOn)}</Text>
          </View>
        </View>

        {/* Earnings */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Earnings</Text>
          {earnings.length === 0 ? (
            <Text style={styles.mutedText}>No earnings.</Text>
          ) : (
            earnings.map((d) => (
              <View key={d.Id} style={styles.detailRow}>
                <Text style={styles.detailName}>
                  {getComponentName(d.ComponentId)}
                </Text>
                <Text style={[styles.detailAmount, { color: "#16a34a" }]}>
                  {fmtMoney(d.Amount)}
                </Text>
              </View>
            ))
          )}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Gross Salary</Text>
            <Text style={[styles.totalAmount, { color: "#16a34a" }]}>
              {fmtMoney(p.GrossSalary)}
            </Text>
          </View>
        </View>

        {/* Deductions */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Deductions</Text>
          {deductions.length === 0 ? (
            <Text style={styles.mutedText}>No deductions.</Text>
          ) : (
            deductions.map((d) => (
              <View key={d.Id} style={styles.detailRow}>
                <Text style={styles.detailName}>
                  {getComponentName(d.ComponentId)}
                </Text>
                <Text style={[styles.detailAmount, { color: "#dc2626" }]}>
                  {fmtMoney(d.Amount)}
                </Text>
              </View>
            ))
          )}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Deduction</Text>
            <Text style={[styles.totalAmount, { color: "#dc2626" }]}>
              {fmtMoney(p.TotalDeduction)}
            </Text>
          </View>
        </View>

        {/* Net */}
        <View style={[styles.card, styles.netCard]}>
          <Text style={styles.netLabel}>NET SALARY</Text>
          <Text style={styles.netAmount}>{fmtMoney(p.NetSalary)}</Text>
        </View>
      </ScrollView>
    );
  };

  // ============================
  // RENDER — SALARY SHEET
  // ============================
  const renderSalarySheet = () => {
    if (!salarySheet) {
      return (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>No salary sheet data available.</Text>
        </View>
      );
    }
    const { Period, Summary, Payrolls } = salarySheet;

    return (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 30 }}
        showsVerticalScrollIndicator
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {Period && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Period</Text>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Name</Text>
              <Text style={styles.infoValue}>{Period.Name}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Date Range</Text>
              <Text style={styles.infoValue}>
                {formatDate(Period.StartDate)} → {formatDate(Period.EndDate)}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Status</Text>
              <View style={[styles.badge, styles.badgeGenerated]}>
                <Text style={styles.badgeText}>{Period.Status}</Text>
              </View>
            </View>
          </View>
        )}

        {Summary && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Summary</Text>
            <View style={styles.summaryGrid}>
              <View style={styles.summaryCell}>
                <Text style={styles.summaryCellLabel}>Total Employees</Text>
                <Text style={styles.summaryCellValue}>
                  {Summary.TotalEmployees}
                </Text>
              </View>
              <View style={styles.summaryCell}>
                <Text style={styles.summaryCellLabel}>Gross Salary</Text>
                <Text style={styles.summaryCellValue}>
                  {fmtMoney(Summary.TotalGrossSalary)}
                </Text>
              </View>
              <View style={styles.summaryCell}>
                <Text style={styles.summaryCellLabel}>Deduction</Text>
                <Text style={styles.summaryCellValue}>
                  {fmtMoney(Summary.TotalDeduction)}
                </Text>
              </View>
              <View style={styles.summaryCell}>
                <Text style={styles.summaryCellLabel}>Net Salary</Text>
                <Text style={[styles.summaryCellValue, { color: "#16a34a" }]}>
                  {fmtMoney(Summary.TotalNetSalary)}
                </Text>
              </View>
            </View>

            <View style={styles.statusCountsRow}>
              <View style={styles.statusCount}>
                <Text style={styles.statusCountLabel}>Generated</Text>
                <Text style={styles.statusCountValue}>
                  {Summary.GeneratedCount}
                </Text>
              </View>
              <View style={styles.statusCount}>
                <Text style={styles.statusCountLabel}>Reviewed</Text>
                <Text style={styles.statusCountValue}>
                  {Summary.ReviewedCount}
                </Text>
              </View>
              <View style={styles.statusCount}>
                <Text style={styles.statusCountLabel}>Approved</Text>
                <Text style={styles.statusCountValue}>
                  {Summary.ApprovedCount}
                </Text>
              </View>
              <View style={styles.statusCount}>
                <Text style={styles.statusCountLabel}>Paid</Text>
                <Text style={styles.statusCountValue}>
                  {Summary.PaidCount}
                </Text>
              </View>
            </View>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Payrolls ({Payrolls.length})</Text>
          {Payrolls.length === 0 ? (
            <Text style={styles.mutedText}>No payrolls.</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator>
              <View style={{ minWidth: 720 }}>
                <View style={styles.tableHeader}>
                  <Text style={[styles.th, { width: 50 }]}>#</Text>
                  <Text style={[styles.th, { width: 180 }]}>Employee</Text>
                  <Text style={[styles.th, { width: 110 }]}>Gross</Text>
                  <Text style={[styles.th, { width: 110 }]}>Deduction</Text>
                  <Text style={[styles.th, { width: 110 }]}>Net</Text>
                  <Text style={[styles.th, { width: 100 }]}>Status</Text>
                </View>
                {Payrolls.map((p, idx) => (
                  <View key={p.PayrollId} style={styles.tableRow}>
                    <Text style={[styles.td, { width: 50 }]}>{idx + 1}</Text>
                    <Text
                      style={[styles.td, { width: 180 }]}
                      numberOfLines={1}
                    >
                      {getEmployeeName(p.EmployeeId)}
                    </Text>
                    <Text style={[styles.td, { width: 110 }]}>
                      {fmtMoney(p.GrossSalary)}
                    </Text>
                    <Text style={[styles.td, { width: 110 }]}>
                      {fmtMoney(p.TotalDeduction)}
                    </Text>
                    <Text
                      style={[styles.td, { width: 110, color: "#16a34a" }]}
                    >
                      {fmtMoney(p.NetSalary)}
                    </Text>
                    <View style={{ width: 100, alignItems: "center" }}>
                      <View style={[styles.badge, styles.badgeDraft]}>
                        <Text style={styles.badgeText}>{p.Status}</Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            </ScrollView>
          )}
        </View>
      </ScrollView>
    );
  };

  // ============================
  // RENDER — DEPARTMENT SUMMARY
  // ============================
  const renderDeptSummary = () => {
    if (!deptSummary) {
      return (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            No department summary available.
          </Text>
        </View>
      );
    }
    const s = deptSummary;

    return (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 30 }}
        showsVerticalScrollIndicator
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Department Summary</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Period</Text>
            <Text style={styles.infoValue}>{s.PeriodName}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Totals</Text>
          <View style={styles.summaryGrid}>
            <View style={styles.summaryCell}>
              <Text style={styles.summaryCellLabel}>Total Employees</Text>
              <Text style={styles.summaryCellValue}>{s.TotalEmployees}</Text>
            </View>
            <View style={styles.summaryCell}>
              <Text style={styles.summaryCellLabel}>Gross Salary</Text>
              <Text style={styles.summaryCellValue}>
                {fmtMoney(s.TotalGrossSalary)}
              </Text>
            </View>
            <View style={styles.summaryCell}>
              <Text style={styles.summaryCellLabel}>Deduction</Text>
              <Text style={styles.summaryCellValue}>
                {fmtMoney(s.TotalDeduction)}
              </Text>
            </View>
            <View style={styles.summaryCell}>
              <Text style={styles.summaryCellLabel}>Net Salary</Text>
              <Text style={[styles.summaryCellValue, { color: "#16a34a" }]}>
                {fmtMoney(s.TotalNetSalary)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Counts</Text>
          <View style={styles.statusCountsRow}>
            <View style={styles.statusCount}>
              <Text style={styles.statusCountLabel}>Generated</Text>
              <Text style={styles.statusCountValue}>{s.GeneratedCount}</Text>
            </View>
            <View style={styles.statusCount}>
              <Text style={styles.statusCountLabel}>Reviewed</Text>
              <Text style={styles.statusCountValue}>{s.ReviewedCount}</Text>
            </View>
            <View style={styles.statusCount}>
              <Text style={styles.statusCountLabel}>Approved</Text>
              <Text style={styles.statusCountValue}>{s.ApprovedCount}</Text>
            </View>
            <View style={styles.statusCount}>
              <Text style={styles.statusCountLabel}>Paid</Text>
              <Text style={styles.statusCountValue}>{s.PaidCount}</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    );
  };

  // ============================
  // RENDER — TAX REPORT
  // ============================
  const renderTaxReport = () => {
    const earningsTax = taxReport.filter(
      (d) => d.ComponentType === "Earning"
    );
    const deductionsTax = taxReport.filter(
      (d) => d.ComponentType === "Deduction"
    );

    const totalEarnings = earningsTax.reduce(
      (s, d) => s + Number(d.Amount || 0),
      0
    );
    const totalDeductions = deductionsTax.reduce(
      (s, d) => s + Number(d.Amount || 0),
      0
    );

    if (taxReport.length === 0) {
      return (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>No tax report data available.</Text>
        </View>
      );
    }

    return (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 30 }}
        showsVerticalScrollIndicator
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Tax Report</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Period</Text>
            <Text style={styles.infoValue}>
              {getPeriodName(selectedPeriod?.PeriodId)}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Items</Text>
            <Text style={styles.infoValue}>{taxReport.length}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Earnings</Text>
          {earningsTax.length === 0 ? (
            <Text style={styles.mutedText}>No earnings.</Text>
          ) : (
            earningsTax.map((d) => (
              <View key={d.Id} style={styles.detailRow}>
                <Text style={styles.detailName}>
                  {getComponentName(d.ComponentId)}
                </Text>
                <Text style={[styles.detailAmount, { color: "#16a34a" }]}>
                  {fmtMoney(d.Amount)}
                </Text>
              </View>
            ))
          )}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Earnings</Text>
            <Text style={[styles.totalAmount, { color: "#16a34a" }]}>
              {fmtMoney(totalEarnings)}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Deductions</Text>
          {deductionsTax.length === 0 ? (
            <Text style={styles.mutedText}>No deductions.</Text>
          ) : (
            deductionsTax.map((d) => (
              <View key={d.Id} style={styles.detailRow}>
                <Text style={styles.detailName}>
                  {getComponentName(d.ComponentId)}
                </Text>
                <Text style={[styles.detailAmount, { color: "#dc2626" }]}>
                  {fmtMoney(d.Amount)}
                </Text>
              </View>
            ))
          )}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Deductions</Text>
            <Text style={[styles.totalAmount, { color: "#dc2626" }]}>
              {fmtMoney(totalDeductions)}
            </Text>
          </View>
        </View>

        <View style={[styles.card, styles.netCard]}>
          <Text style={styles.netLabel}>NET (EARNINGS − DEDUCTIONS)</Text>
          <Text style={styles.netAmount}>
            {fmtMoney(totalEarnings - totalDeductions)}
          </Text>
        </View>
      </ScrollView>
    );
  };

  // ============================
  // UI
  // ============================
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>PAYROLL REPORTS</Text>
          <Text style={styles.subtitle}>
            Payslip • Salary Sheet • Department • Tax
          </Text>
        </View>
      </View>

      {/* PERIOD SELECTOR */}
      <View style={styles.periodBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.periodBarLabel}>Payroll Period</Text>
          <TouchableOpacity
            style={styles.periodSelector}
            onPress={() => {
              setPeriodSearch("");
              setShowPeriodPicker(true);
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.periodSelectorText} numberOfLines={1}>
              {selectedPeriod
                ? selectedPeriod.Name
                : "Select payroll period"}
            </Text>
            <Text style={styles.dropdownArrow}>▼</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* TABS */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabs}
      >
        {[
          { key: "payslip", label: "Payslip" },
          { key: "sheet", label: "Salary Sheet" },
          { key: "department", label: "Department" },
          { key: "tax", label: "Tax Report" },
        ].map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => setActiveTab(t.key as any)}
            >
              <Text
                style={[styles.tabText, active && styles.tabTextActive]}
              >
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* BODY */}
      <View style={{ flex: 1 }}>
        {loading && !refreshing ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" />
            <Text style={styles.loadingText}>Loading report...</Text>
          </View>
        ) : (
          <View style={{ flex: 1, paddingHorizontal: 12, paddingTop: 8 }}>
            {activeTab === "payslip" && renderPayslip()}
            {activeTab === "sheet" && renderSalarySheet()}
            {activeTab === "department" && renderDeptSummary()}
            {activeTab === "tax" && renderTaxReport()}
          </View>
        )}
      </View>

      {/* PERIOD PICKER */}
      <Modal
        visible={showPeriodPicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPeriodPicker(false)}
      >
        <TouchableOpacity
          style={styles.pickerOverlay}
          activeOpacity={1}
          onPress={() => setShowPeriodPicker(false)}
        >
          <View style={styles.pickerContent}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>Select Payroll Period</Text>
              <TouchableOpacity onPress={() => setShowPeriodPicker(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              value={periodSearch}
              onChangeText={setPeriodSearch}
              placeholder="Search by name..."
              placeholderTextColor="#9ca3af"
              style={styles.pickerSearch}
            />

            <FlatList
              data={filteredPeriods}
              keyExtractor={(item) => String(item.PeriodId)}
              style={styles.pickerList}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const selected =
                  selectedPeriod?.PeriodId === item.PeriodId;
                return (
                  <TouchableOpacity
                    style={[
                      styles.pickerItem,
                      selected && styles.pickerItemSelected,
                    ]}
                    onPress={() => {
                      setSelectedPeriod(item);
                      setShowPeriodPicker(false);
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
                        {formatDate(item.StartDate)} →{" "}
                        {formatDate(item.EndDate)} • {item.Status}
                        {item.IsLocked ? " • Locked" : ""}
                      </Text>
                    </View>
                    {selected && <Text style={styles.pickerCheck}>✓</Text>}
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <View style={{ padding: 30, alignItems: "center" }}>
                  <Text style={{ color: "#9ca3af" }}>
                    No periods available
                  </Text>
                </View>
              }
            />
          </View>
        </TouchableOpacity>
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
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  title: { fontSize: 22, fontWeight: "800", color: "#172033" },
  subtitle: { marginTop: 4, fontSize: 12, color: "#6b7280" },

  periodBar: {
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
  },
  periodBarLabel: {
    fontSize: 11,
    color: "#6b7280",
    fontWeight: "700",
    marginBottom: 6,
  },
  periodSelector: {
    height: 44,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
  },
  periodSelectorText: { fontSize: 14, color: "#111827", flex: 1 },
  dropdownArrow: { fontSize: 12, color: "#6b7280", marginLeft: 8 },

  tabsScroll: {
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    maxHeight: 48,
  },
  tabs: {
    flexDirection: "row",
    paddingHorizontal: 12,
  },
  tab: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: "#16a34a" },
  tabText: { fontSize: 13, fontWeight: "700", color: "#6b7280" },
  tabTextActive: { color: "#16a34a" },

  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#172033",
    marginBottom: 10,
  },

  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  infoLabel: { fontSize: 12, color: "#6b7280", fontWeight: "600" },
  infoValue: {
    fontSize: 13,
    color: "#111827",
    fontWeight: "700",
    textAlign: "right",
    flexShrink: 1,
  },

  badge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  badgeText: { fontSize: 11, fontWeight: "700", color: "#fff" },
  badgeDraft: { backgroundColor: "#d97706" },
  badgeGenerated: { backgroundColor: "#4f46e5" },
  badgeOpen: { backgroundColor: "#16a34a" },
  badgeClosed: { backgroundColor: "#dc2626" },

  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  detailName: { fontSize: 13, color: "#374151", flex: 1 },
  detailAmount: { fontSize: 13, fontWeight: "700" },

  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    marginTop: 4,
    borderTopWidth: 2,
    borderTopColor: "#e5e7eb",
  },
  totalLabel: { fontSize: 14, fontWeight: "800", color: "#111827" },
  totalAmount: { fontSize: 15, fontWeight: "800" },

  netCard: {
    backgroundColor: "#ecfdf5",
    borderColor: "#86efac",
    alignItems: "center",
    paddingVertical: 20,
  },
  netLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#166534",
    letterSpacing: 1,
    marginBottom: 6,
    textAlign: "center",
  },
  netAmount: {
    fontSize: 26,
    fontWeight: "900",
    color: "#16a34a",
  },

  payslipHeader: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    paddingVertical: 18,
    alignItems: "center",
    marginBottom: 10,
  },
  payslipCompany: {
    fontSize: 20,
    fontWeight: "900",
    color: "#111827",
    letterSpacing: 2,
  },
  payslipPeriod: {
    marginTop: 4,
    fontSize: 13,
    color: "#6b7280",
    fontWeight: "600",
  },

  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  summaryCell: {
    width: "48%",
    backgroundColor: "#f9fafb",
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  summaryCellLabel: { fontSize: 11, color: "#6b7280", fontWeight: "600" },
  summaryCellValue: {
    fontSize: 15,
    color: "#111827",
    fontWeight: "800",
    marginTop: 3,
  },

  statusCountsRow: {
    flexDirection: "row",
    marginTop: 12,
    backgroundColor: "#f9fafb",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    paddingVertical: 10,
  },
  statusCount: { flex: 1, alignItems: "center" },
  statusCountLabel: { fontSize: 10, color: "#6b7280", fontWeight: "700" },
  statusCountValue: {
    fontSize: 16,
    color: "#111827",
    fontWeight: "800",
    marginTop: 3,
  },

  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#f8fafc",
    borderBottomWidth: 2,
    borderBottomColor: "#d1d5db",
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  th: {
    fontSize: 11,
    fontWeight: "800",
    color: "#374151",
    textAlign: "center",
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  td: {
    fontSize: 12,
    color: "#374151",
    textAlign: "center",
  },

  emptyBox: {
    paddingVertical: 60,
    alignItems: "center",
  },
  emptyText: { color: "#6b7280", fontSize: 13 },
  mutedText: { color: "#9ca3af", fontSize: 13 },

  loadingWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: { marginTop: 10, color: "#6b7280" },

  pickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  pickerContent: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "80%",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
  },
  pickerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  pickerTitle: { fontSize: 17, fontWeight: "800", color: "#172033" },
  closeText: { fontSize: 22, color: "#6b7280", padding: 3 },
  pickerSearch: {
    height: 42,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 13,
    color: "#111827",
    backgroundColor: "#fff",
    marginBottom: 10,
  },
  pickerList: { maxHeight: 460 },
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
  pickerItemText: {
    fontSize: 14,
    color: "#374151",
    fontWeight: "700",
  },
  pickerItemActive: { color: "#16a34a", fontWeight: "800" },
  pickerItemSub: { fontSize: 11, color: "#6b7280", marginTop: 3 },
  pickerCheck: { fontSize: 16, color: "#16a34a", fontWeight: "800" },
});

export default PayrollReportsScreen;