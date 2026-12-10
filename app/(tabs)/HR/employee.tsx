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
const API_BASE_URL = "http://erp.byteheart.com/api/hr/employees";
const DEPARTMENTS_URL = "http://erp.byteheart.com/api/hr/departments";
const DESIGNATIONS_URL = "http://erp.byteheart.com/api/hr/designations";
const REFRESH_TOKEN_URL = "http://erp.byteheart.com/api/auth/refresh-token";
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
  Gender: string;
  DateOfBirth: string;
  Email: string;
  Phone: string;
  HireDate: string;
  DepartmentID: number;
  DesignationID: number;
  LocationID: number;
  SupervisorID?: number | null;
  UserId?: number | null;
  IsActive: boolean;
  CreatedDate?: string;
  DepartmentName?: string;
  DesignationName?: string;
  LocationName?: string;
  Address?: string;
  City?: string;
  Country?: string;
  Documents?: any[];
};

type Department = { DepartmentID: number; DepartmentName: string };
type Designation = { DesignationID: number; DesignationName: string };

type FormData = {
  EmployeeCode: string;
  FirstName: string;
  LastName: string;
  Gender: string;
  DateOfBirth: string;
  Email: string;
  Phone: string;
  HireDate: string;
  DepartmentID: number;
  DesignationID: number;
  LocationID: number;
  IsActive: boolean;
};

// ============================
// OPTIONS
// ============================
const GENDER_OPTIONS = [
  { label: "Male", value: "Male" },
  { label: "Female", value: "Female" },
  { label: "Other", value: "Other" },
];

const PAGE_SIZE_OPTIONS = [10, 30, 50];

// ============================
// HELPERS
// ============================
const toDateObj = (dateStr: string): Date => {
  if (!dateStr) return new Date();
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? new Date() : d;
};

