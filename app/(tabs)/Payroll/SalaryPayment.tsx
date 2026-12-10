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

const API_BASE_URL = "http://erp.byteheart.com/api/hr/salary-payments";
const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

// ============================
// TYPE DEFINITIONS
// ============================
type PaymentStatus = "Pending" | "Paid" | "Failed" | "Cancelled";
type PaymentMethod = "Bank Transfer" | "Cash" | "Mobile Banking" | "Cheque";

type SalaryPayment = {
  id: number;
  employeeCode: string;
  employeeName: string;
  department: string;
  periodCode: string;
  periodName: string;
  netPay: string;
  bankAccount: string;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  paymentDate: string;
  status: PaymentStatus;
  isActive: boolean;
  createdDate: string;
  description?: string;
  bankName?: string;
  branchName?: string;
  processedBy?: string;
  approvedBy?: string;
};

type FormData = {
  employeeCode: string;
  employeeName: string;
  department: string;
  periodCode: string;
  periodName: string;
  netPay: string;
  bankAccount: string;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  paymentDate: string;
  status: PaymentStatus;
  isActive: boolean;
  description: string;
  bankName: string;
  branchName: string;
};

// ============================
// DEMO DATA
// ============================
const DEMO_PAYMENTS: SalaryPayment[] = [
  {
    id: 1,
    employeeCode: "EMP001",
    employeeName: "John Doe",
    department: "IT",
    periodCode: "PER-001",
    periodName: "January 2026",
    netPay: "$3,930",
    bankAccount: "XXXX-XXXX-7890",
    paymentMethod: "Bank Transfer",
    paymentReference: "BANK-2026-001",
    paymentDate: "",
    status: "Pending",
    isActive: true,
    createdDate: "2026-01-31T10:00:00Z",
    description: "January 2026 salary payment for John Doe",
    bankName: "ABC Bank",
    branchName: "Main Branch",
    processedBy: "Admin",
  },
  {
    id: 2,
    employeeCode: "EMP002",
    employeeName: "Sarah Johnson",
    department: "HR",
    periodCode: "PER-001",
    periodName: "January 2026",
    netPay: "$5,020",
    bankAccount: "XXXX-XXXX-1234",
    paymentMethod: "Bank Transfer",
    paymentReference: "BANK-2026-002",
    paymentDate: "2026-01-31",
    status: "Paid",
    isActive: true,
    createdDate: "2026-01-31T10:30:00Z",
    description: "January 2026 salary payment for Sarah Johnson",
    bankName: "XYZ Bank",
    branchName: "City Center",
    processedBy: "Admin",
    approvedBy: "Manager",
  },
  {
    id: 3,
    employeeCode: "EMP003",
    employeeName: "Michael Chen",
    department: "Finance",
    periodCode: "PER-001",
    periodName: "January 2026",
    netPay: "$6,350",
    bankAccount: "XXXX-XXXX-5678",
    paymentMethod: "Bank Transfer",
    paymentReference: "BANK-2026-003",
    paymentDate: "2026-02-01",
    status: "Paid",
    isActive: true,
    createdDate: "2026-02-01T09:00:00Z",
    description: "January 2026 salary payment for Michael Chen",
    bankName: "ABC Bank",
    branchName: "Financial District",
    processedBy: "Admin",
    approvedBy: "Manager",
  },
  {
    id: 4,
    employeeCode: "EMP004",
    employeeName: "Emily Davis",
    department: "Marketing",
    periodCode: "PER-001",
    periodName: "January 2026",
    netPay: "$4,550",
    bankAccount: "XXXX-XXXX-9012",
    paymentMethod: "Mobile Banking",
    paymentReference: "MB-2026-001",
    paymentDate: "2026-02-05",
    status: "Paid",
    isActive: true,
    createdDate: "2026-02-01T09:30:00Z",
    description: "January 2026 salary payment for Emily Davis",
    bankName: "Mobile Bank",
    branchName: "Digital",
    processedBy: "Admin",
  },
  {
    id: 5,
    employeeCode: "EMP005",
    employeeName: "David Wilson",
    department: "Operations",
    periodCode: "PER-001",
    periodName: "January 2026",
    netPay: "$3,420",
    bankAccount: "XXXX-XXXX-3456",
    paymentMethod: "Cash",
    paymentReference: "CASH-2026-001",
    paymentDate: "2026-02-05",
    status: "Failed",
    isActive: false,
    createdDate: "2026-02-01T10:00:00Z",
    description: "January 2026 salary payment for David Wilson (Failed)",
    bankName: "N/A",
    branchName: "N/A",
    processedBy: "Admin",
  },
  {
    id: 6,
    employeeCode: "EMP001",
    employeeName: "John Doe",
    department: "IT",
    periodCode: "PER-002",
    periodName: "February 2026",
    netPay: "$3,930",
    bankAccount: "XXXX-XXXX-7890",
    paymentMethod: "Bank Transfer",
    paymentReference: "BANK-2026-004",
    paymentDate: "",
    status: "Pending",
    isActive: true,
    createdDate: "2026-02-28T10:00:00Z",
    description: "February 2026 salary payment for John Doe",
    bankName: "ABC Bank",
    branchName: "Main Branch",
    processedBy: "Admin",
  },
  {
    id: 7,
    employeeCode: "EMP002",
    employeeName: "Sarah Johnson",
    department: "HR",
    periodCode: "PER-002",
    periodName: "February 2026",
    netPay: "$5,020",
    bankAccount: "XXXX-XXXX-1234",
    paymentMethod: "Bank Transfer",
    paymentReference: "BANK-2026-005",
    paymentDate: "",
    status: "Pending",
    isActive: true,
    createdDate: "2026-02-28T10:30:00Z",
    description: "February 2026 salary payment for Sarah Johnson",
    bankName: "XYZ Bank",
    branchName: "City Center",
    processedBy: "Admin",
  },
  {
    id: 8,
    employeeCode: "EMP006",
    employeeName: "Lisa Brown",
    department: "Finance",
    periodCode: "PER-004",
    periodName: "December 2025",
    netPay: "$6,800",
    bankAccount: "XXXX-XXXX-2345",
    paymentMethod: "Cheque",
    paymentReference: "CHQ-2025-001",
    paymentDate: "2025-12-31",
    status: "Cancelled",
    isActive: false,
    createdDate: "2025-12-31T11:00:00Z",
    description: "December 2025 salary payment for Lisa Brown (Cancelled)",
    bankName: "ABC Bank",
    branchName: "Main Branch",
    processedBy: "Admin",
    approvedBy: "Manager",
  },
];

