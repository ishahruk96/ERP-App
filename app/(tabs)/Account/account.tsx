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

const API_BASE_URL = "http://erp.byteheart.com/api/account/accounts";
const HEAD_API_URL = "http://erp.byteheart.com/api/account/heads";
const ORG_API_URL = "http://erp.byteheart.com/api/account/organizations";
const PROJECT_API_URL = "http://erp.byteheart.com/api/account/projects";
const ACCOUNT_TYPE_API_URL = "http://erp.byteheart.com/api/account/types";

const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

type Head = {
  HeadID: number;
  HeadName: string;
  Description: string;
  IsActive: boolean;
  IsDeleted: boolean;
  AccountTypeID?: number; // Added this field
};

type Organization = {
  OrganizationID: number;
  Name: string;
  Description: string;
  IsActive: boolean;
  IsDeleted: boolean;
};

type Project = {
  ProjectID: number;
  OrganizationID: number;
  Name: string;
  Description: string;
  StartDate: string;
  EndDate: string;
  IsActive: boolean;
  IsDeleted: boolean;
  OrgName: string;
};

type AccountType = {
  AccountTypeID: number;
  TypeName: string;
  NormalBalance: string;
  Description: string;
  IsActive: boolean;
  IsDeleted: boolean;
};

type Account = {
  AccountID: number;
  HeadID: number;
  CompanyId: number;
  ProjectId: number;
  AccountTypeID?: number;
  AccountName: string;
  AccountCode: string;
  Description: string;
  CreatedDate: string;
  CreatedBy: string;
  UpdatedDate: string | null;
  UpdatedBy: string | null;
  IsActive: boolean;
  IsDeleted: boolean;
  HeadName: string;
  OrganizationName: string;
  ProjectName: string;
  TypeName: string;
};

type FormData = {
  headID: number;
  companyId: number;
  projectId: number;
  accountTypeID: number; // Changed from accountTypeName to accountTypeID
  accountName: string;
  accountCode: string;
  description: string;
  isActive: boolean;
};

