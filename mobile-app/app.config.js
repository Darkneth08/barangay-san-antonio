const env = process.env;

const DEFAULT_OWNER = 'kenneth2003';
const DEFAULT_EAS_PROJECT_ID = '40c8974b-d95f-4527-830c-e4c254ab2e9b';
const DEFAULT_APP_SCHEME = 'barangaysanantonio';
const DEFAULT_ICON_PATH = './assets/icon.png';
const DEFAULT_ADAPTIVE_ICON_PATH = './assets/adaptive-icon.png';
const DEFAULT_SPLASH_ICON_PATH = './assets/splash-icon.png';

const appName = env.EXPO_APP_NAME || 'Barangay San Antonio';
const appVersion = env.EXPO_APP_VERSION || '1.0.0';
const androidPackage = env.EXPO_ANDROID_PACKAGE || 'com.barangaysanantonio.mobile';
const iosBundleIdentifier = env.EXPO_IOS_BUNDLE_IDENTIFIER || 'com.barangaysanantonio.mobile';
const apiBaseUrl = env.EXPO_PUBLIC_API_BASE_URL || '';
const projectId = env.EXPO_PROJECT_ID || DEFAULT_EAS_PROJECT_ID;
const owner = env.EXPO_OWNER || DEFAULT_OWNER;

module.exports = ({ config }) => ({
  expo: {
    ...config,
    name: appName,
    slug: 'barangay-san-antonio-mobile',
    scheme: DEFAULT_APP_SCHEME,
    owner,
    version: appVersion,
    orientation: 'portrait',
    userInterfaceStyle: 'light',
    icon: DEFAULT_ICON_PATH,
    runtimeVersion: {
      policy: 'appVersion'
    },
    updates: {
      url: 'https://u.expo.dev/' + projectId,
      fallbackToCacheTimeout: 0
    },
    splash: {
      image: DEFAULT_SPLASH_ICON_PATH,
      resizeMode: 'contain',
      backgroundColor: '#f4f8fc'
    },
    assetBundlePatterns: ['**/*'],
    ios: {
      supportsTablet: true,
      bundleIdentifier: iosBundleIdentifier,

      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSPhotoLibraryUsageDescription: 'Allow Barangay San Antonio to access your photos so you can attach supporting images to complaints and service requests.',
        NSCameraUsageDescription: 'Allow Barangay San Antonio to use the camera so you can capture profile photos and supporting documents.',
      }
    },
    android: {
      package: androidPackage,

      adaptiveIcon: {
        foregroundImage: DEFAULT_ADAPTIVE_ICON_PATH,
        backgroundColor: '#f4f8fc'
      },
      permissions: [
        'CAMERA'
      ],
      blockedPermissions: [
        'android.permission.RECORD_AUDIO'
      ]
    },
    plugins: [
      'expo-notifications',
      [
        'expo-image-picker',
        {
          photosPermission: 'Allow Barangay San Antonio to access your photos so you can attach supporting images to complaints and service requests.',
          cameraPermission: 'Allow Barangay San Antonio to use the camera so you can capture profile photos and supporting documents.'
        }
      ],
      'expo-document-picker',
      'expo-updates'
    ],
    extra: {
      apiBaseUrl,
      eas: {
        projectId
      }
    }
  }
});



