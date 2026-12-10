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
  Platform,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const API_BASE_URL = "http://erp.byteheart.com/api/hr/applicants";
const JOB_API_URL = "http://erp.byteheart.com/api/hr/job-postings";
const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

type JobPosting = {
  JobPostingID: number;
  Title: string;
  DepartmentID: number;
  PostedDate: string;
  ExpiredDate: string;
  Description: string;
  IsActive: boolean;
  DepartmentName: string;
};

type Applicant = {
  ApplicantID: number;
  ApplicantName: string;
  Phone: string;
  Email: string;
  AppliedDate: string;
  JobPostingID: number;
  Status: string;
  CVPath: string;
  JobTitle: string;
  ApplicantCode: string;
};

type FormData = {
  applicantName: string;
  phone: string;
  email: string;
  appliedDate: Date;
  jobPostingID: number;
  status: string;
  cvFileName: string;
};

const STATUS_OPTIONS = [
  { label: "Applied", value: "Applied" },
  { label: "Under Review", value: "Under Review" },
  { label: "Shortlisted", value: "Shortlisted" },
  { label: "Interviewed", value: "Interviewed" },
  { label: "Rejected", value: "Rejected" },
  { label: "Hired", value: "Hired" },
];

const ApplicantScreen = () => {
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [jobPostings, setJobPostings] = useState<JobPosting[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [jobLoading, setJobLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [jobFilter, setJobFilter] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("");

  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showCVModal, setShowCVModal] = useState(false);
  const [cvInputText, setCvInputText] = useState("");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedApplicant, setSelectedApplicant] = useState<Applicant | null>(null);

  const [formData, setFormData] = useState<FormData>({
    applicantName: "",
    phone: "",
    email: "",
    appliedDate: new Date(),
    jobPostingID: 0,
    status: "Applied",
    cvFileName: "",
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Dropdown states
  const [showJobDropdown, setShowJobDropdown] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showFilterJobDropdown, setShowFilterJobDropdown] = useState(false);
  const [showFilterStatusDropdown, setShowFilterStatusDropdown] = useState(false);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);
  const [jobSearch, setJobSearch] = useState("");
  const [filterJobSearch, setFilterJobSearch] = useState("");

  const PAGE_SIZE_OPTIONS = [10, 30, 50];
  const FILTER_STATUS_OPTIONS = [
    { label: "All Status", value: "" },
    ...STATUS_OPTIONS,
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

  const getHeaders = async () => {
    const token = await getToken();
    if (!token) throw new Error("No token found");
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  };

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
  // GET ALL APPLICANTS
  // ============================
  const getApplicants = async () => {
    try {
      setLoading(true);
      const response = await apiCall(API_BASE_URL, { method: "GET" });
      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const data = await response.json();
      let applicantData = [];
      if (Array.isArray(data)) applicantData = data;
      else if (data.Data && Array.isArray(data.Data)) applicantData = data.Data;
      else if (data.data && Array.isArray(data.data)) applicantData = data.data;

      applicantData.sort((a: Applicant, b: Applicant) => {
        return b.ApplicantID - a.ApplicantID;
      });

      setApplicants(applicantData);
      setPage(1);
    } catch (error) {
      console.log("Get Applicants Error:", error);
      Alert.alert("Error", "Unable to load applicants.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // GET JOB POSTINGS - FIXED
  // ============================
  const getJobPostings = async () => {
    try {
      setJobLoading(true);
      console.log("Fetching job postings from:", JOB_API_URL);
      
      const token = await getToken();
      console.log("Token available:", token ? "Yes" : "No");
      
      if (!token) {
        console.error("No token found for job postings API");
        Alert.alert("Authentication Error", "Please login again.");
        setJobLoading(false);
        return;
      }
      
      const response = await fetch(JOB_API_URL, {
        method: "GET",
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      
      console.log("Job API Response Status:", response.status);
      
      if (response.status === 401) {
        const newToken = await refreshToken();
        if (newToken) {
          const retryResponse = await fetch(JOB_API_URL, {
            method: "GET",
            headers: {
              'Authorization': `Bearer ${newToken}`,
              'Content-Type': 'application/json',
            },
          });
          
          if (retryResponse.ok) {
            const retryData = await retryResponse.json();
            console.log("Retry response received");
            const jobs = processJobData(retryData);
            if (jobs) {
              setJobPostings(jobs);
            }
            setJobLoading(false);
            return;
          }
        }
        Alert.alert("Session Expired", "Please login again.");
        setJobLoading(false);
        return;
      }
      
      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const data = await response.json();
      console.log("Job API Response received");
      const jobs = processJobData(data);
      if (jobs) {
        setJobPostings(jobs);
      }
      
    } catch (error) {
      console.log("Get Job Postings Error:", error);
      Alert.alert("Error", "Unable to load job postings.");
    } finally {
      setJobLoading(false);
    }
  };

  // ============================
  // PROCESS JOB DATA
  // ============================
  const processJobData = (data: any): JobPosting[] | null => {
    console.log("Processing job data...");
    let jobData: any[] = [];
    
    if (Array.isArray(data)) {
      jobData = data;
    } else if (data.Data && Array.isArray(data.Data)) {
      jobData = data.Data;
    } else if (data.data && Array.isArray(data.data)) {
      jobData = data.data;
    } else if (data.result && Array.isArray(data.result)) {
      jobData = data.result;
    } else if (data.jobPostings && Array.isArray(data.jobPostings)) {
      jobData = data.jobPostings;
    } else if (data.items && Array.isArray(data.items)) {
      jobData = data.items;
    } else if (data.list && Array.isArray(data.list)) {
      jobData = data.list;
    } else if (data.records && Array.isArray(data.records)) {
      jobData = data.records;
    } else {
      for (const key in data) {
        if (Array.isArray(data[key])) {
          jobData = data[key];
          console.log(`Found array in key: ${key}`);
          break;
        }
      }
    }

    console.log("Raw Job Data Count:", jobData.length);
    
    if (jobData.length === 0) {
      console.warn("No job data found in response");
      return null;
    }
    
    if (jobData.length > 0) {
      console.log("First job structure:", JSON.stringify(jobData[0], null, 2));
    }
    
    const mappedJobs: JobPosting[] = jobData.map((j: any) => {
      const jobId = j.JobID || j.JobPostingID || j.jobPostingID || j.id || 0;
      const title = j.Title || j.title || j.jobTitle || j.JobTitle || "Untitled";
      
      return {
        JobPostingID: jobId,
        Title: title,
        DepartmentID: j.DepartmentID || j.departmentID || 0,
        PostedDate: j.PostedDate || j.postedDate || j.createdAt || new Date().toISOString(),
        ExpiredDate: j.ExpiredDate || j.expiredDate || "",
        Description: j.Description || j.description || "",
        IsActive: j.Status === null || j.Status === "Active" || j.Status === undefined || j.IsActive !== false,
        DepartmentName: j.DepartmentName || j.departmentName || j.department || "",
      };
    });
    
    console.log("Mapped Jobs:", mappedJobs.map((j: JobPosting) => ({ id: j.JobPostingID, title: j.Title })));
    
    const activeJobs = mappedJobs.filter((j: JobPosting) => j.IsActive === true);
    
    console.log("Active Jobs Count:", activeJobs.length);
    console.log("Active Job Titles:", activeJobs.map((j: JobPosting) => j.Title).join(", "));
    
    return activeJobs;
  };

  useEffect(() => {
    getApplicants();
    getJobPostings();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([getApplicants(), getJobPostings()]);
    setRefreshing(false);
  }, []);

  // ============================
  // GET APPLICANT BY ID
  // ============================
  const getApplicantById = async (id: number) => {
    try {
      setLoading(true);
      const response = await apiCall(`${API_BASE_URL}/${id}`, { method: "GET" });
      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const data = await response.json();
      let applicantData = data;
      if (data.Data) applicantData = data.Data;

      setSelectedApplicant(applicantData);
      setShowDetails(true);
    } catch (error) {
      console.log("Get Applicant Details Error:", error);
      Alert.alert("Error", "Unable to load applicant details.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CV PICKER
  // ============================
  const pickCV = () => {
    setCvInputText("");
    setShowCVModal(true);
  };

  // ============================
  // CREATE APPLICANT - FIXED
  // ============================
  const createApplicant = async () => {
    if (!formData.applicantName.trim()) {
      Alert.alert("Validation", "Applicant Name is required.");
      return;
    }
    if (!formData.phone.trim()) {
      Alert.alert("Validation", "Phone number is required.");
      return;
    }
    if (!formData.email.trim()) {
      Alert.alert("Validation", "Email address is required.");
      return;
    }
    if (!formData.jobPostingID || formData.jobPostingID === 0) {
      Alert.alert("Validation", "Please select a Job Position.");
      return;
    }
    if (!formData.status) {
      Alert.alert("Validation", "Please select a Status.");
      return;
    }
    if (!formData.cvFileName.trim()) {
      Alert.alert("Validation", "Please add a CV.");
      return;
    }

    try {
      setLoading(true);

      // API format - using jobID and resumePath
      const body = {
        jobID: formData.jobPostingID,
        applicantName: formData.applicantName.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        resumePath: formData.cvFileName.trim(),
        status: formData.status,
      };

      console.log("Creating applicant with body:", body);

      const response = await apiCall(API_BASE_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log("Create Error Response:", errorData);
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const result = await response.json();
      console.log("Create Success:", result);

      Alert.alert("Success", "Applicant created successfully.");
      closeForm();
      await getApplicants();
    } catch (error) {
      console.log("Create Applicant Error:", error);
      Alert.alert("Error", "Unable to create applicant.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // UPDATE APPLICANT - FIXED
  // ============================
  const updateApplicant = async () => {
    if (!editingId) return;
    if (!formData.applicantName.trim()) {
      Alert.alert("Validation", "Applicant Name is required.");
      return;
    }
    if (!formData.phone.trim()) {
      Alert.alert("Validation", "Phone number is required.");
      return;
    }
    if (!formData.email.trim()) {
      Alert.alert("Validation", "Email address is required.");
      return;
    }
    if (!formData.jobPostingID || formData.jobPostingID === 0) {
      Alert.alert("Validation", "Please select a Job Position.");
      return;
    }
    if (!formData.status) {
      Alert.alert("Validation", "Please select a Status.");
      return;
    }

    try {
      setLoading(true);

      const body = {
        jobID: formData.jobPostingID,
        applicantName: formData.applicantName.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        resumePath: formData.cvFileName.trim() || undefined,
        status: formData.status,
      };

      console.log("Updating applicant with body:", body);

      const response = await apiCall(`${API_BASE_URL}/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.log("Update Error Response:", errorData);
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const result = await response.json();
      console.log("Update Success:", result);

      Alert.alert("Success", "Applicant updated successfully.");
      closeForm();
      await getApplicants();
    } catch (error) {
      console.log("Update Applicant Error:", error);
      Alert.alert("Error", "Unable to update applicant.");
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // DELETE APPLICANT
  // ============================
  const deleteApplicant = (id: number) => {
    Alert.alert("Delete Applicant", "Are you sure you want to delete this applicant?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setLoading(true);
            const response = await apiCall(`${API_BASE_URL}/${id}`, { method: "DELETE" });
            if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

            Alert.alert("Success", "Applicant deleted successfully.");
            await getApplicants();
          } catch (error) {
            console.log("Delete Applicant Error:", error);
            Alert.alert("Error", "Unable to delete applicant.");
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
      applicantName: "",
      phone: "",
      email: "",
      appliedDate: new Date(),
      jobPostingID: 0,
      status: "Applied",
      cvFileName: "",
    });
    setJobSearch("");
    setShowJobDropdown(false);
    setShowForm(true);
  };

  const openEditForm = (item: Applicant) => {
    setEditingId(item.ApplicantID);
    setFormData({
      applicantName: item.ApplicantName,
      phone: item.Phone,
      email: item.Email,
      appliedDate: new Date(item.AppliedDate),
      jobPostingID: item.JobPostingID,
      status: item.Status,
      cvFileName: "",
    });
    setJobSearch("");
    setShowJobDropdown(false);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      applicantName: "",
      phone: "",
      email: "",
      appliedDate: new Date(),
      jobPostingID: 0,
      status: "Applied",
      cvFileName: "",
    });
    setShowJobDropdown(false);
    setShowStatusDropdown(false);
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
  const filteredData = applicants.filter((item) => {
    const searchText = search.toLowerCase();
    const matchesSearch = 
      item.ApplicantCode?.toLowerCase().includes(searchText) ||
      item.ApplicantName?.toLowerCase().includes(searchText) ||
      item.Email?.toLowerCase().includes(searchText) ||
      item.Phone?.includes(searchText);

    const matchesJob = jobFilter ? item.JobPostingID === jobFilter : true;
    const matchesStatus = statusFilter ? item.Status === statusFilter : true;

    return matchesSearch && matchesJob && matchesStatus;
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

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'Applied': return '#3b82f6';
      case 'Under Review': return '#8b5cf6';
      case 'Shortlisted': return '#22c55e';
      case 'Interviewed': return '#f59e0b';
      case 'Rejected': return '#ef4444';
      case 'Hired': return '#10b981';
      default: return '#6b7280';
    }
  };

  // ============================
  // RENDER ITEM
  // ============================
  const renderItem = ({ item, index }: { item: Applicant; index: number }) => {
    const serialNumber = (page - 1) * pageSize + index + 1;
    
    return (
      <View style={styles.tableRow}>
        <View style={[styles.idColumn, styles.columnBorder]}>
          <Text style={styles.idText}>{item.ApplicantCode || `APP-${String(item.ApplicantID).padStart(3, '0')}`}</Text>
        </View>

        <View style={[styles.nameColumn, styles.columnBorder]}>
          <Text style={styles.nameText} numberOfLines={1}>
            {item.ApplicantName || "-"}
          </Text>
        </View>

        <View style={[styles.emailColumn, styles.columnBorder]}>
          <Text style={styles.emailText} numberOfLines={1}>
            {item.Email || "-"}
          </Text>
        </View>

        <View style={[styles.phoneColumn, styles.columnBorder]}>
          <Text style={styles.phoneText} numberOfLines={1}>
            {item.Phone || "-"}
          </Text>
        </View>

        <View style={[styles.jobColumn, styles.columnBorder]}>
          <Text style={styles.jobText} numberOfLines={2}>
            {item.JobTitle || "-"}
          </Text>
        </View>

        <View style={[styles.cvColumn, styles.columnBorder]}>
          <TouchableOpacity
            style={styles.downloadButton}
            onPress={() => Alert.alert("Download", "CV download will start.")}
          >
            <Text style={styles.downloadButtonText}>Download</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.statusColumn, styles.columnBorder]}>
          <View style={[
            styles.statusBadge,
            { backgroundColor: getStatusColor(item.Status) + '20' }
          ]}>
            <Text style={[
              styles.statusText,
              { color: getStatusColor(item.Status) }
            ]}>
              {item.Status}
            </Text>
          </View>
        </View>

        <View style={[styles.actionsColumn, styles.columnBorder]}>
          <TouchableOpacity
            style={[styles.actionButton, styles.detailsButton]}
            onPress={() => getApplicantById(item.ApplicantID)}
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
            onPress={() => deleteApplicant(item.ApplicantID)}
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
          <Text style={styles.title}>APPLICANT LIST</Text>
          <Text style={styles.subtitle}>Manage applicants</Text>
        </View>
        <TouchableOpacity style={styles.newButton} onPress={openCreateForm}>
          <Text style={styles.newButtonText}>+ NEW APPLICANT</Text>
        </TouchableOpacity>
      </View>

      {/* FILTER */}
      <View style={styles.filterContainer}>
        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Search Applicant</Text>
          <TextInput
            value={search}
            onChangeText={(text) => {
              setSearch(text);
              setPage(1);
            }}
            placeholder="ID, Name, Email, or Phone"
            placeholderTextColor="#9ca3af"
            style={styles.searchInput}
          />
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Job Position</Text>
          <View style={[styles.dropdownContainer, { zIndex: 10 }]}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => setShowFilterJobDropdown(!showFilterJobDropdown)}
            >
              <Text style={styles.dropdownText}>
                {jobFilter
                  ? jobPostings.find(j => j.JobPostingID === jobFilter)?.Title || "All"
                  : "All"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            {showFilterJobDropdown && (
              <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                <TextInput
                  value={filterJobSearch}
                  onChangeText={setFilterJobSearch}
                  placeholder="Search jobs..."
                  placeholderTextColor="#9ca3af"
                  style={styles.dropdownSearchInput}
                />
                {jobLoading ? (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator size="small" color="#000" />
                    <Text style={styles.loadingText}>Loading jobs...</Text>
                  </View>
                ) : (
                  <ScrollView 
                    style={styles.dropdownScrollView}
                    showsVerticalScrollIndicator={true}
                    nestedScrollEnabled={true}
                  >
                    {[{ JobPostingID: null, Title: "All" }, ...jobPostings]
                      .filter(j => j.Title.toLowerCase().includes(filterJobSearch.toLowerCase()))
                      .map((item) => (
                        <TouchableOpacity
                          key={item.JobPostingID === null ? "all-jobs" : `job-${item.JobPostingID}`}
                          style={[
                            styles.dropdownItem,
                            jobFilter === item.JobPostingID && styles.dropdownItemSelected
                          ]}
                          onPress={() => {
                            setJobFilter(item.JobPostingID);
                            setPage(1);
                            setShowFilterJobDropdown(false);
                            setFilterJobSearch("");
                          }}
                        >
                          <Text style={[
                            styles.dropdownItemText,
                            jobFilter === item.JobPostingID && styles.dropdownItemActive
                          ]}>
                            {item.Title}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    {[{ JobPostingID: null, Title: "All" }, ...jobPostings]
                      .filter(j => j.Title.toLowerCase().includes(filterJobSearch.toLowerCase())).length === 0 && (
                      <View style={styles.dropdownItem}>
                        <Text style={[styles.dropdownItemText, styles.noResultsText]}>
                          No job positions found
                        </Text>
                      </View>
                    )}
                  </ScrollView>
                )}
              </View>
            )}
          </View>
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Status</Text>
          <View style={[styles.dropdownContainer, { zIndex: 10 }]}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => setShowFilterStatusDropdown(!showFilterStatusDropdown)}
            >
              <Text style={styles.dropdownText}>
                {FILTER_STATUS_OPTIONS.find(s => s.value === statusFilter)?.label || "All Status"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            {showFilterStatusDropdown && (
              <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                <ScrollView
                  style={styles.dropdownScrollView}
                  showsVerticalScrollIndicator={true}
                  nestedScrollEnabled={true}
                >
                  {FILTER_STATUS_OPTIONS.map((item) => (
                    <TouchableOpacity
                      key={`filter-status-${item.value || 'all'}`}
                      style={[
                        styles.dropdownItem,
                        statusFilter === item.value && styles.dropdownItemSelected
                      ]}
                      onPress={() => {
                        setStatusFilter(item.value);
                        setPage(1);
                        setShowFilterStatusDropdown(false);
                      }}
                    >
                      <Text style={[
                        styles.dropdownItemText,
                        statusFilter === item.value && styles.dropdownItemActive
                      ]}>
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
            setJobFilter(null);
            setStatusFilter("");
            setPage(1);
            setShowFilterJobDropdown(false);
            setShowFilterStatusDropdown(false);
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
              <Text style={[styles.headerText, styles.idColumn, styles.columnBorder]}>APPLICANT ID</Text>
              <Text style={[styles.headerText, styles.nameColumn, styles.columnBorder]}>APPLICANT NAME</Text>
              <Text style={[styles.headerText, styles.emailColumn, styles.columnBorder]}>EMAIL</Text>
              <Text style={[styles.headerText, styles.phoneColumn, styles.columnBorder]}>PHONE</Text>
              <Text style={[styles.headerText, styles.jobColumn, styles.columnBorder]}>JOB POSITION</Text>
              <Text style={[styles.headerText, styles.cvColumn, styles.columnBorder]}>CV</Text>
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
                keyExtractor={(item) => item.ApplicantID.toString()}
                renderItem={renderItem}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No applicants found.</Text>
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
            <ScrollView
              style={styles.modalScrollContainer}
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled={true}
            >
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>
                    {editingId ? "Edit Applicant" : "Create Applicant"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingId ? "Update applicant information" : "Add new applicant information"}
                  </Text>
                </View>
                <TouchableOpacity onPress={closeForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.sectionTitle}>Personal Information</Text>

              {/* Applicant Name */}
              <Text style={styles.inputLabel}>Applicant Name *</Text>
              <TextInput
                value={formData.applicantName}
                onChangeText={(text) =>
                  setFormData(prev => ({ ...prev, applicantName: text }))
                }
                placeholder="Enter applicant name"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />
              {!formData.applicantName.trim() && (
                <Text style={styles.errorText}>☑ Applicant name is required</Text>
              )}

              {/* Phone */}
              <Text style={styles.inputLabel}>Phone *</Text>
              <TextInput
                value={formData.phone}
                onChangeText={(text) =>
                  setFormData(prev => ({ ...prev, phone: text }))
                }
                placeholder="Enter phone number"
                placeholderTextColor="#9ca3af"
                keyboardType="phone-pad"
                style={styles.input}
              />
              {!formData.phone.trim() && (
                <Text style={styles.errorText}>☑ Phone number is required</Text>
              )}

              {/* Email */}
              <Text style={styles.inputLabel}>Email *</Text>
              <TextInput
                value={formData.email}
                onChangeText={(text) =>
                  setFormData(prev => ({ ...prev, email: text }))
                }
                placeholder="Enter email address"
                placeholderTextColor="#9ca3af"
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.input}
              />
              {!formData.email.trim() && (
                <Text style={styles.errorText}>☑ Email address is required</Text>
              )}

              <Text style={[styles.sectionTitle, { marginTop: 16 }]}>Job Information</Text>

              {/* Job Position */}
              <Text style={styles.inputLabel}>Job Position *</Text>
              <View style={[styles.dropdownContainer, { zIndex: 500 }]}>
                <TouchableOpacity
                  style={[styles.dropdownSelector, styles.formDropdown]}
                  onPress={() => {
                    setShowJobDropdown(!showJobDropdown);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.dropdownText, !formData.jobPostingID && styles.placeholderText]}>
                    {formData.jobPostingID
                      ? jobPostings.find(j => j.JobPostingID === formData.jobPostingID)?.Title || "Select a job position"
                      : "Select a job position"}
                  </Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                {showJobDropdown && (
                  <View style={[styles.dropdownMenu, styles.formDropdownMenu, styles.dropdownWithSearch]}>
                    <TextInput
                      value={jobSearch}
                      onChangeText={setJobSearch}
                      placeholder="Search jobs..."
                      placeholderTextColor="#9ca3af"
                      style={styles.dropdownSearchInput}
                    />
                    {jobLoading ? (
                      <View style={styles.loadingContainer}>
                        <ActivityIndicator size="small" color="#000" />
                        <Text style={styles.loadingText}>Loading jobs...</Text>
                      </View>
                    ) : (
                      <ScrollView
                        style={styles.dropdownScrollView}
                        showsVerticalScrollIndicator={true}
                        nestedScrollEnabled={true}
                      >
                        {jobPostings
                          .filter(j => j.Title.toLowerCase().includes(jobSearch.toLowerCase()))
                          .map((item) => (
                            <TouchableOpacity
                              key={`form-job-${item.JobPostingID}`}
                              style={[
                                styles.dropdownItem,
                                formData.jobPostingID === item.JobPostingID && styles.dropdownItemSelected
                              ]}
                              onPress={() => {
                                setFormData(prev => ({ ...prev, jobPostingID: item.JobPostingID }));
                                setShowJobDropdown(false);
                                setJobSearch("");
                              }}
                              activeOpacity={0.7}
                            >
                              <Text style={[
                                styles.dropdownItemText,
                                formData.jobPostingID === item.JobPostingID && styles.dropdownItemActive
                              ]}>
                                {item.Title}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        {jobPostings.filter(j => j.Title.toLowerCase().includes(jobSearch.toLowerCase())).length === 0 && (
                          <View style={styles.dropdownItem}>
                            <Text style={[styles.dropdownItemText, styles.noResultsText]}>
                              No job positions found
                            </Text>
                          </View>
                        )}
                      </ScrollView>
                    )}
                  </View>
                )}
              </View>

              {/* Status */}
              <Text style={styles.inputLabel}>Status *</Text>
              <View style={[styles.dropdownContainer, { zIndex: 400 }]}>
                <TouchableOpacity
                  style={[styles.dropdownSelector, styles.formDropdown]}
                  onPress={() => {
                    setShowStatusDropdown(!showStatusDropdown);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.dropdownText, !formData.status && styles.placeholderText]}>
                    {formData.status || "Select status"}
                  </Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                {showStatusDropdown && (
                  <View style={[styles.dropdownMenu, styles.formDropdownMenu]}>
                    <ScrollView
                      style={styles.dropdownScrollView}
                      showsVerticalScrollIndicator={true}
                      nestedScrollEnabled={true}
                    >
                      {STATUS_OPTIONS.map((item) => (
                        <TouchableOpacity
                          key={`form-status-${item.value}`}
                          style={[
                            styles.dropdownItem,
                            formData.status === item.value && styles.dropdownItemSelected
                          ]}
                          onPress={() => {
                            setFormData(prev => ({ ...prev, status: item.value }));
                            setShowStatusDropdown(false);
                          }}
                          activeOpacity={0.7}
                        >
                          <Text style={[
                            styles.dropdownItemText,
                            formData.status === item.value && styles.dropdownItemActive
                          ]}>
                            {item.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* CV Upload */}
              <Text style={styles.inputLabel}>Resume/CV *</Text>
              <TouchableOpacity
                style={styles.filePickerButton}
                onPress={pickCV}
              >
                <Text style={styles.filePickerText}>Add CV</Text>
              </TouchableOpacity>
              <Text style={styles.fileNameText}>
                {formData.cvFileName || "No CV added"}
              </Text>
              <Text style={styles.fileInfoText}>
                Enter CV file name (e.g., resume.pdf)
              </Text>

              <View style={styles.formButtons}>
                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={editingId ? updateApplicant : createApplicant}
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

      {/* CV INPUT MODAL */}
      <Modal
        visible={showCVModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowCVModal(false);
          setCvInputText("");
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.cvInputModal}>
            <Text style={styles.modalTitle}>Enter CV File Name</Text>
            <Text style={styles.modalSubtitle}>Enter the CV file name (e.g., resume.pdf, document.docx)</Text>
            
            <TextInput
              value={cvInputText}
              onChangeText={setCvInputText}
              placeholder="Enter file name..."
              placeholderTextColor="#9ca3af"
              style={styles.cvInput}
              autoFocus
            />
            
            <View style={styles.cvModalButtons}>
              <TouchableOpacity 
                style={styles.cvCancelButton} 
                onPress={() => {
                  setShowCVModal(false);
                  setCvInputText("");
                }}
              >
                <Text style={styles.cvCancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.cvSaveButton} 
                onPress={() => {
                  if (cvInputText.trim()) {
                    setFormData(prev => ({
                      ...prev,
                      cvFileName: cvInputText.trim(),
                    }));
                    setShowCVModal(false);
                    setCvInputText("");
                    Alert.alert("Success", "CV added successfully!");
                  } else {
                    Alert.alert("Error", "Please enter a valid file name");
                  }
                }}
              >
                <Text style={styles.cvSaveButtonText}>Add CV</Text>
              </TouchableOpacity>
            </View>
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
              <Text style={styles.modalTitle}>Applicant Details</Text>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedApplicant && (
              <ScrollView>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Applicant ID</Text>
                  <Text style={styles.detailValue}>
                    {selectedApplicant.ApplicantCode || `APP-${String(selectedApplicant.ApplicantID).padStart(3, '0')}`}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Applicant Name</Text>
                  <Text style={styles.detailValue}>{selectedApplicant.ApplicantName}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Phone</Text>
                  <Text style={styles.detailValue}>{selectedApplicant.Phone}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Email</Text>
                  <Text style={styles.detailValue}>{selectedApplicant.Email}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Applied Date</Text>
                  <Text style={styles.detailValue}>{formatDate(selectedApplicant.AppliedDate)}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Job Position</Text>
                  <Text style={styles.detailValue}>{selectedApplicant.JobTitle}</Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <View style={[
                    styles.statusBadge,
                    { backgroundColor: getStatusColor(selectedApplicant.Status) + '20' }
                  ]}>
                    <Text style={[
                      styles.statusText,
                      { color: getStatusColor(selectedApplicant.Status) }
                    ]}>
                      {selectedApplicant.Status}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>CV</Text>
                  <TouchableOpacity
                    style={styles.downloadCVButton}
                    onPress={() => Alert.alert("Download", "CV download will start.")}
                  >
                    <Text style={styles.downloadCVText}>Download CV</Text>
                  </TouchableOpacity>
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
    maxHeight: 200,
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
    minWidth: 900,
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
    fontSize: 10,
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
  idColumn: {
    flex: 0,
    minWidth: 100,
    width: 100,
  },
  nameColumn: {
    flex: 0,
    minWidth: 130,
    width: 130,
  },
  emailColumn: {
    flex: 0,
    minWidth: 160,
    width: 160,
  },
  phoneColumn: {
    flex: 0,
    minWidth: 130,
    width: 130,
  },
  jobColumn: {
    flex: 0,
    minWidth: 140,
    width: 140,
  },
  cvColumn: {
    flex: 0,
    minWidth: 90,
    width: 90,
    alignItems: "center",
  },
  statusColumn: {
    flex: 0,
    minWidth: 110,
    width: 110,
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
  idText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#111827",
    textAlign: "center",
  },
  nameText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
    textAlign: "center",
  },
  emailText: {
    fontSize: 12,
    color: "#374151",
    textAlign: "center",
  },
  phoneText: {
    fontSize: 12,
    color: "#374151",
    textAlign: "center",
  },
  jobText: {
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
  statusText: {
    fontSize: 11,
    fontWeight: "600",
  },
  downloadButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: "#3b82f6",
    borderRadius: 4,
  },
  downloadButtonText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "600",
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
    maxWidth: 500,
    maxHeight: "90%",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
  },
  modalScrollContainer: {
    flexGrow: 0,
    maxHeight: "85%",
  },
  modalScrollContent: {
    paddingBottom: 10,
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#172033",
    marginTop: 12,
    marginBottom: 8,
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
  errorText: {
    fontSize: 12,
    color: "#dc2626",
    marginTop: 4,
    marginBottom: 8,
  },
  datePickerButton: {
    height: 44,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    paddingHorizontal: 12,
    justifyContent: "center",
    backgroundColor: "#f3f4f6",
    marginBottom: 4,
  },
  datePickerText: {
    fontSize: 14,
    color: "#111827",
  },
  filePickerButton: {
    height: 44,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f3f4f6",
    marginBottom: 4,
  },
  filePickerText: {
    fontSize: 14,
    color: "#374151",
    fontWeight: "600",
  },
  fileNameText: {
    fontSize: 13,
    color: "#6b7280",
    marginTop: 4,
    marginBottom: 2,
  },
  fileInfoText: {
    fontSize: 11,
    color: "#9ca3af",
    marginBottom: 4,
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
  downloadCVButton: {
    backgroundColor: "#3b82f6",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    alignSelf: "flex-start",
  },
  downloadCVText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 13,
  },
  cvInputModal: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 24,
  },
  cvInput: {
    height: 44,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 7,
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#111827",
    backgroundColor: "#fff",
    marginVertical: 16,
  },
  cvModalButtons: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 8,
  },
  cvCancelButton: {
    backgroundColor: "#f3f4f6",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 7,
  },
  cvCancelButtonText: {
    color: "#374151",
    fontWeight: "600",
  },
  cvSaveButton: {
    backgroundColor: "#16a34a",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 7,
  },
  cvSaveButtonText: {
    color: "#fff",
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

export default ApplicantScreen;