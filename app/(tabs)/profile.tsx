// app/(tabs)/profile.tsx
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";

const TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refresh_token";

type UserProfile = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  organization?: string;
};

const ProfileScreen = () => {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [logoutLoading, setLogoutLoading] = useState(false);

  // ============================
  // GET TOKEN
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

  // ============================
  // GET HEADERS WITH TOKEN
  // ============================
  const getHeaders = async () => {
    const token = await getToken();
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  };

  // ============================
  // GET USER PROFILE
  // ============================
  const getUserProfile = async () => {
    try {
      setLoading(true);
      
      // Try to get user info from stored data
      const userData = await AsyncStorage.getItem("user_profile");
      
      if (userData) {
        setUserProfile(JSON.parse(userData));
      } else {
        // Demo profile data
        const demoProfile: UserProfile = {
          id: "39db6e64-fd58-4c61-83e3-11febe2406c2",
          email: "admin@byteheart.com",
          firstName: "Admin",
          lastName: "User",
          role: "Administrator",
          organization: "ByteHeart Technologies"
        };
        setUserProfile(demoProfile);
        await AsyncStorage.setItem("user_profile", JSON.stringify(demoProfile));
      }
    } catch (error) {
      console.error("Error fetching profile:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getUserProfile();
  }, []);

  // ============================
  // LOGOUT - Navigate to Login (index.tsx)
  // ============================
  const handleLogout = async () => {
    Alert.alert(
      "Logout",
      "Are you sure you want to logout?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Logout",
          style: "destructive",
          onPress: async () => {
            try {
              setLogoutLoading(true);
              
              // Call logout API
              const headers = await getHeaders();
              const response = await fetch(
                "http://erp.byteheart.com/api/auth/logout",
                {
                  method: "POST",
                  headers: headers,
                }
              );

              console.log("Logout response status:", response.status);

              // Clear all stored data
              await AsyncStorage.multiRemove([
                TOKEN_KEY,
                "user_token",
                REFRESH_TOKEN_KEY,
                "user_profile",
                // Add any other keys you store
              ]);

              // Navigate to login page (index.tsx)
              // Using replace to prevent going back to profile
              router.replace("/");
              
            } catch (error) {
              console.error("Logout Error:", error);
              // Still clear storage even if API fails
              await AsyncStorage.multiRemove([
                TOKEN_KEY,
                "user_token",
                REFRESH_TOKEN_KEY,
                "user_profile",
              ]);
              router.replace("/");
            } finally {
              setLogoutLoading(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#000" />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Profile Header */}
        <View style={styles.headerSection}>
          <View style={styles.avatarContainer}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {userProfile?.firstName?.[0]}{userProfile?.lastName?.[0] || "U"}
              </Text>
            </View>
          </View>
          
          <Text style={styles.userName}>
            {userProfile?.firstName} {userProfile?.lastName}
          </Text>
          <Text style={styles.userEmail}>{userProfile?.email}</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>{userProfile?.role || "User"}</Text>
          </View>
        </View>

        {/* Profile Details */}
        <View style={styles.detailsSection}>
          <Text style={styles.sectionTitle}>Profile Information</Text>
          
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>First Name</Text>
            <Text style={styles.detailValue}>{userProfile?.firstName || "-"}</Text>
          </View>
          
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Last Name</Text>
            <Text style={styles.detailValue}>{userProfile?.lastName || "-"}</Text>
          </View>
          
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Email</Text>
            <Text style={styles.detailValue}>{userProfile?.email || "-"}</Text>
          </View>
          
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>User ID</Text>
            <Text style={styles.detailValue}>{userProfile?.id || "-"}</Text>
          </View>
          
          {userProfile?.organization && (
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Organization</Text>
              <Text style={styles.detailValue}>{userProfile.organization}</Text>
            </View>
          )}
        </View>

        {/* Logout Button at Bottom */}
        <View style={styles.logoutContainer}>
          <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleLogout}
            disabled={logoutLoading}
          >
            {logoutLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                {/* <Text style={styles.logoutIcron}>⏻</Text> */}
                <Text style={styles.logoutText}>Logout</Text>
              </>
            )}
          </TouchableOpacity>
          <Text style={styles.versionText}>Version 1.0.0</Text>
        </View>
      </ScrollView>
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
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 30,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f7f8fa",
  },
  loadingText: {
    marginTop: 12,
    color: "#6b7280",
    fontSize: 14,
  },
  headerSection: {
    backgroundColor: "#fff",
    alignItems: "center",
    paddingVertical: 30,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  avatarContainer: {
    position: "relative",
    marginBottom: 16,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#111827",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    fontSize: 40,
    fontWeight: "700",
    color: "#fff",
  },
  userName: {
    fontSize: 22,
    fontWeight: "800",
    color: "#172033",
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 14,
    color: "#6b7280",
    marginBottom: 10,
  },
  roleBadge: {
    backgroundColor: "#e5e7eb",
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 12,
  },
  roleText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
  },
  detailsSection: {
    backgroundColor: "#fff",
    margin: 16,
    padding: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#172033",
    marginBottom: 16,
  },
  detailItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  detailLabel: {
    fontSize: 12,
    color: "#6b7280",
    marginBottom: 4,
    fontWeight: "600",
  },
  detailValue: {
    fontSize: 15,
    color: "#111827",
    fontWeight: "500",
  },
  logoutContainer: {
    marginTop: "auto",
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  logoutButton: {
    backgroundColor: "#ef4444",
    borderRadius: 10,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  logoutIcon: {
    fontSize: 20,
    color: "#fff",
  },
  logoutText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  versionText: {
    textAlign: "center",
    color: "#9ca3af",
    fontSize: 12,
    marginTop: 12,
  },
});

export default ProfileScreen;