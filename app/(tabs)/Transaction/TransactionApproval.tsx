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
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

// ============================
// API CONFIG
// ============================
const API_BASE_URL = "http://erp.byteheart.com/api/transaction";
const REFRESH_TOKEN_URL = "http://erp.byteheart.com/api/auth/refresh-token";
const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

// ============================
// TYPES
// ============================
type TransactionStatus =
  | "Draft"
  | "PendingApproval"
  | "Approved"
  | "Rejected"
  | "Posted";

type TransactionDetail = {
  DetailID: number;
  TransactionID: number;
  AccountID: number;
  GroupID: number;
  Debit: number;
  Credit: number;
  CreatedDate?: string;
  CreatedBy?: string | null;
  IsDeleted?: boolean;
  AccountName?: string;
  HeadID?: number;
  HeadName?: string | null;
  AccountTypeID?: number;
  TypeName?: string | null;
};

type Transaction = {
  TransactionID: number;
  OrganizationID: number;
  ProjectID: number;
  TransactionDate: string;
  Description: string;
  ReferenceNumber: string;
  CreatedDate: string;
  CreatedBy: string | null;
  UpdatedDate?: string | null;
  UpdatedBy?: string | null;
  IsActive: boolean;
  IsDeleted: boolean;
  TotalCost: number;
  OrganizationName?: string;
  ProjectName?: string;
  Status: TransactionStatus;
  Details: TransactionDetail[];
};

// ============================
// DEMO DATA (Fallback)
// ============================
const DEMO_TRANSACTIONS: Transaction[] = [
  {
    TransactionID: 1,
    OrganizationID: 1,
    ProjectID: 1,
    TransactionDate: "2025-10-28T00:00:00",
    Description:
      "QW | Approved: Approved by manager | Rejected: Incorrect amount entered",
    ReferenceNumber: "BYTCRM 000001",
    CreatedDate: "2025-10-26T23:24:54.1",
    CreatedBy: "39db6e64-fd58-4c61-83e3-11febe2406c2",
    UpdatedDate: "2026-10-09T05:26:01.9966667",
    UpdatedBy: "752d47a4-046b-48f2-8c6a-787dd768ae84",
    IsActive: true,
    IsDeleted: false,
    TotalCost: 0.0,
    OrganizationName: "ByteHeart Technologies",
    ProjectName: "CRM Integration",
    Status: "PendingApproval",
    Details: [
      {
        DetailID: 1,
        TransactionID: 1,
        AccountID: 1,
        GroupID: 1,
        Debit: 99.0,
        Credit: 0.0,
        CreatedDate: "2025-10-26T23:24:54.11",
        CreatedBy: null,
        IsDeleted: false,
        AccountName: "Cash - Main Office\t",
        HeadID: 0,
        HeadName: null,
        AccountTypeID: 0,
        TypeName: null,
      },
      {
        DetailID: 2,
        TransactionID: 1,
        AccountID: 4,
        GroupID: 1,
        Debit: 0.0,
        Credit: 99.0,
        CreatedDate: "2025-10-26T23:24:54.1133333",
        CreatedBy: null,
        IsDeleted: false,
        AccountName: "Product Sales - ERP Software",
        HeadID: 0,
        HeadName: null,
        AccountTypeID: 0,
        TypeName: null,
      },
    ],
  },
  {
    TransactionID: 2,
    OrganizationID: 1,
    ProjectID: 2,
    TransactionDate: "2025-10-25T00:00:00",
    Description: "Office supplies purchase",
    ReferenceNumber: "BYTOFF 000002",
    CreatedDate: "2025-10-25T10:12:00",
    CreatedBy: null,
    IsActive: true,
    IsDeleted: false,
    TotalCost: 250.0,
    OrganizationName: "ByteHeart Technologies",
    ProjectName: "Office Operations",
    Status: "PendingApproval",
    Details: [
      {
        DetailID: 3,
        TransactionID: 2,
        AccountID: 5,
        GroupID: 1,
        Debit: 250.0,
        Credit: 0.0,
        AccountName: "Office Supplies Expense",
        HeadID: 0,
        HeadName: null,
        AccountTypeID: 0,
        TypeName: null,
      },
      {
        DetailID: 4,
        TransactionID: 2,
        AccountID: 1,
        GroupID: 1,
        Debit: 0.0,
        Credit: 250.0,
        AccountName: "Cash - Main Office",
        HeadID: 0,
        HeadName: null,
        AccountTypeID: 0,
        TypeName: null,
      },
    ],
  },
];

