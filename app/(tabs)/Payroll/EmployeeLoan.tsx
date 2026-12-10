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
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import DateTimePicker from "@react-native-community/datetimepicker";

// ============================
// API CONFIG
// ============================
const BASE = "http://erp.byteheart.com/api";
const EMPLOYEES_URL = `${BASE}/hr/employees`;
const LOANS_BY_EMP = (empId: number) =>
  `${BASE}/payroll/loans/employee/${empId}`;
const LOAN_BY_ID = (loanId: number) => `${BASE}/payroll/loans/${loanId}`;
const LOANS_URL = `${BASE}/payroll/loans`;
const REFRESH_TOKEN_URL = `${BASE}/auth/refresh-token`;

const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

// ============================
// TYPES
// ============================
type Employee = {
  EmployeeID: number;
  EmployeeCode: string;
  FirstName: string;
  LastName: string;
  DepartmentName?: string;
};

type Loan = {
  LoanId: number;
  EmployeeId: number;
  Type: string;
  PrincipalAmount: number;
  MonthlyInstallment: number;
  RemainingBalance: number;
  StartDate: string;
  EndDate: string;
  InterestRate: number;
  Status: string;
  ApprovedBy?: string | null;
  ApprovedOn?: string | null;
  CreatedDate?: string;
  CreatedBy?: string | null;
  UpdatedDate?: string | null;
  UpdatedBy?: string | null;
  Employee?: any;
};

type FormData = {
  EmployeeId: number;
  Type: string;
  PrincipalAmount: string;
  MonthlyInstallment: string;
  RemainingBalance: string;
  StartDate: string;
  EndDate: string;
  InterestRate: string;
  Status: string;
};

// ============================
// OPTIONS
// ============================
const TYPE_OPTIONS = [
  { label: "Loan", value: "Loan" },
  { label: "Advance", value: "Advance" },
];

const STATUS_OPTIONS = [
  { label: "Active", value: "Active" },
  { label: "Closed", value: "Closed" },
  { label: "Pending", value: "Pending" },
  { label: "Rejected", value: "Rejected" },
];

const FILTER_STATUS_OPTIONS = [
  { label: "All Status", value: "all" },
  { label: "Active", value: "Active" },
  { label: "Closed", value: "Closed" },
  { label: "Pending", value: "Pending" },
  { label: "Rejected", value: "Rejected" },
];

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  Active: { bg: "#dcfce7", text: "#16a34a" },
  Closed: { bg: "#e5e7eb", text: "#374151" },
  Pending: { bg: "#fef3c7", text: "#d97706" },
  Rejected: { bg: "#fee2e2", text: "#dc2626" },
};

const PAGE_SIZE_OPTIONS = [10, 30, 50];

// ============================
// HELPERS
// ============================
const toDateObj = (s: string): Date => {
  if (!s) return new Date();
  const d = new Date(s);
  return isNaN(d.getTime()) ? new Date() : d;
};

