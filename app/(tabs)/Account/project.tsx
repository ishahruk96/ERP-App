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
import DateTimePicker from '@react-native-community/datetimepicker';

const API_BASE_URL = "http://erp.byteheart.com/api/account/projects";
const ORG_API_URL = "http://erp.byteheart.com/api/account/organizations";

const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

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
  Organization: Organization;
};

type FormData = {
  organizationID: number;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
};

const ProjectScreen = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [selectedOrg, setSelectedOrg] = useState<number | null>(null);
  const [startDateFilter, setStartDateFilter] = useState("");
  const [endDateFilter, setEndDateFilter] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const [formData, setFormData] = useState<FormData>({
    organizationID: 0,
    name: "",
    description: "",
    startDate: "",
    endDate: "",
    isActive: true,
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showOrgDropdown, setShowOrgDropdown] = useState(false);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);
  const [showFilterStartDatePicker, setShowFilterStartDatePicker] = useState(false);
  const [showFilterEndDatePicker, setShowFilterEndDatePicker] = useState(false);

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
  // GET ALL ORGANIZATIONS
  // ============================
  const getOrganizations = async () => {
    try {
      const response = await apiCall(ORG_API_URL, {
        method: "GET",
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log("Org API Error Response:", errorData);
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const data = await response.json();
      console.log("Organizations Data:", data);

      let orgData = [];
      if (Array.isArray(data)) {
        orgData = data;
      } else if (data.Data && Array.isArray(data.Data)) {
        orgData = data.Data;
      } else if (data.data && Array.isArray(data.data)) {
        orgData = data.data;
      }

      setOrganizations(orgData.filter((org: Organization) => org.IsActive));
    } catch (error) {
      console.log("Get Organizations Error:", error);
    }
  };

  // ============================
  // GET ALL PROJECTS
  // ============================
  const getProjects = async () => {
    try {
      setLoading(true);

      const response = await apiCall(API_BASE_URL, {
        method: "GET",
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log("API Error Response:", errorData);
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const data = await response.json();
      console.log("Projects Data:", data);

      let projectData = [];
      if (Array.isArray(data)) {
        projectData = data;
      } else if (data.Data && Array.isArray(data.Data)) {
        projectData = data.Data;
      } else if (data.data && Array.isArray(data.data)) {
        projectData = data.data;
      }

      setProjects(projectData);
      setPage(1);
    } catch (error) {
      console.log("Get Projects Error:", error);
      Alert.alert("Error", "Unable to load projects. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getProjects();
    getOrganizations();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([getProjects(), getOrganizations()]);
    setRefreshing(false);
  }, []);

  // ============================
  // GET PROJECT BY ID
  // ============================
  const getProjectById = async (id: number) => {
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
      console.log("Project Details:", data);
      
      let projectData = data;
      if (data.Data) {
        projectData = data.Data;
      }
      
      setSelectedProject(projectData);
      setShowDetails(true);
    } catch (error) {
      console.log("Get Project Details Error:", error);
      Alert.alert("Error", "Unable to load project details.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CREATE PROJECT
  // ============================
  const createProject = async () => {
    if (!formData.name.trim()) {
      Alert.alert("Validation", "Please enter Project Name.");
      return;
    }

    if (!formData.organizationID || formData.organizationID === 0) {
      Alert.alert("Validation", "Please select Organization.");
      return;
    }

    if (!formData.startDate) {
      Alert.alert("Validation", "Please select Start Date.");
      return;
    }

    if (!formData.endDate) {
      Alert.alert("Validation", "Please select End Date.");
      return;
    }

    try {
      setLoading(true);

      const body = {
        organizationID: formData.organizationID,
        name: formData.name.trim(),
        description: formData.description.trim(),
        startDate: formData.startDate,
        endDate: formData.endDate,
        isActive: true,
      };

      console.log("Create Body:", body);

      const response = await apiCall(API_BASE_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log("Create Error Response:", errorData);
        throw new Error(`HTTP Error: ${response.status}`);
      }

      Alert.alert("Success", "Project created successfully.");
      closeForm();
      await getProjects();
    } catch (error) {
      console.log("Create Project Error:", error);
      Alert.alert("Error", "Unable to create project. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // UPDATE PROJECT
  // ============================
  const updateProject = async () => {
    if (!editingId) return;

    if (!formData.name.trim()) {
      Alert.alert("Validation", "Please enter Project Name.");
      return;
    }

    if (!formData.organizationID || formData.organizationID === 0) {
      Alert.alert("Validation", "Please select Organization.");
      return;
    }

    if (!formData.startDate) {
      Alert.alert("Validation", "Please select Start Date.");
      return;
    }

    if (!formData.endDate) {
      Alert.alert("Validation", "Please select End Date.");
      return;
    }

    try {
      setLoading(true);

      const body = {
        projectID: editingId,
        organizationID: formData.organizationID,
        name: formData.name.trim(),
        description: formData.description.trim(),
        startDate: formData.startDate,
        endDate: formData.endDate,
        isActive: formData.isActive,
      };

      console.log("Update Body:", body);

      const response = await apiCall(`${API_BASE_URL}/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log("Update Error Response:", errorData);
        throw new Error(`HTTP Error: ${response.status}`);
      }

      Alert.alert("Success", "Project updated successfully.");
      closeForm();
      await getProjects();
    } catch (error) {
      console.log("Update Project Error:", error);
      Alert.alert("Error", "Unable to update project. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // DELETE PROJECT
  // ============================
  const deleteProject = (id: number) => {
    Alert.alert(
      "Delete Project",
      "Are you sure you want to delete this project?",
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
                throw new Error(`HTTP Error: ${response.status}`);
              }

              Alert.alert("Success", "Project deleted successfully.");
              await getProjects();
            } catch (error) {
              console.log("Delete Project Error:", error);
              Alert.alert("Error", "Unable to delete project.");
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
      organizationID: 0,
      name: "",
      description: "",
      startDate: "",
      endDate: "",
      isActive: true,
    });
    setShowForm(true);
  };

  const openEditForm = (item: Project) => {
    setEditingId(item.ProjectID);
    setFormData({
      organizationID: item.OrganizationID,
      name: item.Name,
      description: item.Description || "",
      startDate: item.StartDate,
      endDate: item.EndDate,
      isActive: item.IsActive,
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      organizationID: 0,
      name: "",
      description: "",
      startDate: "",
      endDate: "",
      isActive: true,
    });
  };

  // ============================
  // DATE FORMAT HELPERS
  // ============================
  const formatDate = (dateString: string) => {
    if (!dateString) return "-";
    try {
      const date = new Date(dateString);
      const day = String(date.getDate()).padStart(2, '0');
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const year = date.getFullYear();
      return `${day}-${month}-${year}`;
    } catch {
      return "-";
    }
  };

  const formatDateForInput = (dateString: string) => {
    if (!dateString) return "";
    try {
      const date = new Date(dateString);
      return date.toISOString().split('T')[0];
    } catch {
      return "";
    }
  };

  const handleDateChange = (event: any, selectedDate: Date | undefined, type: 'start' | 'end') => {
    if (type === 'start') {
      setShowStartDatePicker(false);
      if (selectedDate) {
        const isoString = selectedDate.toISOString();
        setFormData(prev => ({ ...prev, startDate: isoString }));
      }
    } else {
      setShowEndDatePicker(false);
      if (selectedDate) {
        const isoString = selectedDate.toISOString();
        setFormData(prev => ({ ...prev, endDate: isoString }));
      }
    }
  };

  const handleFilterDateChange = (event: any, selectedDate: Date | undefined, type: 'start' | 'end') => {
    if (type === 'start') {
      setShowFilterStartDatePicker(false);
      if (selectedDate) {
        setStartDateFilter(selectedDate.toISOString());
      }
    } else {
      setShowFilterEndDatePicker(false);
      if (selectedDate) {
        setEndDateFilter(selectedDate.toISOString());
      }
    }
  };

  // ============================
  // FILTER
  // ============================
  const filteredData = projects.filter((item) => {
    const searchText = search.toLowerCase();

    const matchesSearch =
      item.Name?.toLowerCase().includes(searchText) ||
      item.OrgName?.toLowerCase().includes(searchText);

    const matchesOrg = selectedOrg ? item.OrganizationID === selectedOrg : true;

    let matchesStartDate = true;
    if (startDateFilter) {
      const filterStart = new Date(startDateFilter);
      const itemStart = new Date(item.StartDate);
      matchesStartDate = itemStart >= filterStart;
    }

    let matchesEndDate = true;
    if (endDateFilter) {
      const filterEnd = new Date(endDateFilter);
      const itemEnd = new Date(item.EndDate);
      matchesEndDate = itemEnd <= filterEnd;
    }

    return matchesSearch && matchesOrg && matchesStartDate && matchesEndDate;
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
  // RENDER ITEM
  // ============================
 const renderItem = ({ item }: { item: Project }) => {
  return (
    <View style={styles.tableRow}>
      <View style={[styles.nameColumn, styles.columnBorder]}>
        <Text style={styles.projectName} numberOfLines={1}>
          {item.Name || "-"}
        </Text>
      </View>

      <View style={[styles.orgColumn, styles.columnBorder]}>
        <Text style={styles.orgText} numberOfLines={1}>
          {item.OrgName || "-"}
        </Text>
      </View>

      <View style={[styles.dateColumn, styles.columnBorder]}>
        <Text style={styles.dateText}>{formatDate(item.StartDate)}</Text>
      </View>

      <View style={[styles.dateColumn, styles.columnBorder]}>
        <Text style={styles.dateText}>{formatDate(item.EndDate)}</Text>
      </View>

      <View style={[styles.actionsColumn, styles.columnBorder]}>
        <TouchableOpacity
          style={[styles.actionButton, styles.detailsButton]}
          onPress={() => getProjectById(item.ProjectID)}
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
          onPress={() => deleteProject(item.ProjectID)}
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
          <Text style={styles.title}>PROJECTS</Text>
          <Text style={styles.subtitle}>Manage projects</Text>
        </View>

        <TouchableOpacity style={styles.newButton} onPress={openCreateForm}>
          <Text style={styles.newButtonText}>+ ADD</Text>
        </TouchableOpacity>
      </View>

      {/* FILTER */}
      <View style={styles.filterContainer}>
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Organization</Text>
          <View style={styles.dropdownContainer}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => {
                setShowOrgDropdown(!showOrgDropdown);
                setShowPageSizeDropdown(false);
              }}
            >
              <Text style={styles.dropdownText}>
                {selectedOrg 
                  ? organizations.find(o => o.OrganizationID === selectedOrg)?.Name || "Select Organization"
                  : "All Organizations"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            
            {showOrgDropdown && (
              <View style={styles.dropdownMenu}>
                <TouchableOpacity
                  style={styles.dropdownItem}
                  onPress={() => {
                    setSelectedOrg(null);
                    setPage(1);
                    setShowOrgDropdown(false);
                  }}
                >
                  <Text style={[styles.dropdownItemText, !selectedOrg && styles.dropdownItemActive]}>
                    All Organizations
                  </Text>
                </TouchableOpacity>
                {organizations.map((org) => (
                  <TouchableOpacity
                    key={org.OrganizationID}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setSelectedOrg(org.OrganizationID);
                      setPage(1);
                      setShowOrgDropdown(false);
                    }}
                  >
                    <Text style={[
                      styles.dropdownItemText,
                      selectedOrg === org.OrganizationID && styles.dropdownItemActive
                    ]}>
                      {org.Name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Start Date</Text>
          <TouchableOpacity
            style={styles.filterDateInput}
            onPress={() => setShowFilterStartDatePicker(true)}
          >
            <Text style={[styles.filterDateText, !startDateFilter && styles.placeholderText]}>
              {startDateFilter ? formatDate(startDateFilter) : "mm/dd/yyyy"}
            </Text>
          </TouchableOpacity>
          {showFilterStartDatePicker && (
            <DateTimePicker
              value={startDateFilter ? new Date(startDateFilter) : new Date()}
              mode="date"
              display="default"
              onChange={(event, date) => handleFilterDateChange(event, date, 'start')}
            />
          )}
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>End Date</Text>
          <TouchableOpacity
            style={styles.filterDateInput}
            onPress={() => setShowFilterEndDatePicker(true)}
          >
            <Text style={[styles.filterDateText, !endDateFilter && styles.placeholderText]}>
              {endDateFilter ? formatDate(endDateFilter) : "mm/dd/yyyy"}
            </Text>
          </TouchableOpacity>
          {showFilterEndDatePicker && (
            <DateTimePicker
              value={endDateFilter ? new Date(endDateFilter) : new Date()}
              mode="date"
              display="default"
              onChange={(event, date) => handleFilterDateChange(event, date, 'end')}
            />
          )}
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Search Project</Text>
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
            setSelectedOrg(null);
            setStartDateFilter("");
            setEndDateFilter("");
            setPage(1);
            setShowOrgDropdown(false);
            setShowPageSizeDropdown(false);
          }}
        >
          <Text style={styles.resetButtonText}>Reset Filters</Text>
        </TouchableOpacity>
      </View>

      {/* LIST */}
<View style={styles.listContainer}>
  {/* Table Header */}
  <ScrollView horizontal showsHorizontalScrollIndicator={true}>
    <View style={styles.tableWrapper}>
      <View style={styles.tableHeader}>
        <Text style={[styles.headerText, styles.nameColumn, styles.columnBorder]}>NAME</Text>
        <Text style={[styles.headerText, styles.orgColumn, styles.columnBorder]}>ORGANIZATION</Text>
        <Text style={[styles.headerText, styles.dateColumn, styles.columnBorder]}>START DATE</Text>
        <Text style={[styles.headerText, styles.dateColumn, styles.columnBorder]}>END DATE</Text>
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
          keyExtractor={(item) => item.ProjectID.toString()}
          renderItem={renderItem}
          horizontal={false}
          showsHorizontalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No projects found.</Text>
            </View>
          }
          contentContainerStyle={styles.flatListContent}
        />
      )}
    </View>
  </ScrollView>

  {/* PAGINATION */}
  {filteredData.length > 0 && (
    <View style={styles.pagination}>
      {/* ... pagination code remains same ... */}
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
                    {editingId ? "Edit Project" : "Add New Project"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingId
                      ? "Update project information"
                      : "Add a new project to the system"}
                  </Text>
                </View>
                <TouchableOpacity onPress={closeForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Organization *</Text>
              <View style={styles.dropdownContainer}>
                <TouchableOpacity
                  style={[styles.dropdownSelector, styles.formDropdown]}
                  onPress={() => setShowOrgDropdown(!showOrgDropdown)}
                >
                  <Text style={[styles.dropdownText, !formData.organizationID && styles.placeholderText]}>
                    {formData.organizationID 
                      ? organizations.find(o => o.OrganizationID === formData.organizationID)?.Name || "Select Organization"
                      : "Select Organization"}
                  </Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                
                {showOrgDropdown && (
                  <View style={[styles.dropdownMenu, styles.formDropdownMenu]}>
                    {organizations.map((org) => (
                      <TouchableOpacity
                        key={org.OrganizationID}
                        style={styles.dropdownItem}
                        onPress={() => {
                          setFormData(prev => ({ ...prev, organizationID: org.OrganizationID }));
                          setShowOrgDropdown(false);
                        }}
                      >
                        <Text style={[
                          styles.dropdownItemText,
                          formData.organizationID === org.OrganizationID && styles.dropdownItemActive
                        ]}>
                          {org.Name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              <Text style={styles.inputLabel}>Project Name *</Text>
              <TextInput
                value={formData.name}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, name: text }))
                }
                placeholder="Enter project name"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />

              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                value={formData.description}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, description: text }))
                }
                placeholder="Enter a brief description"
                placeholderTextColor="#9ca3af"
                multiline
                numberOfLines={5}
                textAlignVertical="top"
                style={[styles.input, styles.textArea]}
              />

              <Text style={styles.inputLabel}>Start Date *</Text>
              <TouchableOpacity
                style={styles.dateInput}
                onPress={() => setShowStartDatePicker(true)}
              >
                <Text style={[styles.dateInputText, !formData.startDate && styles.placeholderText]}>
                  {formData.startDate ? formatDate(formData.startDate) : "mm/dd/yyyy"}
                </Text>
                <Text style={styles.dateArrow}>📅</Text>
              </TouchableOpacity>
              {showStartDatePicker && (
                <DateTimePicker
                  value={formData.startDate ? new Date(formData.startDate) : new Date()}
                  mode="date"
                  display="default"
                  onChange={(event, date) => handleDateChange(event, date, 'start')}
                />
              )}

              <Text style={styles.inputLabel}>End Date *</Text>
              <TouchableOpacity
                style={styles.dateInput}
                onPress={() => setShowEndDatePicker(true)}
              >
                <Text style={[styles.dateInputText, !formData.endDate && styles.placeholderText]}>
                  {formData.endDate ? formatDate(formData.endDate) : "mm/dd/yyyy"}
                </Text>
                <Text style={styles.dateArrow}>📅</Text>
              </TouchableOpacity>
              {showEndDatePicker && (
                <DateTimePicker
                  value={formData.endDate ? new Date(formData.endDate) : new Date()}
                  mode="date"
                  display="default"
                  onChange={(event, date) => handleDateChange(event, date, 'end')}
                />
              )}

              <View style={styles.formButtons}>
                <TouchableOpacity style={styles.cancelButton} onPress={closeForm}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={editingId ? updateProject : createProject}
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
              <Text style={styles.modalTitle}>Project Details</Text>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedProject && (
              <View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Project Name</Text>
                  <Text style={styles.detailValue}>{selectedProject.Name}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Organization</Text>
                  <Text style={styles.detailValue}>{selectedProject.OrgName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Description</Text>
                  <Text style={styles.detailValue}>
                    {selectedProject.Description || "-"}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Start Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(selectedProject.StartDate)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>End Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(selectedProject.EndDate)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <View style={[
                    styles.statusBadge,
                    selectedProject.IsActive ? styles.activeBadge : styles.inactiveBadge
                  ]}>
                    <Text style={[
                      styles.statusText,
                      selectedProject.IsActive ? styles.activeText : styles.inactiveText
                    ]}>
                      {selectedProject.IsActive ? "Active" : "Inactive"}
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
    position: 'relative',
    zIndex: 1000,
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
  formDropdown: {
    marginBottom: 8,
  },
  formDropdownMenu: {
    top: 42,
  },
  filterDateInput: {
    height: 42,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    paddingHorizontal: 10,
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  filterDateText: {
    fontSize: 14,
    color: "#111827",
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
  paddingHorizontal: 8,
  paddingVertical: 5,
},
orgColumn: {
  flex: 0,
  minWidth: 180,
  width: 180,
  paddingHorizontal: 8,
  paddingVertical: 5,
},
dateColumn: {
  flex: 0,
  minWidth: 120,
  width: 120,
  paddingHorizontal: 8,
  paddingVertical: 5,
},
actionsColumn: {
  flex: 0,
  minWidth: 200,
  width: 200,
  flexDirection: "row",
  justifyContent: "center",
  gap: 3,
  borderRightWidth: 0,
  paddingHorizontal: 8,
  paddingVertical: 5,
},
  projectName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
    textAlign: "center",
  },
  orgText: {
    fontSize: 12,
    color: "#374151",
    textAlign: "center",
  },
  dateText: {
    fontSize: 12,
    color: "#374151",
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
  dateInput: {
    minHeight: 44,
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
  dateInputText: {
    fontSize: 14,
    color: "#111827",
  },
  dateArrow: {
    fontSize: 16,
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
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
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
    fontSize: 12,
    fontWeight: "600",
  },
  activeText: {
    color: "#16a34a",
  },
  inactiveText: {
    color: "#dc2626",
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
  // Add these new styles:
tableWrapper: {
  minWidth: 700,
  width: '100%',
},
flatListContent: {
  flexGrow: 1,
},
});

export default ProjectScreen;