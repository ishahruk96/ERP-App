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
  Switch,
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
const OVERTIME_BY_PERIOD = (periodId: number) =>
  `${BASE}/payroll/overtime/period/${periodId}`;
const OVERTIME_URL = `${BASE}/payroll/overtime`;
const OVERTIME_BY_ID = (id: number) => `${BASE}/payroll/overtime/${id}`;
const BONUS_BY_PERIOD = (periodId: number) =>
  `${BASE}/payroll/bonus/period/${periodId}`;
const BONUS_URL = `${BASE}/payroll/bonus`;
const BONUS_BY_ID = (id: number) => `${BASE}/payroll/bonus/${id}`;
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
};

type Employee = {
  EmployeeID: number;
  EmployeeCode: string;
  FirstName: string;
  LastName: string;
};

type Overtime = {
  OvertimeId: number;
  EmployeeId: number;
  PeriodId: number;
  OvertimeHours: number;
  OvertimeRate: number;
  Amount: number;
  IsApproved: boolean;
  ApprovedBy?: string | null;
  ApprovedOn?: string | null;
  CreatedDate?: string;
};

type Bonus = {
  BonusId: number;
  EmployeeId: number;
  PeriodId: number;
  BonusType: string;
  Amount: number;
  Description: string;
  IsApproved: boolean;
  ApprovedBy?: string | null;
  ApprovedOn?: string | null;
  CreatedDate?: string;
};

type OvertimeForm = {
  EmployeeId: number;
  PeriodId: number;
  OvertimeHours: string;
  OvertimeRate: string;
  IsApproved: boolean;
};

type BonusForm = {
  EmployeeId: number;
  PeriodId: number;
  BonusType: string;
  Amount: string;
  Description: string;
  IsApproved: boolean;
};

type PickerItem = {
  id: string;
  label: string;
  sub?: string;
  selected: boolean;
};

// ============================
// OPTIONS
// ============================
const BONUS_TYPES = [
  "Performance",
  "Festival",
  "Sales Incentive",
  "Annual",
  "Referral",
  "Other",
];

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

