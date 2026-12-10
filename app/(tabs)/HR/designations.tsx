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
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const API_BASE_URL = "http://erp.byteheart.com/api/hr/designations";
const DEPARTMENT_API_URL = "http://erp.byteheart.com/api/hr/departments";
const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

type Department = {
  DepartmentID: number;
  DepartmentName: string;
  Description: string;
  IsActive: boolean;
  CreatedDate: string;
};

type Designation = {
  DesignationID: number;
  DesignationName: string;
  DepartmentID: number;
  IsActive: boolean;
  DepartmentName: string;
};

type FormData = {
  designationName: string;
  departmentID: number;
  isActive: boolean;
};

const DesignationScreen = () => {
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all"); // 'all', 'active', 'inactive'

  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedDesignation, setSelectedDesignation] = useState<Designation | null>(null);

  const [formData, setFormData] = useState<FormData>({
    designationName: "",
    departmentID: 0,
    isActive: true,
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Dropdown states
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showDepartmentDropdown, setShowDepartmentDropdown] = useState(false);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);
  const [departmentSearch, setDepartmentSearch] = useState("");

  const PAGE_SIZE_OPTIONS = [10, 30, 50];
  const STATUS_OPTIONS = [
    { label: "All Status", value: "all" },
    { label: "Active", value: "active" },
    { label: "Inactive", value: "inactive" },
  ];

  // ============================
  // TOKEN MANAGEMENT
  // ============================
  const getToken = async () => {
    try {
      let token = await AsyncStorage.getItem(TOKEN_KEY);
      if (!token) {
        token = await AsyncStorage.getItem("user_token");
      }
      return token;
    } catch (error) {
      console.error("Error getting token:", error);
      return null;
    }
  };

  const getRefreshToken = async () => {
    try {
      return await AsyncStorage.getItem(REFRESH_TOKEN_KEY);
    } catch (error) {
      console.error("Error getting refresh token:", error);
      return null;
    }
  };

  const saveToken = async (newToken: string) => {
    try {
      await AsyncStorage.setItem(TOKEN_KEY, newToken);
      await AsyncStorage.setItem("user_token", newToken);
      return true;
    } catch (error) {
      console.error("Error saving token:", error);
      return false;
    }
  };

  // ============================
  // REFRESH TOKEN
  // ============================
  const refreshToken = async () => {
    try {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) return null;

      const response = await fetch("http://erp.byteheart.com/api/auth/refresh-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ RefreshToken: refreshToken }),
      });

      const data = await response.json();
      if (response.ok && data.Success) {
        await saveToken(data.Token);
        if (data.RefreshToken) {
          await AsyncStorage.setItem(REFRESH_TOKEN_KEY, data.RefreshToken);
        }
        return data.Token;
      }
      return null;
    } catch (error) {
      console.error("Refresh Token Error:", error);
      return null;
    }
  };

  // ============================
  // GET HEADERS WITH TOKEN
  // ============================
  const getHeaders = async () => {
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
  const apiCall = async (url: string, options: RequestInit = {}) => {
    try {
      let headers = await getHeaders();
      const response = await fetch(url, {
        ...options,
        headers: { ...headers, ...options.headers },
      });

      if (response.status === 401) {
        const newToken = await refreshToken();
        if (newToken) {
          const newHeaders = await getHeaders();
          const retryResponse = await fetch(url, {
            ...options,
            headers: { ...newHeaders, ...options.headers },
          });
          return retryResponse;
        } else {
          Alert.alert("Session Expired", "Please login again.");
          return response;
        }
      }
      return response;
    } catch (error) {
      console.error("API Call Error:", error);
      throw error;
    }
  };

  // ============================
  // GET ALL DESIGNATIONS
  // ============================
  const getDesignations = async () => {
    try {
      setLoading(true);
      const response = await apiCall(API_BASE_URL, { method: "GET" });
      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const data = await response.json();
      let designationData = [];
      if (Array.isArray(data)) designationData = data;
      else if (data.Data && Array.isArray(data.Data)) designationData = data.Data;
      else if (data.data && Array.isArray(data.data)) designationData = data.data;

      // Sort by DesignationID descending (most recent first)
      designationData.sort((a: Designation, b: Designation) => {
        return b.DesignationID - a.DesignationID;
      });

      setDesignations(designationData);
      setPage(1);
    } catch (error) {
      console.log("Get Designations Error:", error);
      Alert.alert("Error", "Unable to load designations.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // GET DEPARTMENTS
  // ============================
  const getDepartments = async () => {
    try {
      const response = await apiCall(DEPARTMENT_API_URL, { method: "GET" });
      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const data = await response.json();
      let departmentData = [];
      if (Array.isArray(data)) departmentData = data;
      else if (data.Data && Array.isArray(data.Data)) departmentData = data.Data;
      else if (data.data && Array.isArray(data.data)) departmentData = data.data;

      const activeDepartments = departmentData.filter((d: Department) => d.IsActive);
      setDepartments(activeDepartments);
    } catch (error) {
      console.log("Get Departments Error:", error);
      Alert.alert("Error", "Unable to load departments.");
    }
  };

  useEffect(() => {
    getDesignations();
    getDepartments();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([getDesignations(), getDepartments()]);
    setRefreshing(false);
  }, []);

  // ============================
  // GET DESIGNATION BY ID
  // ============================
  const getDesignationById = async (id: number) => {
    try {
      setLoading(true);
      const response = await apiCall(`${API_BASE_URL}/${id}`, { method: "GET" });
      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const data = await response.json();
      let designationData = data;
      if (data.Data) designationData = data.Data;

      setSelectedDesignation(designationData);
      setShowDetails(true);
    } catch (error) {
      console.log("Get Designation Details Error:", error);
      Alert.alert("Error", "Unable to load designation details.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CREATE DESIGNATION
  // ============================
  const createDesignation = async () => {
    if (!formData.designationName.trim()) {
      Alert.alert("Validation", "Designation Name is required.");
      return;
    }
    if (!formData.departmentID || formData.departmentID === 0) {
      Alert.alert("Validation", "Please select a Department.");
      return;
    }

    try {
      setLoading(true);
      const body = {
        designationName: formData.designationName.trim(),
        departmentID: formData.departmentID,
        isActive: formData.isActive,
      };

      const response = await apiCall(API_BASE_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`HTTP Error: ${response.status}`);
      }

      Alert.alert("Success", "Designation created successfully.");
      closeForm();
      await getDesignations();
    } catch (error) {
      console.log("Create Designation Error:", error);
      Alert.alert("Error", "Unable to create designation.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // UPDATE DESIGNATION
  // ============================
  const updateDesignation = async () => {
    if (!editingId) return;
    if (!formData.designationName.trim()) {
      Alert.alert("Validation", "Designation Name is required.");
      return;
    }
    if (!formData.departmentID || formData.departmentID === 0) {
      Alert.alert("Validation", "Please select a Department.");
      return;
    }

    try {
      setLoading(true);
      const body = {
        designationName: formData.designationName.trim(),
        departmentID: formData.departmentID,
        isActive: formData.isActive,
      };

      const response = await apiCall(`${API_BASE_URL}/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`HTTP Error: ${response.status}`);
      }

      Alert.alert("Success", "Designation updated successfully.");
      closeForm();
      await getDesignations();
    } catch (error) {
      console.log("Update Designation Error:", error);
      Alert.alert("Error", "Unable to update designation.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // DELETE DESIGNATION
  // ============================
  const deleteDesignation = (id: number) => {
    Alert.alert("Delete Designation", "Are you sure you want to delete this designation?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setLoading(true);
            const response = await apiCall(`${API_BASE_URL}/${id}`, { method: "DELETE" });
            if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

            Alert.alert("Success", "Designation deleted successfully.");
            await getDesignations();
          } catch (error) {
            console.log("Delete Designation Error:", error);
            Alert.alert("Error", "Unable to delete designation.");
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  // ============================
  // OPEN CREATE/EDIT FORM
  // ============================
  const openCreateForm = () => {
    setEditingId(null);
    setFormData({
      designationName: "",
      departmentID: 0,
      isActive: true,
    });
    setDepartmentSearch("");
    setShowForm(true);
  };

  const openEditForm = (item: Designation) => {
    setEditingId(item.DesignationID);
    setFormData({
      designationName: item.DesignationName,
      departmentID: item.DepartmentID,
      isActive: item.IsActive,
    });
    setDepartmentSearch("");
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      designationName: "",
      departmentID: 0,
      isActive: true,
    });
    setShowDepartmentDropdown(false);
  };

  // ============================
  // DATE FORMAT
  // ============================
  const formatDate = (dateString: string) => {
    if (!dateString) return "-";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
    } catch {
      return "-";
    }
  };

  // ============================
  // FILTER
  // ============================
  const filteredData = designations.filter((item) => {
    const searchText = search.toLowerCase();
    const matchesSearch = 
      item.DesignationName?.toLowerCase().includes(searchText) ||
      item.DepartmentName?.toLowerCase().includes(searchText);

    const matchesStatus = 
      statusFilter === "all" ? true :
      statusFilter === "active" ? item.IsActive === true :
      statusFilter === "inactive" ? item.IsActive === false : true;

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
    const pages = [];
    const maxVisible = 5;
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (page <= 3) {
        for (let i = 1; i <= 4; i++) pages.push(i);
        pages.push('...');
        pages.push(totalPages);
      } else if (page >= totalPages - 2) {
        pages.push(1);
        pages.push('...');
        for (let i = totalPages - 3; i <= totalPages; i++) pages.push(i);
      } else {
        pages.push(1);
        pages.push('...');
        for (let i = page - 1; i <= page + 1; i++) pages.push(i);
        pages.push('...');
        pages.push(totalPages);
      }
    }
    return pages;
  };

  // ============================
  // RENDER ITEM
  // ============================
  const renderItem = ({ item, index }: { item: Designation; index: number }) => {
    const serialNumber = (page - 1) * pageSize + index + 1;
    
    return (
      <View style={styles.tableRow}>
        <View style={[styles.serialColumn, styles.columnBorder]}>
          <Text style={styles.serialText}>{serialNumber}</Text>
        </View>

        <View style={[styles.nameColumn, styles.columnBorder]}>
          <Text style={styles.designationName} numberOfLines={1}>
            {item.DesignationName || "-"}
          </Text>
        </View>

        <View style={[styles.departmentColumn, styles.columnBorder]}>
          <Text style={styles.departmentText} numberOfLines={1}>
            {item.DepartmentName || "-"}
          </Text>
        </View>

        <View style={[styles.statusColumn, styles.columnBorder]}>
          <View style={[
            styles.statusBadge,
            item.IsActive ? styles.activeBadge : styles.inactiveBadge
          ]}>
            <Text style={[
              styles.statusText,
              item.IsActive ? styles.activeText : styles.inactiveText
            ]}>
              {item.IsActive ? "Active" : "Inactive"}
            </Text>
          </View>
        </View>

        <View style={[styles.actionsColumn, styles.columnBorder]}>
          <TouchableOpacity
            style={[styles.actionButton, styles.editButton]}
            onPress={() => openEditForm(item)}
          >
            <Text style={styles.editButtonText}>Edit</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.deleteButton]}
            onPress={() => deleteDesignation(item.DesignationID)}
          >
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>DESIGNATION LIST</Text>
          <Text style={styles.subtitle}>Manage designations</Text>
        </View>
        <TouchableOpacity style={styles.newButton} onPress={openCreateForm}>
          <Text style={styles.newButtonText}>+ NEW DESIGNATION</Text>
        </TouchableOpacity>
      </View>

      {/* FILTER */}
      <View style={styles.filterContainer}>
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Search Designation</Text>
          <TextInput
            value={search}
            onChangeText={(text) => {
              setSearch(text);
              setPage(1);
            }}
            placeholder="Search..."
            placeholderTextColor="#9ca3af"
            style={styles.searchInput}
          />
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Status</Text>
          <View style={[styles.dropdownContainer, { zIndex: 10 }]}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => setShowStatusDropdown(!showStatusDropdown)}
            >
              <Text style={styles.dropdownText}>
                {STATUS_OPTIONS.find(s => s.value === statusFilter)?.label || "All Status"}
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
                        statusFilter === item.value && styles.dropdownItemSelected
                      ]}
                      onPress={() => {
                        setStatusFilter(item.value);
                        setPage(1);
                        setShowStatusDropdown(false);
                      }}
                    >
                      <Text style={[
                        styles.dropdownItemText,
                        statusFilter === item.value && styles.dropdownItemActive
                      ]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  )}
                  style={styles.dropdownFlatList}
                  showsVerticalScrollIndicator={true}
                  nestedScrollEnabled={true}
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
            setStatusFilter("all");
            setPage(1);
            setShowStatusDropdown(false);
          }}
        >
          <Text style={styles.resetButtonText}>Reset Filters</Text>
        </TouchableOpacity>
      </View>

      {/* LIST */}
      <View style={styles.listContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={true}>
          <View style={styles.tableWrapper}>
            <View style={styles.tableHeader}>
              <Text style={[styles.headerText, styles.serialColumn, styles.columnBorder]}>#</Text>
              <Text style={[styles.headerText, styles.nameColumn, styles.columnBorder]}>DESIGNATION NAME</Text>
              <Text style={[styles.headerText, styles.departmentColumn, styles.columnBorder]}>DEPARTMENT</Text>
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
                keyExtractor={(item) => item.DesignationID.toString()}
                renderItem={renderItem}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No designations found.</Text>
                  </View>
                }
                contentContainerStyle={styles.flatListContent}
                nestedScrollEnabled={true}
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
                        <Text style={[
                          styles.pageSizeItemText,
                          pageSize === size && styles.pageSizeItemActive
                        ]}>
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
                onPress={() => setPage(prev => Math.max(1, prev - 1))}
                style={[styles.pageButton, page === 1 && styles.disabledButton]}
              >
                <Text>‹ Prev</Text>
              </TouchableOpacity>

              {getVisiblePages().map((item, index) => {
                if (item === '...') {
                  return (
                    <View key={`ellipsis-${index}`} style={styles.ellipsis}>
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
                    <Text style={[
                      styles.pageNumberText,
                      page === item && styles.activePageText,
                    ]}>
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                disabled={page >= totalPages}
                onPress={() => setPage(prev => Math.min(totalPages, prev + 1))}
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
      <FlatList
        data={[{ key: 'form' }]}
        keyExtractor={() => 'form'}
        renderItem={() => (
          <>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>
                  {editingId ? "Edit Designation" : "Create Designation"}
                </Text>
                <Text style={styles.modalSubtitle}>
                  {editingId ? "Update designation information" : "Add a new designation to the system"}
                </Text>
              </View>
              <TouchableOpacity onPress={closeForm}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Designation Name */}
            <Text style={styles.inputLabel}>Designation Name *</Text>
            <TextInput
              value={formData.designationName}
              onChangeText={(text) =>
                setFormData(prev => ({ ...prev, designationName: text }))
              }
              placeholder="Enter designation name"
              placeholderTextColor="#9ca3af"
              style={styles.input}
            />
            {!formData.designationName.trim() && (
              <Text style={styles.errorText}>☑ Designation name is required</Text>
            )}

            {/* Department */}
            <Text style={styles.inputLabel}>Department *</Text>
            <View style={[styles.dropdownContainer, { zIndex: 500 }]}>
              <TouchableOpacity
                style={[styles.dropdownSelector, styles.formDropdown]}
                onPress={() => {
                  setShowDepartmentDropdown(!showDepartmentDropdown);
                }}
                activeOpacity={0.7}
              >
                <Text style={[styles.dropdownText, !formData.departmentID && styles.placeholderText]}>
                  {formData.departmentID
                    ? departments.find(d => d.DepartmentID === formData.departmentID)?.DepartmentName || "-- Select Department --"
                    : "-- Select Department --"}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>
              {showDepartmentDropdown && (
                <View style={[styles.dropdownMenu, styles.formDropdownMenu, styles.dropdownWithSearch]}>
                  <TextInput
                    value={departmentSearch}
                    onChangeText={setDepartmentSearch}
                    placeholder="Search departments..."
                    placeholderTextColor="#9ca3af"
                    style={styles.dropdownSearchInput}
                  />
                  <FlatList
                    data={departments.filter(d => 
                      d.DepartmentName.toLowerCase().includes(departmentSearch.toLowerCase())
                    )}
                    keyExtractor={(item) => item.DepartmentID.toString()}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={[
                          styles.dropdownItem,
                          formData.departmentID === item.DepartmentID && styles.dropdownItemSelected
                        ]}
                        onPress={() => {
                          setFormData(prev => ({ ...prev, departmentID: item.DepartmentID }));
                          setShowDepartmentDropdown(false);
                          setDepartmentSearch("");
                        }}
                        activeOpacity={0.7}
                      >
                        <Text style={[
                          styles.dropdownItemText,
                          formData.departmentID === item.DepartmentID && styles.dropdownItemActive
                        ]}>
                          {item.DepartmentName}
                        </Text>
                      </TouchableOpacity>
                    )}
                    style={styles.dropdownFlatList}
                    showsVerticalScrollIndicator={true}
                    nestedScrollEnabled={true}
                    keyboardShouldPersistTaps="handled"
                    ListEmptyComponent={
                      <View style={styles.dropdownItem}>
                        <Text style={[styles.dropdownItemText, styles.noResultsText]}>
                          No departments found
                        </Text>
                      </View>
                    }
                  />
                </View>
              )}
            </View>

            {/* Status Toggle */}
            <View style={styles.statusToggleContainer}>
              <Text style={styles.inputLabel}>Status</Text>
              <View style={styles.toggleContainer}>
                <TouchableOpacity
                  style={[
                    styles.toggleButton,
                    formData.isActive && styles.toggleActive
                  ]}
                  onPress={() => setFormData(prev => ({ ...prev, isActive: true }))}
                >
                  <Text style={[
                    styles.toggleText,
                    formData.isActive && styles.toggleTextActive
                  ]}>
                    Active
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.toggleButton,
                    !formData.isActive && styles.toggleInactive
                  ]}
                  onPress={() => setFormData(prev => ({ ...prev, isActive: false }))}
                >
                  <Text style={[
                    styles.toggleText,
                    !formData.isActive && styles.toggleTextInactive
                  ]}>
                    Inactive
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.formButtons}>
              <TouchableOpacity
                style={styles.saveButton}
                onPress={editingId ? updateDesignation : createDesignation}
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
          </>
        )}
        style={styles.modalFlatList}
        showsVerticalScrollIndicator={true}
        nestedScrollEnabled={true}
        keyboardShouldPersistTaps="handled"
      />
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
              <Text style={styles.modalTitle}>Designation Details</Text>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedDesignation && (
              <View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Designation Name</Text>
                  <Text style={styles.detailValue}>{selectedDesignation.DesignationName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Department</Text>
                  <Text style={styles.detailValue}>{selectedDesignation.DepartmentName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <View style={[
                    styles.statusBadge,
                    selectedDesignation.IsActive ? styles.activeBadge : styles.inactiveBadge
                  ]}>
                    <Text style={[
                      styles.statusText,
                      selectedDesignation.IsActive ? styles.activeText : styles.inactiveText
                    ]}>
                      {selectedDesignation.IsActive ? "Active" : "Inactive"}
                    </Text>
                  </View>
                </View>
              </View>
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
  container: {
    flex: 1,
    backgroundColor: "#f7f8fa",
  },
  header: {
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: "#172033",
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    color: "#6b7280",
  },
  newButton: {
    backgroundColor: "#000",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 7,
  },
  newButtonText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  filterContainer: {
    margin: 12,
    padding: 14,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e1e5e9",
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "flex-end",
    flexWrap: "wrap",
    gap: 10,
  },
  filterInputContainer: {
    flex: 1,
    minWidth: 150,
  },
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
  dropdownContainer: {
    position: "relative",
    marginBottom: 4,
    zIndex: 100,
    elevation: 100,
  },
  dropdownSelector: {
    height: 42,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
    minWidth: 120,
  },
  dropdownText: {
    fontSize: 14,
    color: "#111827",
    flex: 1,
  },
  dropdownArrow: {
    fontSize: 12,
    color: "#6b7280",
    marginLeft: 8,
  },
  dropdownWithSearch: {
    maxHeight: 300,
  },
 dropdownFlatList: {
  maxHeight: 200,
  flexGrow: 0,
},
dropdownItem: {
  paddingVertical: 10,
  paddingHorizontal: 12,
  borderBottomWidth: 1,
  borderBottomColor: '#f3f4f6',
},
dropdownItemSelected: {
  backgroundColor: '#f0f0f0',
},
dropdownItemText: {
  fontSize: 14,
  color: '#374151',
},
dropdownItemActive: {
  color: '#000',
  fontWeight: '700',
},
noResultsText: {
  color: '#9ca3af',
  textAlign: 'center',
  paddingVertical: 8,
},
dropdownSearchInput: {
  height: 40,
  borderWidth: 1,
  borderColor: '#d1d5db',
  borderRadius: 5,
  paddingHorizontal: 10,
  margin: 8,
  fontSize: 14,
  color: '#111827',
},
dropdownMenu: {
  position: "absolute",
  top: 44,
  left: 0,
  right: 0,
  backgroundColor: "#fff",
  borderWidth: 1,
  borderColor: "#d1d5db",
  borderRadius: 7,
  shadowColor: "#000",
  shadowOffset: {
    width: 0,
    height: 4,
  },
  shadowOpacity: 0.15,
  shadowRadius: 6,
  elevation: 1000,
  zIndex: 999999,
  maxHeight: 300,
},
  formDropdown: {
    marginBottom: 4,
  },
  formDropdownMenu: {
    top: 42,
    zIndex: 9999,
  },
  modalFlatList: {
  flexGrow: 1,
},
  placeholderText: {
    color: "#9ca3af",
  },
  resetButton: {
    height: 42,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    justifyContent: "center",
    alignSelf: "flex-end",
  },
  resetButtonText: {
    color: "#374151",
    fontWeight: "600",
  },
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
  tableWrapper: {
    minWidth: 650,
    width: '100%',
  },
  flatListContent: {
    flexGrow: 1,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#f8fafc",
    borderBottomWidth: 2,
    borderBottomColor: "#d1d5db",
    paddingVertical: 13,
    paddingHorizontal: 0,
  },
  headerText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#374151",
    textAlign: "center",
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 0,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  columnBorder: {
    borderRightWidth: 1,
    borderRightColor: "#d1d5db",
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  serialColumn: {
    flex: 0,
    minWidth: 50,
    width: 50,
  },
  nameColumn: {
    flex: 0,
    minWidth: 180,
    width: 180,
  },
  departmentColumn: {
    flex: 0,
    minWidth: 180,
    width: 180,
  },
  statusColumn: {
    flex: 0,
    minWidth: 100,
    width: 100,
    alignItems: "center",
  },
  actionsColumn: {
    flex: 0,
    minWidth: 140,
    width: 140,
    flexDirection: "row",
    justifyContent: "center",
    gap: 3,
    borderRightWidth: 0,
  },
  serialText: {
    fontSize: 13,
    color: "#6b7280",
    textAlign: "center",
  },
  designationName: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
    textAlign: "center",
  },
  departmentText: {
    fontSize: 13,
    color: "#374151",
    textAlign: "center",
  },
  statusBadge: {
    alignSelf: "center",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activeBadge: {
    backgroundColor: "#dcfce7",
  },
  inactiveBadge: {
    backgroundColor: "#fee2e2",
  },
  statusText: {
    fontSize: 11,
    fontWeight: "600",
  },
  activeText: {
    color: "#16a34a",
  },
  inactiveText: {
    color: "#dc2626",
  },
  actionButton: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 4,
    borderWidth: 1,
  },
  editButton: {
    borderColor: "#eab308",
  },
  deleteButton: {
    borderColor: "#ef4444",
  },
  editButtonText: {
    color: "#ca8a04",
    fontSize: 10,
    fontWeight: "600",
  },
  deleteButtonText: {
    color: "#dc2626",
    fontSize: 10,
    fontWeight: "600",
  },
  pagination: {
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
  },
  paginationLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexWrap: "wrap",
  },
  entriesText: {
    fontSize: 12,
    color: "#6b7280",
  },
  pageSizeContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    position: 'relative',
  },
  pageSizeSelector: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "#fff",
    minWidth: 50,
    justifyContent: "space-between",
    gap: 6,
  },
  pageSizeText: {
    fontSize: 13,
    color: "#111827",
  },
  pageSizeArrow: {
    fontSize: 10,
    color: "#6b7280",
  },
  pageSizeMenu: {
    position: 'absolute',
    bottom: 34,
    left: 30,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 1000,
    minWidth: 60,
  },
  pageSizeItem: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  pageSizeItemText: {
    fontSize: 13,
    color: '#374151',
    textAlign: 'center',
  },
  pageSizeItemActive: {
    color: '#000',
    fontWeight: '700',
  },
  paginationButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexWrap: "wrap",
  },
  pageButton: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 5,
  },
  disabledButton: {
    opacity: 0.4,
  },
  pageNumberButton: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "#d1d5db",
    minWidth: 36,
    alignItems: "center",
  },
  activePageButton: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  pageNumberText: {
    fontSize: 13,
    color: "#374151",
  },
  activePageText: {
    color: "#fff",
    fontWeight: "700",
  },
  ellipsis: {
    paddingHorizontal: 6,
  },
  ellipsisText: {
    fontSize: 14,
    color: "#6b7280",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  loadingText: {
    marginTop: 8,
    color: "#6b7280",
  },
  emptyContainer: {
    paddingVertical: 50,
    alignItems: "center",
  },
  emptyText: {
    color: "#6b7280",
    fontSize: 14,
  },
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
  modalScrollView: {
    flexGrow: 1,
  },
  detailsModal: {
    width: "100%",
    maxWidth: 500,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: "#172033",
  },
  modalSubtitle: {
    marginTop: 5,
    fontSize: 13,
    color: "#6b7280",
  },
  closeText: {
    fontSize: 22,
    color: "#6b7280",
    padding: 3,
  },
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
  textArea: {
    height: 110,
    paddingTop: 12,
  },
  errorText: {
    fontSize: 12,
    color: "#dc2626",
    marginTop: 4,
    marginBottom: 8,
  },
  statusToggleContainer: {
    marginTop: 8,
    marginBottom: 4,
  },
  toggleContainer: {
    flexDirection: "row",
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#d1d5db",
    overflow: "hidden",
    backgroundColor: "#f3f4f6",
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  toggleActive: {
    backgroundColor: "#16a34a",
  },
  toggleInactive: {
    backgroundColor: "#dc2626",
  },
  toggleText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#6b7280",
  },
  toggleTextActive: {
    color: "#fff",
  },
  toggleTextInactive: {
    color: "#fff",
  },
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
  cancelButtonText: {
    color: "#374151",
    fontWeight: "600",
  },
  saveButton: {
    backgroundColor: "#16a34a",
    paddingHorizontal: 25,
    paddingVertical: 12,
    borderRadius: 7,
    minWidth: 100,
    alignItems: "center",
  },
  saveButtonText: {
    color: "#fff",
    fontWeight: "700",
  },
  detailItem: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  detailLabel: {
    fontSize: 12,
    color: "#6b7280",
    marginBottom: 5,
    fontWeight: "600",
  },
  detailValue: {
    fontSize: 15,
    color: "#111827",
    fontWeight: "600",
  },
  closeDetailsButton: {
    marginTop: 20,
    backgroundColor: "#111827",
    paddingVertical: 12,
    borderRadius: 7,
    alignItems: "center",
  },
  closeDetailsText: {
    color: "#fff",
    fontWeight: "700",
  },
});

export default DesignationScreen;