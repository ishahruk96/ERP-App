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
  Switch,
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
const SALARY_BY_EMP = (empId: number) =>
  `${BASE}/payroll/salary-structure/employee/${empId}`;
const SALARY_VIEW = (empId: number, date: string) =>
  `${BASE}/payroll/salary-structure/view/${empId}?effectiveDate=${date}`;
const SALARY_ASSIGN = `${BASE}/payroll/salary-structure/assign`;
const SALARY_UPDATE = (id: number) =>
  `${BASE}/payroll/salary-structure/${id}`;
const SALARY_DELETE = (id: number) =>
  `${BASE}/payroll/salary-structure/${id}`;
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
  DepartmentID: number;
  DesignationID: number;
  DepartmentName?: string;
  DesignationName?: string;
};

type SalaryComponent = {
  ComponentId: number;
  ComponentName?: string;
  Amount: number;
  ComponentType?: string;
};

type SalaryStructure = {
  Id: number;
  EmployeeId: number;
  EmployeeName?: string;
  EmployeeCode?: string;
  DepartmentName?: string;
  EffectiveFrom: string;
  EffectiveTo?: string | null;
  IsActive?: boolean;
  Components?: SalaryComponent[];
  TotalEarnings?: number;
  TotalDeductions?: number;
  NetSalary?: number;
};

type SalaryViewResponse = {
  EmployeeId: number;
  EmployeeName: string;
  EmployeeCode: string;
  DepartmentName: string;
  EffectiveFrom: string;
  EffectiveTo: string | null;
  Components: SalaryComponent[];
  TotalEarnings: number;
  TotalDeductions: number;
  NetSalary: number;
};

type ComponentRow = {
  ComponentId: number;
  Amount: string; // string for TextInput
};

type FormData = {
  EmployeeId: number;
  EffectiveFrom: string;
  Components: ComponentRow[];
};

// ============================
// OPTIONS
// ============================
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