const fmtNumber = (n?: number) => {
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
const OvertimeBonusScreen = () => {
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<PayrollPeriod | null>(null);

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Tabs
  type TabKey = "overtime" | "bonus";
  const [activeTab, setActiveTab] = useState<TabKey>("overtime");

  // Data
  const [overtimes, setOvertimes] = useState<Overtime[]>([]);
  const [bonuses, setBonuses] = useState<Bonus[]>([]);

  // Modals
  const [showOvertimeForm, setShowOvertimeForm] = useState(false);
  const [showBonusForm, setShowBonusForm] = useState(false);

  const [editingOvertimeId, setEditingOvertimeId] = useState<number | null>(null);
  const [editingBonusId, setEditingBonusId] = useState<number | null>(null);

  // Forms
  const [overtimeForm, setOvertimeForm] = useState<OvertimeForm>({
    EmployeeId: 0,
    PeriodId: 0,
    OvertimeHours: "",
    OvertimeRate: "",
    IsApproved: true,
  });

  const [bonusForm, setBonusForm] = useState<BonusForm>({
    EmployeeId: 0,
    PeriodId: 0,
    BonusType: "Performance",
    Amount: "",
    Description: "",
    IsApproved: true,
  });

  // Filter / search
  const [search, setSearch] = useState("");

  // Picker
  type PickerType =
    | "period"
    | "employee-overtime"
    | "employee-bonus"
    | "bonus-type"
    | null;
  const [pickerType, setPickerType] = useState<PickerType>(null);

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
  // MASTER DATA
  // ============================
  const loadPeriods = useCallback(async () => {
    try {
      const res = await apiCall(PERIODS_URL, { method: "GET" });
      if (!res.ok) return;
      const data = await res.json();
      const list = normalizeList(data);
      list.sort((a, b) => (b.PeriodId || 0) - (a.PeriodId || 0));
      setPeriods(list);
      if (list.length > 0) setSelectedPeriod((prev) => prev || list[0]);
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

  useEffect(() => {
    (async () => {
      setLoading(true);
      await Promise.all([loadPeriods(), loadEmployees()]);
      setLoading(false);
    })();
  }, [loadPeriods, loadEmployees]);

  // ============================
  // LOOKUPS
  // ============================
  const getEmployeeName = useCallback(
    (id?: number) => {
      if (!id) return "-";
      const e = employees.find((x) => x.EmployeeID === id);
      if (!e) return "-";
      return `${e.FirstName || ""} ${e.LastName || ""}`.trim() || "-";
    },
    [employees]
  );

  const getPeriodName = useCallback(
    (id?: number) => {
      if (!id) return "-";
      return periods.find((p) => p.PeriodId === id)?.Name || "-";
    },
    [periods]
  );

  // ============================
  // LOAD OVERTIME
  // ============================
  const loadOvertimes = useCallback(async () => {
    if (!selectedPeriod) return;
    try {
      setLoading(true);
      const res = await apiCall(OVERTIME_BY_PERIOD(selectedPeriod.PeriodId), {
        method: "GET",
      });
      const txt = await res.text();
      console.log("📥 Overtime:", res.status, txt);
      if (!res.ok) {
        setOvertimes([]);
        return;
      }
      const json = JSON.parse(txt);
      setOvertimes(normalizeList(json));
    } catch (err) {
      console.log("loadOvertimes error:", err);
      setOvertimes([]);
    } finally {
      setLoading(false);
    }
  }, [selectedPeriod]);

  // ============================
  // LOAD BONUS
  // ============================
  const loadBonuses = useCallback(async () => {
    if (!selectedPeriod) return;
    try {
      setLoading(true);
      const res = await apiCall(BONUS_BY_PERIOD(selectedPeriod.PeriodId), {
        method: "GET",
      });
      const txt = await res.text();
      console.log("📥 Bonus:", res.status, txt);
      if (!res.ok) {
        setBonuses([]);
        return;
      }
      const json = JSON.parse(txt);
      setBonuses(normalizeList(json));
    } catch (err) {
      console.log("loadBonuses error:", err);
      setBonuses([]);
    } finally {
      setLoading(false);
    }
  }, [selectedPeriod]);

  useEffect(() => {
    if (!selectedPeriod) return;
    if (activeTab === "overtime") loadOvertimes();
    else loadBonuses();
  }, [activeTab, selectedPeriod, loadOvertimes, loadBonuses]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (activeTab === "overtime") await loadOvertimes();
    else await loadBonuses();
    setRefreshing(false);
  }, [activeTab, loadOvertimes, loadBonuses]);

  // ============================
  // OVERTIME — CREATE
  // ============================
  const createOvertime = async () => {
    if (!overtimeForm.EmployeeId)
      return Alert.alert("Validation", "Employee is required.");
    if (!overtimeForm.PeriodId)
      return Alert.alert("Validation", "Period is required.");
    if (!overtimeForm.OvertimeHours || isNaN(Number(overtimeForm.OvertimeHours)))
      return Alert.alert("Validation", "Valid overtime hours required.");
    if (!overtimeForm.OvertimeRate || isNaN(Number(overtimeForm.OvertimeRate)))
      return Alert.alert("Validation", "Valid overtime rate required.");

    const body = {
      EmployeeId: overtimeForm.EmployeeId,
      PeriodId: overtimeForm.PeriodId,
      OvertimeHours: Number(overtimeForm.OvertimeHours),
      OvertimeRate: Number(overtimeForm.OvertimeRate),
      IsApproved: overtimeForm.IsApproved,
    };

    try {
      setLoading(true);
      console.log("📤 POST Overtime:", JSON.stringify(body));
      const res = await apiCall(OVERTIME_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });
      const txt = await res.text();
      console.log("📥 Response:", res.status, txt);
      let json: any = null;
      try {
        json = JSON.parse(txt);
      } catch {}
      if (res.ok && json?.Success !== false) {
        Alert.alert("Success", "Overtime created successfully.");
        closeOvertimeForm();
        await loadOvertimes();
      } else {
        Alert.alert("Create Failed", json?.Message || `Status ${res.status}`);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to create overtime.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // OVERTIME — UPDATE
  // ============================
  const updateOvertime = async () => {
    if (!editingOvertimeId) return;
    if (!overtimeForm.EmployeeId)
      return Alert.alert("Validation", "Employee is required.");
    if (!overtimeForm.PeriodId)
      return Alert.alert("Validation", "Period is required.");
    if (!overtimeForm.OvertimeHours || isNaN(Number(overtimeForm.OvertimeHours)))
      return Alert.alert("Validation", "Valid overtime hours required.");
    if (!overtimeForm.OvertimeRate || isNaN(Number(overtimeForm.OvertimeRate)))
      return Alert.alert("Validation", "Valid overtime rate required.");

    const amount =
      Number(overtimeForm.OvertimeHours) * Number(overtimeForm.OvertimeRate);

    const body = {
      OvertimeId: editingOvertimeId,
      EmployeeId: overtimeForm.EmployeeId,
      PeriodId: overtimeForm.PeriodId,
      OvertimeHours: Number(overtimeForm.OvertimeHours),
      OvertimeRate: Number(overtimeForm.OvertimeRate),
      Amount: amount,
      IsApproved: overtimeForm.IsApproved,
    };

    try {
      setLoading(true);
      console.log("📤 PUT Overtime:", JSON.stringify(body));
      const res = await apiCall(OVERTIME_BY_ID(editingOvertimeId), {
        method: "PUT",
        body: JSON.stringify(body),
      });
      const txt = await res.text();
      console.log("📥 Response:", res.status, txt);
      let json: any = null;
      try {
        json = JSON.parse(txt);
      } catch {}
      if (res.ok && json?.Success !== false) {
        Alert.alert("Success", "Overtime updated successfully.");
        closeOvertimeForm();
        await loadOvertimes();
      } else {
        Alert.alert("Update Failed", json?.Message || `Status ${res.status}`);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to update overtime.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // OVERTIME — DELETE
  // ============================
  const deleteOvertime = (id: number) => {
    Alert.alert("Delete Overtime", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setLoading(true);
            const res = await apiCall(OVERTIME_BY_ID(id), {
              method: "DELETE",
            });
            const txt = await res.text();
            let json: any = null;
            try {
              json = JSON.parse(txt);
            } catch {}
            if (res.ok && json?.Success !== false) {
              Alert.alert("Success", "Overtime deleted successfully.");
              await loadOvertimes();
            } else {
              Alert.alert(
                "Delete Failed",
                json?.Message || `Status ${res.status}`
              );
            }
          } catch (err: any) {
            Alert.alert("Error", err?.message || "Unable to delete.");
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  // ============================
  // BONUS — CREATE
  // ============================
  const createBonus = async () => {
    if (!bonusForm.EmployeeId)
      return Alert.alert("Validation", "Employee is required.");
    if (!bonusForm.PeriodId)
      return Alert.alert("Validation", "Period is required.");
    if (!bonusForm.BonusType)
      return Alert.alert("Validation", "Bonus type is required.");
    if (!bonusForm.Amount || isNaN(Number(bonusForm.Amount)))
      return Alert.alert("Validation", "Valid amount required.");

    const body = {
      EmployeeId: bonusForm.EmployeeId,
      PeriodId: bonusForm.PeriodId,
      BonusType: bonusForm.BonusType,
      Amount: Number(bonusForm.Amount),
      Description: bonusForm.Description.trim(),
      IsApproved: bonusForm.IsApproved,
    };

    try {
      setLoading(true);
      console.log("📤 POST Bonus:", JSON.stringify(body));
      const res = await apiCall(BONUS_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });
      const txt = await res.text();
      console.log("📥 Response:", res.status, txt);
      let json: any = null;
      try {
        json = JSON.parse(txt);
      } catch {}
      if (res.ok && json?.Success !== false) {
        Alert.alert("Success", "Bonus created successfully.");
        closeBonusForm();
        await loadBonuses();
      } else {
        Alert.alert("Create Failed", json?.Message || `Status ${res.status}`);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to create bonus.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // BONUS — UPDATE
  // ============================
  const updateBonus = async () => {
    if (!editingBonusId) return;
    if (!bonusForm.EmployeeId)
      return Alert.alert("Validation", "Employee is required.");
    if (!bonusForm.PeriodId)
      return Alert.alert("Validation", "Period is required.");
    if (!bonusForm.BonusType)
      return Alert.alert("Validation", "Bonus type is required.");
    if (!bonusForm.Amount || isNaN(Number(bonusForm.Amount)))
      return Alert.alert("Validation", "Valid amount required.");

    const body = {
      BonusId: editingBonusId,
      EmployeeId: bonusForm.EmployeeId,
      PeriodId: bonusForm.PeriodId,
      BonusType: bonusForm.BonusType,
      Amount: Number(bonusForm.Amount),
      Description: bonusForm.Description.trim(),
      IsApproved: bonusForm.IsApproved,
    };

    try {
      setLoading(true);
      console.log("📤 PUT Bonus:", JSON.stringify(body));
      const res = await apiCall(BONUS_BY_ID(editingBonusId), {
        method: "PUT",
        body: JSON.stringify(body),
      });
      const txt = await res.text();
      console.log("📥 Response:", res.status, txt);
      let json: any = null;
      try {
        json = JSON.parse(txt);
      } catch {}
      if (res.ok && json?.Success !== false) {
        Alert.alert("Success", "Bonus updated successfully.");
        closeBonusForm();
        await loadBonuses();
      } else {
        Alert.alert("Update Failed", json?.Message || `Status ${res.status}`);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to update bonus.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // BONUS — DELETE
  // ============================
  const deleteBonus = (id: number) => {
    Alert.alert("Delete Bonus", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setLoading(true);
            const res = await apiCall(BONUS_BY_ID(id), { method: "DELETE" });
            const txt = await res.text();
            let json: any = null;
            try {
              json = JSON.parse(txt);
            } catch {}
            if (res.ok && json?.Success !== false) {
              Alert.alert("Success", "Bonus deleted successfully.");
              await loadBonuses();
            } else {
              Alert.alert(
                "Delete Failed",
                json?.Message || `Status ${res.status}`
              );
            }
          } catch (err: any) {
            Alert.alert("Error", err?.message || "Unable to delete.");
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  // ============================
  // FORM OPEN/CLOSE
  // ============================
  const openCreateOvertime = () => {
    setEditingOvertimeId(null);
    setOvertimeForm({
      EmployeeId: 0,
      PeriodId: selectedPeriod?.PeriodId || 0,
      OvertimeHours: "",
      OvertimeRate: "",
      IsApproved: true,
    });
    setShowOvertimeForm(true);
  };

  const openEditOvertime = (o: Overtime) => {
    setEditingOvertimeId(o.OvertimeId);
    setOvertimeForm({
      EmployeeId: o.EmployeeId,
      PeriodId: o.PeriodId,
      OvertimeHours: String(o.OvertimeHours ?? ""),
      OvertimeRate: String(o.OvertimeRate ?? ""),
      IsApproved: !!o.IsApproved,
    });
    setShowOvertimeForm(true);
  };

  const closeOvertimeForm = () => {
    setShowOvertimeForm(false);
    setEditingOvertimeId(null);
    setPickerType(null);
  };

  const openCreateBonus = () => {
    setEditingBonusId(null);
    setBonusForm({
      EmployeeId: 0,
      PeriodId: selectedPeriod?.PeriodId || 0,
      BonusType: "Performance",
      Amount: "",
      Description: "",
      IsApproved: true,
    });
    setShowBonusForm(true);
  };

  const openEditBonus = (b: Bonus) => {
    setEditingBonusId(b.BonusId);
    setBonusForm({
      EmployeeId: b.EmployeeId,
      PeriodId: b.PeriodId,
      BonusType: b.BonusType || "Performance",
      Amount: String(b.Amount ?? ""),
      Description: b.Description || "",
      IsApproved: !!b.IsApproved,
    });
    setShowBonusForm(true);
  };

  const closeBonusForm = () => {
    setShowBonusForm(false);
    setEditingBonusId(null);
    setPickerType(null);
  };

  // ============================
  // FILTER
  // ============================
  const filteredOvertimes = useMemo(() => {
    if (!search.trim()) return overtimes;
    const s = search.toLowerCase();
    return overtimes.filter(
      (o) =>
        getEmployeeName(o.EmployeeId).toLowerCase().includes(s) ||
        String(o.OvertimeId).includes(s)
    );
  }, [overtimes, search, getEmployeeName]);

  const filteredBonuses = useMemo(() => {
    if (!search.trim()) return bonuses;
    const s = search.toLowerCase();
    return bonuses.filter(
      (b) =>
        getEmployeeName(b.EmployeeId).toLowerCase().includes(s) ||
        (b.BonusType || "").toLowerCase().includes(s) ||
        String(b.BonusId).includes(s)
    );
  }, [bonuses, search, getEmployeeName]);

  // Totals
  const totalOvertimeAmount = useMemo(
    () => overtimes.reduce((sum, o) => sum + Number(o.Amount || 0), 0),
    [overtimes]
  );
  const totalBonusAmount = useMemo(
    () => bonuses.reduce((sum, b) => sum + Number(b.Amount || 0), 0),
    [bonuses]
  );

  // ============================
  // PICKER DATA
  // ============================
  const getPickerData = (): PickerItem[] => {
    if (pickerType === "period") {
      return periods.map((p) => ({
        id: String(p.PeriodId),
        label: p.Name,
        sub: `${formatDate(p.StartDate)} → ${formatDate(p.EndDate)} • ${p.Status}`,
        selected: selectedPeriod?.PeriodId === p.PeriodId,
      }));
    }
    if (pickerType === "employee-overtime" || pickerType === "employee-bonus") {
      const currentId =
        pickerType === "employee-overtime"
          ? overtimeForm.EmployeeId
          : bonusForm.EmployeeId;
      return employees.map((e) => ({
        id: String(e.EmployeeID),
        label: `${e.FirstName || ""} ${e.LastName || ""}`.trim(),
        sub: e.EmployeeCode || "",
        selected: currentId === e.EmployeeID,
      }));
    }
    if (pickerType === "bonus-type") {
      return BONUS_TYPES.map((t) => ({
        id: t,
        label: t,
        sub: "",
        selected: bonusForm.BonusType === t,
      }));
    }
    return [];
  };

  const getPickerTitle = () => {
    if (pickerType === "period") return "Select Payroll Period";
    if (pickerType === "employee-overtime") return "Select Employee";
    if (pickerType === "employee-bonus") return "Select Employee";
    if (pickerType === "bonus-type") return "Select Bonus Type";
    return "";
  };

  const onPickerSelect = (id: string) => {
    if (pickerType === "period") {
      const p = periods.find((x) => String(x.PeriodId) === id);
      if (p) setSelectedPeriod(p);
    } else if (pickerType === "employee-overtime") {
      setOvertimeForm((f) => ({ ...f, EmployeeId: Number(id) }));
    } else if (pickerType === "employee-bonus") {
      setBonusForm((f) => ({ ...f, EmployeeId: Number(id) }));
    } else if (pickerType === "bonus-type") {
      setBonusForm((f) => ({ ...f, BonusType: id }));
    }
    setPickerType(null);
  };

  // ============================
  // RENDER OVERTIME TABLE
  // ============================
  const renderOvertimeTable = () => (
    <View style={styles.listContainer}>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View style={[styles.tableWrapper, { minWidth: 830 }]}>
          <View style={styles.tableHeader}>
            <Text style={[styles.headerText, styles.serialColumn, styles.columnBorder]}>#</Text>
            <Text style={[styles.headerText, styles.employeeColumn, styles.columnBorder]}>EMPLOYEE</Text>
            <Text style={[styles.headerText, styles.hoursColumn, styles.columnBorder]}>HOURS</Text>
            <Text style={[styles.headerText, styles.rateColumn, styles.columnBorder]}>RATE</Text>
            <Text style={[styles.headerText, styles.amountColumn, styles.columnBorder]}>AMOUNT</Text>
            <Text style={[styles.headerText, styles.statusColumn, styles.columnBorder]}>STATUS</Text>
            <Text style={[styles.headerText, styles.actionsColumn, styles.columnBorder]}>ACTIONS</Text>
          </View>

          <FlatList
            data={filteredOvertimes}
            keyExtractor={(item) => String(item.OvertimeId)}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  No overtime records for this period.
                </Text>
              </View>
            }
            contentContainerStyle={styles.flatListContent}
            nestedScrollEnabled
            renderItem={({ item, index }) => (
              <View style={styles.tableRow}>
                <View style={[styles.serialColumn, styles.columnBorder]}>
                  <Text style={styles.serialText}>{index + 1}</Text>
                </View>
                <View style={[styles.employeeColumn, styles.columnBorder]}>
                  <Text style={styles.cellTextBold} numberOfLines={1}>
                    {getEmployeeName(item.EmployeeId)}
                  </Text>
                </View>
                <View style={[styles.hoursColumn, styles.columnBorder]}>
                  <Text style={styles.cellText}>
                    {fmtNumber(item.OvertimeHours)}
                  </Text>
                </View>
                <View style={[styles.rateColumn, styles.columnBorder]}>
                  <Text style={styles.cellText}>
                    {fmtMoney(item.OvertimeRate)}
                  </Text>
                </View>
                <View style={[styles.amountColumn, styles.columnBorder]}>
                  <Text style={styles.cellTextGreen}>
                    {fmtMoney(item.Amount)}
                  </Text>
                </View>
                <View style={[styles.statusColumn, styles.columnBorder]}>
                  <View
                    style={[
                      styles.statusBadge,
                      item.IsApproved
                        ? styles.approvedBadge
                        : styles.pendingBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        item.IsApproved
                          ? styles.approvedText
                          : styles.pendingText,
                      ]}
                    >
                      {item.IsApproved ? "Approved" : "Pending"}
                    </Text>
                  </View>
                </View>
                <View style={[styles.actionsColumn, styles.columnBorder]}>
                  <TouchableOpacity
                    style={[styles.actionButton, styles.editButton]}
                    onPress={() => openEditOvertime(item)}
                  >
                    <Text style={styles.editButtonText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionButton, styles.deleteButton]}
                    onPress={() => deleteOvertime(item.OvertimeId)}
                  >
                    <Text style={styles.deleteButtonText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          />
        </View>
      </ScrollView>
    </View>
  );

  // ============================
  // RENDER BONUS TABLE
  // ============================
  const renderBonusTable = () => (
    <View style={styles.listContainer}>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View style={[styles.tableWrapper, { minWidth: 1000 }]}>
          <View style={styles.tableHeader}>
            <Text style={[styles.headerText, styles.serialColumn, styles.columnBorder]}>#</Text>
            <Text style={[styles.headerText, styles.employeeColumn, styles.columnBorder]}>EMPLOYEE</Text>
            <Text style={[styles.headerText, styles.typeColumn, styles.columnBorder]}>TYPE</Text>
            <Text style={[styles.headerText, styles.amountColumn, styles.columnBorder]}>AMOUNT</Text>
            <Text style={[styles.headerText, styles.descColumn, styles.columnBorder]}>DESCRIPTION</Text>
            <Text style={[styles.headerText, styles.statusColumn, styles.columnBorder]}>STATUS</Text>
            <Text style={[styles.headerText, styles.actionsColumn, styles.columnBorder]}>ACTIONS</Text>
          </View>

          <FlatList
            data={filteredBonuses}
            keyExtractor={(item) => String(item.BonusId)}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  No bonus records for this period.
                </Text>
              </View>
            }
            contentContainerStyle={styles.flatListContent}
            nestedScrollEnabled
            renderItem={({ item, index }) => (
              <View style={styles.tableRow}>
                <View style={[styles.serialColumn, styles.columnBorder]}>
                  <Text style={styles.serialText}>{index + 1}</Text>
                </View>
                <View style={[styles.employeeColumn, styles.columnBorder]}>
                  <Text style={styles.cellTextBold} numberOfLines={1}>
                    {getEmployeeName(item.EmployeeId)}
                  </Text>
                </View>
                <View style={[styles.typeColumn, styles.columnBorder]}>
                  <Text style={styles.cellText} numberOfLines={1}>
                    {item.BonusType || "-"}
                  </Text>
                </View>
                <View style={[styles.amountColumn, styles.columnBorder]}>
                  <Text style={styles.cellTextGreen}>
                    {fmtMoney(item.Amount)}
                  </Text>
                </View>
                <View style={[styles.descColumn, styles.columnBorder]}>
                  <Text style={styles.cellTextLeft} numberOfLines={2}>
                    {item.Description || "-"}
                  </Text>
                </View>
                <View style={[styles.statusColumn, styles.columnBorder]}>
                  <View
                    style={[
                      styles.statusBadge,
                      item.IsApproved
                        ? styles.approvedBadge
                        : styles.pendingBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        item.IsApproved
                          ? styles.approvedText
                          : styles.pendingText,
                      ]}
                    >
                      {item.IsApproved ? "Approved" : "Pending"}
                    </Text>
                  </View>
                </View>
                <View style={[styles.actionsColumn, styles.columnBorder]}>
                  <TouchableOpacity
                    style={[styles.actionButton, styles.editButton]}
                    onPress={() => openEditBonus(item)}
                  >
                    <Text style={styles.editButtonText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionButton, styles.deleteButton]}
                    onPress={() => deleteBonus(item.BonusId)}
                  >
                    <Text style={styles.deleteButtonText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          />
        </View>
      </ScrollView>
    </View>
  );

  // ============================
  // UI
  // ============================
  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>OVERTIME & BONUS</Text>
          <Text style={styles.subtitle}>
            Manage overtime hours and employee bonuses
          </Text>
        </View>
        <TouchableOpacity
          style={styles.newButton}
          onPress={
            activeTab === "overtime" ? openCreateOvertime : openCreateBonus
          }
          disabled={!selectedPeriod}
        >
          <Text style={styles.newButtonText}>
            + {activeTab === "overtime" ? "Add OT" : "Add Bonus"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* PERIOD + SEARCH */}
      <View style={styles.filterContainer}>
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Payroll Period</Text>
          <TouchableOpacity
            style={styles.dropdownSelector}
            onPress={() => setPickerType("period")}
            activeOpacity={0.7}
          >
            <Text style={styles.dropdownText} numberOfLines={1}>
              {selectedPeriod ? selectedPeriod.Name : "Select period"}
            </Text>
            <Text style={styles.dropdownArrow}>▼</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Search</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Employee or type..."
            placeholderTextColor="#9ca3af"
            style={styles.searchInput}
          />
        </View>
      </View>

      {/* TABS */}
      <View style={styles.tabs}>
        {[
          { key: "overtime", label: "Overtime" },
          { key: "bonus", label: "Bonus" },
        ].map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => {
                setActiveTab(t.key as any);
                setSearch("");
              }}
            >
              <Text
                style={[styles.tabText, active && styles.tabTextActive]}
              >
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* TOTALS */}
      <View style={styles.totalsBar}>
        <Text style={styles.totalsLabel}>
          Total {activeTab === "overtime" ? "Overtime" : "Bonus"}
        </Text>
        <Text style={styles.totalsValue}>
          {fmtMoney(
            activeTab === "overtime" ? totalOvertimeAmount : totalBonusAmount
          )}
        </Text>
      </View>

      {/* BODY */}
      {loading && !refreshing ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" />
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      ) : activeTab === "overtime" ? (
        renderOvertimeTable()
      ) : (
        renderBonusTable()
      )}

      {/* OVERTIME FORM MODAL */}
      <Modal
        visible={showOvertimeForm}
        transparent
        animationType="slide"
        onRequestClose={closeOvertimeForm}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.formModal}>
            <ScrollView
              showsVerticalScrollIndicator
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              style={styles.modalScrollView}
            >
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>
                    {editingOvertimeId ? "Edit Overtime" : "Add Overtime"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingOvertimeId
                      ? "Update overtime details"
                      : "Add new overtime record"}
                  </Text>
                </View>
                <TouchableOpacity onPress={closeOvertimeForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Employee *</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setPickerType("employee-overtime")}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.dropdownText,
                    !overtimeForm.EmployeeId && { color: "#9ca3af" },
                  ]}
                  numberOfLines={1}
                >
                  {overtimeForm.EmployeeId
                    ? getEmployeeName(overtimeForm.EmployeeId)
                    : "Select employee"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              <Text style={styles.inputLabel}>Period *</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setPickerType("period")}
                activeOpacity={0.7}
              >
                <Text style={styles.dropdownText} numberOfLines={1}>
                  {overtimeForm.PeriodId
                    ? getPeriodName(overtimeForm.PeriodId)
                    : "Select period"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              <Text style={styles.inputLabel}>Overtime Hours *</Text>
              <TextInput
                value={overtimeForm.OvertimeHours}
                onChangeText={(t) =>
                  setOvertimeForm((f) => ({ ...f, OvertimeHours: t }))
                }
                placeholder="e.g. 5.00"
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                style={styles.input}
              />

              <Text style={styles.inputLabel}>Overtime Rate *</Text>
              <TextInput
                value={overtimeForm.OvertimeRate}
                onChangeText={(t) =>
                  setOvertimeForm((f) => ({ ...f, OvertimeRate: t }))
                }
                placeholder="e.g. 500.00"
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                style={styles.input}
              />

              <View style={styles.previewBox}>
                <Text style={styles.previewLabel}>Total Amount</Text>
                <Text style={styles.previewValue}>
                  {fmtMoney(
                    (Number(overtimeForm.OvertimeHours) || 0) *
                      (Number(overtimeForm.OvertimeRate) || 0)
                  )}
                </Text>
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Is Approved?</Text>
                <Switch
                  value={overtimeForm.IsApproved}
                  onValueChange={(v) =>
                    setOvertimeForm((f) => ({ ...f, IsApproved: v }))
                  }
                  trackColor={{ false: "#d1d5db", true: "#86efac" }}
                  thumbColor={overtimeForm.IsApproved ? "#16a34a" : "#f4f3f4"}
                />
              </View>

              <View style={styles.formButtons}>
                <TouchableOpacity
                  style={[styles.saveButton, loading && { opacity: 0.6 }]}
                  onPress={editingOvertimeId ? updateOvertime : createOvertime}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveButtonText}>
                      {editingOvertimeId ? "Update" : "Save"}
                    </Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={closeOvertimeForm}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* BONUS FORM MODAL */}
      <Modal
        visible={showBonusForm}
        transparent
        animationType="slide"
        onRequestClose={closeBonusForm}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.formModal}>
            <ScrollView
              showsVerticalScrollIndicator
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              style={styles.modalScrollView}
            >
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>
                    {editingBonusId ? "Edit Bonus" : "Add Bonus"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingBonusId
                      ? "Update bonus details"
                      : "Add new bonus record"}
                  </Text>
                </View>
                <TouchableOpacity onPress={closeBonusForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Employee *</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setPickerType("employee-bonus")}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.dropdownText,
                    !bonusForm.EmployeeId && { color: "#9ca3af" },
                  ]}
                  numberOfLines={1}
                >
                  {bonusForm.EmployeeId
                    ? getEmployeeName(bonusForm.EmployeeId)
                    : "Select employee"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              <Text style={styles.inputLabel}>Period *</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setPickerType("period")}
                activeOpacity={0.7}
              >
                <Text style={styles.dropdownText} numberOfLines={1}>
                  {bonusForm.PeriodId
                    ? getPeriodName(bonusForm.PeriodId)
                    : "Select period"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              <Text style={styles.inputLabel}>Bonus Type *</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setPickerType("bonus-type")}
                activeOpacity={0.7}
              >
                <Text style={styles.dropdownText}>
                  {bonusForm.BonusType || "Select bonus type"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              <Text style={styles.inputLabel}>Amount *</Text>
              <TextInput
                value={bonusForm.Amount}
                onChangeText={(t) =>
                  setBonusForm((f) => ({ ...f, Amount: t }))
                }
                placeholder="e.g. 5000.00"
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                style={styles.input}
              />

              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                value={bonusForm.Description}
                onChangeText={(t) =>
                  setBonusForm((f) => ({ ...f, Description: t }))
                }
                placeholder="e.g. Performance bonus for Q3 2026"
                placeholderTextColor="#9ca3af"
                style={[styles.input, { minHeight: 80, textAlignVertical: "top" }]}
                multiline
              />

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Is Approved?</Text>
                <Switch
                  value={bonusForm.IsApproved}
                  onValueChange={(v) =>
                    setBonusForm((f) => ({ ...f, IsApproved: v }))
                  }
                  trackColor={{ false: "#d1d5db", true: "#86efac" }}
                  thumbColor={bonusForm.IsApproved ? "#16a34a" : "#f4f3f4"}
                />
              </View>

              <View style={styles.formButtons}>
                <TouchableOpacity
                  style={[styles.saveButton, loading && { opacity: 0.6 }]}
                  onPress={editingBonusId ? updateBonus : createBonus}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveButtonText}>
                      {editingBonusId ? "Update" : "Save"}
                    </Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={closeBonusForm}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* PICKER MODAL */}
      <Modal
        visible={pickerType !== null}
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
              <Text style={styles.pickerTitle}>{getPickerTitle()}</Text>
              <TouchableOpacity onPress={() => setPickerType(null)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={getPickerData()}
              keyExtractor={(item) => item.id}
              style={styles.pickerList}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.pickerItem,
                    item.selected && styles.pickerItemSelected,
                  ]}
                  onPress={() => onPickerSelect(item.id)}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.pickerItemText,
                        item.selected && styles.pickerItemActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                    {item.sub ? (
                      <Text style={styles.pickerItemSub}>{item.sub}</Text>
                    ) : null}
                  </View>
                  {item.selected && <Text style={styles.pickerCheck}>✓</Text>}
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={{ padding: 30, alignItems: "center" }}>
                  <Text style={{ color: "#9ca3af" }}>No items available</Text>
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 20, fontWeight: "800", color: "#172033" },
  subtitle: { marginTop: 4, fontSize: 12, color: "#6b7280" },
  newButton: {
    backgroundColor: "#16a34a",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 7,
  },
  newButtonText: { color: "#fff", fontSize: 12, fontWeight: "700" },

  filterContainer: {
    margin: 12,
    padding: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e1e5e9",
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "flex-end",
    flexWrap: "wrap",
    gap: 10,
  },
  filterInputContainer: { flex: 1, minWidth: 160 },
  filterLabel: {
    fontSize: 12,
    color: "#374151",
    marginBottom: 6,
    fontWeight: "600",
  },
  searchInput: {
    height: 42,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    paddingHorizontal: 10,
    fontSize: 14,
    color: "#111827",
  },

  dropdownSelector: {
    height: 44,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
    marginBottom: 4,
  },
  dropdownText: { fontSize: 14, color: "#111827", flex: 1 },
  dropdownArrow: { fontSize: 12, color: "#6b7280", marginLeft: 8 },

  tabs: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: "#16a34a" },
  tabText: { fontSize: 13, fontWeight: "700", color: "#6b7280" },
  tabTextActive: { color: "#16a34a" },

  totalsBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#ecfdf5",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#86efac",
  },
  totalsLabel: { fontSize: 12, color: "#166534", fontWeight: "700" },
  totalsValue: { fontSize: 16, fontWeight: "900", color: "#16a34a" },

  // ============================
  // TABLE
  // ============================
  listContainer: {
    flex: 1,
    marginHorizontal: 12,
    marginBottom: 30,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 8,
    overflow: "hidden",
  },
  tableWrapper: { width: "100%" },
  flatListContent: { flexGrow: 1 },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#f8fafc",
    borderBottomWidth: 2,
    borderBottomColor: "#d1d5db",
    paddingVertical: 13,
  },
  headerText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#374151",
    textAlign: "center",
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  columnBorder: {
    borderRightWidth: 1,
    borderRightColor: "#d1d5db",
    paddingHorizontal: 6,
    paddingVertical: 5,
  },

  // Column widths
  serialColumn: { flex: 0, minWidth: 40, width: 40 },
  employeeColumn: { flex: 0, minWidth: 170, width: 170 },
  hoursColumn: { flex: 0, minWidth: 90, width: 90 },
  rateColumn: { flex: 0, minWidth: 110, width: 110 },
  amountColumn: { flex: 0, minWidth: 120, width: 120 },
  typeColumn: { flex: 0, minWidth: 130, width: 130 },
  descColumn: { flex: 0, minWidth: 220, width: 220 },
  statusColumn: { flex: 0, minWidth: 100, width: 100, alignItems: "center" },
  actionsColumn: {
    flex: 0,
    minWidth: 180,
    width: 180,
    flexDirection: "row",
    justifyContent: "center",
    gap: 3,
    borderRightWidth: 0,
  },

  // Cell text
  serialText: { fontSize: 12, color: "#6b7280", textAlign: "center" },
  cellText: { fontSize: 12, color: "#374151", textAlign: "center" },
  cellTextBold: {
    fontSize: 12,
    color: "#111827",
    fontWeight: "600",
    textAlign: "center",
  },
  cellTextGreen: {
    fontSize: 12,
    color: "#16a34a",
    fontWeight: "700",
    textAlign: "center",
  },
  cellTextLeft: { fontSize: 12, color: "#374151", textAlign: "left" },

  // Status badges
  statusBadge: {
    alignSelf: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusText: { fontSize: 10, fontWeight: "600" },
  approvedBadge: { backgroundColor: "#dcfce7" },
  approvedText: { color: "#16a34a" },
  pendingBadge: { backgroundColor: "#fef3c7" },
  pendingText: { color: "#d97706" },

  // Action buttons
  actionButton: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
  },
  editButton: { borderColor: "#eab308" },
  deleteButton: { borderColor: "#ef4444" },
  editButtonText: { color: "#ca8a04", fontSize: 9, fontWeight: "600" },
  deleteButtonText: { color: "#dc2626", fontSize: 9, fontWeight: "600" },

  // States
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 10, color: "#6b7280" },
  emptyBox: { paddingVertical: 50, alignItems: "center" },
  emptyText: { color: "#6b7280", fontSize: 13 },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 18,
  },
  formModal: {
    width: "100%",
    maxWidth: 500,
    maxHeight: "90%",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
  },
  modalScrollView: { flexGrow: 1 },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  modalTitle: { fontSize: 20, fontWeight: "800", color: "#172033" },
  modalSubtitle: { marginTop: 4, fontSize: 12, color: "#6b7280" },
  closeText: { fontSize: 22, color: "#6b7280", padding: 3 },

  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 7,
    marginTop: 8,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#111827",
    backgroundColor: "#fff",
    marginBottom: 4,
  },

  previewBox: {
    marginTop: 12,
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#86efac",
    borderRadius: 8,
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  previewLabel: { fontSize: 13, fontWeight: "700", color: "#166534" },
  previewValue: { fontSize: 16, fontWeight: "900", color: "#16a34a" },

  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
    marginTop: 8,
  },
  switchLabel: { fontSize: 14, fontWeight: "600", color: "#374151" },

  formButtons: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 25,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
  },
  cancelButton: {
    backgroundColor: "#f3f4f6",
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 7,
  },
  cancelButtonText: { color: "#374151", fontWeight: "600" },
  saveButton: {
    backgroundColor: "#16a34a",
    paddingHorizontal: 25,
    paddingVertical: 12,
    borderRadius: 7,
    minWidth: 100,
    alignItems: "center",
  },
  saveButtonText: { color: "#fff", fontWeight: "700" },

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
  pickerItemText: { fontSize: 14, color: "#374151", fontWeight: "700" },
  pickerItemActive: { color: "#16a34a", fontWeight: "800" },
  pickerItemSub: { fontSize: 11, color: "#6b7280", marginTop: 3 },
  pickerCheck: { fontSize: 16, color: "#16a34a", fontWeight: "800" },
});

export default OvertimeBonusScreen;