// Available payrolls for dropdown
const PAYROLL_OPTIONS = [
  { id: 1, label: "John Doe - January 2026 ($3,930)", code: "EMP001", name: "John Doe", period: "January 2026" },
  { id: 2, label: "Sarah Johnson - January 2026 ($5,020)", code: "EMP002", name: "Sarah Johnson", period: "January 2026" },
  { id: 3, label: "Michael Chen - January 2026 ($6,350)", code: "EMP003", name: "Michael Chen", period: "January 2026" },
  { id: 4, label: "Emily Davis - January 2026 ($4,550)", code: "EMP004", name: "Emily Davis", period: "January 2026" },
  { id: 5, label: "David Wilson - January 2026 ($3,420)", code: "EMP005", name: "David Wilson", period: "January 2026" },
  { id: 6, label: "John Doe - February 2026 ($3,930)", code: "EMP001", name: "John Doe", period: "February 2026" },
  { id: 7, label: "Sarah Johnson - February 2026 ($5,020)", code: "EMP002", name: "Sarah Johnson", period: "February 2026" },
];

const STATUS_OPTIONS = [
  { label: "All Status", value: "all" },
  { label: "Pending", value: "Pending" },
  { label: "Paid", value: "Paid" },
  { label: "Failed", value: "Failed" },
  { label: "Cancelled", value: "Cancelled" },
];

const STATUS_COLORS = {
  Pending: { bg: "#fef3c7", text: "#d97706" },
  Paid: { bg: "#dcfce7", text: "#16a34a" },
  Failed: { bg: "#fee2e2", text: "#dc2626" },
  Cancelled: { bg: "#f3f4f6", text: "#6b7280" },
};

const PAYMENT_METHODS: PaymentMethod[] = [
  "Bank Transfer",
  "Cash",
  "Mobile Banking",
  "Cheque",
];