// ============================
// FILTER OPTIONS
// ============================
const STATUS_OPTIONS = [
  { label: "All Status", value: "all" },
  { label: "Pending Approval", value: "PendingApproval" },
  { label: "Approved", value: "Approved" },
  { label: "Rejected", value: "Rejected" },
  { label: "Draft", value: "Draft" },
  { label: "Posted", value: "Posted" },
];

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  Draft: { bg: "#f3f4f6", text: "#374151" },
  PendingApproval: { bg: "#fef3c7", text: "#d97706" },
  Approved: { bg: "#dcfce7", text: "#16a34a" },
  Rejected: { bg: "#fee2e2", text: "#dc2626" },
  Posted: { bg: "#dbeafe", text: "#2563eb" },
};

const PAGE_SIZE_OPTIONS = [10, 30, 50];

// ============================
// HELPERS
// ============================
const formatCurrency = (value: number): string => {
  if (value === null || value === undefined) return "0.00";
  return value.toFixed(2);
};

// ============================
// MAIN COMPONENT
// ============================
const ApprovalScreen = () => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [usingDemoData, setUsingDemoData] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modals
  const [showDetails, setShowDetails] = useState(false);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  const [selectedTransaction, setSelectedTransaction] =
    useState<Transaction | null>(null);
  const [actionTransactionId, setActionTransactionId] = useState<number | null>(
    null
  );

  // Form inputs for actions
  const [approveComments, setApproveComments] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [submitComments, setSubmitComments] = useState("");

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Dropdowns
  const [showStatusFilterDropdown, setShowStatusFilterDropdown] =
    useState(false);
  const [showPageSizeDropdown, setShowPageSizeDropdown] = useState(false);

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
  // NORMALIZE LIST
  // ============================
  const normalizeList = (data: any): Transaction[] => {
    if (Array.isArray(data)) return data;
    if (data?.Data && Array.isArray(data.Data)) return data.Data;
    if (data?.data && Array.isArray(data.data)) return data.data;
    if (data?.Items && Array.isArray(data.Items)) return data.Items;
    if (data?.items && Array.isArray(data.items)) return data.items;
    return [];
  };

  // ============================
  // GET ALL TRANSACTIONS
  // ============================
  const getTransactions = useCallback(async () => {
    try {
      setLoading(true);
      const response = await apiCall(API_BASE_URL, { method: "GET" });

      if (response.ok) {
        const data = await response.json();
        const list = normalizeList(data);

        if (list.length > 0) {
          list.sort(
            (a: Transaction, b: Transaction) =>
              new Date(b.CreatedDate || b.TransactionDate).getTime() -
              new Date(a.CreatedDate || a.TransactionDate).getTime()
          );
          setTransactions(list);
          setUsingDemoData(false);
          setPage(1);
        } else {
          setTransactions(DEMO_TRANSACTIONS);
          setUsingDemoData(true);
        }
      } else {
        console.log("GET transactions failed:", response.status);
        setTransactions(DEMO_TRANSACTIONS);
        setUsingDemoData(true);
      }
    } catch (err) {
      console.log("getTransactions error:", err);
      setTransactions(DEMO_TRANSACTIONS);
      setUsingDemoData(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    getTransactions();
  }, [getTransactions]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await getTransactions();
    setRefreshing(false);
  }, [getTransactions]);

  // ============================
  // GET BY ID (for details)
  // ============================
  const openDetails = (item: Transaction) => {
    setSelectedTransaction(item);
    setShowDetails(true);
  };

  // ============================
  // SUBMIT FOR APPROVAL
  // ============================
  const openSubmitModal = (id: number) => {
    setActionTransactionId(id);
    setSubmitComments("");
    setShowSubmitModal(true);
  };

  const submitTransaction = async () => {
    if (!actionTransactionId) return;
    try {
      setLoading(true);
      const response = await apiCall(
        `${API_BASE_URL}/${actionTransactionId}/submit`,
        {
          method: "POST",
          body: JSON.stringify({ comments: submitComments.trim() || null }),
        }
      );

      if (response.ok) {
        Alert.alert("Success", "Transaction submitted for approval.");
        setShowSubmitModal(false);
        await getTransactions();
      } else {
        const errText = await response.text();
        console.log("Submit failed:", errText);
        // fallback: update local state
        setTransactions((prev) =>
          prev.map((t) =>
            t.TransactionID === actionTransactionId
              ? { ...t, Status: "PendingApproval" }
              : t
          )
        );
        setUsingDemoData(true);
        Alert.alert("Success", "Submitted in demo mode.");
        setShowSubmitModal(false);
      }
    } catch (err) {
      console.log("submitTransaction error:", err);
      setTransactions((prev) =>
        prev.map((t) =>
          t.TransactionID === actionTransactionId
            ? { ...t, Status: "PendingApproval" }
            : t
        )
      );
      setUsingDemoData(true);
      Alert.alert("Success", "Submitted in demo mode.");
      setShowSubmitModal(false);
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // APPROVE
  // ============================
  const openApproveModal = (id: number) => {
    setActionTransactionId(id);
    setApproveComments("");
    setShowApproveModal(true);
  };

  const approveTransaction = async () => {
    if (!actionTransactionId) return;
    if (!approveComments.trim()) {
      Alert.alert("Validation", "Comments are required for approval.");
      return;
    }

    try {
      setLoading(true);
      const response = await apiCall(
        `${API_BASE_URL}/${actionTransactionId}/approve`,
        {
          method: "POST",
          body: JSON.stringify({ comments: approveComments.trim() }),
        }
      );

      if (response.ok) {
        Alert.alert("Success", "Transaction approved successfully.");
        setShowApproveModal(false);
        await getTransactions();
      } else {
        const errText = await response.text();
        console.log("Approve failed:", errText);
        setTransactions((prev) =>
          prev.map((t) =>
            t.TransactionID === actionTransactionId
              ? { ...t, Status: "Approved" }
              : t
          )
        );
        setUsingDemoData(true);
        Alert.alert("Success", "Approved in demo mode.");
        setShowApproveModal(false);
      }
    } catch (err) {
      console.log("approveTransaction error:", err);
      setTransactions((prev) =>
        prev.map((t) =>
          t.TransactionID === actionTransactionId
            ? { ...t, Status: "Approved" }
            : t
        )
      );
      setUsingDemoData(true);
      Alert.alert("Success", "Approved in demo mode.");
      setShowApproveModal(false);
    } finally {
      setLoading(false);
    }
  };

  // ============================
  // REJECT
  // ============================
  const openRejectModal = (id: number) => {
    setActionTransactionId(id);
    setRejectReason("");
    setShowRejectModal(true);
  };

  const rejectTransaction = async () => {
    if (!actionTransactionId) return;
    if (!rejectReason.trim()) {
      Alert.alert("Validation", "Rejection reason is required.");
      return;
    }

    try {
      setLoading(true);
      const response = await apiCall(
        `${API_BASE_URL}/${actionTransactionId}/reject`,
        {
          method: "POST",
          body: JSON.stringify({ rejectionReason: rejectReason.trim() }),
        }
      );

      if (response.ok) {
        Alert.alert("Success", "Transaction rejected.");
        setShowRejectModal(false);
        await getTransactions();
      } else {
        const errText = await response.text();
        console.log("Reject failed:", errText);
        setTransactions((prev) =>
          prev.map((t) =>
            t.TransactionID === actionTransactionId
              ? { ...t, Status: "Rejected" }
              : t
          )
        );
        setUsingDemoData(true);
        Alert.alert("Success", "Rejected in demo mode.");
        setShowRejectModal(false);
      }
    } catch (err) {
      console.log("rejectTransaction error:", err);
      setTransactions((prev) =>
        prev.map((t) =>
          t.TransactionID === actionTransactionId
            ? { ...t, Status: "Rejected" }
            : t
        )
      );
      setUsingDemoData(true);
      Alert.alert("Success", "Rejected in demo mode.");
      setShowRejectModal(false);
    } finally {
      setLoading(false);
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
  const filteredData = transactions.filter((item) => {
    const searchText = search.toLowerCase();
    const matchesSearch =
      item.ReferenceNumber?.toLowerCase().includes(searchText) ||
      item.Description?.toLowerCase().includes(searchText) ||
      item.OrganizationName?.toLowerCase().includes(searchText) ||
      item.ProjectName?.toLowerCase().includes(searchText);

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
    item: Transaction;
    index: number;
  }) => {
    const serialNumber = (page - 1) * pageSize + index + 1;
    const statusColors = STATUS_COLORS[item.Status] || STATUS_COLORS.Draft;
    const isPending = item.Status === "PendingApproval";

    return (
      <View style={styles.tableRow}>
        <View style={[styles.serialColumn, styles.columnBorder]}>
          <Text style={styles.serialText}>{serialNumber}</Text>
        </View>

        <View style={[styles.refColumn, styles.columnBorder]}>
          <Text style={styles.refText} numberOfLines={1}>
            {item.ReferenceNumber || "-"}
          </Text>
        </View>

        <View style={[styles.dateColumn, styles.columnBorder]}>
          <Text style={styles.dateText}>
            {formatDisplayDate(item.TransactionDate)}
          </Text>
        </View>

        <View style={[styles.descColumn, styles.columnBorder]}>
          <Text style={styles.descText} numberOfLines={2}>
            {item.Description || "-"}
          </Text>
        </View>

        <View style={[styles.orgColumn, styles.columnBorder]}>
          <Text style={styles.orgText} numberOfLines={1}>
            {item.OrganizationName || "-"}
          </Text>
        </View>

        <View style={[styles.projectColumn, styles.columnBorder]}>
          <Text style={styles.projectText} numberOfLines={1}>
            {item.ProjectName || "-"}
          </Text>
        </View>

        <View style={[styles.amountColumn, styles.columnBorder]}>
          <Text style={styles.amountText}>
            ${formatCurrency(item.TotalCost)}
          </Text>
        </View>

        <View style={[styles.statusColumn, styles.columnBorder]}>
          <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
            <Text style={[styles.statusText, { color: statusColors.text }]}>
              {item.Status}
            </Text>
          </View>
        </View>

        <View style={[styles.actionsColumn, styles.columnBorder]}>
          <TouchableOpacity
            style={[styles.actionButton, styles.viewButton]}
            onPress={() => openDetails(item)}
          >
            <Text style={styles.viewButtonText}>View</Text>
          </TouchableOpacity>

          {isPending ? (
            <>
              <TouchableOpacity
                style={[styles.actionButton, styles.approveButton]}
                onPress={() => openApproveModal(item.TransactionID)}
              >
                <Text style={styles.approveButtonText}>Approve</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionButton, styles.rejectButton]}
                onPress={() => openRejectModal(item.TransactionID)}
              >
                <Text style={styles.rejectButtonText}>Reject</Text>
              </TouchableOpacity>
            </>
          ) : item.Status === "Draft" || item.Status === "Rejected" ? (
            <TouchableOpacity
              style={[styles.actionButton, styles.submitButton]}
              onPress={() => openSubmitModal(item.TransactionID)}
            >
              <Text style={styles.submitButtonText}>Submit</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  };

  // ============================
  // UI
  // ============================
  return (
    <SafeAreaView style={styles.container}>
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
          <Text style={styles.title}>TRANSACTION APPROVALS</Text>
          <Text style={styles.subtitle}>
            Review, approve or reject pending transactions
          </Text>
        </View>
        <TouchableOpacity
          style={styles.refreshButton}
          onPress={getTransactions}
        >
          <Text style={styles.refreshButtonText}>↻ Refresh</Text>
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
            placeholder="Search by ref, description..."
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
                        statusFilter === item.value &&
                          styles.dropdownItemSelected,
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
                          statusFilter === item.value &&
                            styles.dropdownItemActive,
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
              <Text style={[styles.headerText, styles.refColumn, styles.columnBorder]}>REFERENCE</Text>
              <Text style={[styles.headerText, styles.dateColumn, styles.columnBorder]}>DATE</Text>
              <Text style={[styles.headerText, styles.descColumn, styles.columnBorder]}>DESCRIPTION</Text>
              <Text style={[styles.headerText, styles.orgColumn, styles.columnBorder]}>ORGANIZATION</Text>
              <Text style={[styles.headerText, styles.projectColumn, styles.columnBorder]}>PROJECT</Text>
              <Text style={[styles.headerText, styles.amountColumn, styles.columnBorder]}>AMOUNT</Text>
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
                keyExtractor={(item) => String(item.TransactionID)}
                renderItem={renderItem}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No transactions found.</Text>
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

      {/* ============================
          DETAILS MODAL
      ============================ */}
      <Modal
        visible={showDetails}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDetails(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.detailsModal}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Transaction Details</Text>
                <Text style={styles.modalSubtitle}>
                  {selectedTransaction?.ReferenceNumber}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowDetails(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedTransaction && (
              <ScrollView showsVerticalScrollIndicator>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Reference Number</Text>
                  <Text style={styles.detailValue}>
                    {selectedTransaction.ReferenceNumber}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Transaction Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDisplayDate(selectedTransaction.TransactionDate)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Description</Text>
                  <Text style={styles.detailValue}>
                    {selectedTransaction.Description || "-"}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Organization</Text>
                  <Text style={styles.detailValue}>
                    {selectedTransaction.OrganizationName || "-"}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Project</Text>
                  <Text style={styles.detailValue}>
                    {selectedTransaction.ProjectName || "-"}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Total Cost</Text>
                  <Text style={styles.detailValue}>
                    ${formatCurrency(selectedTransaction.TotalCost)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor:
                          STATUS_COLORS[selectedTransaction.Status]?.bg ||
                          "#f3f4f6",
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color:
                            STATUS_COLORS[selectedTransaction.Status]?.text ||
                            "#374151",
                        },
                      ]}
                    >
                      {selectedTransaction.Status}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Created Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(selectedTransaction.CreatedDate)}
                  </Text>
                </View>

                {/* Transaction Details Table */}
                <Text style={styles.sectionTitle}>Transaction Lines</Text>
                <View style={styles.detailsTable}>
                  <View style={styles.detailsTableHeader}>
                    <Text style={[styles.detailsHeaderText, { flex: 2 }]}>
                      Account
                    </Text>
                    <Text style={[styles.detailsHeaderText, { flex: 1, textAlign: "right" }]}>
                      Debit
                    </Text>
                    <Text style={[styles.detailsHeaderText, { flex: 1, textAlign: "right" }]}>
                      Credit
                    </Text>
                  </View>

                  {selectedTransaction.Details?.map((detail) => (
                    <View key={detail.DetailID} style={styles.detailsTableRow}>
                      <Text
                        style={[styles.detailsCellText, { flex: 2 }]}
                        numberOfLines={2}
                      >
                        {detail.AccountName?.trim() || "-"}
                      </Text>
                      <Text
                        style={[
                          styles.detailsCellText,
                          { flex: 1, textAlign: "right" },
                        ]}
                      >
                        ${formatCurrency(detail.Debit)}
                      </Text>
                      <Text
                        style={[
                          styles.detailsCellText,
                          { flex: 1, textAlign: "right" },
                        ]}
                      >
                        ${formatCurrency(detail.Credit)}
                      </Text>
                    </View>
                  ))}

                  <View style={styles.detailsTableFooter}>
                    <Text
                      style={[
                        styles.detailsFooterText,
                        { flex: 2, textAlign: "right" },
                      ]}
                    >
                      Total:
                    </Text>
                    <Text
                      style={[
                        styles.detailsFooterText,
                        { flex: 1, textAlign: "right" },
                      ]}
                    >
                      $
                      {formatCurrency(
                        selectedTransaction.Details?.reduce(
                          (sum, d) => sum + (d.Debit || 0),
                          0
                        ) || 0
                      )}
                    </Text>
                    <Text
                      style={[
                        styles.detailsFooterText,
                        { flex: 1, textAlign: "right" },
                      ]}
                    >
                      $
                      {formatCurrency(
                        selectedTransaction.Details?.reduce(
                          (sum, d) => sum + (d.Credit || 0),
                          0
                        ) || 0
                      )}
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

      {/* ============================
          APPROVE MODAL
      ============================ */}
      <Modal
        visible={showApproveModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowApproveModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.actionModal}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Approve Transaction</Text>
                <Text style={styles.modalSubtitle}>
                  Please provide your approval comments
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowApproveModal(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Comments *</Text>
            <TextInput
              value={approveComments}
              onChangeText={setApproveComments}
              placeholder="e.g. Approved by manager"
              placeholderTextColor="#9ca3af"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              style={[styles.input, styles.textArea]}
            />

            <View style={styles.formButtons}>
              <TouchableOpacity
                style={[styles.actionBtnLarge, styles.approveBtnLarge]}
                onPress={approveTransaction}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.actionBtnText}>Approve</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setShowApproveModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ============================
          REJECT MODAL
      ============================ */}
      <Modal
        visible={showRejectModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRejectModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.actionModal}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Reject Transaction</Text>
                <Text style={styles.modalSubtitle}>
                  Please provide a rejection reason
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowRejectModal(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Rejection Reason *</Text>
            <TextInput
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="e.g. Incorrect amount entered"
              placeholderTextColor="#9ca3af"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              style={[styles.input, styles.textArea]}
            />

            <View style={styles.formButtons}>
              <TouchableOpacity
                style={[styles.actionBtnLarge, styles.rejectBtnLarge]}
                onPress={rejectTransaction}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.actionBtnText}>Reject</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setShowRejectModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ============================
          SUBMIT MODAL
      ============================ */}
      <Modal
        visible={showSubmitModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSubmitModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.actionModal}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Submit for Approval</Text>
                <Text style={styles.modalSubtitle}>
                  Send this transaction for approval
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowSubmitModal(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Comments (optional)</Text>
            <TextInput
              value={submitComments}
              onChangeText={setSubmitComments}
              placeholder="Any notes for approver..."
              placeholderTextColor="#9ca3af"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              style={[styles.input, styles.textArea]}
            />

            <View style={styles.formButtons}>
              <TouchableOpacity
                style={[styles.actionBtnLarge, styles.submitBtnLarge]}
                onPress={submitTransaction}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.actionBtnText}>Submit</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setShowSubmitModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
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

  refreshButton: { backgroundColor: "#2563eb", paddingHorizontal: 16, paddingVertical: 12, borderRadius: 7, },

  refreshButtonText: { color: "#fff", fontSize: 13, fontWeight: "700", },

  filterContainer: { margin: 12, padding: 14, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e1e5e9", borderRadius: 8, flexDirection: "row", alignItems: "flex-end", flexWrap: "wrap", gap: 10, },

  filterInputContainer: { flex: 1, minWidth: 150, },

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

  tableWrapper: { minWidth: 1300, width: "100%", },

  flatListContent: { flexGrow: 1, },

  tableHeader: { flexDirection: "row", backgroundColor: "#f8fafc", borderBottomWidth: 2, borderBottomColor: "#d1d5db", paddingVertical: 13, },

  headerText: { fontSize: 10, fontWeight: "800", color: "#374151", textAlign: "center", },

  tableRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#e5e7eb", },

  columnBorder: { borderRightWidth: 1, borderRightColor: "#d1d5db", paddingHorizontal: 6, paddingVertical: 5, },

  serialColumn: { flex: 0, minWidth: 40, width: 40, },

  refColumn: { flex: 0, minWidth: 130, width: 130, },

  dateColumn: { flex: 0, minWidth: 95, width: 95, },

  descColumn: { flex: 0, minWidth: 180, width: 180, },

  orgColumn: { flex: 0, minWidth: 140, width: 140, },

  projectColumn: { flex: 0, minWidth: 130, width: 130, },

  amountColumn: { flex: 0, minWidth: 90, width: 90, },

  statusColumn: { flex: 0, minWidth: 110, width: 110, alignItems: "center", },

  actionsColumn: { flex: 0, minWidth: 220, width: 220, flexDirection: "row", justifyContent: "center", gap: 3, borderRightWidth: 0, },

  serialText: { fontSize: 12, color: "#6b7280", textAlign: "center", },

  refText: { fontSize: 12, fontWeight: "600", color: "#4b5563", textAlign: "center", },

  dateText: { fontSize: 12, color: "#374151", textAlign: "center", },

  descText: { fontSize: 11, color: "#374151", textAlign: "left", },

  orgText: { fontSize: 12, color: "#374151", textAlign: "center", },

  projectText: { fontSize: 12, color: "#374151", textAlign: "center", },

  amountText: { fontSize: 12, fontWeight: "700", color: "#111827", textAlign: "right", },

  statusBadge: { alignSelf: "center", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, },

  statusText: { fontSize: 10, fontWeight: "600", },

  actionButton: { paddingHorizontal: 7, paddingVertical: 4, borderRadius: 4, borderWidth: 1, },

  viewButton: { borderColor: "#3b82f6", },

  approveButton: { borderColor: "#16a34a" },

  rejectButton: { borderColor: "#ef4444" },

  submitButton: { borderColor: "#2563eb" },

  viewButtonText: { color: "#2563eb", fontSize: 9, fontWeight: "600", },

  approveButtonText: { color: "#16a34a", fontSize: 9, fontWeight: "600", },

  rejectButtonText: { color: "#dc2626", fontSize: 9, fontWeight: "600", },

  submitButtonText: { color: "#2563eb", fontSize: 9, fontWeight: "600", },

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

  detailsModal: { width: "100%", maxWidth: 620, maxHeight: "92%", backgroundColor: "#fff", borderRadius: 12, padding: 20, },

  actionModal: { width: "100%", maxWidth: 480, backgroundColor: "#fff", borderRadius: 12, padding: 20, },

  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20, },

  modalTitle: { fontSize: 21, fontWeight: "800", color: "#172033", },

  modalSubtitle: { marginTop: 5, fontSize: 13, color: "#6b7280", },

  closeText: { fontSize: 22, color: "#6b7280", padding: 3, },

  inputLabel: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 7, marginTop: 8, },

  input: { minHeight: 44, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 7, paddingHorizontal: 12, fontSize: 14, color: "#111827", backgroundColor: "#fff", marginBottom: 4, },

  textArea: { height: 90, paddingTop: 12, },

  formButtons: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: "#e5e7eb", },

  cancelButton: { backgroundColor: "#f3f4f6", paddingHorizontal: 22, paddingVertical: 12, borderRadius: 7, },

  cancelButtonText: { color: "#374151", fontWeight: "600", },

  actionBtnLarge: { paddingHorizontal: 25, paddingVertical: 12, borderRadius: 7, minWidth: 110, alignItems: "center" },

  approveBtnLarge: { backgroundColor: "#16a34a", },

  rejectBtnLarge: { backgroundColor: "#dc2626", },

  submitBtnLarge: { backgroundColor: "#2563eb", },

  actionBtnText: { color: "#fff", fontWeight: "700", },

  detailItem: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#e5e7eb", },

  detailLabel: { fontSize: 12, color: "#6b7280", marginBottom: 5, fontWeight: "600", },

  detailValue: { fontSize: 15, color: "#111827", fontWeight: "600", },

  sectionTitle: { fontSize: 15, fontWeight: "800", color: "#172033", marginTop: 20, marginBottom: 10 },

  detailsTable: { borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 6, overflow: "hidden", },

  detailsTableHeader: { flexDirection: "row", backgroundColor: "#f8fafc", paddingVertical: 10, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: "#d1d5db", },

  detailsHeaderText: { fontSize: 11, fontWeight: "800", color: "#374151" },

  detailsTableRow: { flexDirection: "row", paddingVertical: 10, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },

  detailsCellText: { fontSize: 12, color: "#374151" },

  detailsTableFooter: { flexDirection: "row", paddingVertical: 12, paddingHorizontal: 10, backgroundColor: "#f9fafb", borderTopWidth: 2, borderTopColor: "#d1d5db" },

  detailsFooterText: { fontSize: 13, fontWeight: "800", color: "#111827" },

  closeDetailsButton: { marginTop: 20, backgroundColor: "#111827", paddingVertical: 12, borderRadius: 7, alignItems: "center", },

  closeDetailsText: { color: "#fff", fontWeight: "700", },
});

export default ApprovalScreen;