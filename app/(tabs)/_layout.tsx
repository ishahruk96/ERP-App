import { Ionicons } from "@expo/vector-icons";
import { Tabs, useRouter } from "expo-router";
import React, { useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Dimensions,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

export default function TabLayout() {
  const [sidebarVisible, setSidebarVisible] = useState(false);
  const [activeTab, setActiveTab] = useState("dashboard");
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const menuSections = [
    { title: "Dashboard", icon: "grid-outline", items: [{ label: "Dashboard", route: "/(tabs)/dashboard" }] },
    { title: "Account", icon: "person-circle-outline", items: [
      { label: "Accounts", route: "/(tabs)/Account/account" }, { label: "Head", route: "/(tabs)/Account/head" },
      { label: "Account Type", route: "/(tabs)/Account/accountType" }, { label: "Organization", route: "/(tabs)/Account/organization" },
      { label: "Project", route: "/(tabs)/Account/project" }, { label: "Posting Setup — Coming soon", route: "/(tabs)/Account/postingSetup" },
    ] },
    { title: "HR", icon: "business-outline", items: [
      { label: "Departments", route: "/(tabs)/HR/departments" }, { label: "Designation", route: "/(tabs)/HR/designations" },
      { label: "Employees", route: "/(tabs)/HR/employee" }, { label: "Applicants", route: "/(tabs)/HR/applicant" },
      { label: "Job Postings", route: "/(tabs)/HR/jobPostings" }, { label: "Interviews", route: "/(tabs)/HR/interviews" },
      { label: "LeaveTypes", route: "/(tabs)/HR/leaveType" }, { label: "Leave Requests — Coming soon", route: "/(tabs)/HR/leaveRequests" },
      { label: "Attendance — Coming soon", route: "/(tabs)/HR/attendance" }, { label: "Holidays", route: "/(tabs)/HR/holiday" },
    ] },
    { title: "Sales", icon: "cart-outline", items: [
      { label: "Dashboard", route: "/(tabs)/Sales/Dashboard" }, { label: "Customers", route: "/(tabs)/Sales/Customers" },
      { label: "Customer Groups", route: "/(tabs)/Sales/CustomerGroups" }, { label: "Products", route: "/(tabs)/Sales/Products" },
      { label: "Price Rules", route: "/(tabs)/Sales/PriceRules" }, { label: "Salespersons", route: "/(tabs)/Sales/Salespersons" },
      { label: "Quotations", route: "/(tabs)/Sales/Quotations" }, { label: "Orders", route: "/(tabs)/Sales/Orders" },
      { label: "Deliveries", route: "/(tabs)/Sales/Deliveries" }, { label: "Invoices", route: "/(tabs)/Sales/Invoices" },
      { label: "Payments", route: "/(tabs)/Sales/Payments" }, { label: "Credit Notes", route: "/(tabs)/Sales/CreditNotes" },
      { label: "Commissions", route: "/(tabs)/Sales/Commissions" }, { label: "Reports", route: "/(tabs)/Sales/Reports" },
    ] },
    { title: "Transaction", icon: "swap-horizontal-outline", items: [
      { label: "Transactions", route: "/(tabs)/Transaction/Transactions" }, { label: "Approvals", route: "/(tabs)/Transaction/Approvals" },
      { label: "Adjustments", route: "/(tabs)/Transaction/Adjustments" },
    ] },
    { title: "Payroll", icon: "cash-outline", items: [
      { label: "Dashboard — Coming soon", route: "/(tabs)/Payroll/PayrollReports" }, { label: "Periods", route: "/(tabs)/Payroll/PayrollPeriod" },
      { label: "Components", route: "/(tabs)/Payroll/SalaryComponent" }, { label: "Generate Payroll", route: "/(tabs)/Payroll/PayrollGeneration" },
      { label: "Payroll List", route: "/(tabs)/Payroll/PayrollReports" }, { label: "Loans", route: "/(tabs)/Payroll/EmployeeLoan" },
      { label: "Payments", route: "/(tabs)/Payroll/SalaryPayment" }, { label: "Reports", route: "/(tabs)/Payroll/PayrollReports" },
    ] },
    { title: "Inventory", icon: "cube-outline", items: [{ label: "Inventory — Coming soon", route: "/(tabs)/Inventory/index" }] },
    { title: "Purchase", icon: "bag-handle-outline", items: [{ label: "Purchase — Coming soon", route: "/(tabs)/Purchase/index" }] },
    { title: "CRM", icon: "people-outline", items: [{ label: "User Management", route: "/(tabs)/CRM/userManagement" }] },
    { title: "Projects", icon: "briefcase-outline", items: [{ label: "Projects — Coming soon", route: "/(tabs)/Projects/index" }] },
    { title: "Reports", icon: "bar-chart-outline", items: [
      { label: "Income Statement", route: "/(tabs)/Reports/IncomeStatement" }, { label: "Balance Sheet", route: "/(tabs)/Reports/BalanceSheet" },
      { label: "Cash Flow Report", route: "/(tabs)/Reports/CashFlowReport" }, { label: "Trial Balance", route: "/(tabs)/Reports/TrialBalance" },
      { label: "General Ledger", route: "/(tabs)/Reports/GeneralLedger" }, { label: "Chart Of Accounts — Coming soon", route: "/(tabs)/Reports/GeneralLedger" },
      { label: "Journal Entries", route: "/(tabs)/Reports/JournalEntries" }, { label: "AR Aging", route: "/(tabs)/Reports/ARAging" },
    ] },
    { title: "Security", icon: "shield-outline", items: [
      { label: "My Profile — Coming soon", route: "/(tabs)/Security/profile" }, { label: "User List — Coming soon", route: "/(tabs)/Security/users" },
      { label: "Roles & Permissions — Coming soon", route: "/(tabs)/Security/roles" }, { label: "Audit Logs — Coming soon", route: "/(tabs)/Security/auditLogs" },
    ] },
  ];

  const go = (path: string) => {
    setSidebarVisible(false);
    router.push(path as any);
  };

  const handleTabPress = (tabName: string, route: string) => {
    setActiveTab(tabName);
    router.push(route as any);
  };

  const handleMenuPress = () => {
    setSidebarVisible(!sidebarVisible);
  };

  const handleLogout = async () => {
    await AsyncStorage.multiRemove(["token", "user_token", "refresh_token"]);
    setSidebarVisible(false);
    router.replace("/" as any);
  };

  const handleDashboardPress = () => {
    setActiveTab("dashboard");
    router.push("/(tabs)/dashboard" as any);
  };

  const renderSidebar = () => (
    <Modal
      visible={sidebarVisible}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setSidebarVisible(false)}
    >
      <View style={styles.sidebarOverlay}>
        <TouchableOpacity
          style={styles.sidebarBackdrop}
          activeOpacity={1}
          onPress={() => setSidebarVisible(false)}
        />
        <View style={[styles.sidebarContainer, { paddingTop: insets.top }]}>
          <View style={styles.sidebarHeader}>
            <Ionicons name="menu-outline" size={30} color="#fff" />
            <Text style={styles.sidebarTitle}>ERP System</Text>
            <TouchableOpacity onPress={() => setSidebarVisible(false)}>
              <Ionicons name="close-outline" size={30} color="#fff" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.sidebarScroll}
            showsVerticalScrollIndicator={false}
          >
            {menuSections.map((section, index) => (
              <View key={index} style={styles.sidebarSection}>
                <View style={styles.sidebarSectionHeader}>
                  <Ionicons
                    name={section.icon as any}
                    size={20}
                    color="#64b5f6"
                  />
                  <Text style={styles.sidebarSectionTitle}>
                    {section.title}
                  </Text>
                </View>
                {section.items.map((item, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.sidebarMenuItem}
                    onPress={() => go(item.route)}
                  >
                    <Text style={styles.sidebarMenuText}>{item.label}</Text>
                    <Ionicons
                      name="chevron-forward-outline"
                      size={16}
                      color="#999"
                    />
                  </TouchableOpacity>
                ))}
                {index < menuSections.length - 1 && (
                  <View style={styles.sidebarDivider} />
                )}
              </View>
            ))}
          </ScrollView>

          <View style={styles.sidebarFooter}>
            <TouchableOpacity style={styles.sidebarFooterBtn} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={22} color="#fff" />
              <Text style={styles.sidebarFooterText}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  return (
    <View style={{ flex: 1, backgroundColor: "#f5f5f5" }}>
      <StatusBar barStyle="light-content" backgroundColor="#1565c0" />

      <View style={[styles.topNavbar, { paddingTop: insets.top }]}>
        <View style={styles.navbarContent}>
          <TouchableOpacity onPress={handleMenuPress} style={styles.navLeftBtn}>
            <Ionicons name="menu-outline" size={28} color="#fff" />
          </TouchableOpacity>

          <View style={styles.navCenter} />

          <View style={styles.navRight}>
            <TouchableOpacity
              onPress={handleDashboardPress}
              style={styles.dashboardBtn}
            >
              <Ionicons name="grid-outline" size={26} color="#fff" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleTabPress("profile", "/(tabs)/profile")}
              style={styles.profileBtn}
            >
              <Ionicons name="person-circle-outline" size={32} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <View style={{ flex: 1 }}>
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarStyle: { display: "none" },
          }}
        >
          <Tabs.Screen
            name="dashboard"
            listeners={{
              tabPress: (e) => {
                setActiveTab("dashboard");
              },
            }}
          />
          <Tabs.Screen
            name="Account/accountType"
            listeners={{
              tabPress: (e) => {
                setActiveTab("account");
              },
            }}
          />
          <Tabs.Screen
            name="profile"
            listeners={{
              tabPress: (e) => {
                setActiveTab("profile");
              },
            }}
          />
          <Tabs.Screen name="Sales/Dashboard" />
          <Tabs.Screen name="Sales/Customers" />
          <Tabs.Screen name="Sales/CustomerGroups" />
          <Tabs.Screen name="Sales/Products" />
          <Tabs.Screen name="Sales/PriceRules" />
          <Tabs.Screen name="Sales/Salespersons" />
          <Tabs.Screen name="Sales/Quotations" />
          <Tabs.Screen name="Sales/Orders" />
          <Tabs.Screen name="Sales/Deliveries" />
          <Tabs.Screen name="Sales/Invoices" />
          <Tabs.Screen name="Sales/Payments" />
          <Tabs.Screen name="Sales/CreditNotes" />
          <Tabs.Screen name="Sales/Commissions" />
          <Tabs.Screen name="Sales/Reports" />
        </Tabs>
      </View>

      {renderSidebar()}
    </View>
  );
}

