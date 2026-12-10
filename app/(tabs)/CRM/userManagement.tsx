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

const API_BASE_URL = "http://erp.byteheart.com/api/users";

const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

type ProjectPermission = {
  ProjectId: number;
  ProjectName: string;
  CanView: boolean;
  CanCreate: boolean;
  CanEdit: boolean;
  CanDelete: boolean;
  CanApprove: boolean;
};

type User = {
  UserId: string;
  UserName: string;
  Email: string;
  FullName: string;
  Phone: string;
  RoleName: string;
  IsActive: boolean;
  LastLoginDate: string;
  ProjectPermissions: ProjectPermission[];
};

type Role = {
  ApplicationId: string;
  RoleId: string;
  RoleName: string;
  LoweredRoleName: string;
  Description: string;
};

type FormData = {
  userName: string;
  email: string;
  password: string;
  fullName: string;
  phone: string;
  roleName: string;
  projectIds: number[];
};

type PermissionFormData = {
  projectId: number;
  projectName: string;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
};

const UserManagementScreen = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showPermissionModal, setShowPermissionModal] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedProjects, setSelectedProjects] = useState<ProjectPermission[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<number[]>([]);
  const [editingPermissions, setEditingPermissions] = useState<{
    [key: number]: {
      canView: boolean;
      canCreate: boolean;
      canEdit: boolean;
      canDelete: boolean;
      canApprove: boolean;
    }
  }>({});

  const [formData, setFormData] = useState<FormData>({
    userName: "",
    email: "",
    password: "",
    fullName: "",
    phone: "",
    roleName: "",
    projectIds: [],
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);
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
      
      if (!refreshToken) {
        return null;
      }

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

      if (response.ok && data.Success) {
        await saveToken(data.Token);
        
        if (data.RefreshToken) {
          await AsyncStorage.setItem(REFRESH_TOKEN_KEY, data.RefreshToken);
        }
        
        return data.Token;
      } else {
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
  // GET ALL USERS
  // ============================
  const getUsers = async () => {
    try {
      setLoading(true);

      const response = await apiCall(API_BASE_URL, {
        method: "GET",
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const data = await response.json();

      if (data.Data && Array.isArray(data.Data)) {
        setUsers(data.Data);
      } else if (Array.isArray(data)) {
        setUsers(data);
      } else {
        setUsers([]);
      }
      
      setPage(1);
    } catch (error) {
      console.log("Get Users Error:", error);
      Alert.alert(
        "Error",
        "Unable to load users. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // GET ROLES
  // ============================
  const getRoles = async () => {
    try {
      const response = await apiCall(`${API_BASE_URL}/roles`, {
        method: "GET",
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const data = await response.json();

      if (Array.isArray(data)) {
        setRoles(data);
      } else if (data.Data && Array.isArray(data.Data)) {
        setRoles(data.Data);
      } else {
        setRoles([]);
      }
    } catch (error) {
      console.log("Get Roles Error:", error);
    }
  };

  useEffect(() => {
    getUsers();
    getRoles();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([getUsers(), getRoles()]);
    setRefreshing(false);
  }, []);

  // ============================
  // GET USER BY ID
  // ============================
  const getUserById = async (id: string) => {
    try {
      setLoading(true);

      const response = await apiCall(`${API_BASE_URL}/${id}`, {
        method: "GET",
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const data = await response.json();
      
      let userData = data;
      if (data.Data) {
        userData = data.Data;
      }
      
      setSelectedUser(userData);
      setShowDetails(true);
    } catch (error) {
      console.log("Get User Details Error:", error);
      Alert.alert("Error", "Unable to load user details.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CREATE USER
  // ============================
  const createUser = async () => {
    if (!formData.userName.trim()) {
      Alert.alert("Validation", "Please enter Username.");
      return;
    }

    if (!formData.email.trim()) {
      Alert.alert("Validation", "Please enter Email.");
      return;
    }

    if (!formData.password.trim()) {
      Alert.alert("Validation", "Please enter Password.");
      return;
    }

    if (!formData.fullName.trim()) {
      Alert.alert("Validation", "Please enter Full Name.");
      return;
    }

    if (!formData.roleName) {
      Alert.alert("Validation", "Please select a Role.");
      return;
    }

    try {
      setLoading(true);

      const body = {
        userName: formData.userName.trim(),
        email: formData.email.trim(),
        password: formData.password,
        fullName: formData.fullName.trim(),
        phone: formData.phone.trim(),
        roleName: formData.roleName,
        projectIds: formData.projectIds,
      };

      const response = await apiCall(API_BASE_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`HTTP Error: ${response.status}`);
      }

      Alert.alert("Success", "User created successfully.");
      closeForm();
      await getUsers();
    } catch (error) {
      console.log("Create User Error:", error);
      Alert.alert("Error", "Unable to create user. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // ACTIVATE USER
  // ============================
  const activateUser = async (userId: string) => {
    try {
      setLoading(true);

      const response = await apiCall(`${API_BASE_URL}/${userId}/activate`, {
        method: "POST",
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`HTTP Error: ${response.status}`);
      }

      Alert.alert("Success", "User activated successfully.");
      await getUsers();
    } catch (error) {
      console.log("Activate User Error:", error);
      Alert.alert("Error", "Unable to activate user.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // DEACTIVATE USER
  // ============================
  const deactivateUser = async (userId: string) => {
    try {
      setLoading(true);

      const response = await apiCall(`${API_BASE_URL}/${userId}/deactivate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ userId: userId }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`HTTP Error: ${response.status}`);
      }

      Alert.alert("Success", "User deactivated successfully.");
      await getUsers();
    } catch (error) {
      console.log("Deactivate User Error:", error);
      Alert.alert("Error", "Unable to deactivate user. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // UPDATE USER PERMISSIONS FOR SELECTED PROJECTS
  // ============================
  const updatePermissions = async (userId: string) => {
    if (selectedProjectIds.length === 0) {
      Alert.alert("Validation", "Please select at least one project.");
      return;
    }

    try {
      setLoading(true);

      for (const projectId of selectedProjectIds) {
        const perms = editingPermissions[projectId];
        if (!perms) continue;

        const body = {
          projectId: projectId,
          canView: perms.canView,
          canCreate: perms.canCreate,
          canEdit: perms.canEdit,
          canDelete: perms.canDelete,
          canApprove: perms.canApprove,
        };

        const response = await apiCall(`${API_BASE_URL}/${userId}/permissions`, {
          method: "POST",
          body: JSON.stringify(body),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(`HTTP Error: ${response.status}`);
        }
      }

      Alert.alert("Success", "Permissions updated successfully for selected projects.");
      setShowPermissionModal(false);
      setSelectedProjectIds([]);
      setSelectedProjects([]);
      setEditingPermissions({});
      await getUsers();
    } catch (error) {
      console.log("Update Permissions Error:", error);
      Alert.alert("Error", "Unable to update permissions.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // OPEN PERMISSION MODAL
  // ============================
  const openPermissionModal = (user: User) => {
    setSelectedUser(user);
    setSelectedProjects([]);
    setSelectedProjectIds([]);
    setEditingPermissions({});
    
    if (user.ProjectPermissions && user.ProjectPermissions.length > 0) {
      // Pre-select all projects that have at least one permission
      const projectIds = user.ProjectPermissions
        .filter(p => p.CanView || p.CanCreate || p.CanEdit || p.CanDelete || p.CanApprove)
        .map(p => p.ProjectId);
      
      setSelectedProjectIds(projectIds);
      setSelectedProjects(user.ProjectPermissions);
      
      // Initialize editing permissions for each project
      const perms: { [key: number]: any } = {};
      user.ProjectPermissions.forEach(p => {
        perms[p.ProjectId] = {
          canView: p.CanView,
          canCreate: p.CanCreate,
          canEdit: p.CanEdit,
          canDelete: p.CanDelete,
          canApprove: p.CanApprove,
        };
      });
      setEditingPermissions(perms);
    }
    
    setShowPermissionModal(true);
  };

  // ============================
  // TOGGLE PROJECT SELECTION
  // ============================
  const toggleProjectSelection = (project: ProjectPermission) => {
    const index = selectedProjectIds.indexOf(project.ProjectId);
    if (index > -1) {
      setSelectedProjectIds(prev => prev.filter(id => id !== project.ProjectId));
      setSelectedProjects(prev => prev.filter(p => p.ProjectId !== project.ProjectId));
      // Remove from editing permissions
      const newPerms = { ...editingPermissions };
      delete newPerms[project.ProjectId];
      setEditingPermissions(newPerms);
    } else {
      setSelectedProjectIds(prev => [...prev, project.ProjectId]);
      setSelectedProjects(prev => [...prev, project]);
      // Initialize with current permissions or default false
      const currentPerms = project.CanView || project.CanCreate || project.CanEdit || project.CanDelete || project.CanApprove;
      setEditingPermissions(prev => ({
        ...prev,
        [project.ProjectId]: {
          canView: currentPerms ? project.CanView : false,
          canCreate: currentPerms ? project.CanCreate : false,
          canEdit: currentPerms ? project.CanEdit : false,
          canDelete: currentPerms ? project.CanDelete : false,
          canApprove: currentPerms ? project.CanApprove : false,
        }
      }));
    }
  };

  // ============================
  // UPDATE PERMISSION FOR A PROJECT
  // ============================
  const updateProjectPermission = (projectId: number, key: string, value: boolean) => {
    setEditingPermissions(prev => ({
      ...prev,
      [projectId]: {
        ...prev[projectId],
        [key]: value,
      }
    }));
  };

  // ============================
  // OPEN CREATE FORM
  // ============================
  const openCreateForm = () => {
    setEditingId(null);
    setFormData({
      userName: "",
      email: "",
      password: "",
      fullName: "",
      phone: "",
      roleName: "",
      projectIds: [],
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      userName: "",
      email: "",
      password: "",
      fullName: "",
      phone: "",
      roleName: "",
      projectIds: [],
    });
  };

  // ============================
  // FILTER
  // ============================
  const filteredData = users.filter((item) => {
    const searchText = search.toLowerCase();

    const matchesSearch =
      item.FullName?.toLowerCase().includes(searchText) ||
      item.UserName?.toLowerCase().includes(searchText) ||
      item.Email?.toLowerCase().includes(searchText);

    const matchesRole = roleFilter === "All" || item.RoleName === roleFilter;
    
    const matchesStatus = statusFilter === "All" || 
      (statusFilter === "Active" && item.IsActive) ||
      (statusFilter === "Inactive" && !item.IsActive);

    return matchesSearch && matchesRole && matchesStatus;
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
  // PERMISSION CHECKBOX HELPER
  // ============================
  const renderPermissionCheckbox = (
    projectId: number,
    key: 'canView' | 'canCreate' | 'canEdit' | 'canDelete' | 'canApprove',
    label: string
  ) => {
    const perms = editingPermissions[projectId];
    if (!perms) return null;
    
    const isChecked = perms[key] as boolean;
    
    return (
      <TouchableOpacity
        key={key}
        onPress={() => {
          updateProjectPermission(projectId, key, !isChecked);
        }}
        style={styles.permissionCheckbox}
      >
        <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
          {isChecked && <Text style={styles.checkboxMark}>✓</Text>}
        </View>
        <Text style={styles.permissionCheckboxLabel}>{label}</Text>
      </TouchableOpacity>
    );
  };

  // ============================
  // RENDER ITEM
  // ============================
  const renderItem = ({ item }: { item: User }) => {
    return (
      <View style={styles.tableRow}>
        <View style={[styles.nameColumn, styles.columnBorder]}>
          <Text style={styles.userName} numberOfLines={1}>
            {item.FullName || item.UserName}
          </Text>
        </View>

        <View style={[styles.emailColumn, styles.columnBorder]}>
          <Text style={styles.emailText} numberOfLines={1}>
            {item.Email}
          </Text>
        </View>

        <View style={[styles.roleColumn, styles.columnBorder]}>
          <Text style={styles.roleText}>{item.RoleName}</Text>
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
            style={[styles.actionButton, styles.detailsButton]}
            onPress={() => getUserById(item.UserId)}
          >
            <Text style={styles.detailsButtonText}>Details</Text>
          </TouchableOpacity>

          {!item.IsActive ? (
            <TouchableOpacity
              style={[styles.actionButton, styles.activateButton]}
              onPress={() => activateUser(item.UserId)}
            >
              <Text style={styles.activateButtonText}>Activate</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.actionButton, styles.deactivateButton]}
              onPress={() => deactivateUser(item.UserId)}
            >
              <Text style={styles.deactivateButtonText}>Deactivate</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.actionButton, styles.permissionButton]}
            onPress={() => openPermissionModal(item)}
          >
            <Text style={styles.permissionButtonText}>Permissions</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // Get unique roles for filter
  const uniqueRoles = Array.from(new Set(users.map(user => user.RoleName)));

  // Get all unique projects from all users
  const getAllProjects = () => {
    const projectMap = new Map<number, ProjectPermission>();
    users.forEach(user => {
      user.ProjectPermissions?.forEach(project => {
        if (!projectMap.has(project.ProjectId)) {
          projectMap.set(project.ProjectId, project);
        }
      });
    });
    return Array.from(projectMap.values());
  };

  const allProjects = getAllProjects();

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>USER MANAGEMENT</Text>
          <Text style={styles.subtitle}>Manage system users</Text>
        </View>

        <TouchableOpacity style={styles.newButton} onPress={openCreateForm}>
          <Text style={styles.newButtonText}>+ ADD</Text>
        </TouchableOpacity>
      </View>

      {/* FILTER */}
      <View style={styles.filterContainer}>
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Search</Text>
          <TextInput
            value={search}
            onChangeText={(text) => {
              setSearch(text);
              setPage(1);
            }}
            placeholder="Search by name or email"
            placeholderTextColor="#9ca3af"
            style={styles.searchInput}
          />
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Role</Text>
          <View style={styles.dropdownContainer}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => {
                setShowRoleDropdown(!showRoleDropdown);
                setShowStatusDropdown(false);
                setShowPageSizeDropdown(false);
              }}
            >
              <Text style={styles.dropdownText}>{roleFilter}</Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            
            {showRoleDropdown && (
              <View style={styles.dropdownMenu}>
                {["All", ...uniqueRoles].map((item) => (
                  <TouchableOpacity
                    key={item}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setRoleFilter(item);
                      setPage(1);
                      setShowRoleDropdown(false);
                    }}
                  >
                    <Text style={[
                      styles.dropdownItemText,
                      roleFilter === item && styles.dropdownItemActive
                    ]}>
                      {item}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Status</Text>
          <View style={styles.dropdownContainer}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => {
                setShowStatusDropdown(!showStatusDropdown);
                setShowRoleDropdown(false);
                setShowPageSizeDropdown(false);
              }}
            >
              <Text style={styles.dropdownText}>{statusFilter}</Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            
            {showStatusDropdown && (
              <View style={styles.dropdownMenu}>
                {["All", "Active", "Inactive"].map((item) => (
                  <TouchableOpacity
                    key={item}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setStatusFilter(item);
                      setPage(1);
                      setShowStatusDropdown(false);
                    }}
                  >
                    <Text style={[
                      styles.dropdownItemText,
                      statusFilter === item && styles.dropdownItemActive
                    ]}>
                      {item}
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
            setSearch("");
            setRoleFilter("All");
            setStatusFilter("All");
            setPage(1);
            setShowRoleDropdown(false);
            setShowStatusDropdown(false);
            setShowPageSizeDropdown(false);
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
              <Text style={[styles.headerText, styles.nameColumn, styles.columnBorder]}>USER</Text>
              <Text style={[styles.headerText, styles.emailColumn, styles.columnBorder]}>EMAIL</Text>
              <Text style={[styles.headerText, styles.roleColumn, styles.columnBorder]}>ROLE</Text>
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
                keyExtractor={(item) => item.UserId}
                renderItem={renderItem}
                horizontal={false}
                showsHorizontalScrollIndicator={false}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No users found.</Text>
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
                  onPress={() => {
                    setShowPageSizeDropdown(!showPageSizeDropdown);
                    setShowRoleDropdown(false);
                    setShowStatusDropdown(false);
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

      {/* CREATE USER MODAL */}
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
                  <Text style={styles.modalTitle}>Create User</Text>
                  <Text style={styles.modalSubtitle}>Add a new user to the system</Text>
                </View>
                <TouchableOpacity onPress={closeForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Username *</Text>
              <TextInput
                value={formData.userName}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, userName: text }))
                }
                placeholder="Enter username"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />

              <Text style={styles.inputLabel}>Email *</Text>
              <TextInput
                value={formData.email}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, email: text }))
                }
                placeholder="Enter email address"
                placeholderTextColor="#9ca3af"
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.input}
              />

              <Text style={styles.inputLabel}>Password *</Text>
              <TextInput
                value={formData.password}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, password: text }))
                }
                placeholder="Enter password"
                placeholderTextColor="#9ca3af"
                secureTextEntry
                style={styles.input}
              />

              <Text style={styles.inputLabel}>Full Name *</Text>
              <TextInput
                value={formData.fullName}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, fullName: text }))
                }
                placeholder="Enter full name"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />

              <Text style={styles.inputLabel}>Phone</Text>
              <TextInput
                value={formData.phone}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, phone: text }))
                }
                placeholder="Enter phone number"
                placeholderTextColor="#9ca3af"
                keyboardType="phone-pad"
                style={styles.input}
              />

              <Text style={styles.inputLabel}>Role *</Text>
              <View style={styles.roleSelectContainer}>
                {roles.map((role) => (
                  <TouchableOpacity
                    key={role.RoleId}
                    onPress={() =>
                      setFormData((prev) => ({ ...prev, roleName: role.RoleName }))
                    }
                    style={[
                      styles.roleSelect,
                      formData.roleName === role.RoleName && styles.selectedRole,
                    ]}
                  >
                    <Text
                      style={[
                        styles.roleSelectText,
                        formData.roleName === role.RoleName && styles.selectedRoleText,
                      ]}
                    >
                      {role.RoleName}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Select Projects (Multi-select)</Text>
              <View style={styles.projectSelectContainer}>
                {allProjects.map((project) => (
                  <TouchableOpacity
                    key={project.ProjectId}
                    onPress={() => {
                      const currentIds = formData.projectIds;
                      if (currentIds.includes(project.ProjectId)) {
                        setFormData((prev) => ({
                          ...prev,
                          projectIds: prev.projectIds.filter(id => id !== project.ProjectId)
                        }));
                      } else {
                        setFormData((prev) => ({
                          ...prev,
                          projectIds: [...prev.projectIds, project.ProjectId]
                        }));
                      }
                    }}
                    style={[
                      styles.projectSelect,
                      formData.projectIds.includes(project.ProjectId) && styles.selectedProject,
                    ]}
                  >
                    <Text
                      style={[
                        styles.projectSelectText,
                        formData.projectIds.includes(project.ProjectId) && styles.selectedProjectText,
                      ]}
                    >
                      {project.ProjectName}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.formButtons}>
                <TouchableOpacity style={styles.cancelButton} onPress={closeForm}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={createUser}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveButtonText}>✓ Save</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* USER DETAILS MODAL */}
      <Modal
        visible={showDetails}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDetails(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.detailsModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>User Details</Text>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedUser && (
              <ScrollView>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Full Name</Text>
                  <Text style={styles.detailValue}>{selectedUser.FullName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Username</Text>
                  <Text style={styles.detailValue}>{selectedUser.UserName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Email</Text>
                  <Text style={styles.detailValue}>{selectedUser.Email}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Phone</Text>
                  <Text style={styles.detailValue}>{selectedUser.Phone || "-"}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Role</Text>
                  <Text style={styles.detailValue}>{selectedUser.RoleName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <View
                    style={[
                      styles.statusBadge,
                      selectedUser.IsActive ? styles.activeBadge : styles.inactiveBadge,
                      { alignSelf: 'flex-start' }
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        selectedUser.IsActive ? styles.activeText : styles.inactiveText,
                      ]}
                    >
                      {selectedUser.IsActive ? "Active" : "Inactive"}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Last Login</Text>
                  <Text style={styles.detailValue}>
                    {selectedUser.LastLoginDate ? new Date(selectedUser.LastLoginDate).toLocaleString() : "-"}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Project Permissions</Text>
                  {selectedUser.ProjectPermissions && selectedUser.ProjectPermissions.length > 0 ? (
                    selectedUser.ProjectPermissions.map((perm, index) => (
                      <View key={index} style={styles.permissionItem}>
                        <Text style={styles.permissionProjectName}>{perm.ProjectName}</Text>
                        <View style={styles.permissionTags}>
                          {perm.CanView && <View style={styles.permissionTag}><Text style={styles.permissionTagText}>View</Text></View>}
                          {perm.CanCreate && <View style={styles.permissionTag}><Text style={styles.permissionTagText}>Create</Text></View>}
                          {perm.CanEdit && <View style={styles.permissionTag}><Text style={styles.permissionTagText}>Edit</Text></View>}
                          {perm.CanDelete && <View style={styles.permissionTag}><Text style={styles.permissionTagText}>Delete</Text></View>}
                          {perm.CanApprove && <View style={styles.permissionTag}><Text style={styles.permissionTagText}>Approve</Text></View>}
                        </View>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.detailValue}>No permissions assigned</Text>
                  )}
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

      {/* PERMISSION MODAL */}
      <Modal
        visible={showPermissionModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowPermissionModal(false);
          setSelectedProjectIds([]);
          setSelectedProjects([]);
          setEditingPermissions({});
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.formModal}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>Update Permissions</Text>
                  <Text style={styles.modalSubtitle}>
                    {selectedUser ? `User: ${selectedUser.FullName}` : ""}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    Selected Projects: {selectedProjectIds.length}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => {
                  setShowPermissionModal(false);
                  setSelectedProjectIds([]);
                  setSelectedProjects([]);
                  setEditingPermissions({});
                }}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Select Projects (Multi-select)</Text>
              <Text style={styles.hintText}>Select projects to update permissions</Text>
              <View style={styles.projectSelectContainer}>
                {allProjects.map((project) => (
                  <TouchableOpacity
                    key={project.ProjectId}
                    onPress={() => toggleProjectSelection(project)}
                    style={[
                      styles.projectSelect,
                      selectedProjectIds.includes(project.ProjectId) && styles.selectedProject,
                    ]}
                  >
                    <Text
                      style={[
                        styles.projectSelectText,
                        selectedProjectIds.includes(project.ProjectId) && styles.selectedProjectText,
                      ]}
                    >
                      {project.ProjectName}
                    </Text>
                    {selectedProjectIds.includes(project.ProjectId) && (
                      <Text style={styles.checkMark}>✓</Text>
                    )}
                  </TouchableOpacity>
                ))}
              </View>

              {selectedProjectIds.length > 0 && (
                <>
                  {selectedProjects.map((project) => (
                    <View key={project.ProjectId} style={styles.projectPermissionSection}>
                      <Text style={styles.projectPermissionTitle}>{project.ProjectName}</Text>
                      <View style={styles.permissionCheckboxContainer}>
                        {renderPermissionCheckbox(project.ProjectId, 'canView', 'View')}
                        {renderPermissionCheckbox(project.ProjectId, 'canCreate', 'Create')}
                        {renderPermissionCheckbox(project.ProjectId, 'canEdit', 'Edit')}
                        {renderPermissionCheckbox(project.ProjectId, 'canDelete', 'Delete')}
                        {renderPermissionCheckbox(project.ProjectId, 'canApprove', 'Approve')}
                      </View>
                    </View>
                  ))}
                </>
              )}

              <View style={styles.formButtons}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => {
                    setShowPermissionModal(false);
                    setSelectedProjectIds([]);
                    setSelectedProjects([]);
                    setEditingPermissions({});
                  }}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={() => selectedUser && updatePermissions(selectedUser.UserId)}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveButtonText}>✓ Update</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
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
    minWidth: 120,
    width: 120,
  },
  emailColumn: {
    flex: 0,
    minWidth: 150,
    width: 150,
  },
  roleColumn: {
    flex: 0,
    minWidth: 100,
    width: 100,
    alignItems: "center",
  },
  statusColumn: {
    flex: 0,
    minWidth: 100,
    width: 100,
    alignItems: "center",
  },
  actionsColumn: {
    flex: 0,
    minWidth: 220,
    width: 220,
    flexDirection: "row",
    justifyContent: "center",
    gap: 3,
    borderRightWidth: 0,
  },
  userName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
    textAlign: "center",
  },
  userEmail: {
    fontSize: 11,
    color: "#6b7280",
    textAlign: "center",
  },
  emailText: {
    fontSize: 12,
    color: "#374151",
    textAlign: "center",
  },
  roleText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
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
  activateButton: {
    borderColor: "#22c55e",
  },
  deactivateButton: {
    borderColor: "#ef4444",
  },
  permissionButton: {
    borderColor: "#8b5cf6",
  },
  detailsButtonText: {
    color: "#2563eb",
    fontSize: 9,
    fontWeight: "600",
  },
  activateButtonText: {
    color: "#16a34a",
    fontSize: 9,
    fontWeight: "600",
  },
  deactivateButtonText: {
    color: "#dc2626",
    fontSize: 9,
    fontWeight: "600",
  },
  permissionButtonText: {
    color: "#7c3aed",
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
  detailsModal: {
    width: "100%",
    maxWidth: 500,
    maxHeight: "90%",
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
  hintText: {
    fontSize: 12,
    color: "#6b7280",
    marginBottom: 8,
    fontStyle: "italic",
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
  roleSelectContainer: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap",
  },
  roleSelect: {
    flex: 1,
    minWidth: 80,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  selectedRole: {
    backgroundColor: "#000",
    borderColor: "#000",
  },
  roleSelectText: {
    color: "#374151",
    fontWeight: "600",
    fontSize: 12,
  },
  selectedRoleText: {
    color: "#fff",
  },
  projectSelectContainer: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap",
    marginTop: 4,
  },
  projectSelect: {
    flex: 1,
    minWidth: 120,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: "center",
    backgroundColor: "#fff",
    flexDirection: "row",
    justifyContent: "center",
  },
  selectedProject: {
    backgroundColor: "#000",
    borderColor: "#000",
  },
  projectSelectText: {
    color: "#374151",
    fontWeight: "500",
    fontSize: 12,
    textAlign: "center",
  },
  selectedProjectText: {
    color: "#fff",
  },
  checkMark: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "bold",
    marginLeft: 6,
  },
  projectPermissionSection: {
    marginTop: 12,
    padding: 12,
    backgroundColor: "#f8fafc",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  projectPermissionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 8,
  },
  permissionCheckboxContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  permissionCheckbox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minWidth: 70,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderColor: "#d1d5db",
    borderRadius: 4,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
  },
  checkboxChecked: {
    backgroundColor: "#000",
    borderColor: "#000",
  },
  checkboxMark: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "bold",
  },
  permissionCheckboxLabel: {
    fontSize: 13,
    color: "#374151",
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
  permissionItem: {
    marginTop: 8,
    padding: 10,
    backgroundColor: "#f8fafc",
    borderRadius: 6,
  },
  permissionProjectName: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
    marginBottom: 6,
  },
  permissionTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  permissionTag: {
    backgroundColor: "#e5e7eb",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  permissionTagText: {
    fontSize: 10,
    color: "#374151",
    fontWeight: "500",
  },
});

export default UserManagementScreen;