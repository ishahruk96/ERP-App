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
const API_BASE_URL = "http://erp.byteheart.com/api/payroll/periods";
const CHECK_OVERLAP_URL = "http://erp.byteheart.com/api/payroll/periods/check-overlap";
const REFRESH_TOKEN_URL = "http://erp.byteheart.com/api/auth/refresh-token";
const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

// 🚧 TEST FLAG: overlap check bypass korte "true" korun
const SKIP_OVERLAP_CHECK = true;

// ============================
// TYPES
// ============================
type PayrollStatus =
  | "Draft"
  | "Open"
  | "Generated"
  | "Processing"
  | "Closed"
  | "Locked";

type PayrollPeriod = {
  PeriodId: number;
  Name: string;
  StartDate: string;
  EndDate: string;
  Status: PayrollStatus;
  IsLocked: boolean;
  CreatedDate?: string;
  CreatedBy?: string | null;
  UpdatedDate?: string | null;
  UpdatedBy?: string | null;
};

type FormData = {
  Name: string;
  StartDate: string;
  EndDate: string;
  Status: PayrollStatus;
  IsLocked: boolean;
};

// ============================
// FILTER OPTIONS
// ============================
const STATUS_OPTIONS = [
  { label: "All Status", value: "all" },
  { label: "Draft", value: "Draft" },
  { label: "Open", value: "Open" },
  { label: "Generated", value: "Generated" },
  { label: "Processing", value: "Processing" },
  { label: "Closed", value: "Closed" },
  { label: "Locked", value: "Locked" },
];

const FORM_STATUS_OPTIONS = [
  { label: "Draft", value: "Draft" },
  { label: "Open", value: "Open" },
  { label: "Generated", value: "Generated" },
  { label: "Processing", value: "Processing" },
  { label: "Closed", value: "Closed" },
  { label: "Locked", value: "Locked" },
];

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  Draft: { bg: "#fef3c7", text: "#d97706" },
  Open: { bg: "#dcfce7", text: "#16a34a" },
  Generated: { bg: "#e0e7ff", text: "#4f46e5" },
  Processing: { bg: "#dbeafe", text: "#2563eb" },
  Closed: { bg: "#fee2e2", text: "#dc2626" },
  Locked: { bg: "#f3f4f6", text: "#374151" },
};

const PAGE_SIZE_OPTIONS = [10, 30, 50];

