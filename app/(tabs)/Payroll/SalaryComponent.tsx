import React, { useCallback, useEffect, useState } from "react";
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
const API_BASE_URL = "http://erp.byteheart.com/api/payroll/components";
const REFRESH_TOKEN_URL = "http://erp.byteheart.com/api/auth/refresh-token";
const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

// ============================
// TYPES
// ============================
type ComponentType = "Earning" | "Deduction";

type AccountHead = {
  AccountHeadId?: number;
  Name?: string;
} | null;

type SalaryComponent = {
  ComponentId: number;
  Name: string;
  ComponentType: ComponentType;
  IsFixed: boolean;
  IsTaxable: boolean;
  AccountHeadId: number | null;
  IsActive: boolean;
  CreatedDate: string;
  CreatedBy?: string | null;
  UpdatedDate?: string | null;
  UpdatedBy?: string | null;
  AccountHead?: AccountHead;
};

type FormData = {
  Name: string;
  ComponentType: ComponentType;
  IsFixed: boolean;
  IsTaxable: boolean;
  AccountHeadId: number | null;
  IsActive: boolean;
};



// ============================
// MAIN COMPONENT
// ============================
const SalaryComponentScreen = () => {
  const [components, setComponents] = useState<SalaryComponent[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [usingDemoData, setUsingDemoData] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modals
  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedComponent, setSelectedComponent] =
    useState<SalaryComponent | null>(null);

  const [formData, setFormData] = useState<FormData>({
    Name: "",
    ComponentType: "Earning",
    IsFixed: true,
    IsTaxable: true,
    AccountHeadId: null,
    IsActive: true,
  });

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Dropdowns
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);

  const PAGE_SIZE_OPTIONS = [10, 30, 50];
  const TYPE_OPTIONS = [
    { label: "All Types", value: "all" },
    { label: "Earning", value: "Earning" },
    { label: "Deduction", value: "Deduction" },
  ];
  const STATUS_OPTIONS = [
    { label: "All Status", value: "all" },
    { label: "Active", value: "active" },
    { label: "Inactive", value: "inactive" },
  ];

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
    if (!token) throw new Error("No token found");
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  };

  // ============================
  // API CALL WITH AUTO REFRESH
  // ============================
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

  // ============================
  // NORMALIZE RESPONSE
  // ============================
  const normalizeList = (data: any): SalaryComponent[] => {
    if (Array.isArray(data)) return data;
    if (data?.Data && Array.isArray(data.Data)) return data.Data;
    if (data?.data && Array.isArray(data.data)) return data.data;
    if (data?.Items && Array.isArray(data.Items)) return data.Items;
    if (data?.items && Array.isArray(data.items)) return data.items;
    return [];
  };

  // ============================
  // GET ALL COMPONENTS
  // ============================
  const getComponents = useCallback(async () => {
    try {
      setLoading(true);
      const response = await apiCall(API_BASE_URL, { method: "GET" });

      if (response.ok) {
        const data = await response.json();
        const list = normalizeList(data);

        if (list.length > 0) {
          // sort by CreatedDate desc
          list.sort(
            (a: SalaryComponent, b: SalaryComponent) =>
              new Date(b.CreatedDate).getTime() -
              new Date(a.CreatedDate).getTime()
          );
          setComponents(list);
          setUsingDemoData(false);
          setPage(1);
        } else {
          setUsingDemoData(true);
        }
      } else {
        console.log("GET components failed:", response.status);
        setUsingDemoData(true);
      }
    } catch (err) {
      console.log("getComponents error:", err);
      setUsingDemoData(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    getComponents();
  }, [getComponents]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await getComponents();
    setRefreshing(false);
  }, [getComponents]);

  // ============================
  // GET BY ID
  // ============================
  const getComponentById = async (id: number) => {
    try {
      setLoading(true);
      const response = await apiCall(`${API_BASE_URL}/${id}`, {
        method: "GET",
      });

      if (response.ok) {
        const data = await response.json();
        const item = data?.Data || data?.data || data;
        if (item && item.ComponentId) {
          setSelectedComponent(item);
          setShowDetails(true);
          return;
        }
      }
      // fallback to local
      const local = components.find((c) => c.ComponentId === id);
      if (local) {
        setSelectedComponent(local);
        setShowDetails(true);
      } else {
        Alert.alert("Error", "Component not found.");
      }
    } catch (err) {
      console.log("getComponentById error:", err);
      const local = components.find((c) => c.ComponentId === id);
      if (local) {
        setSelectedComponent(local);
        setShowDetails(true);
      } else {
        Alert.alert("Error", "Unable to load component details.");
      }
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CREATE
  // ============================
  const createComponent = async () => {
    if (!formData.Name.trim()) {
      Alert.alert("Validation", "Component Name is required.");
      return;
    }

    const body = {
      Name: formData.Name.trim(),
      ComponentType: formData.ComponentType,
      IsFixed: formData.IsFixed,
      IsTaxable: formData.IsTaxable,
      AccountHeadId: formData.AccountHeadId,
      IsActive: formData.IsActive,
    };

    try {
      setLoading(true);
      const response = await apiCall(API_BASE_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (response.ok) {
        Alert.alert("Success", "Salary component created successfully.");
        closeForm();
        await getComponents();
      } else {
        const errText = await response.text();
        console.log("Create failed:", errText);
        // fallback demo
        addDemoComponent(body);
      }
    } catch (err) {
      console.log("createComponent error:", err);
      addDemoComponent(body);
    } finally {
      setLoading(false);
    }
  };

  const addDemoComponent = (body: any) => {
    const nextId =
      components.length > 0
        ? Math.max(...components.map((c) => c.ComponentId)) + 1
        : 1;
    const newItem: SalaryComponent = {
      ComponentId: nextId,
      ...body,
      CreatedDate: new Date().toISOString(),
      CreatedBy: null,
      UpdatedDate: null,
      UpdatedBy: null,
      AccountHead: null,
    };
    setComponents((prev) => [newItem, ...prev]);
    setUsingDemoData(true);
    Alert.alert("Success", "Component created in demo mode.");
    closeForm();
  };

  // ============================
  // UPDATE
  // ============================
  const updateComponent = async () => {
    if (!editingId) return;
    if (!formData.Name.trim()) {
      Alert.alert("Validation", "Component Name is required.");
      return;
    }

    const body = {
      ComponentId: editingId,
      Name: formData.Name.trim(),
      ComponentType: formData.ComponentType,
      IsFixed: formData.IsFixed,
      IsTaxable: formData.IsTaxable,
      AccountHeadId: formData.AccountHeadId,
      IsActive: formData.IsActive,
    };

    try {
      setLoading(true);
      const response = await apiCall(`${API_BASE_URL}/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });

      if (response.ok) {
        Alert.alert("Success", "Salary component updated successfully.");
        closeForm();
        await getComponents();
      } else {
        const errText = await response.text();
        console.log("Update failed:", errText);
        updateDemoComponent(editingId, body);
      }
    } catch (err) {
      console.log("updateComponent error:", err);
      updateDemoComponent(editingId, body);
    } finally {
      setLoading(false);
    }
  };

  const updateDemoComponent = (id: number, body: any) => {
    setComponents((prev) =>
      prev.map((item) =>
        item.ComponentId === id
          ? {
              ...item,
              ...body,
              UpdatedDate: new Date().toISOString(),
            }
          : item
      )
    );
    setUsingDemoData(true);
    Alert.alert("Success", "Component updated in demo mode.");
    closeForm();
  };

  // ============================
  // DELETE
  // ============================
  const deleteComponent = (id: number) => {
    Alert.alert(
      "Delete Component",
      "Are you sure you want to delete this salary component?",
      [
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

              if (response.ok) {
                Alert.alert("Success", "Salary component deleted successfully.");
                await getComponents();
              } else {
                const errText = await response.text();
                console.log("Delete failed:", errText);
                removeDemoComponent(id);
              }
            } catch (err) {
              console.log("deleteComponent error:", err);
              removeDemoComponent(id);
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const removeDemoComponent = (id: number) => {
    setComponents((prev) => prev.filter((c) => c.ComponentId !== id));
    setUsingDemoData(true);
    Alert.alert("Success", "Component deleted in demo mode.");
  };

  // ============================
  // FORM OPEN/CLOSE
  // ============================
  const openCreateForm = () => {
    setEditingId(null);
    setFormData({
      Name: "",
      ComponentType: "Earning",
      IsFixed: true,
      IsTaxable: true,
      AccountHeadId: null,
      IsActive: true,
    });
    setShowForm(true);
  };

  const openEditForm = (item: SalaryComponent) => {
    setEditingId(item.ComponentId);
    setFormData({
      Name: item.Name || "",
      ComponentType: item.ComponentType || "Earning",
      IsFixed: !!item.IsFixed,
      IsTaxable: !!item.IsTaxable,
      AccountHeadId: item.AccountHeadId ?? null,
      IsActive: !!item.IsActive,
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      Name: "",
      ComponentType: "Earning",
      IsFixed: true,
      IsTaxable: true,
      AccountHeadId: null,
      IsActive: true,
    });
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
  const filteredData = components.filter((item) => {
    const searchText = search.toLowerCase();
    const matchesSearch =
      item.Name?.toLowerCase().includes(searchText) ||
      String(item.ComponentId).includes(searchText);

    const matchesType =
      typeFilter === "all" ? true : item.ComponentType === typeFilter;

    const matchesStatus =
      statusFilter === "all"
        ? true
        : statusFilter === "active"
        ? item.IsActive === true
        : statusFilter === "inactive"
        ? item.IsActive === false
        : true;

    return matchesSearch && matchesType && matchesStatus;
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
    item: SalaryComponent;
    index: number;
  }) => {
    const serialNumber = (page - 1) * pageSize + index + 1;
    return (
      <View style={styles.tableRow}>
        <View style={[styles.serialColumn, styles.columnBorder]}>
          <Text style={styles.serialText}>{serialNumber}</Text>
        </View>

        <View style={[styles.nameColumn, styles.columnBorder]}>
          <Text style={styles.componentName} numberOfLines={1}>
            {item.Name || "-"}
          </Text>
        </View>

        <View style={[styles.typeColumn, styles.columnBorder]}>
          <View
            style={[
              styles.typeBadge,
              item.ComponentType === "Earning"
                ? styles.earningBadge
                : styles.deductionBadge,
            ]}
          >
            <Text
              style={[
                styles.typeText,
                item.ComponentType === "Earning"
                  ? styles.earningText
                  : styles.deductionText,
              ]}
            >
              {item.ComponentType}
            </Text>
          </View>
        </View>

        <View style={[styles.fixedColumn, styles.columnBorder]}>
          <Text style={styles.fixedText}>{item.IsFixed ? "Fixed" : "Variable"}</Text>
        </View>

        <View style={[styles.taxColumn, styles.columnBorder]}>
          <Text style={styles.taxText}>{item.IsTaxable ? "Yes" : "No"}</Text>
        </View>

        <View style={[styles.statusColumn, styles.columnBorder]}>
          <View
            style={[
              styles.statusBadge,
              item.IsActive ? styles.activeBadge : styles.inactiveBadge,
            ]}
          >
            <Text
              style={[
                styles.statusText,
                item.IsActive ? styles.activeText : styles.inactiveText,
              ]}
            >
              {item.IsActive ? "Active" : "Inactive"}
            </Text>
          </View>
        </View>

        <View style={[styles.actionsColumn, styles.columnBorder]}>
          <TouchableOpacity
            style={[styles.actionButton, styles.viewButton]}
            onPress={() => getComponentById(item.ComponentId)}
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
            onPress={() => deleteComponent(item.ComponentId)}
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
      {/* DEMO BANNER */}
      {usingDemoData && (
        <View style={styles.demoBanner}>
          <Text style={styles.demoBannerText}>
            ⚡ Demo Mode - Using sample data (API unavailable)
          </Text>
        </View>
      )}

      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>SALARY COMPONENTS</Text>
          <Text style={styles.subtitle}>
            Manage payroll salary components
          </Text>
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
            placeholder="Search by name or ID..."
            placeholderTextColor="#9ca3af"
            style={styles.searchInput}
          />
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Type</Text>
          <View style={[styles.dropdownContainer, { zIndex: 20 }]}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => setShowTypeDropdown(!showTypeDropdown)}
            >
              <Text style={styles.dropdownText}>
                {TYPE_OPTIONS.find((s) => s.value === typeFilter)?.label ||
                  "All Types"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            {showTypeDropdown && (
              <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                <FlatList
                  data={TYPE_OPTIONS}
                  keyExtractor={(item) => item.value}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={[
                        styles.dropdownItem,
                        typeFilter === item.value &&
                          styles.dropdownItemSelected,
                      ]}
                      onPress={() => {
                        setTypeFilter(item.value);
                        setPage(1);
                        setShowTypeDropdown(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.dropdownItemText,
                          typeFilter === item.value &&
                            styles.dropdownItemActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  )}
                  style={styles.dropdownFlatList}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                />
              </View>
            )}
          </View>
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Status</Text>
          <View style={[styles.dropdownContainer, { zIndex: 10 }]}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => setShowStatusDropdown(!showStatusDropdown)}
            >
              <Text style={styles.dropdownText}>
                {STATUS_OPTIONS.find((s) => s.value === statusFilter)?.label ||
                  "All Status"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            {showStatusDropdown && (
              <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                <FlatList
                  data={STATUS_OPTIONS}
                  keyExtractor={(item) => item.value}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={[
                        styles.dropdownItem,
                        statusFilter === item.value &&
                          styles.dropdownItemSelected,
                      ]}
                      onPress={() => {
                        setStatusFilter(item.value);
                        setPage(1);
                        setShowStatusDropdown(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.dropdownItemText,
                          statusFilter === item.value &&
                            styles.dropdownItemActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  )}
                  style={styles.dropdownFlatList}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                />
              </View>
            )}
          </View>
        </View>

        <TouchableOpacity
          style={styles.resetButton}
          onPress={() => {
            setSearch("");
            setTypeFilter("all");
            setStatusFilter("all");
            setPage(1);
            setShowTypeDropdown(false);
            setShowStatusDropdown(false);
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
              <Text style={[styles.headerText, styles.nameColumn, styles.columnBorder]}>NAME</Text>
              <Text style={[styles.headerText, styles.typeColumn, styles.columnBorder]}>TYPE</Text>
              <Text style={[styles.headerText, styles.fixedColumn, styles.columnBorder]}>CATEGORY</Text>
              <Text style={[styles.headerText, styles.taxColumn, styles.columnBorder]}>TAXABLE</Text>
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
                keyExtractor={(item) => String(item.ComponentId)}
                renderItem={renderItem}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No salary components found.</Text>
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
                    {editingId ? "Edit Component" : "Create Component"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingId
                      ? "Update salary component information"
                      : "Add a new salary component"}
                  </Text>
                </View>
                <TouchableOpacity onPress={closeForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Name */}
              <Text style={styles.inputLabel}>Component Name *</Text>
              <TextInput
                value={formData.Name}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, Name: text }))
                }
                placeholder="e.g. Transport Allowance"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />
              {!formData.Name.trim() && (
                <Text style={styles.errorText}>☑ Name is required</Text>
              )}

              {/* Type */}
              <Text style={styles.inputLabel}>Component Type *</Text>
              <View style={styles.toggleGroup}>
                <TouchableOpacity
                  style={[
                    styles.toggleOption,
                    formData.ComponentType === "Earning" &&
                      styles.toggleOptionActive,
                  ]}
                  onPress={() =>
                    setFormData((prev) => ({
                      ...prev,
                      ComponentType: "Earning",
                    }))
                  }
                >
                  <Text
                    style={[
                      styles.toggleOptionText,
                      formData.ComponentType === "Earning" &&
                        styles.toggleOptionTextActive,
                    ]}
                  >
                    Earning
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.toggleOption,
                    formData.ComponentType === "Deduction" &&
                      styles.toggleOptionActive,
                  ]}
                  onPress={() =>
                    setFormData((prev) => ({
                      ...prev,
                      ComponentType: "Deduction",
                    }))
                  }
                >
                  <Text
                    style={[
                      styles.toggleOptionText,
                      formData.ComponentType === "Deduction" &&
                        styles.toggleOptionTextActive,
                    ]}
                  >
                    Deduction
                  </Text>
                </TouchableOpacity>
              </View>

              {/* IsFixed */}
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Is Fixed?</Text>
                <Switch
                  value={formData.IsFixed}
                  onValueChange={(v) =>
                    setFormData((prev) => ({ ...prev, IsFixed: v }))
                  }
                  trackColor={{ false: "#d1d5db", true: "#86efac" }}
                  thumbColor={formData.IsFixed ? "#16a34a" : "#f4f3f4"}
                />
              </View>

              {/* IsTaxable */}
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Is Taxable?</Text>
                <Switch
                  value={formData.IsTaxable}
                  onValueChange={(v) =>
                    setFormData((prev) => ({ ...prev, IsTaxable: v }))
                  }
                  trackColor={{ false: "#d1d5db", true: "#93c5fd" }}
                  thumbColor={formData.IsTaxable ? "#2563eb" : "#f4f3f4"}
                />
              </View>

              {/* IsActive */}
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Is Active?</Text>
                <Switch
                  value={formData.IsActive}
                  onValueChange={(v) =>
                    setFormData((prev) => ({ ...prev, IsActive: v }))
                  }
                  trackColor={{ false: "#d1d5db", true: "#86efac" }}
                  thumbColor={formData.IsActive ? "#16a34a" : "#f4f3f4"}
                />
              </View>

              <View style={styles.formButtons}>
                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={editingId ? updateComponent : createComponent}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveButtonText}>
                      {editingId ? "Update" : "Save"}
                    </Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={closeForm}
                >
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
              <Text style={styles.modalTitle}>Component Details</Text>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedComponent && (
              <ScrollView showsVerticalScrollIndicator>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Name</Text>
                  <Text style={styles.detailValue}>{selectedComponent.Name}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Type</Text>
                  <View
                    style={[
                      styles.typeBadge,
                      selectedComponent.ComponentType === "Earning"
                        ? styles.earningBadge
                        : styles.deductionBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.typeText,
                        selectedComponent.ComponentType === "Earning"
                          ? styles.earningText
                          : styles.deductionText,
                      ]}
                    >
                      {selectedComponent.ComponentType}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Category</Text>
                  <Text style={styles.detailValue}>
                    {selectedComponent.IsFixed ? "Fixed" : "Variable"}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Taxable</Text>
                  <Text style={styles.detailValue}>
                    {selectedComponent.IsTaxable ? "Yes" : "No"}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Account Head</Text>
                  <Text style={styles.detailValue}>
                    {selectedComponent.AccountHead?.Name ||
                      selectedComponent.AccountHeadId ||
                      "-"}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Created Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(selectedComponent.CreatedDate)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <View
                    style={[
                      styles.statusBadge,
                      selectedComponent.IsActive
                        ? styles.activeBadge
                        : styles.inactiveBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        selectedComponent.IsActive
                          ? styles.activeText
                          : styles.inactiveText,
                      ]}
                    >
                      {selectedComponent.IsActive ? "Active" : "Inactive"}
                    </Text>
                  </View>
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
  container: { flex: 1, backgroundColor: "#f7f8fa", },

  demoBanner: { backgroundColor: "#fef3c7", paddingVertical: 8, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: "#f59e0b", },

  demoBannerText: { color: "#92400e", fontSize: 12, fontWeight: "600", textAlign: "center", },

  header: { backgroundColor: "#fff", paddingHorizontal: 20, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: "#e5e7eb", flexDirection: "row", alignItems: "center", justifyContent: "space-between", },

  title: { fontSize: 22, fontWeight: "800", color: "#172033", },

  subtitle: { marginTop: 4, fontSize: 13, color: "#6b7280", },

  newButton: { backgroundColor: "#16a34a", paddingHorizontal: 16, paddingVertical: 12, borderRadius: 7, },

  newButtonText: { color: "#fff", fontSize: 13, fontWeight: "700", },

  filterContainer: { margin: 12, padding: 14, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e1e5e9", borderRadius: 8, flexDirection: "row", alignItems: "flex-end", flexWrap: "wrap", gap: 10, },

  filterInputContainer: { flex: 1, minWidth: 130, },

  filterLabel: { fontSize: 12, color: "#374151", marginBottom: 6, fontWeight: "600", },

  searchInput: { height: 42, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 10, fontSize: 14, color: "#111827", },

  dropdownContainer: { position: "relative", zIndex: 100, },

  dropdownSelector: { height: 42, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff", minWidth: 120, },

  dropdownText: { fontSize: 14, color: "#111827", flex: 1, },

  dropdownArrow: { fontSize: 12, color: "#6b7280", marginLeft: 8, },

  dropdownMenu: { position: "absolute", top: 44, left: 0, right: 0, backgroundColor: "#fff", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, elevation: 1000, zIndex: 999999, maxHeight: 300, },

  dropdownFlatList: { maxHeight: 200, flexGrow: 0, },

  dropdownItem: { paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: "#f3f4f6", },

  dropdownItemSelected: { backgroundColor: "#f0f0f0", },

  dropdownItemText: { fontSize: 14, color: "#374151", },

  dropdownItemActive: { color: "#000", fontWeight: "700", },

  resetButton: { height: 42, paddingHorizontal: 14, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, justifyContent: "center", alignSelf: "flex-end", },

  resetButtonText: { color: "#374151", fontWeight: "600", },

  listContainer: { flex: 1, marginHorizontal: 12, marginBottom: 30, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, overflow: "hidden", },

  tableWrapper: { minWidth: 900, width: "100%", },

  flatListContent: { flexGrow: 1, },

  tableHeader: { flexDirection: "row", backgroundColor: "#f8fafc", borderBottomWidth: 2, borderBottomColor: "#d1d5db", paddingVertical: 13, },

  headerText: { fontSize: 11, fontWeight: "800", color: "#374151", textAlign: "center", },

  tableRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#e5e7eb", },

  columnBorder: { borderRightWidth: 1, borderRightColor: "#d1d5db", paddingHorizontal: 8, paddingVertical: 5, },

  serialColumn: { minWidth: 45, width: 45, flex: 0, },

  idColumn: { minWidth: 70, width: 70, flex: 0, },

  nameColumn: { minWidth: 130, width: 140, flex: 1, paddingHorizontal: 8, },

  typeColumn: { minWidth: 95, width: 95, alignItems: "center", flex: 0, },

  fixedColumn: { minWidth: 95, width: 95, flex: 0, },

  taxColumn: { minWidth: 80, width: 80, flex: 0, },

  statusColumn: { minWidth: 85, width: 85, alignItems: "center", flex: 0, },

  actionsColumn: { minWidth: 180, width: 180, flexDirection: "row", justifyContent: "center", gap: 3, borderRightWidth: 0, flex: 0, },

  serialText: { fontSize: 13, color: "#6b7280", textAlign: "center", },

  idText: { fontSize: 12, fontWeight: "600", color: "#4b5563", textAlign: "center", },

  componentName: { fontSize: 13, fontWeight: "600", color: "#111827", textAlign: "center", },

  typeBadge: { alignSelf: "center", paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12, },

  earningBadge: { backgroundColor: "#dbeafe", },

  deductionBadge: { backgroundColor: "#fef3c7", },

  typeText: { fontSize: 11, fontWeight: "600", },

  earningText: { color: "#2563eb", },

  deductionText: { color: "#d97706", },

  fixedText: { fontSize: 12, color: "#374151", textAlign: "center", },

  taxText: { fontSize: 12, fontWeight: "600", color: "#111827", textAlign: "center", },

  statusBadge: { alignSelf: "center", paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12, },

  activeBadge: { backgroundColor: "#dcfce7", },

  inactiveBadge: { backgroundColor: "#fee2e2", },

  statusText: { fontSize: 11, fontWeight: "600", },

  activeText: { color: "#16a34a", },

  inactiveText: { color: "#dc2626", },

  actionButton: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 4, borderWidth: 1, },

  editButton: { borderColor: "#eab308", },

  deleteButton: { borderColor: "#ef4444", },

  viewButton: { borderColor: "#3b82f6", },

  editButtonText: { color: "#ca8a04", fontSize: 10, fontWeight: "600", },

  deleteButtonText: { color: "#dc2626", fontSize: 10, fontWeight: "600", },

  viewButtonText: { color: "#2563eb", fontSize: 10, fontWeight: "600", },

  pagination: { borderTopWidth: 1, borderTopColor: "#e5e7eb", padding: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", },

  paginationLeft: { flexDirection: "row", alignItems: "center", gap: 5, flexWrap: "wrap", },

  entriesText: { fontSize: 12, color: "#6b7280", },

  pageSizeContainer: { flexDirection: "row", alignItems: "center", gap: 6, position: "relative", },

  pageSizeSelector: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 5, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: "#fff", minWidth: 50, justifyContent: "space-between", gap: 6, },

  pageSizeText: { fontSize: 13, color: "#111827", },

  pageSizeArrow: { fontSize: 10, color: "#6b7280", },

  pageSizeMenu: { position: "absolute", bottom: 34, left: 30, backgroundColor: "#fff", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 5, elevation: 3, zIndex: 1000, minWidth: 60, },

  pageSizeItem: { paddingVertical: 8, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: "#f3f4f6", },

  pageSizeItemText: { fontSize: 13, color: "#374151", textAlign: "center", },

  pageSizeItemActive: { color: "#000", fontWeight: "700", },

  paginationButtons: { flexDirection: "row", alignItems: "center", gap: 4, flexWrap: "wrap", },

  pageButton: { borderWidth: 1, borderColor: "#d1d5db", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 5, },

  disabledButton: { opacity: 0.4, },

  pageNumberButton: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 5, borderWidth: 1, borderColor: "#d1d5db", minWidth: 36, alignItems: "center", },

  activePageButton: { backgroundColor: "#111827", borderColor: "#111827", },

  pageNumberText: { fontSize: 13, color: "#374151", },

  activePageText: { color: "#fff", fontWeight: "700", },

  ellipsis: { paddingHorizontal: 6, },

  ellipsisText: { fontSize: 14, color: "#6b7280", },

  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center", padding: 40, },

  loadingText: { marginTop: 8, color: "#6b7280", },

  emptyContainer: { paddingVertical: 50, alignItems: "center", },

  emptyText: { color: "#6b7280", fontSize: 14, },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", alignItems: "center", padding: 18, },

  formModal: { width: "100%", maxWidth: 500, maxHeight: "90%", backgroundColor: "#fff", borderRadius: 12, padding: 20, },

  modalScrollView: { flexGrow: 1, },

  detailsModal: { width: "100%", maxWidth: 500, maxHeight: "90%", backgroundColor: "#fff", borderRadius: 12, padding: 20, },

  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20, },

  modalTitle: { fontSize: 21, fontWeight: "800", color: "#172033", },

  modalSubtitle: { marginTop: 5, fontSize: 13, color: "#6b7280", },

  closeText: { fontSize: 22, color: "#6b7280", padding: 3, },

  inputLabel: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 7, marginTop: 8, },

  input: { minHeight: 44, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 12, fontSize: 14, color: "#111827", backgroundColor: "#fff", marginBottom: 4, },

  errorText: { fontSize: 12, color: "#dc2626", marginTop: 4, marginBottom: 8, },

  toggleGroup: { flexDirection: "row", borderRadius: 7, borderWidth: 1, borderColor: "#d1d5db", overflow: "hidden", backgroundColor: "#f3f4f6", marginBottom: 4, },

  toggleOption: { flex: 1, paddingVertical: 10, paddingHorizontal: 20, alignItems: "center", },

  toggleOptionActive: { backgroundColor: "#2563eb", },

  toggleOptionText: { fontSize: 14, fontWeight: "600", color: "#6b7280", },

  toggleOptionTextActive: { color: "#fff", },

  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#f3f4f6", },

  switchLabel: { fontSize: 14, fontWeight: "600", color: "#374151", },

  formButtons: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 25, paddingTop: 16, borderTopWidth: 1, borderTopColor: "#e5e7eb", },

  cancelButton: { backgroundColor: "#f3f4f6", paddingHorizontal: 22, paddingVertical: 12, borderRadius: 7, },

  cancelButtonText: { color: "#374151", fontWeight: "600", },

  saveButton: { backgroundColor: "#16a34a", paddingHorizontal: 25, paddingVertical: 12, borderRadius: 7, minWidth: 100, alignItems: "center", },

  saveButtonText: { color: "#fff", fontWeight: "700", },

  detailItem: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#e5e7eb", },

  detailLabel: { fontSize: 12, color: "#6b7280", marginBottom: 5, fontWeight: "600", },

  detailValue: { fontSize: 15, color: "#111827", fontWeight: "600", },

  closeDetailsButton: { marginTop: 20, backgroundColor: "#111827", paddingVertical: 12, borderRadius: 7, alignItems: "center", },

  closeDetailsText: { color: "#fff", fontWeight: "700", },
});

export default SalaryComponentScreen;