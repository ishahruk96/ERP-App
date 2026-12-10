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

const API_BASE_URL = "http://erp.byteheart.com/api/account/heads";
const ACCOUNT_TYPES_URL = "http://erp.byteheart.com/api/account/types";

const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

type AccountHead = {
  HeadID: number;
  HeadName: string;
  Description: string;
  CreatedDate: string;
  CreatedBy: string | null;
  UpdatedDate: string | null;
  UpdatedBy: string | null;
  IsActive: boolean;
  IsDeleted: boolean;
  Status: string;
  AccountTypeID: number;
  AccountTypeName: string;
};

type AccountType = {
  AccountTypeID: number;
  TypeName: string;
  NormalBalance: string;
  Description: string;
};

type FormData = {
  headName: string;
  accountTypeID: number | null;
  description: string;
  isActive: boolean;
  isDeleted: boolean;
};

const AccountHeadScreen = () => {
  const [accountHeads, setAccountHeads] = useState<AccountHead[]>([]);
  const [accountTypes, setAccountTypes] = useState<AccountType[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");

  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedAccountHead, setSelectedAccountHead] =
    useState<AccountHead | null>(null);

  const [formData, setFormData] = useState<FormData>({
    headName: "",
    accountTypeID: null,
    description: "",
    isActive: true,
    isDeleted: false,
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);
  const [showAccountTypeDropdown, setShowAccountTypeDropdown] = useState(false);
  const PAGE_SIZE_OPTIONS = [10, 30, 50];

  // ============================
  // TOKEN MANAGEMENT
  // ============================
  const getToken = async () => {
    try {
      let token = await AsyncStorage.getItem(TOKEN_KEY);
      
      if (!token) {
        token = await AsyncStorage.getItem("user_token");
      }
      
      if (token) {
        console.log("Token found: Yes (length: " + token.length + ")");
      } else {
        console.log("Token found: No");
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
      console.log("Token saved successfully");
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
      
      if (!refreshToken) {
        console.log("No refresh token found");
        return null;
      }

      console.log("Refreshing token...");
      
      const response = await fetch("http://erp.byteheart.com/api/auth/refresh-token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          RefreshToken: refreshToken
        }),
      });

      const data = await response.json();
      console.log("Refresh Token Response:", data);

      if (response.ok && data.Success) {
        await saveToken(data.Token);
        
        if (data.RefreshToken) {
          await AsyncStorage.setItem(REFRESH_TOKEN_KEY, data.RefreshToken);
        }
        
        return data.Token;
      } else {
        console.log("Refresh token failed:", data.Message);
        return null;
      }
    } catch (error) {
      console.error("Refresh Token Error:", error);
      return null;
    }
  };

  // ============================
  // GET HEADERS WITH TOKEN
  // ============================
  const getHeaders = async () => {
    let token = await getToken();
    
    if (!token) {
      throw new Error("No token found");
    }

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
        headers: {
          ...headers,
          ...options.headers,
        },
      });

      if (response.status === 401) {
        console.log("Token expired, attempting refresh...");
        
        const newToken = await refreshToken();
        
        if (newToken) {
          const newHeaders = await getHeaders();
          
          const retryResponse = await fetch(url, {
            ...options,
            headers: {
              ...newHeaders,
              ...options.headers,
            },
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
  // GET ACCOUNT TYPES
  // ============================
  const getAccountTypes = async () => {
    try {
      const response = await apiCall(ACCOUNT_TYPES_URL, {
        method: "GET",
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log("Account Types Error:", errorData);
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const data = await response.json();
      console.log("Account Types Data:", data);

      let types = [];
      if (Array.isArray(data)) {
        types = data;
      } else if (data.Data && Array.isArray(data.Data)) {
        types = data.Data;
      } else if (data.data && Array.isArray(data.data)) {
        types = data.data;
      }
      
      setAccountTypes(types);
    } catch (error) {
      console.log("Get Account Types Error:", error);
    }
  };

  // ============================
  // GET ALL ACCOUNT HEADS
  // ============================
  const getAccountHeads = async () => {
    try {
      setLoading(true);

      const response = await apiCall(API_BASE_URL, {
        method: "GET",
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log("API Error Response:", errorData);
        throw new Error(`HTTP Error: ${response.status} - ${errorData.Message || 'Unknown error'}`);
      }

      const data = await response.json();
      console.log("Account Heads Data:", data);

      if (Array.isArray(data)) {
        setAccountHeads(data);
      } else if (data.Data && Array.isArray(data.Data)) {
        setAccountHeads(data.Data);
      } else if (data.data && Array.isArray(data.data)) {
        setAccountHeads(data.data);
      } else {
        setAccountHeads([]);
        console.log("Unexpected data format:", data);
      }
      
      setPage(1);
    } catch (error) {
      console.log("Get Account Heads Error:", error);
      Alert.alert(
        "Error",
        "Unable to load account heads. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getAccountHeads();
    getAccountTypes();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await getAccountHeads();
    setRefreshing(false);
  }, []);

  // ============================
  // GET ACCOUNT HEAD BY ID
  // ============================
  const getAccountHeadById = async (id: number) => {
    try {
      setLoading(true);

      const response = await apiCall(`${API_BASE_URL}/${id}`, {
        method: "GET",
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log("Details Error Response:", errorData);
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const data = await response.json();
      console.log("Account Head Details:", data);
      
      let accountData = data;
      if (data.Data) {
        accountData = data.Data;
      }
      
      setSelectedAccountHead(accountData);
      setShowDetails(true);
    } catch (error) {
      console.log("Get Account Head Details Error:", error);
      Alert.alert("Error", "Unable to load account head details.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CREATE ACCOUNT HEAD
  // ============================
  const createAccountHead = async () => {
    if (!formData.headName.trim()) {
      Alert.alert("Validation", "Please enter Head Name.");
      return;
    }

    if (!formData.accountTypeID) {
      Alert.alert("Validation", "Please select Account Type.");
      return;
    }

    try {
      setLoading(true);

      const body = {
        headName: formData.headName.trim(),
        accountTypeID: formData.accountTypeID,
        description: formData.description.trim(),
        isActive: true,
        isDeleted: false,
      };

      console.log("Create Body:", body);

      const response = await apiCall(API_BASE_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log("Create Error Response:", errorData);
        throw new Error(`HTTP Error: ${response.status} - ${errorData.Message || 'Unknown error'}`);
      }

      Alert.alert("Success", "Account Head created successfully.");
      closeForm();
      await getAccountHeads();
    } catch (error) {
      console.log("Create Account Head Error:", error);
      Alert.alert("Error", "Unable to create account head. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // UPDATE ACCOUNT HEAD
  // ============================
  const updateAccountHead = async () => {
    if (!editingId) return;

    if (!formData.headName.trim()) {
      Alert.alert("Validation", "Please enter Head Name.");
      return;
    }

    if (!formData.accountTypeID) {
      Alert.alert("Validation", "Please select Account Type.");
      return;
    }

    try {
      setLoading(true);

      const body = {
        headName: formData.headName.trim(),
        accountTypeID: formData.accountTypeID,
        description: formData.description.trim(),
        isActive: formData.isActive,
        isDeleted: formData.isDeleted,
      };

      console.log("Update Body:", body);

      const response = await apiCall(`${API_BASE_URL}/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log("Update Error Response:", errorData);
        throw new Error(`HTTP Error: ${response.status} - ${errorData.Message || 'Unknown error'}`);
      }

      Alert.alert("Success", "Account Head updated successfully.");
      closeForm();
      await getAccountHeads();
    } catch (error) {
      console.log("Update Account Head Error:", error);
      Alert.alert("Error", "Unable to update account head. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // DELETE ACCOUNT HEAD
  // ============================
  const deleteAccountHead = (id: number) => {
    Alert.alert(
      "Delete Account Head",
      "Are you sure you want to delete this account head?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              setLoading(true);

              const response = await apiCall(`${API_BASE_URL}/${id}`, {
                method: "DELETE",
              });

              if (!response.ok) {
                const errorData = await response.json();
                console.log("Delete Error Response:", errorData);
                throw new Error(`HTTP Error: ${response.status} - ${errorData.Message || 'Unknown error'}`);
              }

              Alert.alert("Success", "Account Head deleted successfully.");
              await getAccountHeads();
            } catch (error) {
              console.log("Delete Account Head Error:", error);
              Alert.alert("Error", "Unable to delete account head.");
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  // ============================
  // OPEN CREATE/EDIT FORM
  // ============================
  const openCreateForm = () => {
    setEditingId(null);
    setFormData({
      headName: "",
      accountTypeID: null,
      description: "",
      isActive: true,
      isDeleted: false,
    });
    setShowForm(true);
  };

  const openEditForm = (item: AccountHead) => {
    setEditingId(item.HeadID);
    setFormData({
      headName: item.HeadName,
      accountTypeID: item.AccountTypeID,
      description: item.Description || "",
      isActive: item.IsActive,
      isDeleted: item.IsDeleted,
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      headName: "",
      accountTypeID: null,
      description: "",
      isActive: true,
      isDeleted: false,
    });
    setShowAccountTypeDropdown(false);
  };

  // ============================
  // FILTER
  // ============================
  const filteredData = accountHeads.filter((item) => {
    const searchText = search.toLowerCase();

    const matchesSearch =
      item.HeadName?.toLowerCase().includes(searchText) ||
      item.Description?.toLowerCase().includes(searchText);

    let matchesType = true;
    if (typeFilter !== "All") {
      matchesType = item.AccountTypeName === typeFilter;
    }

    return matchesSearch && matchesType;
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
    if (page > totalPages && totalPages > 0) {
      setPage(totalPages);
    }
  }, [totalPages, page]);

  // Get visible page numbers
  const getVisiblePages = () => {
    const pages = [];
    const maxVisible = 5;
    
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (page <= 3) {
        for (let i = 1; i <= 4; i++) {
          pages.push(i);
        }
        pages.push('...');
        pages.push(totalPages);
      } else if (page >= totalPages - 2) {
        pages.push(1);
        pages.push('...');
        for (let i = totalPages - 3; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        pages.push(1);
        pages.push('...');
        for (let i = page - 1; i <= page + 1; i++) {
          pages.push(i);
        }
        pages.push('...');
        pages.push(totalPages);
      }
    }
    return pages;
  };

  // ============================
  // FORMAT DATE
  // ============================
  const formatDate = (dateString: string) => {
    if (!dateString) return "-";
    const date = new Date(dateString);
    return date.toISOString().split('T')[0];
  };

  // ============================
  // RENDER ITEM
  // ============================
  const renderItem = ({ item }: { item: AccountHead }) => {
    return (
      <View style={styles.tableRow}>
        <View style={[styles.typeColumn, styles.columnBorder]}>
          <Text style={styles.typeName} numberOfLines={1}>
            {item.AccountTypeName || "-"}
          </Text>
        </View>

        <View style={[styles.headColumn, styles.columnBorder]}>
          <Text style={styles.headName} numberOfLines={1}>
            {item.HeadName || "-"}
          </Text>
        </View>

        <View style={[styles.dateColumn, styles.columnBorder]}>
          <Text style={styles.dateText}>
            {formatDate(item.CreatedDate)}
          </Text>
        </View>

        <View style={[styles.actionsColumn, styles.columnBorder]}>
          <TouchableOpacity
            style={[styles.actionButton, styles.detailsButton]}
            onPress={() => getAccountHeadById(item.HeadID)}
          >
            <Text style={styles.detailsButtonText}>View</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.editButton]}
            onPress={() => openEditForm(item)}
          >
            <Text style={styles.editButtonText}>Edit</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.deleteButton]}
            onPress={() => deleteAccountHead(item.HeadID)}
          >
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // Get unique account types for filter
  const getUniqueTypes = () => {
    const types = accountHeads.map(item => item.AccountTypeName).filter(Boolean);
    return ['All', ...new Set(types)];
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>ACCOUNT HEAD LIST</Text>
          <Text style={styles.subtitle}>Manage account heads and their information</Text>
        </View>

        <TouchableOpacity style={styles.newButton} onPress={openCreateForm}>
          <Text style={styles.newButtonText}>+ ADD</Text>
        </TouchableOpacity>
      </View>

      {/* FILTER */}
      <View style={styles.filterContainer}>
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Search Head</Text>
          <TextInput
            value={search}
            onChangeText={(text) => {
              setSearch(text);
              setPage(1);
            }}
            placeholder="Search by name or description"
            placeholderTextColor="#9ca3af"
            style={styles.searchInput}
          />
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Account Type</Text>
          <View style={styles.dropdownContainer}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => {
                setShowTypeDropdown(!showTypeDropdown);
                setShowPageSizeDropdown(false);
              }}
            >
              <Text style={styles.dropdownText}>{typeFilter}</Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            
            {showTypeDropdown && (
              <View style={styles.dropdownMenu}>
                <ScrollView 
                  style={styles.dropdownScrollView}
                  showsVerticalScrollIndicator={true}
                  nestedScrollEnabled={true}
                >
                  {getUniqueTypes().map((item) => (
                    <TouchableOpacity
                      key={item}
                      style={styles.dropdownItem}
                      onPress={() => {
                        setTypeFilter(item);
                        setPage(1);
                        setShowTypeDropdown(false);
                      }}
                    >
                      <Text style={[
                        styles.dropdownItemText,
                        typeFilter === item && styles.dropdownItemActive
                      ]}>
                        {item}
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
            setTypeFilter("All");
            setPage(1);
            setShowTypeDropdown(false);
            setShowPageSizeDropdown(false);
          }}
        >
          <Text style={styles.resetButtonText}>Reset Filters</Text>
        </TouchableOpacity>
      </View>

      {/* LIST */}
      <View style={styles.listContainer}>
        {/* Table Header */}
        <View style={styles.tableHeader}>
          <Text style={[styles.headerText, styles.typeColumn, styles.columnBorder]}>TYPE NAME</Text>
          <Text style={[styles.headerText, styles.headColumn, styles.columnBorder]}>HEAD NAME</Text>
          <Text style={[styles.headerText, styles.dateColumn, styles.columnBorder]}>CREATED DATE</Text>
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
            keyExtractor={(item) => item.HeadID.toString()}
            renderItem={renderItem}
            horizontal={false}
            showsHorizontalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No account heads found.</Text>
              </View>
            }
          />
        )}

        {/* PAGINATION */}
        {filteredData.length > 0 && (
          <View style={styles.pagination}>
            <View style={styles.paginationLeft}>
              <Text style={styles.entriesText}>
                {(page - 1) * pageSize + 1} to{" "}
                {Math.min(page * pageSize, filteredData.length)} of{" "}
                {filteredData.length}
              </Text>
              
              {/* Page Size Dropdown */}
              <View style={styles.pageSizeContainer}>
                <Text style={styles.pageSizeLabel}> </Text>
                <TouchableOpacity
                  style={styles.pageSizeSelector}
                  onPress={() => {
                    setShowPageSizeDropdown(!showPageSizeDropdown);
                    setShowTypeDropdown(false);
                  }}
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
                onPress={() => setPage((prev) => Math.max(1, prev - 1))}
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
                onPress={() => setPage((prev) => Math.min(totalPages, prev + 1))}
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
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>
                    {editingId ? "Edit Account Head" : "Create Account Head"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingId
                      ? "Update account head information"
                      : "Add a new account head to the system"}
                  </Text>
                </View>
                <TouchableOpacity onPress={closeForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Head Name *</Text>
              <TextInput
                value={formData.headName}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, headName: text }))
                }
                placeholder="Enter head name"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />

              <Text style={styles.inputLabel}>Account Type *</Text>
              <View style={styles.dropdownContainer}>
                <TouchableOpacity
                  style={styles.formDropdownSelector}
                  onPress={() => setShowAccountTypeDropdown(!showAccountTypeDropdown)}
                >
                  <Text style={[
                    styles.dropdownText,
                    !formData.accountTypeID && styles.placeholderText
                  ]}>
                    {formData.accountTypeID 
                      ? accountTypes.find(t => t.AccountTypeID === formData.accountTypeID)?.TypeName || 'Select Account Type'
                      : '-- Select one --'}
                  </Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                
                {showAccountTypeDropdown && (
                  <View style={styles.formDropdownMenu}>
                    <ScrollView 
                      style={styles.dropdownScrollView}
                      showsVerticalScrollIndicator={true}
                      nestedScrollEnabled={true}
                    >
                      {accountTypes.map((item) => (
                        <TouchableOpacity
                          key={item.AccountTypeID}
                          style={styles.dropdownItem}
                          onPress={() => {
                            setFormData((prev) => ({ 
                              ...prev, 
                              accountTypeID: item.AccountTypeID 
                            }));
                            setShowAccountTypeDropdown(false);
                          }}
                        >
                          <Text style={[
                            styles.dropdownItemText,
                            formData.accountTypeID === item.AccountTypeID && styles.dropdownItemActive
                          ]}>
                            {item.TypeName}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </View>

              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                value={formData.description}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, description: text }))
                }
                placeholder="Enter description (optional)"
                placeholderTextColor="#9ca3af"
                multiline
                numberOfLines={5}
                textAlignVertical="top"
                style={[styles.input, styles.textArea]}
              />

              <View style={styles.formButtons}>
                <TouchableOpacity style={styles.cancelButton} onPress={closeForm}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={editingId ? updateAccountHead : createAccountHead}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveButtonText}>
                      {editingId ? "Update" : "Save"}
                    </Text>
                  )}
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
              <Text style={styles.modalTitle}>Account Head Details</Text>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedAccountHead && (
              <View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Head Name</Text>
                  <Text style={styles.detailValue}>{selectedAccountHead.HeadName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Account Type</Text>
                  <Text style={styles.detailValue}>{selectedAccountHead.AccountTypeName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Description</Text>
                  <Text style={styles.detailValue}>
                    {selectedAccountHead.Description || "-"}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Created Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(selectedAccountHead.CreatedDate)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <Text style={styles.detailValue}>
                    {selectedAccountHead.IsActive ? "Active" : "Inactive"}
                  </Text>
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
    gap: 14,
  },
  filterInputContainer: {
    flex: 1,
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
    position: 'relative',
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
  formDropdownSelector: {
    height: 44,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
  },
  dropdownText: {
    fontSize: 14,
    color: "#111827",
  },
  placeholderText: {
    color: "#9ca3af",
  },
  dropdownArrow: {
    fontSize: 12,
    color: "#6b7280",
    marginLeft: 8,
  },
  dropdownMenu: {
    position: 'absolute',
    top: 44,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 7,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 1000,
    maxHeight: 200,
  },
  formDropdownMenu: {
    position: 'absolute',
    top: 46,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 7,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 1000,
    maxHeight: 200,
  },
  dropdownScrollView: {
    maxHeight: 200,
  },
  dropdownItem: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  dropdownItemText: {
    fontSize: 14,
    color: '#374151',
  },
  dropdownItemActive: {
    color: '#000',
    fontWeight: '700',
  },
  resetButton: {
    height: 42,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    justifyContent: "center",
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
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  typeColumn: {
    flex: 1.2,
  },
  headColumn: {
    flex: 1.5,
  },
  dateColumn: {
    flex: 1,
    alignItems: "center",
  },
  actionsColumn: {
    flex: 1.8,
    flexDirection: "row",
    justifyContent: "center",
    gap: 3,
    borderRightWidth: 0,
  },
  typeName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
    textAlign: "center",
  },
  headName: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
    textAlign: "center",
  },
  dateText: {
    fontSize: 12,
    color: "#6b7280",
    textAlign: "center",
  },
  actionButton: {
    paddingHorizontal: 5,
    paddingVertical: 5,
    borderRadius: 4,
    borderWidth: 1,
  },
  detailsButton: {
    borderColor: "#3b82f6",
  },
  editButton: {
    borderColor: "#eab308",
  },
  deleteButton: {
    borderColor: "#ef4444",
  },
  detailsButtonText: {
    color: "#2563eb",
    fontSize: 9,
    fontWeight: "600",
  },
  editButtonText: {
    color: "#ca8a04",
    fontSize: 9,
    fontWeight: "600",
  },
  deleteButtonText: {
    color: "#dc2626",
    fontSize: 9,
    fontWeight: "600",
  },
  pagination: {
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  paginationLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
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
  pageSizeLabel: {
    fontSize: 12,
    color: "#6b7280",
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
    maxWidth: 600,
    maxHeight: "90%",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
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
  },
  textArea: {
    height: 110,
    paddingTop: 12,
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

export default AccountHeadScreen;