// ============================
// HELPERS
// ============================
const toDateObj = (dateStr: string): Date => {
  if (!dateStr) return new Date();
  const d = new Date(dateStr);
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
const PayrollPeriodScreen = () => {
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modals
  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<PayrollPeriod | null>(null);

  const [formData, setFormData] = useState<FormData>({
    Name: "",
    StartDate: "",
    EndDate: "",
    Status: "Draft",
    IsLocked: false,
  });

  // Date pickers
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Dropdowns
  const [showStatusFilterDropdown, setShowStatusFilterDropdown] = useState(false);
  const [showStatusFormDropdown, setShowStatusFormDropdown] = useState(false);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);

  // ============================
  // DEBUG: Check AsyncStorage on mount
  // ============================
  useEffect(() => {
    (async () => {
      try {
        const keys = await AsyncStorage.getAllKeys();
        console.log("🗝️ ALL AsyncStorage KEYS:", keys);
        const token = await AsyncStorage.getItem("token");
        const userToken = await AsyncStorage.getItem("user_token");
        const refreshToken = await AsyncStorage.getItem("refresh_token");
        console.log("🔑 token:", token ? token.substring(0, 40) + "..." : "NULL");
        console.log("🔑 user_token:", userToken ? userToken.substring(0, 40) + "..." : "NULL");
        console.log("🔑 refresh_token:", refreshToken ? refreshToken.substring(0, 40) + "..." : "NULL");
        console.log("🔑 Login token:", token ? token.substring(0, 40) + "..." : "❌ NULL — login korun!");
      } catch (err) {
        console.log("❌ AsyncStorage debug error:", err);
      }
    })();
  }, []);

  // ============================
  // TOKEN MANAGEMENT
  // ============================
  const getToken = async (): Promise<string | null> => {
    try {
      let token = await AsyncStorage.getItem(TOKEN_KEY);
      if (!token) token = await AsyncStorage.getItem("user_token");
      return token;
    } catch (err) {
      console.error("getToken error:", err);
      return null;
    }
  };

  const getRefreshToken = async (): Promise<string | null> => {
    try {
      return await AsyncStorage.getItem(REFRESH_TOKEN_KEY);
    } catch (err) {
      console.error("getRefreshToken error:", err);
      return null;
    }
  };

  const saveToken = async (newToken: string) => {
    try {
      await AsyncStorage.setItem(TOKEN_KEY, newToken);
      await AsyncStorage.setItem("user_token", newToken);
      return true;
    } catch (err) {
      console.error("saveToken error:", err);
      return false;
    }
  };

  // ============================
  // REFRESH TOKEN
  // ============================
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
    } catch (err) {
      console.error("refreshAccessToken error:", err);
      return null;
    }
  };

  // ============================
  // AUTH HEADERS
  // ============================
  const getHeaders = async (): Promise<Record<string, string>> => {
    const token = await getToken();
    if (!token) throw new Error("No token found in AsyncStorage");
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    };
  };

  // ============================
  // API CALL
  // ============================
  const apiCall = async (
    url: string,
    options: RequestInit = {}
  ): Promise<Response> => {
    const headers = await getHeaders();
    console.log("🌐 apiCall →", options.method || "GET", url);
    console.log("🌐 Headers:", {
      ...headers,
      Authorization: headers.Authorization?.substring(0, 30) + "...",
    });

    let response = await fetch(url, {
      ...options,
      headers: { ...headers, ...(options.headers || {}) },
    });

    console.log("🌐 Response status:", response.status);

    if (response.status === 401) {
      console.log("🔁 401 → refreshing token...");
      const newToken = await refreshAccessToken();
      if (newToken) {
        const retryHeaders = await getHeaders();
        response = await fetch(url, {
          ...options,
          headers: { ...retryHeaders, ...(options.headers || {}) },
        });
        console.log("🔁 Retry status:", response.status);
      } else {
        Alert.alert("Session Expired", "Please login again.");
      }
    }
    return response;
  };

  const normalizeList = (data: any): PayrollPeriod[] => {
    if (Array.isArray(data)) return data;
    if (data?.Data && Array.isArray(data.Data)) return data.Data;
    if (data?.data && Array.isArray(data.data)) return data.data;
    if (data?.Items && Array.isArray(data.Items)) return data.Items;
    if (data?.items && Array.isArray(data.items)) return data.items;
    return [];
  };

  // ============================
  // GET ALL PERIODS
  // ============================
  const getPeriods = useCallback(async () => {
    try {
      setLoading(true);
      const response = await apiCall(API_BASE_URL, { method: "GET" });

      const respText = await response.text();
      console.log(" GET periods response:", respText);

      if (!response.ok) {
        Alert.alert("Error", `Failed to load periods (${response.status})`);
        setPeriods([]);
        return;
      }

      const data = JSON.parse(respText);
      const list = normalizeList(data);

      list.sort(
        (a: PayrollPeriod, b: PayrollPeriod) =>
          new Date(b.CreatedDate || b.StartDate).getTime() -
          new Date(a.CreatedDate || a.StartDate).getTime()
      );

      console.log(" Loaded periods count:", list.length);
      setPeriods(list);
      setPage(1);
    } catch (err: any) {
      console.log("❌ getPeriods error:", err);
      Alert.alert("Error", err?.message || "Unable to connect to server.");
      setPeriods([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    getPeriods();
  }, [getPeriods]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await getPeriods();
    setRefreshing(false);
  }, [getPeriods]);

  // ============================
  // GET BY ID
  // ============================
  const getPeriodById = async (id: number) => {
    try {
      setLoading(true);
      const response = await apiCall(`${API_BASE_URL}/${id}`, { method: "GET" });

      const respText = await response.text();
      console.log(" GET by id response:", respText);

      if (!response.ok) {
        Alert.alert("Error", `Failed to load details (${response.status})`);
        return;
      }

      const data = JSON.parse(respText);
      const item = data?.Data || data?.data || data;

      if (item && item.PeriodId) {
        setSelectedPeriod(item);
        setShowDetails(true);
      } else {
        Alert.alert("Error", "Period not found.");
      }
    } catch (err: any) {
      console.log("❌ getPeriodById error:", err);
      Alert.alert("Error", err?.message || "Unable to load period details.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CHECK OVERLAP
  // ============================
  const checkOverlap = async (
    startDate: string,
    endDate: string,
    excludeId: number | null = null
  ): Promise<{ hasOverlap: boolean; message?: string }> => {
    try {
      const response = await apiCall(CHECK_OVERLAP_URL, {
        method: "POST",
        body: JSON.stringify({
          StartDate: startDate,
          EndDate: endDate,
          ExcludeId: excludeId,
        }),
      });

      const respText = await response.text();
      console.log(" Overlap check response:", respText);

      if (!response.ok) {
        console.log("⚠️ Overlap API failed, allowing create (soft mode)");
        return { hasOverlap: false };
      }

      const data = JSON.parse(respText);
      const overlap =
        data?.HasOverlap ??
        data?.hasOverlap ??
        data?.Overlap ??
        data?.overlap ??
        data?.IsOverlap ??
        data?.isOverlap ??
        false;

      const message =
        data?.Message ||
        data?.message ||
        "Period overlaps with an existing one.";

      return { hasOverlap: !!overlap, message };
    } catch (err) {
      console.log("❌ checkOverlap error:", err);
      return { hasOverlap: false };
    }
  };

  const validateDates = (startDate: string, endDate: string): boolean => {
    const s = new Date(startDate).getTime();
    const e = new Date(endDate).getTime();
    if (isNaN(s) || isNaN(e)) {
      Alert.alert("Validation", "Invalid date format. Use YYYY-MM-DD.");
      return false;
    }
    if (e < s) {
      Alert.alert("Validation", "End Date cannot be before Start Date.");
      return false;
    }
    return true;
  };

  // ============================
  // CREATE
  // ============================
  const createPeriod = async () => {
  console.log("🚀 createPeriod START");

  // Validation
  if (!formData.Name.trim()) {
    Alert.alert("Validation", "Period Name is required.");
    return;
  }
  if (!formData.StartDate.trim()) {
    Alert.alert("Validation", "Start Date is required.");
    return;
  }
  if (!formData.EndDate.trim()) {
    Alert.alert("Validation", "End Date is required.");
    return;
  }
  if (!validateDates(formData.StartDate.trim(), formData.EndDate.trim())) return;

  // Body — exact Postman body
  const body = {
    Name: formData.Name.trim(),
    StartDate: formData.StartDate.trim(),
    EndDate: formData.EndDate.trim(),
    Status: formData.Status,
    IsLocked: formData.IsLocked,
  };

  try {
    setLoading(true);

    // Token from AsyncStorage (login e save kora)
    const token = await AsyncStorage.getItem("token");

    console.log("🔑 Token:", token ? token.substring(0, 40) + "..." : "NULL");
    console.log("📤 URL:", "http://erp.byteheart.com/api/payroll/periods");
    console.log("📤 Method: POST");
    console.log("📤 Headers:", {
      Authorization: `Bearer ${token?.substring(0, 20)}...`,
      "Content-Type": "application/json",
    });
    console.log("📤 Body:", JSON.stringify(body, null, 2));

    // Exact Postman-style fetch
    const response = await fetch(
      "http://erp.byteheart.com/api/payroll/periods",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );

    console.log("Status:", response.status);

    const respText = await response.text();
    console.log(" Response body:", respText);

    // Parse JSON
    let json: any = null;
    try {
      json = JSON.parse(respText);
    } catch {
      json = null;
    }

    // Check success — backend returns { Success: true/false }
    if (response.ok && (json?.Success === true || json?.success === true)) {
  Alert.alert("Success", "Payroll period created successfully.");
  closeForm();
  await getPeriods();
} else {
  const rawMsg = json?.Message || json?.message || "Unknown error";

  // 👇 Overlap error special handle
  if (rawMsg.toLowerCase().includes("overlap")) {
    Alert.alert(
      "⚠️ Period Overlap",
      "The selected date range is already included in an existing payroll period.\n\n" +
      "Please select a different month and year.",
      [{ text: "OK" }]
    );
  } else {
    Alert.alert("Create Failed", rawMsg);
  }
}
  } catch (err: any) {
    console.log("❌ createPeriod error:", err);
    Alert.alert("Error", err?.message || "Unable to connect to server.");
  } finally {
    setLoading(false);
  }
};

  // ============================
  // UPDATE
  // ============================
  const updatePeriod = async () => {
    if (!editingId) return;
    if (!formData.Name.trim()) {
      Alert.alert("Validation", "Period Name is required.");
      return;
    }
    if (!formData.StartDate.trim()) {
      Alert.alert("Validation", "Start Date is required.");
      return;
    }
    if (!formData.EndDate.trim()) {
      Alert.alert("Validation", "End Date is required.");
      return;
    }
    if (!validateDates(formData.StartDate.trim(), formData.EndDate.trim())) return;

    if (!SKIP_OVERLAP_CHECK) {
      const overlapResult = await checkOverlap(
        formData.StartDate.trim(),
        formData.EndDate.trim(),
        editingId
      );
      if (overlapResult.hasOverlap) {
        Alert.alert(
          "Period Overlap",
          overlapResult.message || "This period overlaps with an existing period."
        );
        return;
      }
    }

    const body = {
      PeriodId: editingId,
      Name: formData.Name.trim(),
      StartDate: formData.StartDate.trim(),
      EndDate: formData.EndDate.trim(),
      Status: formData.Status,
      IsLocked: formData.IsLocked,
    };

    try {
      setLoading(true);
      console.log("📤 PUT URL:", `${API_BASE_URL}/${editingId}`);
      console.log("📤 PUT BODY:", JSON.stringify(body));

      const response = await apiCall(`${API_BASE_URL}/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });

      const respText = await response.text();
      console.log(" PUT response status:", response.status);
      console.log(" PUT response body:", respText);

      if (response.ok) {
        Alert.alert("Success", "Payroll period updated successfully.");
        closeForm();
        await getPeriods();
      } else {
        Alert.alert(
          "Update Failed",
          `Status: ${response.status}\n\n${respText}`
        );
      }
    } catch (err: any) {
      console.log("❌ updatePeriod error:", err);
      Alert.alert("Error", err?.message || "Unable to connect to server.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // DELETE
  // ============================
  const deletePeriod = (id: number) => {
    Alert.alert(
      "Delete Period",
      "Are you sure you want to delete this payroll period?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              setLoading(true);
              console.log("📤 DELETE URL:", `${API_BASE_URL}/${id}`);

              const response = await apiCall(`${API_BASE_URL}/${id}`, {
                method: "DELETE",
              });

              const respText = await response.text();
              console.log(" DELETE response status:", response.status);
              console.log(" DELETE response body:", respText);

              if (response.ok) {
                Alert.alert("Success", "Payroll period deleted successfully.");
                await getPeriods();
              } else {
                Alert.alert(
                  "Delete Failed",
                  `Status: ${response.status}\n\n${respText}`
                );
              }
            } catch (err: any) {
              console.log("❌ deletePeriod error:", err);
              Alert.alert("Error", err?.message || "Unable to connect to server.");
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  // ============================
  // FORM OPEN/CLOSE
  // ============================
  const openCreateForm = () => {
    setEditingId(null);
    setFormData({
      Name: "",
      StartDate: "",
      EndDate: "",
      Status: "Draft",
      IsLocked: false,
    });
    setShowForm(true);
  };

  const openEditForm = (item: PayrollPeriod) => {
    setEditingId(item.PeriodId);
    setFormData({
      Name: item.Name || "",
      StartDate: item.StartDate || "",
      EndDate: item.EndDate || "",
      Status: item.Status || "Draft",
      IsLocked: !!item.IsLocked,
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      Name: "",
      StartDate: "",
      EndDate: "",
      Status: "Draft",
      IsLocked: false,
    });
    setShowStatusFormDropdown(false);
    setShowStartPicker(false);
    setShowEndPicker(false);
  };

  // ============================
  // DATE PICKER HANDLERS
  // ============================
  const onStartDateChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === "android") {
      setShowStartPicker(false);
    }
    if (event?.type === "dismissed") {
      setShowStartPicker(false);
      return;
    }
    if (selectedDate) {
      setFormData((prev) => ({ ...prev, StartDate: toDateString(selectedDate) }));
    }
  };

  const onEndDateChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === "android") {
      setShowEndPicker(false);
    }
    if (event?.type === "dismissed") {
      setShowEndPicker(false);
      return;
    }
    if (selectedDate) {
      setFormData((prev) => ({ ...prev, EndDate: toDateString(selectedDate) }));
    }
  };

  // ============================
  // DATE FORMAT
  // ============================
  const formatDate = (dateString?: string) => {
    if (!dateString) return "-";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "2-digit",
      });
    } catch {
      return "-";
    }
  };

  const formatDisplayDate = (dateString?: string) => {
    if (!dateString) return "-";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
    } catch {
      return "-";
    }
  };

  // ============================
  // FILTER
  // ============================
  const filteredData = periods.filter((item) => {
    const searchText = search.toLowerCase();
    const matchesSearch = item.Name?.toLowerCase().includes(searchText);
    const matchesStatus =
      statusFilter === "all" ? true : item.Status === statusFilter;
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
  const renderItem = ({
    item,
    index,
  }: {
    item: PayrollPeriod;
    index: number;
  }) => {
    const serialNumber = (page - 1) * pageSize + index + 1;
    const statusColors = STATUS_COLORS[item.Status] || STATUS_COLORS.Draft;

    return (
      <View style={styles.tableRow}>
        <View style={[styles.serialColumn, styles.columnBorder]}>
          <Text style={styles.serialText}>{serialNumber}</Text>
        </View>

        <View style={[styles.nameColumn, styles.columnBorder]}>
          <Text style={styles.periodNameText} numberOfLines={1}>
            {item.Name || "-"}
          </Text>
        </View>

        <View style={[styles.startDateColumn, styles.columnBorder]}>
          <Text style={styles.dateText}>{formatDisplayDate(item.StartDate)}</Text>
        </View>

        <View style={[styles.endDateColumn, styles.columnBorder]}>
          <Text style={styles.dateText}>{formatDisplayDate(item.EndDate)}</Text>
        </View>

        <View style={[styles.statusColumn, styles.columnBorder]}>
          <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
            <Text style={[styles.statusText, { color: statusColors.text }]}>
              {item.Status}
            </Text>
          </View>
        </View>

        <View style={[styles.lockedColumn, styles.columnBorder]}>
          <View
            style={[
              styles.statusBadge,
              item.IsLocked ? styles.inactiveBadge : styles.activeBadge,
            ]}
          >
            <Text
              style={[
                styles.statusText,
                item.IsLocked ? styles.inactiveText : styles.activeText,
              ]}
            >
              {item.IsLocked ? "Locked" : "Unlocked"}
            </Text>
          </View>
        </View>

        <View style={[styles.actionsColumn, styles.columnBorder]}>
          <TouchableOpacity
            style={[styles.actionButton, styles.viewButton]}
            onPress={() => getPeriodById(item.PeriodId)}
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
            onPress={() => deletePeriod(item.PeriodId)}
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
          <Text style={styles.title}>PAYROLL PERIODS</Text>
          <Text style={styles.subtitle}>Manage payroll periods</Text>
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
            onChangeText={(text) => {
              setSearch(text);
              setPage(1);
            }}
            placeholder="Search by period name..."
            placeholderTextColor="#9ca3af"
            style={styles.searchInput}
          />
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Status</Text>
          <View style={[styles.dropdownContainer, { zIndex: 10 }]}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() =>
                setShowStatusFilterDropdown(!showStatusFilterDropdown)
              }
            >
              <Text style={styles.dropdownText}>
                {STATUS_OPTIONS.find((s) => s.value === statusFilter)?.label ||
                  "All Status"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            {showStatusFilterDropdown && (
              <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                <ScrollView
                  style={styles.dropdownFlatList}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                >
                  {STATUS_OPTIONS.map((item) => (
                    <TouchableOpacity
                      key={item.value}
                      style={[
                        styles.dropdownItem,
                        statusFilter === item.value && styles.dropdownItemSelected,
                      ]}
                      onPress={() => {
                        setStatusFilter(item.value);
                        setPage(1);
                        setShowStatusFilterDropdown(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.dropdownItemText,
                          statusFilter === item.value && styles.dropdownItemActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>
        </View>

        <TouchableOpacity
          style={styles.resetButton}
          onPress={() => {
            setSearch("");
            setStatusFilter("all");
            setPage(1);
            setShowStatusFilterDropdown(false);
          }}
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
              <Text style={[styles.headerText, styles.nameColumn, styles.columnBorder]}>PERIOD NAME</Text>
              <Text style={[styles.headerText, styles.startDateColumn, styles.columnBorder]}>START</Text>
              <Text style={[styles.headerText, styles.endDateColumn, styles.columnBorder]}>END</Text>
              <Text style={[styles.headerText, styles.statusColumn, styles.columnBorder]}>STATUS</Text>
              <Text style={[styles.headerText, styles.lockedColumn, styles.columnBorder]}>LOCK</Text>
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
                keyExtractor={(item) => String(item.PeriodId)}
                renderItem={renderItem}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No payroll periods found.</Text>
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
                onPress={() => setPage((prev) => Math.max(1, prev - 1))}
                style={[styles.pageButton, page === 1 && styles.disabledButton]}
              >
                <Text>‹ Prev</Text>
              </TouchableOpacity>

              {getVisiblePages().map((item, index) => {
                if (item === "...") {
                  return (
                    <View key={`e-${index}`} style={styles.ellipsis}>
                      <Text style={styles.ellipsisText}>…</Text>
                    </View>
                  );
                }
                return (
                  <TouchableOpacity
                    key={item}
                    onPress={() => setPage(item as number)}
                    style={[
                      styles.pageNumberButton,
                      page === item && styles.activePageButton,
                    ]}
                  >
                    <Text
                      style={[
                        styles.pageNumberText,
                        page === item && styles.activePageText,
                      ]}
                    >
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                disabled={page >= totalPages}
                onPress={() =>
                  setPage((prev) => Math.min(totalPages, prev + 1))
                }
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
                    {editingId ? "Edit Period" : "Create Period"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingId
                      ? "Update payroll period details"
                      : "Define a new payroll period"}
                  </Text>
                </View>
                <TouchableOpacity onPress={closeForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Name */}
              <Text style={styles.inputLabel}>Period Name *</Text>
              <TextInput
                value={formData.Name}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, Name: text }))
                }
                placeholder="e.g. November 2026"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />
              {!formData.Name.trim() && (
                <Text style={styles.errorText}>☑ Period name is required</Text>
              )}

              {/* Start Date - Clickable */}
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
              {!formData.StartDate.trim() && (
                <Text style={styles.errorText}>☑ Start date is required</Text>
              )}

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
                        onChange={onStartDateChange}
                      />
                    </View>
                  ) : (
                    <DateTimePicker
                      value={toDateObj(formData.StartDate)}
                      mode="date"
                      display="default"
                      onChange={onStartDateChange}
                    />
                  )}
                </>
              )}

              {/* End Date - Clickable */}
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
              {!formData.EndDate.trim() && (
                <Text style={styles.errorText}>☑ End date is required</Text>
              )}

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
                        onChange={onEndDateChange}
                      />
                    </View>
                  ) : (
                    <DateTimePicker
                      value={toDateObj(formData.EndDate)}
                      mode="date"
                      display="default"
                      onChange={onEndDateChange}
                    />
                  )}
                </>
              )}

              {/* Status */}
              <Text style={styles.inputLabel}>Status</Text>
              <View style={[styles.dropdownContainer, { zIndex: 20 }]}>
                <TouchableOpacity
                  style={styles.dropdownSelector}
                  onPress={() =>
                    setShowStatusFormDropdown(!showStatusFormDropdown)
                  }
                >
                  <Text style={styles.dropdownText}>{formData.Status}</Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                {showStatusFormDropdown && (
                  <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                    <ScrollView
                      style={styles.dropdownFlatList}
                      nestedScrollEnabled
                      keyboardShouldPersistTaps="handled"
                    >
                      {FORM_STATUS_OPTIONS.map((item) => (
                        <TouchableOpacity
                          key={item.value}
                          style={[
                            styles.dropdownItem,
                            formData.Status === item.value && styles.dropdownItemSelected,
                          ]}
                          onPress={() => {
                            setFormData((prev) => ({
                              ...prev,
                              Status: item.value as PayrollStatus,
                            }));
                            setShowStatusFormDropdown(false);
                          }}
                        >
                          <Text
                            style={[
                              styles.dropdownItemText,
                              formData.Status === item.value && styles.dropdownItemActive,
                            ]}
                          >
                            {item.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* IsLocked */}
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Is Locked?</Text>
                <Switch
                  value={formData.IsLocked}
                  onValueChange={(v) =>
                    setFormData((prev) => ({ ...prev, IsLocked: v }))
                  }
                  trackColor={{ false: "#d1d5db", true: "#fca5a5" }}
                  thumbColor={formData.IsLocked ? "#dc2626" : "#f4f3f4"}
                />
              </View>

              <View style={styles.formButtons}>
                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={editingId ? updatePeriod : createPeriod}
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
              <Text style={styles.modalTitle}>Payroll Period Details</Text>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedPeriod && (
              <ScrollView showsVerticalScrollIndicator>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Name</Text>
                  <Text style={styles.detailValue}>{selectedPeriod.Name}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Start Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDisplayDate(selectedPeriod.StartDate)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>End Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDisplayDate(selectedPeriod.EndDate)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor:
                          STATUS_COLORS[selectedPeriod.Status]?.bg || "#f3f4f6",
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color:
                            STATUS_COLORS[selectedPeriod.Status]?.text ||
                            "#374151",
                        },
                      ]}
                    >
                      {selectedPeriod.Status}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Locked</Text>
                  <View
                    style={[
                      styles.statusBadge,
                      selectedPeriod.IsLocked
                        ? styles.inactiveBadge
                        : styles.activeBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        selectedPeriod.IsLocked
                          ? styles.inactiveText
                          : styles.activeText,
                      ]}
                    >
                      {selectedPeriod.IsLocked ? "Locked" : "Unlocked"}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Created Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(selectedPeriod.CreatedDate)}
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

  filterInputContainer: { flex: 1, minWidth: 150 },

  filterLabel: { fontSize: 12, color: "#374151", marginBottom: 6, fontWeight: "600" },

  searchInput: { height: 42, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 10, fontSize: 14, color: "#111827" },

  dropdownContainer: { position: "relative", zIndex: 100 },

  dropdownSelector: { height: 42, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff", minWidth: 120 },

  dropdownText: { fontSize: 14, color: "#111827", flex: 1 },

  dropdownArrow: { fontSize: 12, color: "#6b7280", marginLeft: 8 },

  dropdownMenu: { position: "absolute", top: 44, left: 0, right: 0, backgroundColor: "#fff", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, elevation: 1000, zIndex: 999999, maxHeight: 300 },

  dropdownFlatList: { maxHeight: 200, flexGrow: 0 },

  dropdownItem: { paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },

  dropdownItemSelected: { backgroundColor: "#f0f0f0" },

  dropdownItemText: { fontSize: 14, color: "#374151" },

  dropdownItemActive: { color: "#000", fontWeight: "700" },

  resetButton: { height: 42, paddingHorizontal: 14, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, justifyContent: "center", alignSelf: "flex-end" },

  resetButtonText: { color: "#374151", fontWeight: "600" },

  listContainer: { flex: 1, marginHorizontal: 12, marginBottom: 30, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, overflow: "hidden" },

  tableWrapper: { minWidth: 800, width: "100%" },

  flatListContent: { flexGrow: 1 },

  tableHeader: { flexDirection: "row", backgroundColor: "#f8fafc", borderBottomWidth: 2, borderBottomColor: "#d1d5db", paddingVertical: 13 },

  headerText: { fontSize: 10, fontWeight: "800", color: "#374151", textAlign: "center" },

  tableRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#e5e7eb" },

  columnBorder: { borderRightWidth: 1, borderRightColor: "#d1d5db", paddingHorizontal: 6, paddingVertical: 5 },

  serialColumn: { flex: 0, minWidth: 40, width: 40 },

  nameColumn: { flex: 1, minWidth: 180 },

  startDateColumn: { flex: 0, minWidth: 95, width: 95 },

  endDateColumn: { flex: 0, minWidth: 95, width: 95 },

  statusColumn: { flex: 0, minWidth: 95, width: 95, alignItems: "center" },

  lockedColumn: { flex: 0, minWidth: 90, width: 90, alignItems: "center" },

  actionsColumn: { flex: 0, minWidth: 170, width: 170, flexDirection: "row", justifyContent: "center", gap: 3, borderRightWidth: 0 },

  serialText: { fontSize: 12, color: "#6b7280", textAlign: "center" },

  periodNameText: { fontSize: 13, fontWeight: "600", color: "#111827", textAlign: "center" },

  dateText: { fontSize: 12, color: "#374151", textAlign: "center" },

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
});

export default PayrollPeriodScreen;