const styles = StyleSheet.create({
  topNavbar: {
    backgroundColor: "#1565c0",
    paddingHorizontal: 16,
    paddingBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
    zIndex: 10,
  },
  navbarContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: 56,
  },
  navLeftBtn: {
    padding: 4,
  },
  navCenter: {
    flex: 1,
    alignItems: "center",
  },
  dashboardBtn: {
    padding: 8,
    borderRadius: 10,
  },
  navRight: {
    flexDirection: "row",
    alignItems: "center",
  },
  profileBtn: {
    padding: 2,
  },

  sidebarOverlay: {
    flex: 1,
    flexDirection: "row",
  },
  sidebarBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  sidebarContainer: {
    width: width * 0.78,
    backgroundColor: "#0d47a1",
    height: "100%",
  },
  sidebarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.1)",
  },
  sidebarTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "bold",
    letterSpacing: 0.5,
  },
  sidebarScroll: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  sidebarSection: {
    marginBottom: 12,
  },
  sidebarSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
  },
  sidebarSectionTitle: {
    color: "#64b5f6",
    fontSize: 16,
    fontWeight: "600",
    marginLeft: 10,
    letterSpacing: 0.3,
  },
  sidebarMenuItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginLeft: 30,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.05)",
    marginBottom: 2,
  },
  sidebarMenuText: {
    color: "#e3f2fd",
    fontSize: 14,
    fontWeight: "400",
  },
  sidebarDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.08)",
    marginVertical: 8,
  },
  sidebarFooter: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.1)",
  },
  sidebarFooterBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 10,
  },
  sidebarFooterText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "500",
    marginLeft: 12,
  },
});