const SalaryPaymentScreen = () => {
  const [payments, setPayments] = useState<SalaryPayment[]>(DEMO_PAYMENTS);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [usingDemoData, setUsingDemoData] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [periodFilter, setPeriodFilter] = useState<string>("all");

  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showBankFileModal, setShowBankFileModal] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<SalaryPayment | null>(null);

  const [formData, setFormData] = useState<FormData>({
    employeeCode: "",
    employeeName: "",
    department: "",
    periodCode: "",
    periodName: "",
    netPay: "",
    bankAccount: "",
    paymentMethod: "Bank Transfer",
    paymentReference: "",
    paymentDate: "",
    status: "Pending",
    isActive: true,
    description: "",
    bankName: "",
    branchName: "",
  });

  const [bankFileData, setBankFileData] = useState({
    periodCode: "",
    paymentDate: "",
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Dropdown states
  const [showPayrollDropdown, setShowPayrollDropdown] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showPaymentMethodDropdown, setShowPaymentMethodDropdown] = useState(false);
  const [showStatusFilterDropdown, setShowStatusFilterDropdown] = useState(false);
  const [showPeriodFilterDropdown, setShowPeriodFilterDropdown] = useState(false);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);

  const PAGE_SIZE_OPTIONS = [10, 30, 50];

  // Get unique periods for filter
  const periodFilterOptions = [
    { label: "All Periods", value: "all" },
    ...Array.from(new Set(payments.map(p => p.periodName))).map(name => ({
      label: name,
      value: name,
    })),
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
  // GET ALL PAYMENTS
  // ============================
  const getPayments = async () => {
    try {
      setLoading(true);
      
      const response = await apiCall(API_BASE_URL, { method: "GET" });
      
      if (response.ok) {
        const data = await response.json();
        let paymentData = [];
        if (Array.isArray(data)) paymentData = data;
        else if (data.Data && Array.isArray(data.Data)) paymentData = data.Data;
        else if (data.data && Array.isArray(data.data)) paymentData = data.data;

        if (paymentData.length > 0) {
          paymentData.sort((a: SalaryPayment, b: SalaryPayment) => {
            return new Date(b.createdDate).getTime() - new Date(a.createdDate).getTime();
          });
          setPayments(paymentData);
          setUsingDemoData(false);
          setPage(1);
        } else {
          setPayments(DEMO_PAYMENTS);
          setUsingDemoData(true);
        }
      } else {
        setPayments(DEMO_PAYMENTS);
        setUsingDemoData(true);
        Alert.alert("Info", "Using demo data. API connection failed.");
      }
    } catch (error) {
      console.log("Get Payments Error:", error);
      setPayments(DEMO_PAYMENTS);
      setUsingDemoData(true);
      Alert.alert("Info", "Using demo data. Unable to connect to server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getPayments();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await getPayments();
    setRefreshing(false);
  }, []);

  // ============================
  // GET PAYMENT BY ID
  // ============================
  const getPaymentById = async (id: number) => {
    try {
      setLoading(true);
      
      const response = await apiCall(`${API_BASE_URL}/${id}`, { method: "GET" });
      
      if (response.ok) {
        const data = await response.json();
        let paymentData = data;
        if (data.Data) paymentData = data.Data;
        setSelectedPayment(paymentData);
      } else {
        const demoItem = payments.find(p => p.id === id);
        if (demoItem) {
          setSelectedPayment(demoItem);
        } else {
          Alert.alert("Error", "Payment record not found.");
        }
      }
      setShowDetails(true);
    } catch (error) {
      console.log("Get Payment Error:", error);
      const demoItem = payments.find(p => p.id === id);
      if (demoItem) {
        setSelectedPayment(demoItem);
        setShowDetails(true);
      } else {
        Alert.alert("Error", "Unable to load payment details.");
      }
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // CREATE PAYMENT
  // ============================
  const createPayment = async () => {
    if (!formData.employeeCode) {
      Alert.alert("Validation", "Please select a payroll record.");
      return;
    }
    if (!formData.paymentMethod) {
      Alert.alert("Validation", "Please select a payment method.");
      return;
    }
    if (!formData.paymentDate.trim()) {
      Alert.alert("Validation", "Payment date is required.");
      return;
    }

    try {
      setLoading(true);

      const body = {
        employeeCode: formData.employeeCode,
        employeeName: formData.employeeName,
        department: formData.department,
        periodCode: formData.periodCode,
        periodName: formData.periodName,
        netPay: formData.netPay,
        bankAccount: formData.bankAccount,
        paymentMethod: formData.paymentMethod,
        paymentReference: formData.paymentReference.trim() || `PAY-${Date.now()}`,
        paymentDate: formData.paymentDate.trim(),
        status: formData.status,
        isActive: formData.isActive,
        description: formData.description.trim(),
        bankName: formData.bankName.trim(),
        branchName: formData.branchName.trim(),
      };

      const response = await apiCall(API_BASE_URL, {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (response.ok) {
        Alert.alert("Success", "Salary payment created successfully.");
        closeForm();
        await getPayments();
      } else {
        const newPayment: SalaryPayment = {
          id: Math.max(...payments.map(p => p.id)) + 1,
          ...body,
          createdDate: new Date().toISOString(),
        };
        setPayments(prev => [newPayment, ...prev]);
        setUsingDemoData(true);
        Alert.alert("Success", "Salary payment created in demo mode.");
        closeForm();
      }
    } catch (error) {
      console.log("Create Payment Error:", error);
      
      const newPayment: SalaryPayment = {
        id: Math.max(...payments.map(p => p.id)) + 1,
        employeeCode: formData.employeeCode,
        employeeName: formData.employeeName,
        department: formData.department,
        periodCode: formData.periodCode,
        periodName: formData.periodName,
        netPay: formData.netPay,
        bankAccount: formData.bankAccount,
        paymentMethod: formData.paymentMethod,
        paymentReference: formData.paymentReference.trim() || `PAY-${Date.now()}`,
        paymentDate: formData.paymentDate.trim(),
        status: formData.status,
        isActive: formData.isActive,
        description: formData.description.trim(),
        bankName: formData.bankName.trim(),
        branchName: formData.branchName.trim(),
        createdDate: new Date().toISOString(),
      };
      setPayments(prev => [newPayment, ...prev]);
      setUsingDemoData(true);
      Alert.alert("Success", "Salary payment created in demo mode.");
      closeForm();
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // UPDATE PAYMENT
  // ============================
  const updatePayment = async () => {
    if (!editingId) return;
    if (!formData.employeeCode) {
      Alert.alert("Validation", "Please select a payroll record.");
      return;
    }
    if (!formData.paymentMethod) {
      Alert.alert("Validation", "Please select a payment method.");
      return;
    }
    if (!formData.paymentDate.trim()) {
      Alert.alert("Validation", "Payment date is required.");
      return;
    }

    try {
      setLoading(true);
      const body = {
        employeeCode: formData.employeeCode,
        employeeName: formData.employeeName,
        department: formData.department,
        periodCode: formData.periodCode,
        periodName: formData.periodName,
        netPay: formData.netPay,
        bankAccount: formData.bankAccount,
        paymentMethod: formData.paymentMethod,
        paymentReference: formData.paymentReference.trim() || `PAY-${Date.now()}`,
        paymentDate: formData.paymentDate.trim(),
        status: formData.status,
        isActive: formData.isActive,
        description: formData.description.trim(),
        bankName: formData.bankName.trim(),
        branchName: formData.branchName.trim(),
      };

      const response = await apiCall(`${API_BASE_URL}/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });

      if (response.ok) {
        Alert.alert("Success", "Salary payment updated successfully.");
        closeForm();
        await getPayments();
      } else {
        setPayments(prev => 
          prev.map(item => 
            item.id === editingId 
              ? { ...item, ...body }
              : item
          )
        );
        setUsingDemoData(true);
        Alert.alert("Success", "Salary payment updated in demo mode.");
        closeForm();
      }
    } catch (error) {
      console.log("Update Payment Error:", error);
      
      setPayments(prev => 
        prev.map(item => 
          item.id === editingId 
            ? { 
                ...item, 
                employeeCode: formData.employeeCode,
                employeeName: formData.employeeName,
                department: formData.department,
                periodCode: formData.periodCode,
                periodName: formData.periodName,
                netPay: formData.netPay,
                bankAccount: formData.bankAccount,
                paymentMethod: formData.paymentMethod,
                paymentReference: formData.paymentReference.trim() || `PAY-${Date.now()}`,
                paymentDate: formData.paymentDate.trim(),
                status: formData.status,
                isActive: formData.isActive,
                description: formData.description.trim(),
                bankName: formData.bankName.trim(),
                branchName: formData.branchName.trim(),
              }
            : item
        )
      );
      setUsingDemoData(true);
      Alert.alert("Success", "Salary payment updated in demo mode.");
      closeForm();
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // DELETE PAYMENT
  // ============================
  const deletePayment = (id: number) => {
    Alert.alert("Delete Payment", "Are you sure you want to delete this salary payment?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setLoading(true);
            
            const response = await apiCall(`${API_BASE_URL}/${id}`, { method: "DELETE" });
            
            if (response.ok) {
              Alert.alert("Success", "Salary payment deleted successfully.");
              await getPayments();
            } else {
              setPayments(prev => prev.filter(item => item.id !== id));
              setUsingDemoData(true);
              Alert.alert("Success", "Salary payment deleted in demo mode.");
            }
          } catch (error) {
            console.log("Delete Payment Error:", error);
            setPayments(prev => prev.filter(item => item.id !== id));
            setUsingDemoData(true);
            Alert.alert("Success", "Salary payment deleted in demo mode.");
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  // ============================
  // GENERATE BANK FILE
  // ============================
  const generateBankFile = () => {
    const pendingPayments = payments.filter(p => p.status === "Pending" && p.paymentMethod === "Bank Transfer");
    
    if (pendingPayments.length === 0) {
      Alert.alert("Info", "No pending bank transfer payments found.");
      return;
    }

    Alert.alert(
      "Generate Bank File",
      `Generate bank file for ${pendingPayments.length} pending payment(s)?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Generate",
          onPress: () => {
            Alert.alert("Success", `Bank file generated for ${pendingPayments.length} payment(s).`);
            setShowBankFileModal(false);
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
      employeeCode: "",
      employeeName: "",
      department: "",
      periodCode: "",
      periodName: "",
      netPay: "",
      bankAccount: "",
      paymentMethod: "Bank Transfer",
      paymentReference: "",
      paymentDate: "",
      status: "Pending",
      isActive: true,
      description: "",
      bankName: "",
      branchName: "",
    });
    setShowForm(true);
  };

  const openEditForm = (item: SalaryPayment) => {
    setEditingId(item.id);
    setFormData({
      employeeCode: item.employeeCode,
      employeeName: item.employeeName,
      department: item.department,
      periodCode: item.periodCode,
      periodName: item.periodName,
      netPay: item.netPay,
      bankAccount: item.bankAccount,
      paymentMethod: item.paymentMethod,
      paymentReference: item.paymentReference,
      paymentDate: item.paymentDate,
      status: item.status,
      isActive: item.isActive,
      description: item.description || "",
      bankName: item.bankName || "",
      branchName: item.branchName || "",
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      employeeCode: "",
      employeeName: "",
      department: "",
      periodCode: "",
      periodName: "",
      netPay: "",
      bankAccount: "",
      paymentMethod: "Bank Transfer",
      paymentReference: "",
      paymentDate: "",
      status: "Pending",
      isActive: true,
      description: "",
      bankName: "",
      branchName: "",
    });
    setShowPayrollDropdown(false);
    setShowStatusDropdown(false);
    setShowPaymentMethodDropdown(false);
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
        month: 'short',
        day: '2-digit'
      });
    } catch {
      return "-";
    }
  };

  const formatDisplayDate = (dateString: string) => {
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
  // HANDLE PAYROLL SELECT
  // ============================
  const handlePayrollSelect = (id: number, label: string, code: string, name: string, period: string) => {
    // Extract net pay from label
    const match = label.match(/\$([\d,]+)/);
    const netPay = match ? `$${match[1]}` : "$0";
    
    // Get department from existing data
    const existing = payments.find(p => p.employeeCode === code);
    
    setFormData(prev => ({
      ...prev,
      employeeCode: code,
      employeeName: name,
      department: existing?.department || "",
      periodCode: `PER-${period}`,
      periodName: period,
      netPay: netPay,
      bankAccount: existing?.bankAccount || "",
    }));
    setShowPayrollDropdown(false);
  };

  // ============================
  // FILTER
  // ============================
  const filteredData = payments.filter((item) => {
    const searchText = search.toLowerCase();
    const matchesSearch = 
      item.employeeName?.toLowerCase().includes(searchText) ||
      item.employeeCode?.toLowerCase().includes(searchText) ||
      item.periodName?.toLowerCase().includes(searchText);

    const matchesStatus = 
      statusFilter === "all" ? true : item.status === statusFilter;

    const matchesPeriod = 
      periodFilter === "all" ? true : item.periodName === periodFilter;

    return matchesSearch && matchesStatus && matchesPeriod;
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
  const renderItem = ({ item, index }: { item: SalaryPayment; index: number }) => {
    const serialNumber = (page - 1) * pageSize + index + 1;
    const statusColors = STATUS_COLORS[item.status] || STATUS_COLORS.Pending;
    
    return (
      <View style={styles.tableRow}>
        <View style={[styles.serialColumn, styles.columnBorder]}>
          <Text style={styles.serialText}>{serialNumber}</Text>
        </View>

        <View style={[styles.employeeCodeColumn, styles.columnBorder]}>
          <Text style={styles.employeeCodeText} numberOfLines={1}>
            {item.employeeCode || "-"}
          </Text>
        </View>

        <View style={[styles.nameColumn, styles.columnBorder]}>
          <Text style={styles.employeeNameText} numberOfLines={1}>
            {item.employeeName || "-"}
          </Text>
        </View>

        <View style={[styles.periodColumn, styles.columnBorder]}>
          <Text style={styles.periodText} numberOfLines={1}>
            {item.periodName || "-"}
          </Text>
        </View>

        <View style={[styles.amountColumn, styles.columnBorder]}>
          <Text style={[styles.amountText, styles.netPayAmount]}>{item.netPay}</Text>
        </View>

        <View style={[styles.bankColumn, styles.columnBorder]}>
          <Text style={styles.bankText} numberOfLines={1}>
            {item.bankAccount || "-"}
          </Text>
        </View>

        <View style={[styles.dateColumn, styles.columnBorder]}>
          <Text style={styles.dateText}>{item.paymentDate ? formatDisplayDate(item.paymentDate) : "—"}</Text>
        </View>

        <View style={[styles.statusColumn, styles.columnBorder]}>
          <View style={[
            styles.statusBadge,
            { backgroundColor: statusColors.bg }
          ]}>
            <Text style={[
              styles.statusText,
              { color: statusColors.text }
            ]}>
              {item.status}
            </Text>
          </View>
        </View>

        <View style={[styles.actionsColumn, styles.columnBorder]}>
          <TouchableOpacity
            style={[styles.actionButton, styles.viewButton]}
            onPress={() => getPaymentById(item.id)}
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
            onPress={() => deletePayment(item.id)}
          >
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* DEMO DATA BANNER */}
      {usingDemoData && (
        <View style={styles.demoBanner}>
          <Text style={styles.demoBannerText}>
            ⚡ Demo Mode - Using sample data (API connection unavailable)
          </Text>
        </View>
      )}

      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>SALARY PAYMENTS</Text>
          <Text style={styles.subtitle}>Manage employee salary payments</Text>
        </View>
        <View style={styles.headerButtons}>
          <TouchableOpacity style={styles.bankFileButton} onPress={generateBankFile}>
            <Text style={styles.bankFileButtonText}>📁 Bank File</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.newButton} onPress={openCreateForm}>
            <Text style={styles.newButtonText}>+ NEW</Text>
          </TouchableOpacity>
        </View>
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
            placeholder="Search employee or period..."
            placeholderTextColor="#9ca3af"
            style={styles.searchInput}
          />
        </View>

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Period</Text>
          <View style={[styles.dropdownContainer, { zIndex: 20 }]}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => setShowPeriodFilterDropdown(!showPeriodFilterDropdown)}
            >
              <Text style={styles.dropdownText} numberOfLines={1}>
                {periodFilterOptions.find(p => p.value === periodFilter)?.label || "All Periods"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            {showPeriodFilterDropdown && (
              <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                <FlatList
                  data={periodFilterOptions}
                  keyExtractor={(item) => item.value}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={[
                        styles.dropdownItem,
                        periodFilter === item.value && styles.dropdownItemSelected
                      ]}
                      onPress={() => {
                        setPeriodFilter(item.value);
                        setPage(1);
                        setShowPeriodFilterDropdown(false);
                      }}
                    >
                      <Text style={[
                        styles.dropdownItemText,
                        periodFilter === item.value && styles.dropdownItemActive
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

        <View style={styles.filterInputContainer}>
          <Text style={styles.filterLabel}>Status</Text>
          <View style={[styles.dropdownContainer, { zIndex: 10 }]}>
            <TouchableOpacity
              style={styles.dropdownSelector}
              onPress={() => setShowStatusFilterDropdown(!showStatusFilterDropdown)}
            >
              <Text style={styles.dropdownText}>
                {STATUS_OPTIONS.find(s => s.value === statusFilter)?.label || "All Status"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
            {showStatusFilterDropdown && (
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
                        setShowStatusFilterDropdown(false);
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
            setPeriodFilter("all");
            setPage(1);
            setShowStatusFilterDropdown(false);
            setShowPeriodFilterDropdown(false);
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
              <Text style={[styles.headerText, styles.employeeCodeColumn, styles.columnBorder]}>EMP CODE</Text>
              <Text style={[styles.headerText, styles.nameColumn, styles.columnBorder]}>EMPLOYEE</Text>
              <Text style={[styles.headerText, styles.periodColumn, styles.columnBorder]}>PERIOD</Text>
              <Text style={[styles.headerText, styles.amountColumn, styles.columnBorder]}>NET PAY</Text>
              <Text style={[styles.headerText, styles.bankColumn, styles.columnBorder]}>BANK ACCOUNT</Text>
              <Text style={[styles.headerText, styles.dateColumn, styles.columnBorder]}>PAYMENT DATE</Text>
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
                keyExtractor={(item) => item.id.toString()}
                renderItem={renderItem}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No salary payments found.</Text>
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
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
              keyboardShouldPersistTaps="handled"
              style={styles.modalScrollView}
            >
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>
                    {editingId ? "Edit Payment" : "New Payment"}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {editingId ? "Update salary payment details" : "Process a new salary payment"}
                  </Text>
                </View>
                <TouchableOpacity onPress={closeForm}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Payroll Selection */}
              <Text style={styles.inputLabel}>Payroll Record *</Text>
              <View style={[styles.dropdownContainer, { zIndex: 40 }]}>
                <TouchableOpacity
                  style={styles.dropdownSelector}
                  onPress={() => setShowPayrollDropdown(!showPayrollDropdown)}
                >
                  <Text style={[
                    styles.dropdownText,
                    !formData.employeeCode && styles.placeholderText
                  ]}>
                    {formData.employeeCode 
                      ? `${formData.employeeName} - ${formData.periodName} (${formData.netPay})` 
                      : "Select payroll record..."}
                  </Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                {showPayrollDropdown && (
                  <View style={[styles.dropdownMenu, { zIndex: 9999, maxHeight: 250 }]}>
                    <FlatList
                      data={PAYROLL_OPTIONS}
                      keyExtractor={(item) => item.id.toString()}
                      renderItem={({ item }) => (
                        <TouchableOpacity
                          style={[
                            styles.dropdownItem,
                            formData.employeeCode === item.code && formData.periodName === item.period && styles.dropdownItemSelected
                          ]}
                          onPress={() => handlePayrollSelect(item.id, item.label, item.code, item.name, item.period)}
                        >
                          <Text style={[
                            styles.dropdownItemText,
                            formData.employeeCode === item.code && formData.periodName === item.period && styles.dropdownItemActive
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
              {!formData.employeeCode && (
                <Text style={styles.errorText}>☑ Payroll record selection is required</Text>
              )}

              {/* Payment Method */}
              <Text style={styles.inputLabel}>Payment Method *</Text>
              <View style={[styles.dropdownContainer, { zIndex: 35 }]}>
                <TouchableOpacity
                  style={styles.dropdownSelector}
                  onPress={() => setShowPaymentMethodDropdown(!showPaymentMethodDropdown)}
                >
                  <Text style={styles.dropdownText}>
                    {formData.paymentMethod || "Select method..."}
                  </Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                {showPaymentMethodDropdown && (
                  <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                    <FlatList
                      data={PAYMENT_METHODS}
                      keyExtractor={(item) => item}
                      renderItem={({ item }) => (
                        <TouchableOpacity
                          style={[
                            styles.dropdownItem,
                            formData.paymentMethod === item && styles.dropdownItemSelected
                          ]}
                          onPress={() => {
                            setFormData(prev => ({ ...prev, paymentMethod: item }));
                            setShowPaymentMethodDropdown(false);
                          }}
                        >
                          <Text style={[
                            styles.dropdownItemText,
                            formData.paymentMethod === item && styles.dropdownItemActive
                          ]}>
                            {item}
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

              {/* Payment Reference */}
              <Text style={styles.inputLabel}>Payment Reference</Text>
              <TextInput
                value={formData.paymentReference}
                onChangeText={(text) =>
                  setFormData(prev => ({ ...prev, paymentReference: text }))
                }
                placeholder="Enter reference number"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />

              {/* Payment Date */}
              <Text style={styles.inputLabel}>Payment Date *</Text>
              <TextInput
                value={formData.paymentDate}
                onChangeText={(text) =>
                  setFormData(prev => ({ ...prev, paymentDate: text }))
                }
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />
              {!formData.paymentDate.trim() && (
                <Text style={styles.errorText}>☑ Payment date is required</Text>
              )}

              {/* Bank Name */}
              <Text style={styles.inputLabel}>Bank Name</Text>
              <TextInput
                value={formData.bankName}
                onChangeText={(text) =>
                  setFormData(prev => ({ ...prev, bankName: text }))
                }
                placeholder="Enter bank name"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />

              {/* Branch Name */}
              <Text style={styles.inputLabel}>Branch Name</Text>
              <TextInput
                value={formData.branchName}
                onChangeText={(text) =>
                  setFormData(prev => ({ ...prev, branchName: text }))
                }
                placeholder="Enter branch name"
                placeholderTextColor="#9ca3af"
                style={styles.input}
              />

              {/* Status */}
              <Text style={styles.inputLabel}>Status</Text>
              <View style={[styles.dropdownContainer, { zIndex: 30 }]}>
                <TouchableOpacity
                  style={styles.dropdownSelector}
                  onPress={() => setShowStatusDropdown(!showStatusDropdown)}
                >
                  <Text style={styles.dropdownText}>
                    {formData.status}
                  </Text>
                  <Text style={styles.dropdownArrow}>▼</Text>
                </TouchableOpacity>
                {showStatusDropdown && (
                  <View style={[styles.dropdownMenu, { zIndex: 9999 }]}>
                    <FlatList
                      data={STATUS_OPTIONS.filter(s => s.value !== "all")}
                      keyExtractor={(item) => item.value}
                      renderItem={({ item }) => (
                        <TouchableOpacity
                          style={[
                            styles.dropdownItem,
                            formData.status === item.value && styles.dropdownItemSelected
                          ]}
                          onPress={() => {
                            setFormData(prev => ({ ...prev, status: item.value as PaymentStatus }));
                            setShowStatusDropdown(false);
                          }}
                        >
                          <Text style={[
                            styles.dropdownItemText,
                            formData.status === item.value && styles.dropdownItemActive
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

              {/* Description */}
              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                value={formData.description}
                onChangeText={(text) =>
                  setFormData(prev => ({ ...prev, description: text }))
                }
                placeholder="Enter description (optional)"
                placeholderTextColor="#9ca3af"
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                style={[styles.input, styles.textArea]}
              />

              {/* Status Toggle */}
              <View style={styles.statusToggleContainer}>
                <Text style={styles.inputLabel}>Active Status</Text>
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
                  onPress={editingId ? updatePayment : createPayment}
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
            <ScrollView showsVerticalScrollIndicator={true}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Payment Details</Text>
                <TouchableOpacity onPress={() => setShowDetails(false)}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              {selectedPayment && (
                <View>
                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Employee</Text>
                    <Text style={styles.detailValue}>{selectedPayment.employeeName} ({selectedPayment.employeeCode})</Text>
                  </View>

                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Department</Text>
                    <Text style={styles.detailValue}>{selectedPayment.department}</Text>
                  </View>

                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Period</Text>
                    <Text style={styles.detailValue}>{selectedPayment.periodName}</Text>
                  </View>

                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Net Pay</Text>
                    <Text style={[styles.detailValue, styles.netPayAmount]}>{selectedPayment.netPay}</Text>
                  </View>

                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Bank Account</Text>
                    <Text style={styles.detailValue}>{selectedPayment.bankAccount}</Text>
                  </View>

                  {selectedPayment.bankName && (
                    <View style={styles.detailItem}>
                      <Text style={styles.detailLabel}>Bank Name</Text>
                      <Text style={styles.detailValue}>{selectedPayment.bankName}</Text>
                    </View>
                  )}

                  {selectedPayment.branchName && (
                    <View style={styles.detailItem}>
                      <Text style={styles.detailLabel}>Branch Name</Text>
                      <Text style={styles.detailValue}>{selectedPayment.branchName}</Text>
                    </View>
                  )}

                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Payment Method</Text>
                    <Text style={styles.detailValue}>{selectedPayment.paymentMethod}</Text>
                  </View>

                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Payment Reference</Text>
                    <Text style={styles.detailValue}>{selectedPayment.paymentReference || "-"}</Text>
                  </View>

                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Payment Date</Text>
                    <Text style={styles.detailValue}>{selectedPayment.paymentDate ? formatDisplayDate(selectedPayment.paymentDate) : "—"}</Text>
                  </View>

                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Status</Text>
                    <View style={[
                      styles.statusBadge,
                      { backgroundColor: STATUS_COLORS[selectedPayment.status]?.bg || "#f3f4f6" }
                    ]}>
                      <Text style={[
                        styles.statusText,
                        { color: STATUS_COLORS[selectedPayment.status]?.text || "#374151" }
                      ]}>
                        {selectedPayment.status}
                      </Text>
                    </View>
                  </View>

                  {selectedPayment.processedBy && (
                    <View style={styles.detailItem}>
                      <Text style={styles.detailLabel}>Processed By</Text>
                      <Text style={styles.detailValue}>{selectedPayment.processedBy}</Text>
                    </View>
                  )}

                  {selectedPayment.approvedBy && (
                    <View style={styles.detailItem}>
                      <Text style={styles.detailLabel}>Approved By</Text>
                      <Text style={styles.detailValue}>{selectedPayment.approvedBy}</Text>
                    </View>
                  )}

                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Description</Text>
                    <Text style={styles.detailValue}>{selectedPayment.description || "-"}</Text>
                  </View>

                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Created Date</Text>
                    <Text style={styles.detailValue}>{formatDate(selectedPayment.createdDate)}</Text>
                  </View>

                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Active Status</Text>
                    <View style={[
                      styles.statusBadge,
                      selectedPayment.isActive ? styles.activeBadge : styles.inactiveBadge
                    ]}>
                      <Text style={[
                        styles.statusText,
                        selectedPayment.isActive ? styles.activeText : styles.inactiveText
                      ]}>
                        {selectedPayment.isActive ? "Active" : "Inactive"}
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
  demoBanner: {
    backgroundColor: "#fef3c7",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#f59e0b",
  },
  demoBannerText: {
    color: "#92400e",
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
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
  headerButtons: {
    flexDirection: "row",
    gap: 8,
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
    backgroundColor: "#16a34a",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 7,
  },
  newButtonText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  bankFileButton: {
    backgroundColor: "#2563eb",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 7,
  },
  bankFileButtonText: {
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
    minWidth: 120,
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
    minWidth: 100,
  },
  dropdownText: {
    fontSize: 14,
    color: "#111827",
    flex: 1,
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
    minWidth: 950,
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
    paddingHorizontal: 6,
    paddingVertical: 5,
  },
  serialColumn: {
    flex: 0,
    minWidth: 40,
    width: 40,
  },
  employeeCodeColumn: {
    flex: 0,
    minWidth: 75,
    width: 75,
  },
  nameColumn: {
    flex: 1,
    minWidth: 120,
  },
  periodColumn: {
    flex: 0,
    minWidth: 100,
    width: 100,
  },
  amountColumn: {
    flex: 0,
    minWidth: 85,
    width: 85,
  },
  bankColumn: {
    flex: 0,
    minWidth: 100,
    width: 100,
  },
  dateColumn: {
    flex: 0,
    minWidth: 90,
    width: 90,
  },
  statusColumn: {
    flex: 0,
    minWidth: 85,
    width: 85,
    alignItems: "center",
  },
  actionsColumn: {
    flex: 0,
    minWidth: 170,
    width: 170,
    flexDirection: "row",
    justifyContent: "center",
    gap: 3,
    borderRightWidth: 0,
  },
  serialText: {
    fontSize: 12,
    color: "#6b7280",
    textAlign: "center",
  },
  employeeCodeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4b5563",
    textAlign: "center",
  },
  employeeNameText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
    textAlign: "center",
  },
  periodText: {
    fontSize: 12,
    color: "#374151",
    textAlign: "center",
  },
  amountText: {
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  netPayAmount: {
    color: "#2563eb",
  },
  bankText: {
    fontSize: 12,
    color: "#374151",
    textAlign: "center",
  },
  dateText: {
    fontSize: 12,
    color: "#374151",
    textAlign: "center",
  },
  statusBadge: {
    alignSelf: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  activeBadge: {
    backgroundColor: "#dcfce7",
  },
  inactiveBadge: {
    backgroundColor: "#fee2e2",
  },
  statusText: {
    fontSize: 10,
    fontWeight: "600",
  },
  activeText: {
    color: "#16a34a",
  },
  inactiveText: {
    color: "#dc2626",
  },
  actionButton: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
  },
  editButton: {
    borderColor: "#eab308",
  },
  deleteButton: {
    borderColor: "#ef4444",
  },
  viewButton: {
    borderColor: "#3b82f6",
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
  viewButtonText: {
    color: "#2563eb",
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
  modalScrollView: {
    flexGrow: 1,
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
    height: 80,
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

export default SalaryPaymentScreen;