const AccountScreen = () => {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [heads, setHeads] = useState<Head[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [accountTypes, setAccountTypes] = useState<AccountType[]>([]);
  const [filteredProjects, setFilteredProjects] = useState<Project[]>([]);
  const [filteredAccountTypes, setFilteredAccountTypes] = useState<AccountType[]>([]);
  const [filteredHeads, setFilteredHeads] = useState<Head[]>([]);

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [selectedHead, setSelectedHead] = useState<number | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);

  const [formData, setFormData] = useState<FormData>({
    headID: 0,
    companyId: 0,
    projectId: 0,
    accountTypeID: 0, // Changed from accountTypeName
    accountName: "",
    accountCode: "",
    description: "",
    isActive: true,
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Dropdown states - each independently controlled
  const [showHeadDropdown, setShowHeadDropdown] = useState(false);
  const [showOrgDropdown, setShowOrgDropdown] = useState(false);
  const [showProjectDropdown, setShowProjectDropdown] = useState(false);
  const [showAccountTypeDropdown, setShowAccountTypeDropdown] = useState(false);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);
  const [showFilterHeadDropdown, setShowFilterHeadDropdown] = useState(false);

  // Search states for dropdowns
  const [headSearch, setHeadSearch] = useState("");
  const [orgSearch, setOrgSearch] = useState("");
  const [projectSearch, setProjectSearch] = useState("");
  const [accountTypeSearch, setAccountTypeSearch] = useState("");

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
  // GET ALL DATA
  // ============================
  const getAccounts = async () => {
    try {
      setLoading(true);
      const response = await apiCall(API_BASE_URL, { method: "GET" });
      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const data = await response.json();
      let accountData = [];
      if (Array.isArray(data)) accountData = data;
      else if (data.Data && Array.isArray(data.Data)) accountData = data.Data;
      else if (data.data && Array.isArray(data.data)) accountData = data.data;

      setAccounts(accountData);
      setPage(1);
    } catch (error) {
      console.log("Get Accounts Error:", error);
      Alert.alert("Error", "Unable to load accounts.");
    } finally {
      setLoading(false);
    }
  };

  const getHeads = async () => {
    try {
      const response = await apiCall(HEAD_API_URL, { method: "GET" });
      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const data = await response.json();
      let headData = [];
      if (Array.isArray(data)) headData = data;
      else if (data.Data && Array.isArray(data.Data)) headData = data.Data;
      else if (data.data && Array.isArray(data.data)) headData = data.data;

      const activeHeads = headData.filter((h: Head) => h.IsActive);
      setHeads(activeHeads);
      setFilteredHeads(activeHeads);
    } catch (error) {
      console.log("Get Heads Error:", error);
    }
  };

  const getOrganizations = async () => {
    try {
      const response = await apiCall(ORG_API_URL, { method: "GET" });
      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const data = await response.json();
      let orgData = [];
      if (Array.isArray(data)) orgData = data;
      else if (data.Data && Array.isArray(data.Data)) orgData = data.Data;
      else if (data.data && Array.isArray(data.data)) orgData = data.data;

      setOrganizations(orgData.filter((o: Organization) => o.IsActive));
    } catch (error) {
      console.log("Get Organizations Error:", error);
    }
  };

  const getProjects = async () => {
    try {
      const response = await apiCall(PROJECT_API_URL, { method: "GET" });
      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const data = await response.json();
      let projectData = [];
      if (Array.isArray(data)) projectData = data;
      else if (data.Data && Array.isArray(data.Data)) projectData = data.Data;
      else if (data.data && Array.isArray(data.data)) projectData = data.data;

      const activeProjects = projectData.filter((p: Project) => p.IsActive);
      setProjects(activeProjects);
      setFilteredProjects(activeProjects);
    } catch (error) {
      console.log("Get Projects Error:", error);
    }
  };

  const getAccountTypes = async () => {
    try {
      const response = await apiCall(ACCOUNT_TYPE_API_URL, { method: "GET" });
      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const data = await response.json();
      let typeData = [];
      if (Array.isArray(data)) typeData = data;
      else if (data.Data && Array.isArray(data.Data)) typeData = data.Data;
      else if (data.data && Array.isArray(data.data)) typeData = data.data;

      setAccountTypes(typeData);
      setFilteredAccountTypes(typeData);
    } catch (error) {
      console.log("Get Account Types Error:", error);
    }
  };

  useEffect(() => {
    getAccounts();
    getHeads();
    getOrganizations();
    getProjects();
    getAccountTypes();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      getAccounts(),
      getHeads(),
      getOrganizations(),
      getProjects(),
      getAccountTypes(),
    ]);
    setRefreshing(false);
  }, []);

  // ============================
  // GET ACCOUNT BY ID
  // ============================
  const getAccountById = async (id: number) => {
    try {
      setLoading(true);
      const response = await apiCall(`${API_BASE_URL}/${id}`, { method: "GET" });
      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const data = await response.json();
      let accountData = data;
      if (data.Data) accountData = data.Data;

      setSelectedAccount(accountData);
      setShowDetails(true);
    } catch (error) {
      console.log("Get Account Details Error:", error);
      Alert.alert("Error", "Unable to load account details.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CREATE ACCOUNT
  // ============================
  const createAccount = async () => {
    if (!formData.accountName.trim()) {
      Alert.alert("Validation", "Please enter Account Name.");
      return;
    }
    if (!formData.companyId || formData.companyId === 0) {
      Alert.alert("Validation", "Please select Organization.");
      return;
    }
    if (!formData.accountTypeID || formData.accountTypeID === 0) {
      Alert.alert("Validation", "Please select Account Type.");
      return;
    }
    if (!formData.headID || formData.headID === 0) {
      Alert.alert("Validation", "Please select Head.");
      return;
    }

    try {
      setLoading(true);
      const body = {
        headID: formData.headID,
        companyId: formData.companyId,
        projectId: formData.projectId || 0,
        accountTypeID: formData.accountTypeID, // Changed to accountTypeID
        accountName: formData.accountName.trim(),
        accountCode: formData.accountCode || "",
        description: formData.description.trim(),
        isActive: true,
      };

      const response = await apiCall(API_BASE_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`HTTP Error: ${response.status}`);
      }

      Alert.alert("Success", "Account created successfully.");
      closeForm();
      await getAccounts();
    } catch (error) {
      console.log("Create Account Error:", error);
      Alert.alert("Error", "Unable to create account.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // UPDATE ACCOUNT
  // ============================
  const updateAccount = async () => {
    if (!editingId) return;
    if (!formData.accountName.trim()) {
      Alert.alert("Validation", "Please enter Account Name.");
      return;
    }
    if (!formData.companyId || formData.companyId === 0) {
      Alert.alert("Validation", "Please select Organization.");
      return;
    }
    if (!formData.accountTypeID || formData.accountTypeID === 0) {
      Alert.alert("Validation", "Please select Account Type.");
      return;
    }
    if (!formData.headID || formData.headID === 0) {
      Alert.alert("Validation", "Please select Head.");
      return;
    }

    try {
      setLoading(true);
      const body = {
        accountID: editingId,
        headID: formData.headID,
        companyId: formData.companyId,
        projectId: formData.projectId || 0,
        accountTypeID: formData.accountTypeID, // Changed to accountTypeID
        accountName: formData.accountName.trim(),
        accountCode: formData.accountCode || "",
        description: formData.description.trim(),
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

      Alert.alert("Success", "Account updated successfully.");
      closeForm();
      await getAccounts();
    } catch (error) {
      console.log("Update Account Error:", error);
      Alert.alert("Error", "Unable to update account.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // DELETE ACCOUNT
  // ============================
  const deleteAccount = (id: number) => {
    Alert.alert("Delete Account", "Are you sure you want to delete this account?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setLoading(true);
            const response = await apiCall(`${API_BASE_URL}/${id}`, { method: "DELETE" });
            if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

            Alert.alert("Success", "Account deleted successfully.");
            await getAccounts();
          } catch (error) {
            console.log("Delete Account Error:", error);
            Alert.alert("Error", "Unable to delete account.");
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
      headID: 0,
      companyId: 0,
      projectId: 0,
      accountTypeID: 0, // Changed
      accountName: "",
      accountCode: "",
      description: "",
      isActive: true,
    });
    setFilteredProjects(projects);
    setFilteredAccountTypes(accountTypes);
    setFilteredHeads(heads);
    setHeadSearch("");
    setOrgSearch("");
    setProjectSearch("");
    setAccountTypeSearch("");
    setShowHeadDropdown(false);
    setShowOrgDropdown(false);
    setShowProjectDropdown(false);
    setShowAccountTypeDropdown(false);
    setShowForm(true);
  };

  const openEditForm = (item: Account) => {
    setEditingId(item.AccountID);
    setFormData({
      headID: item.HeadID,
      companyId: item.CompanyId,
      projectId: item.ProjectId || 0,
      accountTypeID: item.AccountTypeID || 0, // Changed to ID
      accountName: item.AccountName,
      accountCode: item.AccountCode || "",
      description: item.Description || "",
      isActive: item.IsActive,
    });
    
    if (item.CompanyId) {
      const filtered = projects.filter(p => p.OrganizationID === item.CompanyId);
      setFilteredProjects(filtered);
    } else {
      setFilteredProjects(projects);
    }
    setFilteredAccountTypes(accountTypes);
    
    // Filter heads based on selected account type
    if (item.AccountTypeID) {
      const filtered = heads.filter(h => h.AccountTypeID === item.AccountTypeID);
      setFilteredHeads(filtered);
    } else {
      setFilteredHeads(heads);
    }
    
    setHeadSearch("");
    setOrgSearch("");
    setProjectSearch("");
    setAccountTypeSearch("");
    setShowHeadDropdown(false);
    setShowOrgDropdown(false);
    setShowProjectDropdown(false);
    setShowAccountTypeDropdown(false);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      headID: 0,
      companyId: 0,
      projectId: 0,
      accountTypeID: 0, // Changed
      accountName: "",
      accountCode: "",
      description: "",
      isActive: true,
    });
    setShowHeadDropdown(false);
    setShowOrgDropdown(false);
    setShowProjectDropdown(false);
    setShowAccountTypeDropdown(false);
  };

  // ============================
  // FILTER FUNCTIONS FOR DROPDOWNS
  // ============================
  const filterHeads = (text: string) => {
    setHeadSearch(text);
    // Filter heads based on selected account type
    let filtered = heads;
    if (formData.accountTypeID > 0) {
      filtered = heads.filter(h => h.AccountTypeID === formData.accountTypeID);
    }
    if (text) {
      filtered = filtered.filter(h =>
        h.HeadName.toLowerCase().includes(text.toLowerCase())
      );
    }
    setFilteredHeads(filtered);
  };

  const filterOrganizations = (text: string) => {
    setOrgSearch(text);
  };

  const filterProjects = (text: string) => {
    setProjectSearch(text);
    const filtered = projects.filter(p =>
      p.Name.toLowerCase().includes(text.toLowerCase()) &&
      (formData.companyId === 0 || p.OrganizationID === formData.companyId)
    );
    setFilteredProjects(filtered);
  };

  const filterAccountTypes = (text: string) => {
    setAccountTypeSearch(text);
    const filtered = accountTypes.filter(t =>
      t.TypeName.toLowerCase().includes(text.toLowerCase())
    );
    setFilteredAccountTypes(filtered);
  };

  // ============================
  // HANDLE ORGANIZATION SELECT
  // ============================
  const handleOrganizationSelect = (orgId: number) => {
    setFormData(prev => ({ ...prev, companyId: orgId, projectId: 0 }));
    const filtered = projects.filter(p => p.OrganizationID === orgId);
    setFilteredProjects(filtered);
    setShowOrgDropdown(false);
    setProjectSearch("");
  };

  // ============================
  // HANDLE PROJECT SELECT
  // ============================
  const handleProjectSelect = (projectId: number) => {
    const selected = projects.find(p => p.ProjectID === projectId);
    if (selected) {
      setFormData(prev => ({
        ...prev,
        projectId: projectId,
        companyId: selected.OrganizationID,
      }));
      const filtered = projects.filter(p => p.OrganizationID === selected.OrganizationID);
      setFilteredProjects(filtered);
      setShowProjectDropdown(false);
    }
  };

  // ============================
  // HANDLE ACCOUNT TYPE SELECT
  // ============================
  const handleAccountTypeSelect = (typeId: number, typeName: string) => {
    setFormData(prev => ({ 
      ...prev, 
      accountTypeID: typeId,
      headID: 0 // Reset head when account type changes
    }));
    setShowAccountTypeDropdown(false);
    setAccountTypeSearch("");
    
    // Filter heads based on selected account type
    const filtered = heads.filter(h => h.AccountTypeID === typeId);
    setFilteredHeads(filtered);
    
    // Auto-select first head if available
    if (filtered.length > 0) {
      setFormData(prev => ({ ...prev, headID: filtered[0].HeadID }));
    }
  };

  // ============================
  // HANDLE HEAD SELECT
  // ============================
  const handleHeadSelect = (headId: number) => {
    setFormData(prev => ({ ...prev, headID: headId }));
    setShowHeadDropdown(false);
    setHeadSearch("");
    
    // Auto-select account type based on selected head
    const selectedHead = heads.find(h => h.HeadID === headId);
    if (selectedHead && selectedHead.AccountTypeID) {
      setFormData(prev => ({ 
        ...prev, 
        accountTypeID: selectedHead.AccountTypeID || 0 
      }));
      // Update filtered heads to only show heads for this account type
      const filtered = heads.filter(h => h.AccountTypeID === selectedHead.AccountTypeID);
      setFilteredHeads(filtered);
    }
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
  const filteredData = accounts.filter((item) => {
    const searchText = search.toLowerCase();
    const matchesSearch =
      item.AccountName?.toLowerCase().includes(searchText) ||
      item.AccountCode?.toLowerCase().includes(searchText) ||
      item.HeadName?.toLowerCase().includes(searchText);

    const matchesHead = selectedHead ? item.HeadID === selectedHead : true;

    return matchesSearch && matchesHead;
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
  const renderItem = ({ item }: { item: Account }) => {
    return (
      <View style={styles.tableRow}>
        <View style={[styles.nameColumn, styles.columnBorder]}>
          <Text style={styles.accountName} numberOfLines={1}>
            {item.AccountName || "-"}
          </Text>
        </View>

        <View style={[styles.codeColumn, styles.columnBorder]}>
          <Text style={styles.codeText} numberOfLines={1}>
            {item.AccountCode || "-"}
          </Text>
        </View>

        <View style={[styles.headColumn, styles.columnBorder]}>
          <Text style={styles.headText} numberOfLines={1}>
            {item.HeadName || "-"}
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
            style={[styles.actionButton, styles.detailsButton]}
            onPress={() => getAccountById(item.AccountID)}
          >
            <Text style={styles.detailsButtonText}>Details</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.editButton]}
            onPress={() => openEditForm(item)}
          >
            <Text style={styles.editButtonText}>Edit</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.deleteButton]}
            onPress={() => deleteAccount(item.AccountID)}
          >
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // ============================
  // DROPDOWN COMPONENT - FIXED SCROLLING
  // ============================
  const DropdownField = ({
    label,
    required,
    placeholder,
    value,
    onPress,
    showDropdown,
    dropdownItems,
    searchText,
    onSearchChange,
    onItemSelect,
    searchPlaceholder,
    renderItem,
    getDisplayText,
    onClose,
  }: any) => {
    return (
      <View style={styles.fieldContainer}>
        <Text style={styles.inputLabel}>
          {label} {required && <Text style={styles.requiredStar}>*</Text>}
        </Text>
        <TouchableOpacity
          style={[styles.dropdownSelector, styles.formDropdown]}
          onPress={onPress}
          activeOpacity={0.7}
        >
          <Text style={[styles.dropdownText, !value && styles.placeholderText]}>
            {getDisplayText ? getDisplayText() : value || placeholder}
          </Text>
          <Text style={styles.dropdownArrow}>▼</Text>
        </TouchableOpacity>
        {showDropdown && (
          <View style={[styles.dropdownMenu, styles.formDropdownMenu]}>
            <TextInput
              value={searchText}
              onChangeText={onSearchChange}
              placeholder={searchPlaceholder || "Search..."}
              placeholderTextColor="#9ca3af"
              style={styles.dropdownSearchInput}
            />
            <ScrollView 
              style={styles.dropdownScrollView}
              nestedScrollEnabled={true}
              keyboardShouldPersistTaps="handled"
            >
              {dropdownItems.length > 0 ? (
                dropdownItems.map((item: any) => (
                  <TouchableOpacity
                    key={item.id || item}
                    style={styles.dropdownItem}
                    onPress={() => {
                      onItemSelect(item);
                      onClose();
                    }}
                    activeOpacity={0.7}
                  >
                    {renderItem ? renderItem(item) : (
                      <Text style={styles.dropdownItemText}>
                        {typeof item === 'string' ? item : item.name || item.label || item.toString()}
                      </Text>
                    )}
                  </TouchableOpacity>
                ))
              ) : (
                <View style={styles.dropdownItem}>
                  <Text style={[styles.dropdownItemText, styles.noResultsText]}>
                    No results found
                  </Text>
                </View>
              )}
            </ScrollView>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>ACCOUNT LIST</Text>
          <Text style={styles.subtitle}>Manage accounts</Text>
        </View>
        <TouchableOpacity style={styles.newButton} onPress={openCreateForm}>
          <Text style={styles.newButtonText}>+ NEW ACCOUNT</Text>
        </TouchableOpacity>
      </View>

      {/* FILTER */}
      <View style={styles.filterContainer}>
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Head</Text>
          <View style={[styles.dropdownContainer, { zIndex: 10 }]}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => setShowFilterHeadDropdown(!showFilterHeadDropdown)}
            >
              <Text style={styles.dropdownText}>
                {selectedHead
                  ? heads.find(h => h.HeadID === selectedHead)?.HeadName || "All Heads"
                  : "All Heads"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            {showFilterHeadDropdown && (
              <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                <TouchableOpacity
                  style={styles.dropdownItem}
                  onPress={() => {
                    setSelectedHead(null);
                    setPage(1);
                    setShowFilterHeadDropdown(false);
                  }}
                >
                  <Text style={[styles.dropdownItemText, !selectedHead && styles.dropdownItemActive]}>
                    All Heads
                  </Text>
                </TouchableOpacity>
                {heads.map((head) => (
                  <TouchableOpacity
                    key={head.HeadID}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setSelectedHead(head.HeadID);
                      setPage(1);
                      setShowFilterHeadDropdown(false);
                    }}
                  >
                    <Text style={[
                      styles.dropdownItemText,
                      selectedHead === head.HeadID && styles.dropdownItemActive
                    ]}>
                      {head.HeadName}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Search Account</Text>
          <TextInput
            value={search}
            onChangeText={(text) => {
              setSearch(text);
              setPage(1);
            }}
            placeholder="Search by name or code"
            placeholderTextColor="#9ca3af"
            style={styles.searchInput}
          />
        </View>

        <TouchableOpacity
          style={styles.resetButton}
          onPress={() => {
            setSearch("");
            setSelectedHead(null);
            setPage(1);
            setShowFilterHeadDropdown(false);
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
              <Text style={[styles.headerText, styles.nameColumn, styles.columnBorder]}>ACCOUNT NAME</Text>
              <Text style={[styles.headerText, styles.codeColumn, styles.columnBorder]}>ACCOUNT CODE</Text>
              <Text style={[styles.headerText, styles.headColumn, styles.columnBorder]}>HEAD NAME</Text>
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
                keyExtractor={(item) => item.AccountID.toString()}
                renderItem={renderItem}
                horizontal={false}
                showsHorizontalScrollIndicator={false}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No accounts found.</Text>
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

      {/* CREATE / EDIT MODAL - FIXED SCROLLING */}
      <Modal
        visible={showForm}
        transparent
        animationType="slide"
        onRequestClose={closeForm}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.formModal}>
            <ScrollView 
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
              keyboardShouldPersistTaps="handled"
              style={styles.modalScrollView}
            >
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>
                    {editingId ? "Edit Account" : "Create Account"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingId ? "Update account information" : "Add a new account to the system"}
                  </Text>
                </View>
                <TouchableOpacity onPress={closeForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Account Name */}
              <Text style={styles.inputLabel}>Account Name *</Text>
              <TextInput
                value={formData.accountName}
                onChangeText={(text) =>
                  setFormData(prev => ({ ...prev, accountName: text }))
                }
                placeholder="Enter account name"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />

              {/* Organization */}
              <Text style={styles.inputLabel}>Organization *</Text>
              <View style={[styles.dropdownContainer, { zIndex: 500 }]}>
                <TouchableOpacity
                  style={[styles.dropdownSelector, styles.formDropdown]}
                  onPress={() => {
                    setShowOrgDropdown(!showOrgDropdown);
                    setShowHeadDropdown(false);
                    setShowProjectDropdown(false);
                    setShowAccountTypeDropdown(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.dropdownText, !formData.companyId && styles.placeholderText]}>
                    {formData.companyId
                      ? organizations.find(o => o.OrganizationID === formData.companyId)?.Name || "-- Select --"
                      : "-- Select --"}
                  </Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                {showOrgDropdown && (
                  <View style={[styles.dropdownMenu, styles.formDropdownMenu, styles.dropdownWithSearch]}>
                    <TextInput
                      value={orgSearch}
                      onChangeText={filterOrganizations}
                      placeholder="Search organizations..."
                      placeholderTextColor="#9ca3af"
                      style={styles.dropdownSearchInput}
                    />
                    <ScrollView 
                      style={styles.dropdownScrollView}
                      nestedScrollEnabled={true}
                      keyboardShouldPersistTaps="handled"
                    >
                      {organizations
                        .filter(org => 
                          org.Name.toLowerCase().includes(orgSearch.toLowerCase())
                        )
                        .map((org) => (
                          <TouchableOpacity
                            key={org.OrganizationID}
                            style={styles.dropdownItem}
                            onPress={() => handleOrganizationSelect(org.OrganizationID)}
                            activeOpacity={0.7}
                          >
                            <Text style={[
                              styles.dropdownItemText,
                              formData.companyId === org.OrganizationID && styles.dropdownItemActive
                            ]}>
                              {org.Name}
                            </Text>
                          </TouchableOpacity>
                        ))}
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* Project - Below Organization */}
              <Text style={styles.inputLabel}>Project</Text>
              <View style={[styles.dropdownContainer, { zIndex: 400 }]}>
                <TouchableOpacity
                  style={[styles.dropdownSelector, styles.formDropdown]}
                  onPress={() => {
                    setShowProjectDropdown(!showProjectDropdown);
                    setShowHeadDropdown(false);
                    setShowOrgDropdown(false);
                    setShowAccountTypeDropdown(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.dropdownText, !formData.projectId && styles.placeholderText]}>
                    {formData.projectId
                      ? projects.find(p => p.ProjectID === formData.projectId)?.Name || "Search..."
                      : "Search..."}
                  </Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                {showProjectDropdown && (
                  <View style={[styles.dropdownMenu, styles.formDropdownMenu, styles.dropdownWithSearch]}>
                    <TextInput
                      value={projectSearch}
                      onChangeText={filterProjects}
                      placeholder="Search projects..."
                      placeholderTextColor="#9ca3af"
                      style={styles.dropdownSearchInput}
                    />
                    <ScrollView 
                      style={styles.dropdownScrollView}
                      nestedScrollEnabled={true}
                      keyboardShouldPersistTaps="handled"
                    >
                      {filteredProjects
                        .filter(p => 
                          p.Name.toLowerCase().includes(projectSearch.toLowerCase())
                        )
                        .map((project) => (
                          <TouchableOpacity
                            key={project.ProjectID}
                            style={styles.dropdownItem}
                            onPress={() => handleProjectSelect(project.ProjectID)}
                            activeOpacity={0.7}
                          >
                            <Text style={[
                              styles.dropdownItemText,
                              formData.projectId === project.ProjectID && styles.dropdownItemActive
                            ]}>
                              {project.Name}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      {filteredProjects.filter(p => 
                        p.Name.toLowerCase().includes(projectSearch.toLowerCase())
                      ).length === 0 && (
                        <View style={styles.dropdownItem}>
                          <Text style={[styles.dropdownItemText, styles.noResultsText]}>
                            No projects found
                          </Text>
                        </View>
                      )}
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* Account Type */}
              <Text style={styles.inputLabel}>Account Type *</Text>
              <View style={[styles.dropdownContainer, { zIndex: 300 }]}>
                <TouchableOpacity
                  style={[styles.dropdownSelector, styles.formDropdown]}
                  onPress={() => {
                    setShowAccountTypeDropdown(!showAccountTypeDropdown);
                    setShowHeadDropdown(false);
                    setShowOrgDropdown(false);
                    setShowProjectDropdown(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.dropdownText, !formData.accountTypeID && styles.placeholderText]}>
                    {formData.accountTypeID
                      ? accountTypes.find(t => t.AccountTypeID === formData.accountTypeID)?.TypeName || "-- Select --"
                      : "-- Select --"}
                  </Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                {showAccountTypeDropdown && (
                  <View style={[styles.dropdownMenu, styles.formDropdownMenu, styles.dropdownWithSearch]}>
                    <TextInput
                      value={accountTypeSearch}
                      onChangeText={filterAccountTypes}
                      placeholder="Search account types..."
                      placeholderTextColor="#9ca3af"
                      style={styles.dropdownSearchInput}
                    />
                    <ScrollView 
                      style={styles.dropdownScrollView}
                      nestedScrollEnabled={true}
                      keyboardShouldPersistTaps="handled"
                    >
                      {filteredAccountTypes
                        .filter(t => 
                          t.TypeName.toLowerCase().includes(accountTypeSearch.toLowerCase())
                        )
                        .map((type) => (
                          <TouchableOpacity
                            key={type.AccountTypeID}
                            style={styles.dropdownItem}
                            onPress={() => handleAccountTypeSelect(type.AccountTypeID, type.TypeName)}
                            activeOpacity={0.7}
                          >
                            <Text style={[
                              styles.dropdownItemText,
                              formData.accountTypeID === type.AccountTypeID && styles.dropdownItemActive
                            ]}>
                              {type.TypeName}
                            </Text>
                          </TouchableOpacity>
                        ))}
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* Head - Below Account Type */}
              <Text style={styles.inputLabel}>Head *</Text>
              <View style={[styles.dropdownContainer, { zIndex: 200 }]}>
                <TouchableOpacity
                  style={[styles.dropdownSelector, styles.formDropdown]}
                  onPress={() => {
                    setShowHeadDropdown(!showHeadDropdown);
                    setShowOrgDropdown(false);
                    setShowProjectDropdown(false);
                    setShowAccountTypeDropdown(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.dropdownText, !formData.headID && styles.placeholderText]}>
                    {formData.headID
                      ? heads.find(h => h.HeadID === formData.headID)?.HeadName || "-- Select --"
                      : "-- Select --"}
                  </Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                {showHeadDropdown && (
                  <View style={[styles.dropdownMenu, styles.formDropdownMenu, styles.dropdownWithSearch]}>
                    <TextInput
                      value={headSearch}
                      onChangeText={filterHeads}
                      placeholder="Search heads..."
                      placeholderTextColor="#9ca3af"
                      style={styles.dropdownSearchInput}
                    />
                    <ScrollView 
                      style={styles.dropdownScrollView}
                      nestedScrollEnabled={true}
                      keyboardShouldPersistTaps="handled"
                    >
                      {filteredHeads
                        .filter(h => 
                          h.HeadName.toLowerCase().includes(headSearch.toLowerCase())
                        )
                        .map((head) => (
                          <TouchableOpacity
                            key={head.HeadID}
                            style={styles.dropdownItem}
                            onPress={() => handleHeadSelect(head.HeadID)}
                            activeOpacity={0.7}
                          >
                            <Text style={[
                              styles.dropdownItemText,
                              formData.headID === head.HeadID && styles.dropdownItemActive
                            ]}>
                              {head.HeadName}
                            </Text>
                          </TouchableOpacity>
                        ))}
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* Description */}
              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                value={formData.description}
                onChangeText={(text) =>
                  setFormData(prev => ({ ...prev, description: text }))
                }
                placeholder="Enter description"
                placeholderTextColor="#9ca3af"
                multiline
                numberOfLines={5}
                textAlignVertical="top"
                style={[styles.input, styles.textArea]}
              />

              {/* Account Code (Auto-generated) */}
              <Text style={styles.inputLabel}>Account Code</Text>
              <TextInput
                value={formData.accountCode}
                onChangeText={(text) =>
                  setFormData(prev => ({ ...prev, accountCode: text }))
                }
                placeholder="Account code will auto-generate"
                placeholderTextColor="#9ca3af"
                style={[styles.input, styles.codeInput]}
                editable={false}
              />

              <View style={styles.formButtons}>
                <TouchableOpacity style={styles.cancelButton} onPress={closeForm}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={editingId ? updateAccount : createAccount}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveButtonText}>
                      ✓ {editingId ? "Update" : "Save"}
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
              <Text style={styles.modalTitle}>Account Details</Text>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedAccount && (
              <View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Account Name</Text>
                  <Text style={styles.detailValue}>{selectedAccount.AccountName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Account Code</Text>
                  <Text style={styles.detailValue}>{selectedAccount.AccountCode || "-"}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Head Name</Text>
                  <Text style={styles.detailValue}>{selectedAccount.HeadName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Organization</Text>
                  <Text style={styles.detailValue}>{selectedAccount.OrganizationName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Project</Text>
                  <Text style={styles.detailValue}>{selectedAccount.ProjectName || "-"}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Account Type</Text>
                  <Text style={styles.detailValue}>{selectedAccount.TypeName || "-"}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Description</Text>
                  <Text style={styles.detailValue}>{selectedAccount.Description || "-"}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Created Date</Text>
                  <Text style={styles.detailValue}>{formatDate(selectedAccount.CreatedDate)}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <View style={[
                    styles.statusBadge,
                    selectedAccount.IsActive ? styles.activeBadge : styles.inactiveBadge
                  ]}>
                    <Text style={[
                      styles.statusText,
                      selectedAccount.IsActive ? styles.activeText : styles.inactiveText
                    ]}>
                      {selectedAccount.IsActive ? "Active" : "Inactive"}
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
  dropdownWithSearch: {
    maxHeight: 300,
  },
  dropdownScrollView: {
    height: 200,
    maxHeight: 200,
    flexGrow: 0,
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
  formDropdown: {
    marginBottom: 4,
  },
  formDropdownMenu: {
    top: 42,
    zIndex: 9999,
  },
  placeholderText: {
    color: "#9ca3af",
  },
  requiredStar: {
    color: "#ef4444",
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
    minWidth: 700,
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
  nameColumn: {
    flex: 0,
    minWidth: 150,
    width: 150,
  },
  codeColumn: {
    flex: 0,
    minWidth: 130,
    width: 130,
  },
  headColumn: {
    flex: 0,
    minWidth: 150,
    width: 150,
  },
  statusColumn: {
    flex: 0,
    minWidth: 100,
    width: 100,
    alignItems: "center",
  },
  actionsColumn: {
    flex: 0,
    minWidth: 200,
    width: 200,
    flexDirection: "row",
    justifyContent: "center",
    gap: 3,
    borderRightWidth: 0,
  },
  accountName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
    textAlign: "center",
  },
  codeText: {
    fontSize: 12,
    color: "#374151",
    textAlign: "center",
  },
  headText: {
    fontSize: 12,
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
    maxWidth: 600,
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
  codeInput: {
    backgroundColor: "#f3f4f6",
    color: "#6b7280",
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
  fieldContainer: {
    marginBottom: 4,
  },
});

export default AccountScreen; 