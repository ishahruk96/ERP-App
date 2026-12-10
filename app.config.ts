import type { ExpoConfig } from "expo/config";

const env = {
  appName: "ERP",
  appSlug: "ERP",
  scheme: "erp",
  androidPackage: "com.bherp.app",
};

const config: ExpoConfig = {
  name: env.appName,
  slug: env.appSlug,
  version: "1.0.0",

  orientation: "portrait",

  icon: "./assets/images/icon.png",

  scheme: env.scheme,

  userInterfaceStyle: "automatic",

  newArchEnabled: true,

  ios: {
    supportsTablet: true,
  },

  android: {
    package: env.androidPackage,

    edgeToEdgeEnabled: true,

    softwareKeyboardLayoutMode: "resize",

    predictiveBackGestureEnabled: false,

    adaptiveIcon: {
      backgroundColor: "#E6F4FE",
      foregroundImage:
        "./assets/images/android-icon-foreground.png",
      backgroundImage:
        "./assets/images/android-icon-background.png",
      monochromeImage:
        "./assets/images/android-icon-monochrome.png",
    },

    permissions: ["INTERNET"],
  },

  web: {
    bundler: "metro",
    output: "static",
    favicon: "./assets/images/favicon.png",
  },

  plugins: [
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#ffffff",
        dark: {
          backgroundColor: "#000000",
        },
      },
    ],

    [
      "expo-build-properties",
      {
         android: {
          buildArchs: ["armeabi-v7a", "arm64-v8a"],
          minSdkVersion: 24,
          usesCleartextTraffic: true, // HTTP API support
          permissions: ["INTERNET"]
        },
      },
    ],
  ],

  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },

  extra: {
    router: {},

    eas: {
      projectId:
        "e2cbb57a-9d6b-474a-8cba-e3dc739307b7",
    },
  },
};

export default config;