const toIsoDateTime = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}T00:00:00`;
};

// ============================
// MAIN COMPONENT
// ============================
const EmployeeScreen = () => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modals
  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);

  const [formData, setFormData] = useState<FormData>({
    EmployeeCode: "",
    FirstName: "",
    LastName: "",
    Gender: "Male",
    DateOfBirth: "",
    Email: "",
    Phone: "",
    HireDate: "",
    DepartmentID: 0,
    DesignationID: 0,
    LocationID: 1,
    IsActive: true,
  });

  // Date pickers
  const [showDobPicker, setShowDobPicker] = useState(false);
  const [showHirePicker, setShowHirePicker] = useState(false);

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Filter dropdown
  const [showStatusFilterDropdown, setShowStatusFilterDropdown] = useState(false);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);

  // ============================
  // DROPDOWN PICKER MODAL STATES
  // ============================
  type PickerType = "gender" | "department" | "designation" | null;
  const [pickerType, setPickerType] = useState<PickerType>(null);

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
  // GET
  // ============================
  const getEmployees = useCallback(async () => {
    try {
      setLoading(true);
      const response = await apiCall(API_BASE_URL, { method: "GET" });
      if (!response.ok) {
        Alert.alert("Error", `Failed to load employees (${response.status})`);
        setEmployees([]);
        return;
      }
      const data = await response.json();
      const list = normalizeList(data);
      list.sort((a, b) => (b.EmployeeID || 0) - (a.EmployeeID || 0));
      setEmployees(list);
      setPage(1);
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to load employees.");
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const getDepartments = async () => {
    try {
      const response = await apiCall(DEPARTMENTS_URL, { method: "GET" });
      if (!response.ok) return;
      const data = await response.json();
      setDepartments(normalizeList(data));
    } catch (err) {
      console.log("getDepartments error:", err);
    }
  };

  const getDesignations = async () => {
    try {
      const response = await apiCall(DESIGNATIONS_URL, { method: "GET" });
      if (!response.ok) return;
      const data = await response.json();
      setDesignations(normalizeList(data));
    } catch (err) {
      console.log("getDesignations error:", err);
    }
  };

  useEffect(() => {
    getEmployees();
    getDepartments();
    getDesignations();
  }, [getEmployees]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([getEmployees(), getDepartments(), getDesignations()]);
    setRefreshing(false);
  }, [getEmployees]);

  const getEmployeeById = async (id: number) => {
    try {
      setLoading(true);
      const response = await apiCall(`${API_BASE_URL}/${id}`, { method: "GET" });
      if (!response.ok) {
        Alert.alert("Error", `Failed to load employee (${response.status})`);
        return;
      }
      const data = await response.json();
      const item = data?.Data || data?.data || data;
      if (item && item.EmployeeID) {
        setSelectedEmployee(item);
        setShowDetails(true);
      } else {
        Alert.alert("Error", "Employee not found.");
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to load employee.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CREATE
  // ============================
  const createEmployee = async () => {
    if (!formData.EmployeeCode.trim()) return Alert.alert("Validation", "Employee Code is required.");
    if (!formData.FirstName.trim()) return Alert.alert("Validation", "First Name is required.");
    if (!formData.LastName.trim()) return Alert.alert("Validation", "Last Name is required.");
    if (!formData.DateOfBirth.trim()) return Alert.alert("Validation", "Date of Birth is required.");
    if (!formData.HireDate.trim()) return Alert.alert("Validation", "Hire Date is required.");
    if (!formData.Email.trim()) return Alert.alert("Validation", "Email is required.");
    if (!formData.Phone.trim()) return Alert.alert("Validation", "Phone is required.");
    if (!formData.DepartmentID) return Alert.alert("Validation", "Department is required.");
    if (!formData.DesignationID) return Alert.alert("Validation", "Designation is required.");

    const body = {
      employeeCode: formData.EmployeeCode.trim(),
      firstName: formData.FirstName.trim(),
      lastName: formData.LastName.trim(),
      gender: formData.Gender,
      dateOfBirth: formData.DateOfBirth,
      email: formData.Email.trim(),
      phone: formData.Phone.trim(),
      hireDate: formData.HireDate,
      departmentID: formData.DepartmentID,
      designationID: formData.DesignationID,
      locationID: formData.LocationID,
      isActive: formData.IsActive,
    };

    try {
      setLoading(true);
      const response = await apiCall(API_BASE_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });
      const respText = await response.text();
      let json: any = null;
      try { json = JSON.parse(respText); } catch { json = null; }

      if (response.ok && json?.Success !== false) {
        Alert.alert("Success", "Employee created successfully.");
        closeForm();
        await getEmployees();
      } else {
        Alert.alert("Create Failed", json?.Message || `Status ${response.status}`);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to create employee.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // UPDATE
  // ============================
  const updateEmployee = async () => {
    if (!editingId) return;
    if (!formData.EmployeeCode.trim()) return Alert.alert("Validation", "Employee Code is required.");
    if (!formData.FirstName.trim()) return Alert.alert("Validation", "First Name is required.");
    if (!formData.LastName.trim()) return Alert.alert("Validation", "Last Name is required.");
    if (!formData.DateOfBirth.trim()) return Alert.alert("Validation", "Date of Birth is required.");
    if (!formData.HireDate.trim()) return Alert.alert("Validation", "Hire Date is required.");
    if (!formData.Email.trim()) return Alert.alert("Validation", "Email is required.");
    if (!formData.Phone.trim()) return Alert.alert("Validation", "Phone is required.");
    if (!formData.DepartmentID) return Alert.alert("Validation", "Department is required.");
    if (!formData.DesignationID) return Alert.alert("Validation", "Designation is required.");

    const body = {
      employeeID: editingId,
      employeeCode: formData.EmployeeCode.trim(),
      firstName: formData.FirstName.trim(),
      lastName: formData.LastName.trim(),
      gender: formData.Gender,
      dateOfBirth: formData.DateOfBirth,
      email: formData.Email.trim(),
      phone: formData.Phone.trim(),
      departmentID: formData.DepartmentID,
      designationID: formData.DesignationID,
      locationID: formData.LocationID,
      isActive: formData.IsActive,
    };

    try {
      setLoading(true);
      const response = await apiCall(`${API_BASE_URL}/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      const respText = await response.text();
      let json: any = null;
      try { json = JSON.parse(respText); } catch { json = null; }

      if (response.ok && json?.Success !== false) {
        Alert.alert("Success", "Employee updated successfully.");
        closeForm();
        await getEmployees();
      } else {
        Alert.alert("Update Failed", json?.Message || `Status ${response.status}`);
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Unable to update employee.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // DELETE
  // ============================
  const deleteEmployee = (id: number) => {
    Alert.alert("Delete Employee", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setLoading(true);
            const response = await apiCall(`${API_BASE_URL}/${id}`, {
              method: "DELETE",
            });
            const respText = await response.text();
            let json: any = null;
            try { json = JSON.parse(respText); } catch { json = null; }

            if (response.ok && json?.Success !== false) {
              Alert.alert("Success", "Employee deleted successfully.");
              await getEmployees();
            } else {
              Alert.alert("Delete Failed", json?.Message || `Status ${response.status}`);
            }
          } catch (err: any) {
            Alert.alert("Error", err?.message || "Unable to delete employee.");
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
      EmployeeCode: "",
      FirstName: "",
      LastName: "",
      Gender: "Male",
      DateOfBirth: "",
      Email: "",
      Phone: "",
      HireDate: "",
      DepartmentID: 0,
      DesignationID: 0,
      LocationID: 1,
      IsActive: true,
    });
    setShowForm(true);
  };

  const openEditForm = (item: Employee) => {
    setEditingId(item.EmployeeID);
    setFormData({
      EmployeeCode: item.EmployeeCode || "",
      FirstName: item.FirstName || "",
      LastName: item.LastName || "",
      Gender: item.Gender || "Male",
      DateOfBirth: item.DateOfBirth || "",
      Email: item.Email || "",
      Phone: item.Phone || "",
      HireDate: item.HireDate || "",
      DepartmentID: item.DepartmentID || 0,
      DesignationID: item.DesignationID || 0,
      LocationID: item.LocationID || 1,
      IsActive: !!item.IsActive,
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setPickerType(null);
    setShowDobPicker(false);
    setShowHirePicker(false);
  };

  // ============================
  // DATE PICKERS
  // ============================
  const onDobChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === "android") setShowDobPicker(false);
    if (event?.type === "dismissed") {
      setShowDobPicker(false);
      return;
    }
    if (selectedDate) {
      setFormData((p) => ({ ...p, DateOfBirth: toIsoDateTime(selectedDate) }));
    }
  };

  const onHireChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === "android") setShowHirePicker(false);
    if (event?.type === "dismissed") {
      setShowHirePicker(false);
      return;
    }
    if (selectedDate) {
      setFormData((p) => ({ ...p, HireDate: toIsoDateTime(selectedDate) }));
    }
  };

  // ============================
  // FORMAT
  // ============================
  const formatDate = (dateString?: string) => {
    if (!dateString) return "-";
    try {
      const d = new Date(dateString);
      return d.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "2-digit",
      });
    } catch {
      return "-";
    }
  };

  const getDeptName = (id?: number) =>
    departments.find((d) => d.DepartmentID === id)?.DepartmentName ||
    employees.find((e) => e.DepartmentID === id)?.DepartmentName ||
    "-";

  const getDesigName = (id?: number) =>
    designations.find((d) => d.DesignationID === id)?.DesignationName ||
    employees.find((e) => e.DesignationID === id)?.DesignationName ||
    "-";

  // ============================
  // FILTER
  // ============================
  const filteredData = employees.filter((item) => {
    const s = search.toLowerCase();
    const matchesSearch =
      item.FirstName?.toLowerCase().includes(s) ||
      item.LastName?.toLowerCase().includes(s) ||
      item.EmployeeCode?.toLowerCase().includes(s) ||
      item.Email?.toLowerCase().includes(s);
    const matchesStatus =
      statusFilter === "all"
        ? true
        : statusFilter === "active"
        ? item.IsActive === true
        : item.IsActive === false;
    return matchesSearch && matchesStatus;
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
  // RENDER ROW
  // ============================
  const renderItem = ({ item, index }: { item: Employee; index: number }) => {
    const serialNumber = (page - 1) * pageSize + index + 1;
    return (
      <View style={styles.tableRow}>
        <View style={[styles.serialColumn, styles.columnBorder]}>
          <Text style={styles.serialText}>{serialNumber}</Text>
        </View>
        <View style={[styles.codeColumn, styles.columnBorder]}>
          <Text style={styles.cellText} numberOfLines={1}>{item.EmployeeCode || "-"}</Text>
        </View>
        <View style={[styles.nameColumn, styles.columnBorder]}>
          <Text style={styles.cellTextBold} numberOfLines={1}>
            {`${item.FirstName || ""} ${item.LastName || ""}`.trim() || "-"}
          </Text>
        </View>
        <View style={[styles.genderColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>{item.Gender || "-"}</Text>
        </View>
        <View style={[styles.emailColumn, styles.columnBorder]}>
          <Text style={styles.cellText} numberOfLines={1}>{item.Email || "-"}</Text>
        </View>
        <View style={[styles.phoneColumn, styles.columnBorder]}>
          <Text style={styles.cellText}>{item.Phone || "-"}</Text>
        </View>
        <View style={[styles.deptColumn, styles.columnBorder]}>
          <Text style={styles.cellText} numberOfLines={1}>
            {item.DepartmentName || getDeptName(item.DepartmentID)}
          </Text>
        </View>
        <View style={[styles.desigColumn, styles.columnBorder]}>
          <Text style={styles.cellText} numberOfLines={1}>
            {item.DesignationName || getDesigName(item.DesignationID)}
          </Text>
        </View>
        <View style={[styles.activeColumn, styles.columnBorder]}>
          <View style={[styles.statusBadge, item.IsActive ? styles.activeBadge : styles.inactiveBadge]}>
            <Text style={[styles.statusText, item.IsActive ? styles.activeText : styles.inactiveText]}>
              {item.IsActive ? "Active" : "Inactive"}
            </Text>
          </View>
        </View>
        <View style={[styles.actionsColumn, styles.columnBorder]}>
          <TouchableOpacity style={[styles.actionButton, styles.viewButton]} onPress={() => getEmployeeById(item.EmployeeID)}>
            <Text style={styles.viewButtonText}>View</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionButton, styles.editButton]} onPress={() => openEditForm(item)}>
            <Text style={styles.editButtonText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionButton, styles.deleteButton]} onPress={() => deleteEmployee(item.EmployeeID)}>
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // ============================
  // PICKER DATA
  // ============================
  const getPickerData = () => {
    if (pickerType === "gender") {
      return GENDER_OPTIONS.map((g) => ({
        id: g.value,
        label: g.label,
        selected: formData.Gender === g.value,
      }));
    }
    if (pickerType === "department") {
      return departments.map((d) => ({
        id: String(d.DepartmentID),
        label: d.DepartmentName,
        selected: formData.DepartmentID === d.DepartmentID,
      }));
    }
    if (pickerType === "designation") {
      return designations.map((d) => ({
        id: String(d.DesignationID),
        label: d.DesignationName,
        selected: formData.DesignationID === d.DesignationID,
      }));
    }
    return [];
  };

  const getPickerTitle = () => {
    if (pickerType === "gender") return "Select Gender";
    if (pickerType === "department") return "Select Department";
    if (pickerType === "designation") return "Select Designation";
    return "";
  };

  const onPickerSelect = (id: string, label: string) => {
    if (pickerType === "gender") {
      setFormData((p) => ({ ...p, Gender: label }));
    } else if (pickerType === "department") {
      setFormData((p) => ({ ...p, DepartmentID: Number(id) }));
    } else if (pickerType === "designation") {
      setFormData((p) => ({ ...p, DesignationID: Number(id) }));
    }
    setPickerType(null);
  };

  // ============================
  // UI
  // ============================
  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>EMPLOYEES</Text>
          <Text style={styles.subtitle}>Manage employees</Text>
        </View>
        <TouchableOpacity style={styles.newButton} onPress={openCreateForm}>
          <Text style={styles.newButtonText}>+ Create</Text>
        </TouchableOpacity>
      </View>

      {/* FILTERS */}
      <View style={styles.filterContainer}>
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Search</Text>
          <TextInput
            value={search}
            onChangeText={(t) => { setSearch(t); setPage(1); }}
            placeholder="Name, code or email..."
            placeholderTextColor="#9ca3af"
            style={styles.searchInput}
          />
        </View>
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Status</Text>
          <View style={[styles.dropdownContainer, { zIndex: 10 }]}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => setShowStatusFilterDropdown(!showStatusFilterDropdown)}
            >
              <Text style={styles.dropdownText}>
                {statusFilter === "all" ? "All Status" : statusFilter === "active" ? "Active" : "Inactive"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            {showStatusFilterDropdown && (
              <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                {[
                  { label: "All Status", value: "all" },
                  { label: "Active", value: "active" },
                  { label: "Inactive", value: "inactive" },
                ].map((o) => (
                  <TouchableOpacity
                    key={o.value}
                    style={[styles.dropdownItem, statusFilter === o.value && styles.dropdownItemSelected]}
                    onPress={() => { setStatusFilter(o.value); setPage(1); setShowStatusFilterDropdown(false); }}
                  >
                    <Text style={[styles.dropdownItemText, statusFilter === o.value && styles.dropdownItemActive]}>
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
          onPress={() => { setSearch(""); setStatusFilter("all"); setPage(1); }}
        >
          <Text style={styles.resetButtonText}>Reset Filters</Text>
        </TouchableOpacity>
      </View>

      {/* LIST */}
      <View style={styles.listContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View style={styles.tableWrapper}>
            <View style={styles.tableHeader}>
              <Text style={[styles.headerText, styles.serialColumn, styles.columnBorder]}>#</Text>
              <Text style={[styles.headerText, styles.codeColumn, styles.columnBorder]}>CODE</Text>
              <Text style={[styles.headerText, styles.nameColumn, styles.columnBorder]}>NAME</Text>
              <Text style={[styles.headerText, styles.genderColumn, styles.columnBorder]}>GENDER</Text>
              <Text style={[styles.headerText, styles.emailColumn, styles.columnBorder]}>EMAIL</Text>
              <Text style={[styles.headerText, styles.phoneColumn, styles.columnBorder]}>PHONE</Text>
              <Text style={[styles.headerText, styles.deptColumn, styles.columnBorder]}>DEPARTMENT</Text>
              <Text style={[styles.headerText, styles.desigColumn, styles.columnBorder]}>DESIGNATION</Text>
              <Text style={[styles.headerText, styles.activeColumn, styles.columnBorder]}>STATUS</Text>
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
                keyExtractor={(item) => String(item.EmployeeID)}
                renderItem={renderItem}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No employees found.</Text>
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
                {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, filteredData.length)} of {filteredData.length}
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
                        onPress={() => { setPageSize(size); setPage(1); setShowPageSizeDropdown(false); }}
                      >
                        <Text style={[styles.pageSizeItemText, pageSize === size && styles.pageSizeItemActive]}>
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
                    style={[styles.pageNumberButton, page === it && styles.activePageButton]}
                  >
                    <Text style={[styles.pageNumberText, page === it && styles.activePageText]}>
                      {it}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                disabled={page >= totalPages}
                onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                style={[styles.pageButton, page >= totalPages && styles.disabledButton]}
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
                    {editingId ? "Edit Employee" : "Create Employee"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingId ? "Update employee details" : "Add a new employee"}
                  </Text>
                </View>
                <TouchableOpacity onPress={closeForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Employee Code *</Text>
              <TextInput
                value={formData.EmployeeCode}
                onChangeText={(t) => setFormData((p) => ({ ...p, EmployeeCode: t }))}
                placeholder="e.g. EMP001"
                placeholderTextColor="#9ca3af"
                style={styles.input}
                autoCapitalize="characters"
              />

              <Text style={styles.inputLabel}>First Name *</Text>
              <TextInput
                value={formData.FirstName}
                onChangeText={(t) => setFormData((p) => ({ ...p, FirstName: t }))}
                placeholder="John"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />

              <Text style={styles.inputLabel}>Last Name *</Text>
              <TextInput
                value={formData.LastName}
                onChangeText={(t) => setFormData((p) => ({ ...p, LastName: t }))}
                placeholder="Doe"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />

              {/* Gender — tap opens picker modal */}
              <Text style={styles.inputLabel}>Gender</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setPickerType("gender")}
                activeOpacity={0.7}
              >
                <Text style={styles.dropdownText}>{formData.Gender || "Select gender"}</Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              {/* DOB */}
              <Text style={styles.inputLabel}>Date of Birth *</Text>
              <TouchableOpacity
                style={styles.dateInput}
                onPress={() => setShowDobPicker(true)}
                activeOpacity={0.7}
              >
                <Text style={formData.DateOfBirth ? styles.dateInputText : styles.dateInputPlaceholder}>
                  {formData.DateOfBirth ? formatDate(formData.DateOfBirth) : "Select date of birth"}
                </Text>
                <Text style={styles.calendarIcon}>📅</Text>
              </TouchableOpacity>
              {showDobPicker && (
                <>
                  {Platform.OS === "ios" ? (
                    <View style={styles.iosPickerContainer}>
                      <View style={styles.iosPickerHeader}>
                        <TouchableOpacity onPress={() => setShowDobPicker(false)}>
                          <Text style={styles.iosPickerDone}>Done</Text>
                        </TouchableOpacity>
                      </View>
                      <DateTimePicker
                        value={toDateObj(formData.DateOfBirth)}
                        mode="date"
                        display="spinner"
                        onChange={onDobChange}
                      />
                    </View>
                  ) : (
                    <DateTimePicker
                      value={toDateObj(formData.DateOfBirth)}
                      mode="date"
                      display="default"
                      onChange={onDobChange}
                    />
                  )}
                </>
              )}

              <Text style={styles.inputLabel}>Email *</Text>
              <TextInput
                value={formData.Email}
                onChangeText={(t) => setFormData((p) => ({ ...p, Email: t }))}
                placeholder="john.doe@example.com"
                placeholderTextColor="#9ca3af"
                style={styles.input}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Text style={styles.inputLabel}>Phone *</Text>
              <TextInput
                value={formData.Phone}
                onChangeText={(t) => setFormData((p) => ({ ...p, Phone: t }))}
                placeholder="1234567890"
                placeholderTextColor="#9ca3af"
                style={styles.input}
                keyboardType="phone-pad"
              />

              {/* Hire Date */}
              <Text style={styles.inputLabel}>Hire Date *</Text>
              <TouchableOpacity
                style={styles.dateInput}
                onPress={() => setShowHirePicker(true)}
                activeOpacity={0.7}
              >
                <Text style={formData.HireDate ? styles.dateInputText : styles.dateInputPlaceholder}>
                  {formData.HireDate ? formatDate(formData.HireDate) : "Select hire date"}
                </Text>
                <Text style={styles.calendarIcon}>📅</Text>
              </TouchableOpacity>
              {showHirePicker && (
                <>
                  {Platform.OS === "ios" ? (
                    <View style={styles.iosPickerContainer}>
                      <View style={styles.iosPickerHeader}>
                        <TouchableOpacity onPress={() => setShowHirePicker(false)}>
                          <Text style={styles.iosPickerDone}>Done</Text>
                        </TouchableOpacity>
                      </View>
                      <DateTimePicker
                        value={toDateObj(formData.HireDate)}
                        mode="date"
                        display="spinner"
                        onChange={onHireChange}
                      />
                    </View>
                  ) : (
                    <DateTimePicker
                      value={toDateObj(formData.HireDate)}
                      mode="date"
                      display="default"
                      onChange={onHireChange}
                    />
                  )}
                </>
              )}

              {/* Department — tap opens picker modal */}
              <Text style={styles.inputLabel}>Department *</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setPickerType("department")}
                activeOpacity={0.7}
              >
                <Text style={styles.dropdownText}>
                  {departments.find((d) => d.DepartmentID === formData.DepartmentID)?.DepartmentName ||
                    "Select department"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              {/* Designation — tap opens picker modal */}
              <Text style={styles.inputLabel}>Designation *</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setPickerType("designation")}
                activeOpacity={0.7}
              >
                <Text style={styles.dropdownText}>
                  {designations.find((d) => d.DesignationID === formData.DesignationID)?.DesignationName ||
                    "Select designation"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>

              {/* IsActive */}
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Is Active?</Text>
                <Switch
                  value={formData.IsActive}
                  onValueChange={(v) => setFormData((p) => ({ ...p, IsActive: v }))}
                  trackColor={{ false: "#d1d5db", true: "#86efac" }}
                  thumbColor={formData.IsActive ? "#16a34a" : "#f4f3f4"}
                />
              </View>

              <View style={styles.formButtons}>
                <TouchableOpacity
                  style={[styles.saveButton, loading && { opacity: 0.6 }]}
                  onPress={editingId ? updateEmployee : createEmployee}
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

      {/* PICKER MODAL — for Gender / Department / Designation */}
      <Modal
        visible={pickerType !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerType(null)}
      >
        <TouchableOpacity
          style={styles.pickerModalOverlay}
          activeOpacity={1}
          onPress={() => setPickerType(null)}
        >
          <View style={styles.pickerModalContent}>
            <View style={styles.pickerModalHeader}>
              <Text style={styles.pickerModalTitle}>{getPickerTitle()}</Text>
              <TouchableOpacity onPress={() => setPickerType(null)}>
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
                  style={[styles.pickerItem, item.selected && styles.pickerItemSelected]}
                  onPress={() => onPickerSelect(item.id, item.label)}
                >
                  <Text style={[styles.pickerItemText, item.selected && styles.pickerItemActive]}>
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
              <Text style={styles.modalTitle}>Employee Details</Text>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>
            {selectedEmployee && (
              <ScrollView showsVerticalScrollIndicator>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Employee Code</Text>
                  <Text style={styles.detailValue}>{selectedEmployee.EmployeeCode || "-"}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Full Name</Text>
                  <Text style={styles.detailValue}>
                    {`${selectedEmployee.FirstName || ""} ${selectedEmployee.LastName || ""}`.trim() || "-"}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Gender</Text>
                  <Text style={styles.detailValue}>{selectedEmployee.Gender || "-"}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Date of Birth</Text>
                  <Text style={styles.detailValue}>{formatDate(selectedEmployee.DateOfBirth)}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Email</Text>
                  <Text style={styles.detailValue}>{selectedEmployee.Email || "-"}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Phone</Text>
                  <Text style={styles.detailValue}>{selectedEmployee.Phone || "-"}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Hire Date</Text>
                  <Text style={styles.detailValue}>{formatDate(selectedEmployee.HireDate)}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Department</Text>
                  <Text style={styles.detailValue}>
                    {selectedEmployee.DepartmentName || getDeptName(selectedEmployee.DepartmentID)}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Designation</Text>
                  <Text style={styles.detailValue}>
                    {selectedEmployee.DesignationName || getDesigName(selectedEmployee.DesignationID)}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Location</Text>
                  <Text style={styles.detailValue}>{selectedEmployee.LocationName || "-"}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Address</Text>
                  <Text style={styles.detailValue}>{selectedEmployee.Address || "-"}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>City</Text>
                  <Text style={styles.detailValue}>{selectedEmployee.City || "-"}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Country</Text>
                  <Text style={styles.detailValue}>{selectedEmployee.Country || "-"}</Text>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <View
                    style={[
                      styles.statusBadge,
                      selectedEmployee.IsActive ? styles.activeBadge : styles.inactiveBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        selectedEmployee.IsActive ? styles.activeText : styles.inactiveText,
                      ]}
                    >
                      {selectedEmployee.IsActive ? "Active" : "Inactive"}
                    </Text>
                  </View>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Created Date</Text>
                  <Text style={styles.detailValue}>{formatDate(selectedEmployee.CreatedDate)}</Text>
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
  filterInputContainer: { flex: 1, minWidth: 150 },
  filterLabel: { fontSize: 12, color: "#374151", marginBottom: 6, fontWeight: "600" },
  searchInput: { height: 42, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 10, fontSize: 14, color: "#111827" },

  dropdownContainer: { position: "relative", zIndex: 100 },
  dropdownSelector: { height: 42, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff", minWidth: 120 },
  dropdownText: { fontSize: 14, color: "#111827", flex: 1 },
  dropdownArrow: { fontSize: 12, color: "#6b7280", marginLeft: 8 },
  dropdownMenu: { position: "absolute", top: 44, left: 0, right: 0, backgroundColor: "#fff", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, elevation: 1000, zIndex: 999999, maxHeight: 300 },
  dropdownItem: { paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  dropdownItemSelected: { backgroundColor: "#f0f0f0" },
  dropdownItemText: { fontSize: 14, color: "#374151" },
  dropdownItemActive: { color: "#000", fontWeight: "700" },

  resetButton: { height: 42, paddingHorizontal: 14, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, justifyContent: "center", alignSelf: "flex-end" },
  resetButtonText: { color: "#374151", fontWeight: "600" },

  listContainer: { flex: 1, marginHorizontal: 12, marginBottom: 30, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, overflow: "hidden" },
  tableWrapper: { minWidth: 1100, width: "100%" },
  flatListContent: { flexGrow: 1 },
  tableHeader: { flexDirection: "row", backgroundColor: "#f8fafc", borderBottomWidth: 2, borderBottomColor: "#d1d5db", paddingVertical: 13 },
  headerText: { fontSize: 10, fontWeight: "800", color: "#374151", textAlign: "center" },
  tableRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#e5e7eb" },
  columnBorder: { borderRightWidth: 1, borderRightColor: "#d1d5db", paddingHorizontal: 6, paddingVertical: 5 },
  serialColumn: { flex: 0, minWidth: 40, width: 40 },
  codeColumn: { flex: 0, minWidth: 90, width: 90 },
  nameColumn: { flex: 0, minWidth: 150, width: 150 },
  genderColumn: { flex: 0, minWidth: 80, width: 80 },
  emailColumn: { flex: 0, minWidth: 180, width: 180 },
  phoneColumn: { flex: 0, minWidth: 110, width: 110 },
  deptColumn: { flex: 0, minWidth: 140, width: 140 },
  desigColumn: { flex: 0, minWidth: 140, width: 140 },
  activeColumn: { flex: 0, minWidth: 90, width: 90, alignItems: "center" },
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
  detailsModal: { width: "100%", maxWidth: 500, maxHeight: "90%", backgroundColor: "#fff", borderRadius: 12, padding: 20 },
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
  errorText: { fontSize: 12, color: "#dc2626", marginTop: 4, marginBottom: 8 },
  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  switchLabel: { fontSize: 14, fontWeight: "600", color: "#374151" },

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

  // ============================
  // PICKER MODAL STYLES
  // ============================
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
  pickerModalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#172033",
  },
  pickerList: {
    maxHeight: 400,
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
  pickerItemSelected: {
    backgroundColor: "#dcfce7",
  },
  pickerItemText: {
    fontSize: 15,
    color: "#374151",
    fontWeight: "500",
  },
  pickerItemActive: {
    color: "#16a34a",
    fontWeight: "700",
  },
  pickerCheck: {
    fontSize: 16,
    color: "#16a34a",
    fontWeight: "800",
  },
});

export default EmployeeScreen;