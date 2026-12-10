import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, StatusBar, KeyboardAvoidingView, Platform, Dimensions } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";

const { width, height } = Dimensions.get('window');

export default function LoginScreen() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();

 const handleLogin = async () => {
  if (!username || !password) {
    Alert.alert("Error", "Please fill in all fields");
    return;
  }

  setLoading(true);

  try {
    console.log("Attempting login with username:", username);
    
    const response = await fetch("http://erp.byteheart.com/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        Username: username,
        Password: password,
      }),
    });

    const data = await response.json();
    console.log("Login Response Status:", response.status);
    console.log("Login Response Data:", JSON.stringify(data, null, 2));

    const userData = data.Data || data.data || data;
    const loginToken = userData.Token || userData.token || userData.access_token || data.Token || data.token || data.access_token;
    const loginSucceeded = response.ok && (data.Success === true || data.success === true || Boolean(loginToken));
    if (loginSucceeded) {
      console.log("Login successful!");
      
      console.log("Token from API:", userData.Token ? "Yes" : "No");
      console.log("RefreshToken from API:", userData.RefreshToken ? "Yes" : "No");
      
      // পুরাতন ডেটা ক্লিয়ার করুন
      await AsyncStorage.removeItem("user_full_data");
      await AsyncStorage.removeItem("user_token");
      await AsyncStorage.removeItem("token");
      await AsyncStorage.removeItem("refresh_token");
      await AsyncStorage.removeItem("user_session");
      await AsyncStorage.removeItem("user_refresh_token");
      await AsyncStorage.removeItem("user_permissions");
      await AsyncStorage.removeItem("user_project_permissions");

      // নতুন ডেটা প্রস্তুত করুন - data.Data থেকে
      const fullUserData = {
        UserId: userData.UserId || "",
        UserName: userData.UserName || "",
        RoleName: userData.RoleName || "",
        ApiKey: userData.ApiKey || "",
        RefreshToken: userData.RefreshToken || "",
        ExpiresAt: userData.ExpiresAt || "",
        Token: loginToken || "",
        Permissions: userData.Permissions || [],
        ProjectPermissions: userData.ProjectPermissions || [],
      };

      console.log("Saving user data:", fullUserData);
      
      // সম্পূর্ণ ডেটা সংরক্ষণ
      await AsyncStorage.setItem("user_full_data", JSON.stringify(fullUserData));

      // Token সংরক্ষণ করুন - data.Data থেকে
      if (loginToken && loginToken !== "") {
        await AsyncStorage.setItem("user_token", loginToken);
        await AsyncStorage.setItem("token", loginToken);
        console.log("Token saved successfully");
      } else {
        console.log("WARNING: No token received from API!");
      }

      // Refresh Token সংরক্ষণ করুন - data.Data থেকে
      if (userData.RefreshToken && userData.RefreshToken !== "") {
        await AsyncStorage.setItem("refresh_token", userData.RefreshToken);
        await AsyncStorage.setItem("user_refresh_token", userData.RefreshToken);
        console.log("Refresh Token saved successfully");
      }

      // ডেটা সংরক্ষণ হয়েছে কিনা চেক করুন
      const savedToken = await AsyncStorage.getItem("token");
      console.log("Saved token check:", savedToken ? "Yes (length: " + savedToken.length + ")" : "No");

      Alert.alert("Success", data.Message || "Login successful.");
      router.replace("/(tabs)/dashboard");
    } else {
      console.log("Login failed:", data.Message);
      Alert.alert("Login Failed", data.Message || "Invalid credentials");
    }
  } catch (error) {
    console.error("Login Error:", error);
    Alert.alert("Error", "Something went wrong. Please try again.");
  } finally {
    setLoading(false);
  }
};
// ডেটা পড়ার জন্য ফাংশন
const getUserData = async () => {
  try {
    const userData = await AsyncStorage.getItem("user_full_data");
    if (userData) {
      return JSON.parse(userData);
    }
    return null;
  } catch (error) {
    console.error("Error reading user data:", error);
    return null;
  }
};

// নির্দিষ্ট ডেটা পড়ার জন্য ফাংশন
const getToken = async () => {
  try {
    return await AsyncStorage.getItem("user_token");
  } catch (error) {
    console.error("Error reading token:", error);
    return null;
  }
};