const toDateString = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const fmtMoney = (n?: number) => {
  if (n === undefined || n === null || isNaN(Number(n))) return "-";
  return Number(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

// ============================
// MAIN COMPONENT
// ============================
const EmployeeLoanScreen = () => {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Selected employee
  const [selectedEmpId, setSelectedEmpId] = useState<number>(0);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modals
  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [formData, setFormData] = useState<FormData>({
    EmployeeId: 0,
    Type: "Loan",
    PrincipalAmount: "",
    MonthlyInstallment: "",
    RemainingBalance: "",
    StartDate: "",
    EndDate: "",
    InterestRate: "0",
    Status: "Active",
  });

  // Date pickers
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);

  // Filter status dropdown
  const [showStatusFilterDropdown, setShowStatusFilterDropdown] = useState(false);

  // Picker modal
  type PickerType =
    | "employee"
    | "employee-form"
    | "type"
    | "status"
    | null;
  const [pickerType, setPickerType] = useState<PickerType>(null);

  // Search inside employee picker
  const [empPickerSearch, setEmpPickerSearch] = useState("");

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
      if (list.length > 0 && !selectedEmpId) {
        setSelectedEmpId(list[0].EmployeeID);
      }
    } catch (err) {
      console.log("loadEmployees error:", err);
    }
  }, [selectedEmpId]);

  // ============================
  // LOAD LOANS (only for selected employee)
  // ============================
  const loadLoans = useCallback(async () => {
    if (!selectedEmpId) return;
    try {
      setLoading(true);
      const res = await apiCall(LOANS_BY_EMP(selectedEmpId), { method: "GET" });
      if (!res.ok) {
        Alert.alert("Error", `Failed to load loans (${res.status})`);
        setLoans([]);
        return;
      }
      const data = await res.json();
      const list = normalizeList(data);
      list.sort((a, b) => (b.LoanId || 0) - (a.LoanId || 0));
      setLoans(list);
      setPage(1);
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to load loans.");
      setLoans([]);
    } finally {
      setLoading(false);
    }
  }, [selectedEmpId]);

  useEffect(() => {
    loadEmployees();
  }, []);

  useEffect(() => {
    if (selectedEmpId) loadLoans();
  }, [selectedEmpId, loadLoans]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadEmployees(), loadLoans()]);
    setRefreshing(false);
  }, [loadEmployees, loadLoans]);

  // ============================
  // GET LOAN BY ID
  // ============================
  const getLoanById = async (loanId: number) => {
    try {
      setLoading(true);
      const res = await apiCall(LOAN_BY_ID(loanId), { method: "GET" });
      if (!res.ok) {
        Alert.alert("Error", `Failed to load loan (${res.status})`);
        return;
      }
      const data = await res.json();
      const item = data?.Data || data?.data || data;
      if (item && item.LoanId) {
        setSelectedLoan(item);
        setShowDetails(true);
      } else {
        const local = loans.find((l) => l.LoanId === loanId);
        if (local) {
          setSelectedLoan(local);
          setShowDetails(true);
        } else {
          Alert.alert("Error", "Loan not found.");
        }
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to load loan.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CREATE
  // ============================
  const createLoan = async () => {
    if (!formData.EmployeeId) return Alert.alert("Validation", "Employee is required.");
    if (!formData.Type) return Alert.alert("Validation", "Type is required.");
    if (!formData.PrincipalAmount || isNaN(Number(formData.PrincipalAmount)))
      return Alert.alert("Validation", "Principal Amount is required.");
    if (!formData.MonthlyInstallment || isNaN(Number(formData.MonthlyInstallment)))
      return Alert.alert("Validation", "Monthly Installment is required.");
    if (!formData.StartDate) return Alert.alert("Validation", "Start Date is required.");
    if (!formData.EndDate) return Alert.alert("Validation", "End Date is required.");
    if (!formData.Status) return Alert.alert("Validation", "Status is required.");

    const body = {
      EmployeeId: formData.EmployeeId,
      Type: formData.Type,
      PrincipalAmount: Number(formData.PrincipalAmount),
      MonthlyInstallment: Number(formData.MonthlyInstallment),
      RemainingBalance: Number(
        formData.RemainingBalance || formData.PrincipalAmount
      ),
      StartDate: formData.StartDate,
      EndDate: formData.EndDate,
      InterestRate: Number(formData.InterestRate || 0),
      Status: formData.Status,
    };

    try {
      setLoading(true);
      console.log("📤 POST loan body:", JSON.stringify(body));
      const res = await apiCall(LOANS_URL, {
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
        Alert.alert("Success", "Loan created successfully.");
        closeForm();
        await loadLoans();
      } else {
        Alert.alert("Create Failed", json?.Message || `Status ${res.status}`);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to create loan.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // UPDATE
  // ============================
  const updateLoan = async () => {
    if (!editingId) return;
    if (!formData.EmployeeId) return Alert.alert("Validation", "Employee is required.");
    if (!formData.Type) return Alert.alert("Validation", "Type is required.");
    if (!formData.PrincipalAmount || isNaN(Number(formData.PrincipalAmount)))
      return Alert.alert("Validation", "Principal Amount is required.");
    if (!formData.MonthlyInstallment || isNaN(Number(formData.MonthlyInstallment)))
      return Alert.alert("Validation", "Monthly Installment is required.");
    if (!formData.StartDate) return Alert.alert("Validation", "Start Date is required.");
    if (!formData.EndDate) return Alert.alert("Validation", "End Date is required.");
    if (!formData.Status) return Alert.alert("Validation", "Status is required.");

    const body = {
      LoanId: editingId,
      EmployeeId: formData.EmployeeId,
      Type: formData.Type,
      PrincipalAmount: Number(formData.PrincipalAmount),
      MonthlyInstallment: Number(formData.MonthlyInstallment),
      RemainingBalance: Number(
        formData.RemainingBalance || formData.PrincipalAmount
      ),
      StartDate: formData.StartDate,
      EndDate: formData.EndDate,
      InterestRate: Number(formData.InterestRate || 0),
      Status: formData.Status,
    };

    try {
      setLoading(true);
      console.log("📤 PUT loan body:", JSON.stringify(body));
      const res = await apiCall(LOAN_BY_ID(editingId), {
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
        Alert.alert("Success", "Loan updated successfully.");
        closeForm();
        await loadLoans();
      } else {
        Alert.alert("Update Failed", json?.Message || `Status ${res.status}`);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to update loan.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // DELETE
  // ============================
  const deleteLoan = (loanId: number) => {
    Alert.alert("Delete Loan", "Are you sure you want to delete this loan?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setLoading(true);
            const res = await apiCall(LOAN_BY_ID(loanId), {
              method: "DELETE",
            });
            const txt = await res.text();
            let json: any = null;
            try {
              json = JSON.parse(txt);
            } catch {}

            if (res.ok && json?.Success !== false) {
              Alert.alert("Success", "Loan deleted successfully.");
              await loadLoans();
            } else {
              Alert.alert("Delete Failed", json?.Message || `Status ${res.status}`);
            }
          } catch (err: any) {
            Alert.alert("Error", err?.message || "Unable to delete loan.");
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
  const openCreateForm = () => {
    setEditingId(null);
    setFormData({
      EmployeeId: selectedEmpId || 0,
      Type: "Loan",
      PrincipalAmount: "",
      MonthlyInstallment: "",
      RemainingBalance: "",
      StartDate: toDateString(new Date()),
      EndDate: "",
      InterestRate: "0",
      Status: "Active",
    });
    setShowForm(true);
  };

  const openEditForm = (item: Loan) => {
    setEditingId(item.LoanId);
    setFormData({
      EmployeeId: item.EmployeeId || 0,
      Type: item.Type || "Loan",
      PrincipalAmount: String(item.PrincipalAmount ?? ""),
      MonthlyInstallment: String(item.MonthlyInstallment ?? ""),
      RemainingBalance: String(item.RemainingBalance ?? ""),
      StartDate: item.StartDate ? item.StartDate.split("T")[0] : "",
      EndDate: item.EndDate ? item.EndDate.split("T")[0] : "",
      InterestRate: String(item.InterestRate ?? 0),
      Status: item.Status || "Active",
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setPickerType(null);
    setEmpPickerSearch("");
    setShowStartPicker(false);
    setShowEndPicker(false);
  };

  // ============================
  // DATE PICKERS
  // ============================
  const onStartChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === "android") setShowStartPicker(false);
    if (event?.type === "dismissed") {
      setShowStartPicker(false);
      return;
    }
    if (selectedDate) {
      setFormData((p) => ({ ...p, StartDate: toDateString(selectedDate) }));
    }
  };

  const onEndChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === "android") setShowEndPicker(false);
    if (event?.type === "dismissed") {
      setShowEndPicker(false);
      return;
    }
    if (selectedDate) {
      setFormData((p) => ({ ...p, EndDate: toDateString(selectedDate) }));
    }
  };

  // ============================
  // FORMAT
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

  const getEmployeeName = (id?: number) => {
    const e = employees.find((x) => x.EmployeeID === id);
    if (!e) return "-";
    return `${e.FirstName || ""} ${e.LastName || ""}`.trim() || "-";
  };

  // ============================
  // FILTER
  // ============================
  const filteredData = loans.filter((item) => {
    if (statusFilter === "all") return true;
    return item.Status === statusFilter;
  });

  // ============================
  // PAGINATION
  // ============================
  const totalPages = Math.ceil(filteredData.length / pageSize);
  const paginatedData = filteredData.slice(
    (page - 1) * pageSize,
    page * pageSize
  );

  useEffect(() => {
    if (page > totalPages && totalPages > 0) setPage(totalPages);
  }, [totalPages, page]);

  const getVisiblePages = () => {
    const pages: (number | string)[] = [];
    const maxVisible = 5;
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (page <= 3) {
        for (let i = 1; i <= 4; i++) pages.push(i);
        pages.push("...");
        pages.push(totalPages);
      } else if (page >= totalPages - 2) {
        pages.push(1);
        pages.push("...");
        for (let i = totalPages - 3; i <= totalPages; i++) pages.push(i);
      } else {
        pages.push(1);
        pages.push("...");
        for (let i = page - 1; i <= page + 1; i++) pages.push(i);
        pages.push("...");
        pages.push(totalPages);
      }
    }
    return pages;
  };

  // ============================
  // PICKER DATA (with search)
  // ============================
  const getPickerData = () => {
    if (pickerType === "employee" || pickerType === "employee-form") {
      const s = empPickerSearch.trim().toLowerCase();
      return employees
        .filter((e) => {
          if (!s) return true;
          const full =
            `${e.FirstName || ""} ${e.LastName || ""}`.toLowerCase();
          const code = (e.EmployeeCode || "").toLowerCase();
          return full.includes(s) || code.includes(s);
        })
        .map((e) => ({
          id: String(e.EmployeeID),
          label:
            `${e.FirstName || ""} ${e.LastName || ""}`.trim() +
            (e.EmployeeCode ? ` (${e.EmployeeCode})` : ""),
          selected:
            pickerType === "employee-form"
              ? formData.EmployeeId === e.EmployeeID
              : selectedEmpId === e.EmployeeID,
        }));
    }
    if (pickerType === "type") {
      return TYPE_OPTIONS.map((t) => ({
        id: t.value,
        label: t.label,
        selected: formData.Type === t.value,
      }));
    }
    if (pickerType === "status") {
      return STATUS_OPTIONS.map((s) => ({
        id: s.value,
        label: s.label,
        selected: formData.Status === s.value,
      }));
    }
    return [];
  };

  const getPickerTitle = () => {
    if (pickerType === "employee" || pickerType === "employee-form")
      return "Select Employee";
    if (pickerType === "type") return "Select Loan Type";
    if (pickerType === "status") return "Select Status";
    return "";
  };

  const onPickerSelect = (id: string) => {
    if (pickerType === "employee") {
      setSelectedEmpId(Number(id));
      setEmpPickerSearch("");
    } else if (pickerType === "employee-form") {
      setFormData((p) => ({ ...p, EmployeeId: Number(id) }));
      setEmpPickerSearch("");
    } else if (pickerType === "type") {
      setFormData((p) => ({ ...p, Type: id }));
    } else if (pickerType === "status") {
      setFormData((p) => ({ ...p, Status: id }));
    }
    setPickerType(null);
  };

  // ============================
  // RENDER ROW
  // ============================
  const renderItem = ({
    item,
    index,
  }: {
    item: Loan;
    index: number;
  }) => {
    const serialNumber = (page - 1) * pageSize + index + 1;
    const statusColors = STATUS_COLORS[item.Status] || STATUS_COLORS.Pending;

    return (
      <View style={styles.tableRow}>
        <View style={[styles.serialColumn, styles.columnBorder]}>
          <Text style={styles.serialText}>{serialNumber}</Text>
        </View>

        <View style={[styles.idColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>#{item.LoanId}</Text>
        </View>

        <View style={[styles.typeColumn, styles.columnBorder]}>
          <Text style={styles.cellTextBold}>{item.Type || "-"}</Text>
        </View>

        <View style={[styles.moneyColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>{fmtMoney(item.PrincipalAmount)}</Text>
        </View>

        <View style={[styles.moneyColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>{fmtMoney(item.MonthlyInstallment)}</Text>
        </View>

        <View style={[styles.moneyColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>{fmtMoney(item.RemainingBalance)}</Text>
        </View>

        <View style={[styles.dateColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>{formatDate(item.StartDate)}</Text>
        </View>

        <View style={[styles.dateColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>{formatDate(item.EndDate)}</Text>
        </View>

        <View style={[styles.rateColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>{item.InterestRate ?? 0}%</Text>
        </View>

        <View style={[styles.statusColumn, styles.columnBorder]}>
          <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
            <Text style={[styles.statusText, { color: statusColors.text }]}>
              {item.Status}
            </Text>
          </View>
        </View>

        <View style={[styles.actionsColumn, styles.columnBorder]}>
          <TouchableOpacity
            style={[styles.actionButton, styles.viewButton]}
            onPress={() => getLoanById(item.LoanId)}
          >
            <Text style={styles.viewButtonText}>View</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.editButton]}
            onPress={() => openEditForm(item)}
          >
            <Text style={styles.editButtonText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.deleteButton]}
            onPress={() => deleteLoan(item.LoanId)}
          >
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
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
          <Text style={styles.title}>EMPLOYEE LOANS</Text>
          <Text style={styles.subtitle}>Manage employee loans & advances</Text>
        </View>
        <TouchableOpacity
          style={styles.newButton}
          onPress={openCreateForm}
          disabled={!selectedEmpId}
        >
          <Text style={styles.newButtonText}>+ Create</Text>
        </TouchableOpacity>
      </View>

      {/* FILTERS */}
      <View style={styles.filterContainer}>
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Employee</Text>
          <TouchableOpacity
            style={styles.dropdownSelector}
            onPress={() => {
              setEmpPickerSearch("");
              setPickerType("employee");
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.dropdownText} numberOfLines={1}>
              {selectedEmpId
                ? getEmployeeName(selectedEmpId)
                : "Select employee"}
            </Text>
            <Text style={styles.dropdownArrow}>▼</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Status</Text>
          <View style={[styles.dropdownContainer, { zIndex: 10 }]}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => setShowStatusFilterDropdown(!showStatusFilterDropdown)}
            >
              <Text style={styles.dropdownText}>
                {FILTER_STATUS_OPTIONS.find((s) => s.value === statusFilter)?.label ||
                  "All Status"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            {showStatusFilterDropdown && (
              <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                {FILTER_STATUS_OPTIONS.map((o) => (
                  <TouchableOpacity
                    key={o.value}
                    style={[
                      styles.dropdownItem,
                      statusFilter === o.value && styles.dropdownItemSelected,
                    ]}
                    onPress={() => {
                      setStatusFilter(o.value);
                      setPage(1);
                      setShowStatusFilterDropdown(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.dropdownItemText,
                        statusFilter === o.value && styles.dropdownItemActive,
                      ]}
                    >
                      {o.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>

        <TouchableOpacity
          style={styles.resetButton}
          onPress={() => {
            setStatusFilter("all");
            setPage(1);
          }}
        >
          <Text style={styles.resetButtonText}>Reset</Text>
        </TouchableOpacity>
      </View>

      {/* LIST */}
      <View style={styles.listContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View style={styles.tableWrapper}>
            <View style={styles.tableHeader}>
              <Text style={[styles.headerText, styles.serialColumn, styles.columnBorder]}>#</Text>
              <Text style={[styles.headerText, styles.idColumn, styles.columnBorder]}>ID</Text>
              <Text style={[styles.headerText, styles.typeColumn, styles.columnBorder]}>TYPE</Text>
              <Text style={[styles.headerText, styles.moneyColumn, styles.columnBorder]}>PRINCIPAL</Text>
              <Text style={[styles.headerText, styles.moneyColumn, styles.columnBorder]}>INSTALLMENT</Text>
              <Text style={[styles.headerText, styles.moneyColumn, styles.columnBorder]}>REMAINING</Text>
              <Text style={[styles.headerText, styles.dateColumn, styles.columnBorder]}>START</Text>
              <Text style={[styles.headerText, styles.dateColumn, styles.columnBorder]}>END</Text>
              <Text style={[styles.headerText, styles.rateColumn, styles.columnBorder]}>RATE</Text>
              <Text style={[styles.headerText, styles.statusColumn, styles.columnBorder]}>STATUS</Text>
              <Text style={[styles.headerText, styles.actionsColumn, styles.columnBorder]}>ACTIONS</Text>
            </View>

            {loading && !refreshing ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" />
                <Text style={styles.loadingText}>Loading...</Text>
              </View>
            ) : (
              <FlatList
                data={paginatedData}
                keyExtractor={(item) => String(item.LoanId)}
                renderItem={renderItem}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>
                      No loans found for this employee.
                    </Text>
                  </View>
                }
                contentContainerStyle={styles.flatListContent}
                nestedScrollEnabled
              />
            )}
          </View>
        </ScrollView>

        {/* PAGINATION */}
        {filteredData.length > 0 && (
          <View style={styles.pagination}>
            <View style={styles.paginationLeft}>
              <Text style={styles.entriesText}>
                {(page - 1) * pageSize + 1} to{" "}
                {Math.min(page * pageSize, filteredData.length)} of{" "}
                {filteredData.length}
              </Text>
              <View style={styles.pageSizeContainer}>
                <TouchableOpacity
                  style={styles.pageSizeSelector}
                  onPress={() => setShowPageSizeDropdown(!showPageSizeDropdown)}
                >
                  <Text style={styles.pageSizeText}>{pageSize}</Text>
                  <Text style={styles.pageSizeArrow}>▼</Text>
                </TouchableOpacity>
                {showPageSizeDropdown && (
                  <View style={styles.pageSizeMenu}>
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <TouchableOpacity
                        key={size}
                        style={styles.pageSizeItem}
                        onPress={() => {
                          setPageSize(size);
                          setPage(1);
                          setShowPageSizeDropdown(false);
                        }}
                      >
                        <Text
                          style={[
                            styles.pageSizeItemText,
                            pageSize === size && styles.pageSizeItemActive,
                          ]}
                        >
                          {size}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            </View>

            <View style={styles.paginationButtons}>
              <TouchableOpacity
                disabled={page === 1}
                onPress={() => setPage((p) => Math.max(1, p - 1))}
                style={[styles.pageButton, page === 1 && styles.disabledButton]}
              >
                <Text>‹ Prev</Text>
              </TouchableOpacity>

              {getVisiblePages().map((it, idx) => {
                if (it === "...") {
                  return (
                    <View key={`e-${idx}`} style={styles.ellipsis}>
                      <Text style={styles.ellipsisText}>…</Text>
                    </View>
                  );
                }
                return (
                  <TouchableOpacity
                    key={it}
                    onPress={() => setPage(it as number)}
                    style={[
                      styles.pageNumberButton,
                      page === it && styles.activePageButton,
                    ]}
                  >
                    <Text
                      style={[
                        styles.pageNumberText,
                        page === it && styles.activePageText,
                      ]}
                    >
                      {it}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                disabled={page >= totalPages}
                onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                style={[
                  styles.pageButton,
                  page >= totalPages && styles.disabledButton,
                ]}
              >
                <Text>Next ›</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* CREATE / EDIT MODAL */}
      <Modal
        visible={showForm}
        transparent
        animationType="slide"
        onRequestClose={closeForm}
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
                    {editingId ? "Edit Loan" : "Create Loan"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingId
                      ? "Update loan details"
                      : "Add a new employee loan"}
                  </Text>
                </View>
                <TouchableOpacity onPress={closeForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Employee */}
              <Text style={styles.inputLabel}>Employee *</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => {
                  setEmpPickerSearch("");
                  setPickerType("employee-form");
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.dropdownText} numberOfLines={1}>
                  {formData.EmployeeId
                    ? getEmployeeName(formData.EmployeeId)
                    : "Select employee"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              {/* Type */}
              <Text style={styles.inputLabel}>Type *</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setPickerType("type")}
                activeOpacity={0.7}
              >
                <Text style={styles.dropdownText}>
                  {formData.Type || "Select type"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              {/* Principal */}
              <Text style={styles.inputLabel}>Principal Amount *</Text>
              <TextInput
                value={formData.PrincipalAmount}
                onChangeText={(t) =>
                  setFormData((p) => ({ ...p, PrincipalAmount: t }))
                }
                placeholder="e.g. 50000"
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                style={styles.input}
              />

              {/* Monthly Installment */}
              <Text style={styles.inputLabel}>Monthly Installment *</Text>
              <TextInput
                value={formData.MonthlyInstallment}
                onChangeText={(t) =>
                  setFormData((p) => ({ ...p, MonthlyInstallment: t }))
                }
                placeholder="e.g. 5000"
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                style={styles.input}
              />

              {/* Remaining Balance */}
              <Text style={styles.inputLabel}>Remaining Balance</Text>
              <TextInput
                value={formData.RemainingBalance}
                onChangeText={(t) =>
                  setFormData((p) => ({ ...p, RemainingBalance: t }))
                }
                placeholder="Default = Principal Amount"
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                style={styles.input}
              />

              {/* Start Date */}
              <Text style={styles.inputLabel}>Start Date *</Text>
              <TouchableOpacity
                style={styles.dateInput}
                onPress={() => setShowStartPicker(true)}
                activeOpacity={0.7}
              >
                <Text
                  style={
                    formData.StartDate
                      ? styles.dateInputText
                      : styles.dateInputPlaceholder
                  }
                >
                  {formData.StartDate || "Select start date"}
                </Text>
                <Text style={styles.calendarIcon}>📅</Text>
              </TouchableOpacity>

              {showStartPicker && (
                <>
                  {Platform.OS === "ios" ? (
                    <View style={styles.iosPickerContainer}>
                      <View style={styles.iosPickerHeader}>
                        <TouchableOpacity
                          onPress={() => setShowStartPicker(false)}
                        >
                          <Text style={styles.iosPickerDone}>Done</Text>
                        </TouchableOpacity>
                      </View>
                      <DateTimePicker
                        value={toDateObj(formData.StartDate)}
                        mode="date"
                        display="spinner"
                        onChange={onStartChange}
                      />
                    </View>
                  ) : (
                    <DateTimePicker
                      value={toDateObj(formData.StartDate)}
                      mode="date"
                      display="default"
                      onChange={onStartChange}
                    />
                  )}
                </>
              )}

              {/* End Date */}
              <Text style={styles.inputLabel}>End Date *</Text>
              <TouchableOpacity
                style={styles.dateInput}
                onPress={() => setShowEndPicker(true)}
                activeOpacity={0.7}
              >
                <Text
                  style={
                    formData.EndDate
                      ? styles.dateInputText
                      : styles.dateInputPlaceholder
                  }
                >
                  {formData.EndDate || "Select end date"}
                </Text>
                <Text style={styles.calendarIcon}>📅</Text>
              </TouchableOpacity>

              {showEndPicker && (
                <>
                  {Platform.OS === "ios" ? (
                    <View style={styles.iosPickerContainer}>
                      <View style={styles.iosPickerHeader}>
                        <TouchableOpacity
                          onPress={() => setShowEndPicker(false)}
                        >
                          <Text style={styles.iosPickerDone}>Done</Text>
                        </TouchableOpacity>
                      </View>
                      <DateTimePicker
                        value={toDateObj(formData.EndDate)}
                        mode="date"
                        display="spinner"
                        onChange={onEndChange}
                      />
                    </View>
                  ) : (
                    <DateTimePicker
                      value={toDateObj(formData.EndDate)}
                      mode="date"
                      display="default"
                      onChange={onEndChange}
                    />
                  )}
                </>
              )}

              {/* Interest Rate */}
              <Text style={styles.inputLabel}>Interest Rate (%)</Text>
              <TextInput
                value={formData.InterestRate}
                onChangeText={(t) =>
                  setFormData((p) => ({ ...p, InterestRate: t }))
                }
                placeholder="e.g. 5.00"
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                style={styles.input}
              />

              {/* Status */}
              <Text style={styles.inputLabel}>Status *</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setPickerType("status")}
                activeOpacity={0.7}
              >
                <Text style={styles.dropdownText}>
                  {formData.Status || "Select status"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              <View style={styles.formButtons}>
                <TouchableOpacity
                  style={[styles.saveButton, loading && { opacity: 0.6 }]}
                  onPress={editingId ? updateLoan : createLoan}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveButtonText}>
                      {editingId ? "Update" : "Save"}
                    </Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity style={styles.cancelButton} onPress={closeForm}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* PICKER MODAL — employee / type / status (with search for employee) */}
      <Modal
        visible={pickerType !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPickerType(null);
          setEmpPickerSearch("");
        }}
      >
        <TouchableOpacity
          style={styles.pickerOverlay}
          activeOpacity={1}
          onPress={() => {
            setPickerType(null);
            setEmpPickerSearch("");
          }}
        >
          <View
            style={styles.pickerContent}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>{getPickerTitle()}</Text>
              <TouchableOpacity
                onPress={() => {
                  setPickerType(null);
                  setEmpPickerSearch("");
                }}
              >
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Search only for employee picker */}
            {(pickerType === "employee" || pickerType === "employee-form") && (
              <View style={styles.pickerSearchBox}>
                <TextInput
                  value={empPickerSearch}
                  onChangeText={setEmpPickerSearch}
                  placeholder="Search employee by name or code..."
                  placeholderTextColor="#9ca3af"
                  style={styles.pickerSearchInput}
                  autoCorrect={false}
                />
                {empPickerSearch.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setEmpPickerSearch("")}
                    style={styles.pickerSearchClear}
                  >
                    <Text style={styles.pickerSearchClearText}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            <FlatList
              data={getPickerData()}
              keyExtractor={(item) => item.id}
              style={styles.pickerList}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.pickerItem,
                    item.selected && styles.pickerItemSelected,
                  ]}
                  onPress={() => onPickerSelect(item.id)}
                >
                  <Text
                    style={[
                      styles.pickerItemText,
                      item.selected && styles.pickerItemActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                  {item.selected && <Text style={styles.pickerCheck}>✓</Text>}
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={{ padding: 30, alignItems: "center" }}>
                  <Text style={{ color: "#9ca3af" }}>
                    {empPickerSearch
                      ? "No matching employees"
                      : "No items available"}
                  </Text>
                </View>
              }
            />
          </View>
        </TouchableOpacity>
      </Modal>

      {/* DETAILS MODAL */}
      <Modal
        visible={showDetails}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDetails(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.detailsModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Loan Details</Text>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedLoan && (
              <ScrollView showsVerticalScrollIndicator>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Loan ID</Text>
                  <Text style={styles.detailValue}>#{selectedLoan.LoanId}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Employee</Text>
                  <Text style={styles.detailValue}>
                    {getEmployeeName(selectedLoan.EmployeeId)}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Type</Text>
                  <Text style={styles.detailValue}>{selectedLoan.Type || "-"}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Principal Amount</Text>
                  <Text style={styles.detailValue}>
                    {fmtMoney(selectedLoan.PrincipalAmount)}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Monthly Installment</Text>
                  <Text style={styles.detailValue}>
                    {fmtMoney(selectedLoan.MonthlyInstallment)}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Remaining Balance</Text>
                  <Text style={[styles.detailValue, { color: "#dc2626" }]}>
                    {fmtMoney(selectedLoan.RemainingBalance)}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Start Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(selectedLoan.StartDate)}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>End Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(selectedLoan.EndDate)}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Interest Rate</Text>
                  <Text style={styles.detailValue}>
                    {selectedLoan.InterestRate ?? 0}%
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor:
                          STATUS_COLORS[selectedLoan.Status]?.bg || "#f3f4f6",
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color:
                            STATUS_COLORS[selectedLoan.Status]?.text || "#374151",
                        },
                      ]}
                    >
                      {selectedLoan.Status}
                    </Text>
                  </View>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Approved By</Text>
                  <Text style={styles.detailValue}>
                    {selectedLoan.ApprovedBy || "-"}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Approved On</Text>
                  <Text style={styles.detailValue}>
                    {selectedLoan.ApprovedOn
                      ? formatDate(selectedLoan.ApprovedOn)
                      : "-"}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Created Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(selectedLoan.CreatedDate)}
                  </Text>
                </View>
              </ScrollView>
            )}

            <TouchableOpacity
              style={styles.closeDetailsButton}
              onPress={() => setShowDetails(false)}
            >
              <Text style={styles.closeDetailsText}>Close</Text>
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

  header: { backgroundColor: "#fff", paddingHorizontal: 20, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: "#e5e7eb", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 22, fontWeight: "800", color: "#172033" },
  subtitle: { marginTop: 4, fontSize: 13, color: "#6b7280" },
  newButton: { backgroundColor: "#16a34a", paddingHorizontal: 16, paddingVertical: 12, borderRadius: 7 },
  newButtonText: { color: "#fff", fontSize: 13, fontWeight: "700" },

  filterContainer: { margin: 12, padding: 14, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e1e5e9", borderRadius: 8, flexDirection: "row", alignItems: "flex-end", flexWrap: "wrap", gap: 10 },
  filterInputContainer: { flex: 1, minWidth: 180 },
  filterLabel: { fontSize: 12, color: "#374151", marginBottom: 6, fontWeight: "600" },

  dropdownContainer: { position: "relative", zIndex: 100 },
  dropdownSelector: { height: 44, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff", marginBottom: 4 },
  dropdownText: { fontSize: 14, color: "#111827", flex: 1 },
  dropdownArrow: { fontSize: 12, color: "#6b7280", marginLeft: 8 },
  dropdownMenu: { position: "absolute", top: 44, left: 0, right: 0, backgroundColor: "#fff", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, elevation: 1000, zIndex: 999999, maxHeight: 300 },
  dropdownItem: { paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  dropdownItemSelected: { backgroundColor: "#f0f0f0" },
  dropdownItemText: { fontSize: 14, color: "#374151" },
  dropdownItemActive: { color: "#000", fontWeight: "700" },

  resetButton: { height: 44, paddingHorizontal: 16, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, justifyContent: "center", alignItems: "center", backgroundColor: "#111827" },
  resetButtonText: { color: "#fff", fontWeight: "600", fontSize: 13 },

  listContainer: { flex: 1, marginHorizontal: 12, marginBottom: 30, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, overflow: "hidden" },
  tableWrapper: { minWidth: 930, width: "100%" },
  flatListContent: { flexGrow: 1 },
  tableHeader: { flexDirection: "row", backgroundColor: "#f8fafc", borderBottomWidth: 2, borderBottomColor: "#d1d5db", paddingVertical: 13 },
  headerText: { fontSize: 10, fontWeight: "800", color: "#374151", textAlign: "center" },
  tableRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#e5e7eb" },
  columnBorder: { borderRightWidth: 1, borderRightColor: "#d1d5db", paddingHorizontal: 6, paddingVertical: 5 },

  serialColumn: { flex: 0, minWidth: 40, width: 40 },
  idColumn: { flex: 0, minWidth: 55, width: 55 },
  typeColumn: { flex: 0, minWidth: 90, width: 90 },
  moneyColumn: { flex: 0, minWidth: 110, width: 110 },
  dateColumn: { flex: 0, minWidth: 110, width: 110 },
  rateColumn: { flex: 0, minWidth: 60, width: 60 },
  statusColumn: { flex: 0, minWidth: 95, width: 95, alignItems: "center" },
  actionsColumn: { flex: 0, minWidth: 170, width: 170, flexDirection: "row", justifyContent: "center", gap: 3, borderRightWidth: 0 },

  serialText: { fontSize: 12, color: "#6b7280", textAlign: "center" },
  cellText: { fontSize: 12, color: "#374151", textAlign: "center" },
  cellTextBold: { fontSize: 12, color: "#111827", fontWeight: "600", textAlign: "center" },

  statusBadge: { alignSelf: "center", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
  statusText: { fontSize: 10, fontWeight: "700" },

  actionButton: { paddingHorizontal: 7, paddingVertical: 4, borderRadius: 4, borderWidth: 1 },
  editButton: { borderColor: "#eab308" },
  deleteButton: { borderColor: "#ef4444" },
  viewButton: { borderColor: "#3b82f6" },
  editButtonText: { color: "#ca8a04", fontSize: 9, fontWeight: "600" },
  deleteButtonText: { color: "#dc2626", fontSize: 9, fontWeight: "600" },
  viewButtonText: { color: "#2563eb", fontSize: 9, fontWeight: "600" },

  pagination: { borderTopWidth: 1, borderTopColor: "#e5e7eb", padding: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" },
  paginationLeft: { flexDirection: "row", alignItems: "center", gap: 5, flexWrap: "wrap" },
  entriesText: { fontSize: 12, color: "#6b7280" },
  pageSizeContainer: { flexDirection: "row", alignItems: "center", gap: 6, position: "relative" },
  pageSizeSelector: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 5, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: "#fff", minWidth: 50, justifyContent: "space-between", gap: 6 },
  pageSizeText: { fontSize: 13, color: "#111827" },
  pageSizeArrow: { fontSize: 10, color: "#6b7280" },
  pageSizeMenu: { position: "absolute", bottom: 34, left: 30, backgroundColor: "#fff", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 5, elevation: 3, zIndex: 1000, minWidth: 60 },
  pageSizeItem: { paddingVertical: 8, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  pageSizeItemText: { fontSize: 13, color: "#374151", textAlign: "center" },
  pageSizeItemActive: { color: "#000", fontWeight: "700" },
  paginationButtons: { flexDirection: "row", alignItems: "center", gap: 4, flexWrap: "wrap" },
  pageButton: { borderWidth: 1, borderColor: "#d1d5db", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 5 },
  disabledButton: { opacity: 0.4 },
  pageNumberButton: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 5, borderWidth: 1, borderColor: "#d1d5db", minWidth: 36, alignItems: "center" },
  activePageButton: { backgroundColor: "#111827", borderColor: "#111827" },
  pageNumberText: { fontSize: 13, color: "#374151" },
  activePageText: { color: "#fff", fontWeight: "700" },
  ellipsis: { paddingHorizontal: 6 },
  ellipsisText: { fontSize: 14, color: "#6b7280" },

  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center", padding: 40 },
  loadingText: { marginTop: 8, color: "#6b7280" },
  emptyContainer: { paddingVertical: 50, alignItems: "center" },
  emptyText: { color: "#6b7280", fontSize: 14 },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", alignItems: "center", padding: 18 },
  formModal: { width: "100%", maxWidth: 500, maxHeight: "90%", backgroundColor: "#fff", borderRadius: 12, padding: 20 },
  modalScrollView: { flexGrow: 1 },
  detailsModal: { width: "100%", maxWidth: 520, maxHeight: "90%", backgroundColor: "#fff", borderRadius: 12, padding: 20 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 },
  modalTitle: { fontSize: 21, fontWeight: "800", color: "#172033" },
  modalSubtitle: { marginTop: 5, fontSize: 13, color: "#6b7280" },
  closeText: { fontSize: 22, color: "#6b7280", padding: 3 },

  inputLabel: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 7, marginTop: 8 },
  input: { minHeight: 44, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 12, fontSize: 14, color: "#111827", backgroundColor: "#fff", marginBottom: 4 },
  dateInput: { minHeight: 44, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 12, backgroundColor: "#fff", marginBottom: 4, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  dateInputText: { fontSize: 14, color: "#111827" },
  dateInputPlaceholder: { fontSize: 14, color: "#9ca3af" },
  calendarIcon: { fontSize: 18, marginLeft: 8 },
  iosPickerContainer: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, marginBottom: 8, paddingBottom: 4 },
  iosPickerHeader: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  iosPickerDone: { color: "#2563eb", fontWeight: "700", fontSize: 15 },

  formButtons: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 25, paddingTop: 16, borderTopWidth: 1, borderTopColor: "#e5e7eb" },
  cancelButton: { backgroundColor: "#f3f4f6", paddingHorizontal: 22, paddingVertical: 12, borderRadius: 7 },
  cancelButtonText: { color: "#374151", fontWeight: "600" },
  saveButton: { backgroundColor: "#16a34a", paddingHorizontal: 25, paddingVertical: 12, borderRadius: 7, minWidth: 100, alignItems: "center" },
  saveButtonText: { color: "#fff", fontWeight: "700" },

  detailItem: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#e5e7eb" },
  detailLabel: { fontSize: 12, color: "#6b7280", marginBottom: 5, fontWeight: "600" },
  detailValue: { fontSize: 15, color: "#111827", fontWeight: "600" },
  closeDetailsButton: { marginTop: 20, backgroundColor: "#111827", paddingVertical: 12, borderRadius: 7, alignItems: "center" },
  closeDetailsText: { color: "#fff", fontWeight: "700" },

  pickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  pickerContent: {
    width: "100%",
    maxWidth: 420,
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
  pickerList: { maxHeight: 400 },

  pickerSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 10,
    marginBottom: 10,
    backgroundColor: "#fff",
  },
  pickerSearchInput: {
    flex: 1,
    height: 40,
    fontSize: 14,
    color: "#111827",
    paddingVertical: 0,
  },
  pickerSearchClear: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  pickerSearchClearText: {
    fontSize: 16,
    color: "#6b7280",
    fontWeight: "700",
  },

  pickerItem: {
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 8,
    marginBottom: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#f9fafb",
  },
  pickerItemSelected: { backgroundColor: "#dcfce7" },
  pickerItemText: { fontSize: 15, color: "#374151", fontWeight: "500" },
  pickerItemActive: { color: "#16a34a", fontWeight: "700" },
  pickerCheck: { fontSize: 16, color: "#16a34a", fontWeight: "800" },
});

export default EmployeeLoanScreen;