// ============================
// MAIN COMPONENT
// ============================
const SalaryStructureScreen = () => {
  const [structures, setStructures] = useState<SalaryStructure[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Selected employee for list
  const [selectedEmpId, setSelectedEmpId] = useState<number>(0);

  // Filter — effective date
  const [effectiveDate, setEffectiveDate] = useState<string>(toDateString(new Date()));

  // Modals
  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedStructure, setSelectedStructure] = useState<SalaryStructure | null>(null);
  const [viewData, setViewData] = useState<SalaryViewResponse | null>(null);

  const [formData, setFormData] = useState<FormData>({
    EmployeeId: 0,
    EffectiveFrom: "",
    Components: [],
  });

  // Date picker
  const [showEffectivePicker, setShowEffectivePicker] = useState(false);
  const [showEffectiveDatePicker, setShowEffectiveDatePicker] = useState(false);

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);

  // Pickers
  type PickerType = "employee" | "component-select" | null;
  const [pickerType, setPickerType] = useState<PickerType>(null);
  const [componentRowIndex, setComponentRowIndex] = useState<number | null>(null);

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
      setEmployees(list);
      // Auto-select first employee
      if (list.length > 0 && !selectedEmpId) {
        setSelectedEmpId(list[0].EmployeeID);
      }
    } catch (err) {
      console.log("loadEmployees error:", err);
    }
  }, [selectedEmpId]);

  // ============================
  // LOAD SALARY STRUCTURES
  // ============================
  const loadStructures = useCallback(async () => {
    if (!selectedEmpId) return;
    try {
      setLoading(true);
      const res = await apiCall(SALARY_BY_EMP(selectedEmpId), { method: "GET" });
      if (!res.ok) {
        Alert.alert("Error", `Failed to load (${res.status})`);
        setStructures([]);
        return;
      }
      const data = await res.json();
      const list = normalizeList(data);
      setStructures(list);
      setPage(1);
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to load salary structures.");
      setStructures([]);
    } finally {
      setLoading(false);
    }
  }, [selectedEmpId]);

  useEffect(() => {
    loadEmployees();
  }, []);

  useEffect(() => {
    if (selectedEmpId) loadStructures();
  }, [selectedEmpId, loadStructures]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadEmployees(), loadStructures()]);
    setRefreshing(false);
  }, [loadEmployees, loadStructures]);

  // ============================
  // VIEW SALARY (API 2)
  // ============================
  const viewSalary = async () => {
    if (!selectedEmpId) {
      Alert.alert("Validation", "Please select an employee.");
      return;
    }
    if (!effectiveDate) {
      Alert.alert("Validation", "Please select effective date.");
      return;
    }
    try {
      setLoading(true);
      const url = SALARY_VIEW(selectedEmpId, effectiveDate);
      console.log("📤 GET salary view:", url);
      const res = await apiCall(url, { method: "GET" });
      const txt = await res.text();
      console.log("📥 Response:", res.status, txt);

      if (!res.ok) {
        Alert.alert("Error", `Failed to load view (${res.status})`);
        return;
      }
      const data = JSON.parse(txt);
      const item = data?.Data || data?.data || data;
      setViewData(item);
      setShowViewModal(true);
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to load view.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CREATE (assign)
  // ============================
  const createStructure = async () => {
    if (!formData.EmployeeId) return Alert.alert("Validation", "Employee is required.");
    if (!formData.EffectiveFrom.trim()) return Alert.alert("Validation", "Effective From is required.");
    if (formData.Components.length === 0)
      return Alert.alert("Validation", "At least one component is required.");
    for (const c of formData.Components) {
      if (!c.ComponentId) return Alert.alert("Validation", "All components must be selected.");
      if (!c.Amount || isNaN(Number(c.Amount)))
        return Alert.alert("Validation", "All amounts must be valid numbers.");
    }

    const body = {
      EmployeeId: formData.EmployeeId,
      EffectiveFrom: formData.EffectiveFrom,
      Components: formData.Components.map((c) => ({
        ComponentId: c.ComponentId,
        Amount: Number(c.Amount),
      })),
    };

    try {
      setLoading(true);
      console.log("📤 POST assign body:", JSON.stringify(body));
      const res = await apiCall(SALARY_ASSIGN, {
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
        Alert.alert("Success", "Salary structure assigned successfully.");
        closeForm();
        await loadStructures();
      } else {
        Alert.alert("Create Failed", json?.Message || `Status ${res.status}`);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to assign salary structure.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // UPDATE
  // ============================
  const updateStructure = async () => {
    if (!editingId) return;
    if (!formData.EmployeeId) return Alert.alert("Validation", "Employee is required.");
    if (!formData.EffectiveFrom.trim()) return Alert.alert("Validation", "Effective From is required.");
    if (formData.Components.length === 0)
      return Alert.alert("Validation", "At least one component is required.");

    // Update first component (API 4 handles single component)
    const first = formData.Components[0];
    const body = {
      Id: editingId,
      EmployeeId: formData.EmployeeId,
      ComponentId: first.ComponentId,
      Amount: Number(first.Amount),
      EffectiveFrom: formData.EffectiveFrom,
      EffectiveTo: null,
      IsActive: true,
    };

    try {
      setLoading(true);
      console.log("📤 PUT body:", JSON.stringify(body));
      const res = await apiCall(SALARY_UPDATE(editingId), {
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
        Alert.alert("Success", "Salary structure updated successfully.");
        closeForm();
        await loadStructures();
      } else {
        Alert.alert("Update Failed", json?.Message || `Status ${res.status}`);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to update.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // DELETE
  // ============================
  const deleteStructure = (id: number) => {
    Alert.alert("Delete Salary Structure", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setLoading(true);
            const res = await apiCall(SALARY_DELETE(id), { method: "DELETE" });
            const txt = await res.text();
            let json: any = null;
            try {
              json = JSON.parse(txt);
            } catch {}

            if (res.ok && json?.Success !== false) {
              Alert.alert("Success", "Salary structure deleted successfully.");
              await loadStructures();
            } else {
              Alert.alert("Delete Failed", json?.Message || `Status ${res.status}`);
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
  const openCreateForm = () => {
    setEditingId(null);
    setFormData({
      EmployeeId: selectedEmpId || 0,
      EffectiveFrom: toDateString(new Date()),
      Components: [{ ComponentId: 0, Amount: "" }],
    });
    setShowForm(true);
  };

  const openEditForm = (item: SalaryStructure) => {
    setEditingId(item.Id);
    setFormData({
      EmployeeId: item.EmployeeId,
      EffectiveFrom: item.EffectiveFrom
        ? item.EffectiveFrom.split("T")[0]
        : toDateString(new Date()),
      Components:
        item.Components && item.Components.length > 0
          ? item.Components.map((c) => ({
              ComponentId: c.ComponentId,
              Amount: String(c.Amount ?? ""),
            }))
          : [{ ComponentId: 0, Amount: "" }],
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setPickerType(null);
    setShowEffectivePicker(false);
    setComponentRowIndex(null);
  };

  // ============================
  // COMPONENT ROW HANDLERS
  // ============================
  const addComponentRow = () => {
    setFormData((p) => ({
      ...p,
      Components: [...p.Components, { ComponentId: 0, Amount: "" }],
    }));
  };

  const removeComponentRow = (index: number) => {
    setFormData((p) => ({
      ...p,
      Components: p.Components.filter((_, i) => i !== index),
    }));
  };

  const updateComponentAmount = (index: number, amount: string) => {
    setFormData((p) => ({
      ...p,
      Components: p.Components.map((c, i) =>
        i === index ? { ...c, Amount: amount } : c
      ),
    }));
  };

  const openComponentPicker = (index: number) => {
    setComponentRowIndex(index);
    setPickerType("component-select");
  };

  // ============================
  // DATE PICKERS
  // ============================
  const onEffectiveFromChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === "android") setShowEffectivePicker(false);
    if (event?.type === "dismissed") {
      setShowEffectivePicker(false);
      return;
    }
    if (selectedDate) {
      setFormData((p) => ({ ...p, EffectiveFrom: toDateString(selectedDate) }));
    }
  };

  const onEffectiveDateChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === "android") setShowEffectiveDatePicker(false);
    if (event?.type === "dismissed") {
      setShowEffectiveDatePicker(false);
      return;
    }
    if (selectedDate) {
      setEffectiveDate(toDateString(selectedDate));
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

  const fmtMoney = (n?: number) => {
    if (n === undefined || n === null) return "-";
    return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const getEmployeeName = (id?: number) => {
    const e = employees.find((x) => x.EmployeeID === id);
    if (!e) return "-";
    return `${e.FirstName || ""} ${e.LastName || ""}`.trim() || "-";
  };

  // ============================
  // FILTER
  // ============================
  const filteredData = structures; // server already filtered by employee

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
  // PICKER DATA
  // ============================
  const getPickerData = () => {
    if (pickerType === "employee") {
      return employees.map((e) => ({
        id: String(e.EmployeeID),
        label: `${e.FirstName || ""} ${e.LastName || ""}`.trim() + ` (${e.EmployeeCode || "-"})`,
        selected: formData.EmployeeId === e.EmployeeID,
      }));
    }
    if (pickerType === "component-select") {
      // Demo components — replace with your API if available
      const comps = [
        { id: 1, label: "Basic Salary" },
        { id: 2, label: "House Rent Allowance" },
        { id: 3, label: "Medical Allowance" },
        { id: 4, label: "Transport Allowance" },
        { id: 5, label: "Provident Fund" },
        { id: 6, label: "Tax Deduction" },
      ];
      return comps.map((c) => ({
        id: String(c.id),
        label: c.label,
        selected:
          componentRowIndex !== null &&
          formData.Components[componentRowIndex]?.ComponentId === c.id,
      }));
    }
    return [];
  };

  const getPickerTitle = () => {
    if (pickerType === "employee") return "Select Employee";
    if (pickerType === "component-select") return "Select Component";
    return "";
  };

  const onPickerSelect = (id: string) => {
    if (pickerType === "employee") {
      setFormData((p) => ({ ...p, EmployeeId: Number(id) }));
    } else if (pickerType === "component-select" && componentRowIndex !== null) {
      setFormData((p) => ({
        ...p,
        Components: p.Components.map((c, i) =>
          i === componentRowIndex ? { ...c, ComponentId: Number(id) } : c
        ),
      }));
    }
    setPickerType(null);
    setComponentRowIndex(null);
  };

  // ============================
  // RENDER ROW
  // ============================
  const renderItem = ({
    item,
    index,
  }: {
    item: SalaryStructure;
    index: number;
  }) => {
    const serialNumber = (page - 1) * pageSize + index + 1;
    return (
      <View style={styles.tableRow}>
        <View style={[styles.serialColumn, styles.columnBorder]}>
          <Text style={styles.serialText}>{serialNumber}</Text>
        </View>

        <View style={[styles.idColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>#{item.Id}</Text>
        </View>

        <View style={[styles.employeeColumn, styles.columnBorder]}>
          <Text style={styles.cellTextBold} numberOfLines={1}>
            {item.EmployeeName || getEmployeeName(item.EmployeeId)}
          </Text>
        </View>

        <View style={[styles.dateColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>{formatDate(item.EffectiveFrom)}</Text>
        </View>

        <View style={[styles.dateColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>
            {item.EffectiveTo ? formatDate(item.EffectiveTo) : "—"}
          </Text>
        </View>

        <View style={[styles.componentsColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>
            {item.Components ? item.Components.length : 0} items
          </Text>
        </View>

        <View style={[styles.amountColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>
            {fmtMoney(
              item.NetSalary ??
                (item.Components || []).reduce(
                  (sum, c) => sum + (Number(c.Amount) || 0),
                  0
                )
            )}
          </Text>
        </View>

        <View style={[styles.actionsColumn, styles.columnBorder]}>
          <TouchableOpacity
            style={[styles.actionButton, styles.viewButton]}
            onPress={() => {
              setSelectedStructure(item);
              setShowDetails(true);
            }}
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
            onPress={() => deleteStructure(item.Id)}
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
          <Text style={styles.title}>SALARY STRUCTURES</Text>
          <Text style={styles.subtitle}>Manage employee salary structures</Text>
        </View>
        <TouchableOpacity
          style={styles.newButton}
          onPress={openCreateForm}
          disabled={!selectedEmpId}
        >
          <Text style={styles.newButtonText}>+ Assign</Text>
        </TouchableOpacity>
      </View>

      {/* FILTERS */}
      <View style={styles.filterContainer}>
        {/* Employee select */}
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Employee</Text>
          <TouchableOpacity
            style={styles.dropdownSelector}
            onPress={() => setPickerType("employee")}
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

        {/* Effective date filter */}
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Effective Date</Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            <TouchableOpacity
              style={[styles.dateInput, { flex: 1 }]}
              onPress={() => setShowEffectiveDatePicker(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.dateInputText}>{effectiveDate}</Text>
              <Text style={styles.calendarIcon}>📅</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.resetButton}
              onPress={viewSalary}
            >
              <Text style={styles.resetButtonText}>View</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          style={styles.resetButton}
          onPress={() => {
            setSelectedEmpId(employees[0]?.EmployeeID || 0);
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
              <Text style={[styles.headerText, styles.employeeColumn, styles.columnBorder]}>EMPLOYEE</Text>
              <Text style={[styles.headerText, styles.dateColumn, styles.columnBorder]}>EFFECTIVE FROM</Text>
              <Text style={[styles.headerText, styles.dateColumn, styles.columnBorder]}>EFFECTIVE TO</Text>
              <Text style={[styles.headerText, styles.componentsColumn, styles.columnBorder]}>COMPONENTS</Text>
              <Text style={[styles.headerText, styles.amountColumn, styles.columnBorder]}>NET SALARY</Text>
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
                keyExtractor={(item) => String(item.Id)}
                renderItem={renderItem}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>
                      No salary structures found for this employee.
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
                    {editingId ? "Edit Salary Structure" : "Assign Salary Structure"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingId
                      ? "Update salary structure details"
                      : "Assign a new salary structure"}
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
                onPress={() => setPickerType("employee")}
                activeOpacity={0.7}
              >
                <Text style={styles.dropdownText} numberOfLines={1}>
                  {formData.EmployeeId
                    ? getEmployeeName(formData.EmployeeId)
                    : "Select employee"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              {/* Effective From */}
              <Text style={styles.inputLabel}>Effective From *</Text>
              <TouchableOpacity
                style={styles.dateInput}
                onPress={() => setShowEffectivePicker(true)}
                activeOpacity={0.7}
              >
                <Text
                  style={
                    formData.EffectiveFrom
                      ? styles.dateInputText
                      : styles.dateInputPlaceholder
                  }
                >
                  {formData.EffectiveFrom || "Select date"}
                </Text>
                <Text style={styles.calendarIcon}>📅</Text>
              </TouchableOpacity>

              {showEffectivePicker && (
                <>
                  {Platform.OS === "ios" ? (
                    <View style={styles.iosPickerContainer}>
                      <View style={styles.iosPickerHeader}>
                        <TouchableOpacity
                          onPress={() => setShowEffectivePicker(false)}
                        >
                          <Text style={styles.iosPickerDone}>Done</Text>
                        </TouchableOpacity>
                      </View>
                      <DateTimePicker
                        value={toDateObj(formData.EffectiveFrom)}
                        mode="date"
                        display="spinner"
                        onChange={onEffectiveFromChange}
                      />
                    </View>
                  ) : (
                    <DateTimePicker
                      value={toDateObj(formData.EffectiveFrom)}
                      mode="date"
                      display="default"
                      onChange={onEffectiveFromChange}
                    />
                  )}
                </>
              )}

              {/* Components */}
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: 14,
                }}
              >
                <Text style={styles.inputLabel}>Components *</Text>
                <TouchableOpacity
                  style={styles.smallAddBtn}
                  onPress={addComponentRow}
                >
                  <Text style={styles.smallAddBtnText}>+ Add</Text>
                </TouchableOpacity>
              </View>

              {formData.Components.length === 0 && (
                <Text style={{ color: "#9ca3af", marginBottom: 8 }}>
                  {`No components added. Tap "+ Add" above.`}
                </Text>
              )}

              {formData.Components.map((c, index) => (
                <View key={index} style={styles.componentRow}>
                  {/* Component Selector */}
                  <TouchableOpacity
                    style={[styles.componentSelect, { flex: 2 }]}
                    onPress={() => openComponentPicker(index)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.dropdownText,
                        !c.ComponentId && { color: "#9ca3af" },
                      ]}
                      numberOfLines={1}
                    >
                      {c.ComponentId
                        ? getPickerDataForComponent(c.ComponentId)
                        : "Select component"}
                    </Text>
                    <Text style={styles.dropdownArrow}>▼</Text>
                  </TouchableOpacity>

                  {/* Amount */}
                  <TextInput
                    value={c.Amount}
                    onChangeText={(t) => updateComponentAmount(index, t)}
                    placeholder="Amount"
                    placeholderTextColor="#9ca3af"
                    keyboardType="numeric"
                    style={[styles.input, { flex: 1.2, marginLeft: 6 }]}
                  />

                  {/* Remove */}
                  <TouchableOpacity
                    style={styles.rowRemoveBtn}
                    onPress={() => removeComponentRow(index)}
                  >
                    <Text style={styles.rowRemoveBtnText}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))}

              <View style={styles.formButtons}>
                <TouchableOpacity
                  style={[styles.saveButton, loading && { opacity: 0.6 }]}
                  onPress={editingId ? updateStructure : createStructure}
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

      {/* PICKER MODAL — employee / component */}
      <Modal
        visible={pickerType !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPickerType(null);
          setComponentRowIndex(null);
        }}
      >
        <TouchableOpacity
          style={styles.pickerModalOverlay}
          activeOpacity={1}
          onPress={() => {
            setPickerType(null);
            setComponentRowIndex(null);
          }}
        >
          <View style={styles.pickerModalContent}>
            <View style={styles.pickerModalHeader}>
              <Text style={styles.pickerModalTitle}>{getPickerTitle()}</Text>
              <TouchableOpacity
                onPress={() => {
                  setPickerType(null);
                  setComponentRowIndex(null);
                }}
              >
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>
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
                  <Text style={{ color: "#9ca3af" }}>No items available</Text>
                </View>
              }
            />
          </View>
        </TouchableOpacity>
      </Modal>

      {/* EFFECTIVE DATE PICKER (for view filter) */}
      {showEffectiveDatePicker && (
        <>
          {Platform.OS === "ios" ? (
            <Modal transparent visible animationType="fade">
              <View style={styles.modalOverlay}>
                <View style={[styles.formModal, { maxWidth: 400 }]}>
                  <View style={styles.iosPickerHeader}>
                    <TouchableOpacity
                      onPress={() => setShowEffectiveDatePicker(false)}
                    >
                      <Text style={styles.iosPickerDone}>Done</Text>
                    </TouchableOpacity>
                  </View>
                  <DateTimePicker
                    value={toDateObj(effectiveDate)}
                    mode="date"
                    display="spinner"
                    onChange={onEffectiveDateChange}
                  />
                </View>
              </View>
            </Modal>
          ) : (
            <DateTimePicker
              value={toDateObj(effectiveDate)}
              mode="date"
              display="default"
              onChange={onEffectiveDateChange}
            />
          )}
        </>
      )}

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
              <Text style={styles.modalTitle}>Salary Structure Details</Text>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedStructure && (
              <ScrollView showsVerticalScrollIndicator>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>ID</Text>
                  <Text style={styles.detailValue}>#{selectedStructure.Id}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Employee</Text>
                  <Text style={styles.detailValue}>
                    {selectedStructure.EmployeeName ||
                      getEmployeeName(selectedStructure.EmployeeId)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Effective From</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(selectedStructure.EffectiveFrom)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Effective To</Text>
                  <Text style={styles.detailValue}>
                    {selectedStructure.EffectiveTo
                      ? formatDate(selectedStructure.EffectiveTo)
                      : "—"}
                  </Text>
                </View>

                {selectedStructure.Components &&
                  selectedStructure.Components.length > 0 && (
                    <View style={{ marginTop: 12 }}>
                      <Text style={styles.detailLabel}>Components</Text>
                      <View style={styles.componentTable}>
                        <View style={styles.componentTableHeader}>
                          <Text style={[styles.compTableHeadText, { flex: 2 }]}>
                            Component
                          </Text>
                          <Text
                            style={[
                              styles.compTableHeadText,
                              { flex: 1, textAlign: "right" },
                            ]}
                          >
                            Amount
                          </Text>
                        </View>
                        {selectedStructure.Components.map((c, i) => (
                          <View key={i} style={styles.componentTableRow}>
                            <Text style={[styles.compTableCellText, { flex: 2 }]}>
                              {c.ComponentName || `Component #${c.ComponentId}`}
                            </Text>
                            <Text
                              style={[
                                styles.compTableCellText,
                                { flex: 1, textAlign: "right" },
                              ]}
                            >
                              {fmtMoney(c.Amount)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  )}

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Net Salary</Text>
                  <Text style={styles.detailValue}>
                    {fmtMoney(
                      selectedStructure.NetSalary ??
                        (selectedStructure.Components || []).reduce(
                          (s, c) => s + (Number(c.Amount) || 0),
                          0
                        )
                    )}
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

      {/* SALARY VIEW MODAL (API 2) */}
      <Modal
        visible={showViewModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowViewModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.detailsModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Salary View</Text>
              <TouchableOpacity onPress={() => setShowViewModal(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {viewData ? (
              <ScrollView showsVerticalScrollIndicator>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Employee</Text>
                  <Text style={styles.detailValue}>
                    {viewData.EmployeeName} ({viewData.EmployeeCode})
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Department</Text>
                  <Text style={styles.detailValue}>
                    {viewData.DepartmentName || "-"}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Effective From</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(viewData.EffectiveFrom)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Effective To</Text>
                  <Text style={styles.detailValue}>
                    {viewData.EffectiveTo
                      ? formatDate(viewData.EffectiveTo)
                      : "—"}
                  </Text>
                </View>

                {viewData.Components && viewData.Components.length > 0 && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.detailLabel}>Components</Text>
                    <View style={styles.componentTable}>
                      <View style={styles.componentTableHeader}>
                        <Text style={[styles.compTableHeadText, { flex: 2 }]}>
                          Component
                        </Text>
                        <Text
                          style={[
                            styles.compTableHeadText,
                            { flex: 1, textAlign: "right" },
                          ]}
                        >
                          Amount
                        </Text>
                      </View>
                      {viewData.Components.map((c, i) => (
                        <View key={i} style={styles.componentTableRow}>
                          <Text style={[styles.compTableCellText, { flex: 2 }]}>
                            {c.ComponentName || `Component #${c.ComponentId}`}
                          </Text>
                          <Text
                            style={[
                              styles.compTableCellText,
                              { flex: 1, textAlign: "right" },
                            ]}
                          >
                            {fmtMoney(c.Amount)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Total Earnings</Text>
                  <Text style={styles.detailValue}>
                    {fmtMoney(viewData.TotalEarnings)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Total Deductions</Text>
                  <Text style={styles.detailValue}>
                    {fmtMoney(viewData.TotalDeductions)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Net Salary</Text>
                  <Text style={[styles.detailValue, { color: "#16a34a" }]}>
                    {fmtMoney(viewData.NetSalary)}
                  </Text>
                </View>
              </ScrollView>
            ) : (
              <Text style={{ color: "#9ca3af", padding: 20 }}>
                No data available.
              </Text>
            )}

            <TouchableOpacity
              style={styles.closeDetailsButton}
              onPress={() => setShowViewModal(false)}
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
// COMPONENT NAME LOOKUP
// ============================
const COMPONENT_NAMES: Record<number, string> = {
  1: "Basic Salary",
  2: "House Rent Allowance",
  3: "Medical Allowance",
  4: "Transport Allowance",
  5: "Provident Fund",
  6: "Tax Deduction",
};

const getPickerDataForComponent = (id: number) =>
  COMPONENT_NAMES[id] || `Component #${id}`;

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
  searchInput: { height: 42, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 10, fontSize: 14, color: "#111827" },

  dropdownContainer: { position: "relative", zIndex: 100 },
  dropdownSelector: { height: 44, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff", marginBottom: 4 },
  dropdownText: { fontSize: 14, color: "#111827", flex: 1 },
  dropdownArrow: { fontSize: 12, color: "#6b7280", marginLeft: 8 },

  resetButton: { height: 44, paddingHorizontal: 16, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, justifyContent: "center", alignItems: "center", backgroundColor: "#111827" },
  resetButtonText: { color: "#fff", fontWeight: "600", fontSize: 13 },

  listContainer: { flex: 1, marginHorizontal: 12, marginBottom: 30, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, overflow: "hidden" },
  tableWrapper: { minWidth: 870, width: "100%" },
  flatListContent: { flexGrow: 1 },
  tableHeader: { flexDirection: "row", backgroundColor: "#f8fafc", borderBottomWidth: 2, borderBottomColor: "#d1d5db", paddingVertical: 13 },
  headerText: { fontSize: 10, fontWeight: "800", color: "#374151", textAlign: "center" },
  tableRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#e5e7eb" },
  columnBorder: { borderRightWidth: 1, borderRightColor: "#d1d5db", paddingHorizontal: 6, paddingVertical: 5 },

  serialColumn: { flex: 0, minWidth: 40, width: 40 },
  idColumn: { flex: 0, minWidth: 60, width: 60 },
  employeeColumn: { flex: 0, minWidth: 160, width: 160 },
  dateColumn: { flex: 0, minWidth: 110, width: 110 },
  componentsColumn: { flex: 0, minWidth: 100, width: 100 },
  amountColumn: { flex: 0, minWidth: 120, width: 120 },
  actionsColumn: { flex: 0, minWidth: 170, width: 170, flexDirection: "row", justifyContent: "center", gap: 3, borderRightWidth: 0 },

  serialText: { fontSize: 12, color: "#6b7280", textAlign: "center" },
  cellText: { fontSize: 12, color: "#374151", textAlign: "center" },
  cellTextBold: { fontSize: 12, color: "#111827", fontWeight: "600", textAlign: "center" },

  statusBadge: { alignSelf: "center", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
  activeBadge: { backgroundColor: "#dcfce7" },
  inactiveBadge: { backgroundColor: "#fee2e2" },
  statusText: { fontSize: 10, fontWeight: "600" },
  activeText: { color: "#16a34a" },
  inactiveText: { color: "#dc2626" },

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

  smallAddBtn: { backgroundColor: "#16a34a", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  smallAddBtnText: { color: "#fff", fontWeight: "700", fontSize: 12 },

  componentRow: { flexDirection: "row", alignItems: "center", marginBottom: 8, gap: 6 },
  componentSelect: { minHeight: 44, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 10, backgroundColor: "#fff", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowRemoveBtn: { width: 40, height: 44, borderWidth: 1, borderColor: "#ef4444", borderRadius: 7, justifyContent: "center", alignItems: "center" },
  rowRemoveBtnText: { color: "#dc2626", fontSize: 14, fontWeight: "800" },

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

  // Picker modal
  pickerModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  pickerModalContent: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "70%",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
  },
  pickerModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  pickerModalTitle: { fontSize: 17, fontWeight: "800", color: "#172033" },
  pickerList: { maxHeight: 400 },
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

  // Component detail table
  componentTable: { marginTop: 8, borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 6, overflow: "hidden" },
  componentTableHeader: { flexDirection: "row", backgroundColor: "#f8fafc", paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: "#e5e7eb" },
  compTableHeadText: { fontSize: 11, fontWeight: "800", color: "#374151" },
  componentTableRow: { flexDirection: "row", paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  compTableCellText: { fontSize: 13, color: "#111827" },
});

export default SalaryStructureScreen;