const getPermissions = async () => {
  try {
    const userData = await getUserData();
    return userData?.Permissions || [];
  } catch (error) {
    console.error("Error reading permissions:", error);
    return [];
  }
};

const handleLogout = async () => {
  try {
    
    await AsyncStorage.removeItem("user_full_data");
    await AsyncStorage.removeItem("user_token");
    await AsyncStorage.removeItem("user_session");
    await AsyncStorage.removeItem("user_refresh_token");
    await AsyncStorage.removeItem("user_permissions");
    await AsyncStorage.removeItem("user_project_permissions");
    
    //router.replace("/login");
  } catch (error) {
    console.error("Logout error:", error);
  }
};


  return (
    <KeyboardAvoidingView 
      style={styles.container} 
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <StatusBar barStyle="light-content" backgroundColor="#0a1628" />
      
      {/* Full Display Background with Layers */}
      <View style={styles.fullBackground}>
        <View style={styles.backgroundLayer1} />
        <View style={styles.backgroundLayer2} />
        <View style={styles.backgroundLayer3} />
      </View>
      
      {/* Animated Background Elements */}
      <View style={styles.backgroundGradient}>
        <View style={styles.gradientTop} />
        <View style={styles.gradientBottom} />
        <View style={styles.gradientLeft} />
        <View style={styles.gradientRight} />
      </View>

      {/* Main Content */}
      <View style={styles.contentContainer}>
        
        {/* Header Section - ERP Logo Prominent */}
        <View style={styles.headerContainer}>
          {/* <View style={styles.erpLogoWrapper}>
            <View style={styles.erpLogoGradient}>
              <Text style={styles.erpLogoText}>ERP</Text>
            </View>
            <View style={styles.erpBadge}>
              <Text style={styles.erpBadgeText}>v3.0</Text>
            </View>
          </View> */}
          
          {/* <Text style={styles.logoText}>Enterprise Resource Planning</Text>
          <Text style={styles.subTitle}>Integrated Inventory Management System</Text> */}
          
          {/* <View style={styles.dividerContainer}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>SECURE LOGIN</Text>
            <View style={styles.dividerLine} />
          </View> */}
        </View>

        {/* Form Container */}
        <View style={styles.formContainer}>
          
          {/* Username Input */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>
              <Ionicons name="person-outline" size={16} color="#4fc3f7" /> 
              {" "}Username
            </Text>
            <View style={[styles.inputWrapper, username && styles.inputFilled]}>
              <TextInput
                style={styles.input}
                placeholder="Enter your username "
                placeholderTextColor="#8892a8"
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                selectionColor="#4fc3f7"
              />
            </View>
          </View>

          {/* Password Input */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>
              <Ionicons name="lock-closed-outline" size={16} color="#4fc3f7" /> 
              {" "}Password
            </Text>
            <View style={[styles.inputWrapper, password && styles.inputFilled]}>
              <TextInput
                style={styles.input}
                placeholder="Enter your  password"
                placeholderTextColor="#8892a8"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                selectionColor="#4fc3f7"
              />
              <TouchableOpacity 
                style={styles.eyeIcon} 
                onPress={() => setShowPassword(!showPassword)}
              >
                <Ionicons 
                  name={showPassword ? "eye-off-outline" : "eye-outline"} 
                  size={20} 
                  color="#8892a8" 
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Additional Options */}
          <View style={styles.optionsContainer}>
            <TouchableOpacity style={styles.rememberMe}>
              <View style={styles.checkbox}>
                <Ionicons name="checkmark" size={12} color="#fff" />
              </View>
              <Text style={styles.rememberText}>Remember me</Text>
            </TouchableOpacity>
            <TouchableOpacity>
              <Text style={styles.forgotPassword}>Forgot Password?</Text>
            </TouchableOpacity>
          </View>

          {/* Login Button */}
          <TouchableOpacity 
            style={[styles.loginBtn, loading && styles.loginBtnDisabled]} 
            onPress={handleLogin} 
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="#0a1628" size="small" />
            ) : (
              <View style={styles.btnContent}>
                <Text style={styles.loginText}>Sign In </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>© 2026 ByteHeart Enterprise Solutions</Text>
          <View style={styles.footerLinks}>
            <Text style={styles.footerLink}> </Text>
            {/* <View style={styles.footerDot} /> */}
            <Text style={styles.footerLink}> </Text>
            {/* <View style={styles.footerDot} /> */}
            <Text style={styles.footerLink}> </Text>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0a1628",
  },
  fullBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  backgroundLayer1: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#0a1628',
  },
  backgroundLayer2: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#152238',
    opacity: 0.7,
  },
  backgroundLayer3: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#0d1f3c',
    opacity: 0.5,
  },
  backgroundGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  gradientTop: {
    position: 'absolute',
    top: -height * 0.3,
    right: -width * 0.3,
    width: width * 0.8,
    height: width * 0.8,
    borderRadius: width * 0.4,
    backgroundColor: 'rgba(79, 195, 247, 0.06)',
  },
  gradientBottom: {
    position: 'absolute',
    bottom: -height * 0.2,
    left: -width * 0.4,
    width: width * 0.9,
    height: width * 0.9,
    borderRadius: width * 0.45,
    backgroundColor: 'rgba(79, 195, 247, 0.04)',
  },
  gradientLeft: {
    position: 'absolute',
    top: height * 0.2,
    left: -width * 0.2,
    width: width * 0.5,
    height: width * 0.5,
    borderRadius: width * 0.25,
    backgroundColor: 'rgba(79, 195, 247, 0.03)',
  },
  gradientRight: {
    position: 'absolute',
    bottom: height * 0.3,
    right: -width * 0.2,
    width: width * 0.5,
    height: width * 0.5,
    borderRadius: width * 0.25,
    backgroundColor: 'rgba(79, 195, 247, 0.03)',
  },
  contentContainer: {
    flex: 1,
    paddingHorizontal: 28,
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
    paddingBottom: 20,
    justifyContent: 'space-between',
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 10,
  },
  erpLogoWrapper: {
    position: 'relative',
    marginBottom: 16,
  },
  erpLogoGradient: {
    width: 100,
    height: 100,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#4fc3f7',
    shadowColor: '#4fc3f7',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 12,
  },
  erpLogoText: {
    fontSize: 42,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 4,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  erpBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: '#ff6b6b',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#0a1628',
  },
  erpBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  logoText: {
    fontSize: 20,
    fontWeight: '600',
    color: '#ffffff',
    letterSpacing: 1,
    marginTop: 4,
  },
  subTitle: {
    fontSize: 13,
    color: '#8892a8',
    marginTop: 4,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    width: '100%',
    maxWidth: 280,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  dividerText: {
    fontSize: 10,
    color: '#4a5568',
    fontWeight: '600',
    letterSpacing: 2,
    paddingHorizontal: 16,
  },
  formContainer: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  inputGroup: {
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: '#c8d0e0',
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 16,
    height: 52,
  },
  inputFilled: {
    borderColor: 'rgba(79, 195, 247, 0.4)',
    backgroundColor: 'rgba(79, 195, 247, 0.05)',
  },
  input: {
    flex: 1,
    color: '#ffffff',
    fontSize: 15,
    height: '100%',
    paddingVertical: 0,
  },
  eyeIcon: {
    padding: 8,
    marginRight: -4,
  },
  optionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 24,
  },
  rememberMe: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: 'rgba(79, 195, 247, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    backgroundColor: 'rgba(79, 195, 247, 0.1)',
  },
  rememberText: {
    fontSize: 13,
    color: '#8892a8',
  },
  forgotPassword: {
    fontSize: 13,
    color: '#4fc3f7',
    fontWeight: '500',
  },
  loginBtn: {
    width: '100%',
    backgroundColor: '#4fc3f7',
    height: 54,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#4fc3f7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  loginBtnDisabled: {
    opacity: 0.6,
    shadowOpacity: 0,
  },
  btnContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loginText: {
    color: '#0a1628',
    fontWeight: '700',
    fontSize: 16,
    letterSpacing: 0.3,
  },
  btnIcon: {
    marginLeft: 8,
  },
  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  securityText: {
    fontSize: 12,
    color: '#4a5568',
    marginLeft: 6,
    letterSpacing: 0.2,
  },
  footer: {
    alignItems: 'center',
    paddingTop: 10,
  },
  footerText: {
    color: '#4a5568',
    fontSize: 11,
    letterSpacing: 0.3,
  },
  footerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  footerLink: {
    color: '#4a5568',
    fontSize: 11,
    letterSpacing: 0.3,
  },
  footerDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#4a5568',
    marginHorizontal: 12,
  },
});
