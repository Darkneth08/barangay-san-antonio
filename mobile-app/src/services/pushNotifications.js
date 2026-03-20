import { Platform } from 'react-native';
import * as Device from 'expo-device';
import Constants from 'expo-constants';

let notificationsModulePromise = null;
let notificationHandlerConfigured = false;

const getExecutionEnvironment = () => {
  const executionEnvironment = String(Constants.executionEnvironment || '').trim();
  const appOwnership = String(Constants.appOwnership || '').trim();
  return executionEnvironment || appOwnership || 'unknown';
};

const isExpoGoEnvironment = () => {
  const executionEnvironment = String(Constants.executionEnvironment || '').toLowerCase();
  const appOwnership = String(Constants.appOwnership || '').toLowerCase();
  return executionEnvironment === 'storeclient' || appOwnership === 'expo';
};

const getProjectId = () => {
  const fromExpoConfig = Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.eas
    ? Constants.expoConfig.extra.eas.projectId
    : '';
  const fromEasConfig = Constants.easConfig ? Constants.easConfig.projectId : '';
  return String(fromExpoConfig || fromEasConfig || '').trim();
};

const getUnsupportedExpoGoStatus = () => ({
  enabled: false,
  permissionStatus: 'unsupported',
  reason: 'expo-go-remote-push-unavailable',
  environment: getExecutionEnvironment(),
  message: 'Remote push notifications are not available in Expo Go. Use a development build or production app to enable device push alerts.'
});

const loadNotificationsModule = async () => {
  if (!notificationsModulePromise) {
    notificationsModulePromise = Promise.resolve().then(() => {
      const loadedModule = require('expo-notifications');
      const Notifications = loadedModule && loadedModule.default ? loadedModule.default : loadedModule;

      if (!notificationHandlerConfigured) {
        Notifications.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowAlert: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
            shouldShowBanner: true,
            shouldShowList: true
          })
        });
        notificationHandlerConfigured = true;
      }

      return Notifications;
    });
  }

  return notificationsModulePromise;
};

export const registerForPushNotificationsAsync = async () => {
  if (isExpoGoEnvironment()) {
    return getUnsupportedExpoGoStatus();
  }

  if (!Device.isDevice) {
    return {
      enabled: false,
      permissionStatus: 'unsupported',
      reason: 'physical-device-required',
      environment: getExecutionEnvironment(),
      message: 'Push notifications require a physical device.'
    };
  }

  try {
    const Notifications = await loadNotificationsModule();
    const currentPermissions = await Notifications.getPermissionsAsync();
    let finalStatus = currentPermissions.status;

    if (finalStatus !== 'granted') {
      const requestedPermissions = await Notifications.requestPermissionsAsync();
      finalStatus = requestedPermissions.status;
    }

    if (finalStatus !== 'granted') {
      return {
        enabled: false,
        permissionStatus: finalStatus || 'denied',
        reason: 'permission-denied',
        environment: getExecutionEnvironment(),
        message: 'Notification permission was not granted on this device.'
      };
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#E8891F'
      });
    }

    const projectId = getProjectId();
    const tokenResponse = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    return {
      enabled: true,
      token: tokenResponse.data,
      permissionStatus: finalStatus,
      platform: Platform.OS,
      deviceName: Device.deviceName || `${Platform.OS} device`,
      environment: getExecutionEnvironment(),
      message: 'Device push notifications are enabled.'
    };
  } catch (error) {
    const message = String((error && error.message) || error || '').trim();
    const normalizedMessage = message.toLowerCase();

    if (
      normalizedMessage.includes('expo go')
      || (
        normalizedMessage.includes('push notifications')
        && normalizedMessage.includes('removed from expo go')
      )
    ) {
      return getUnsupportedExpoGoStatus();
    }

    return {
      enabled: false,
      permissionStatus: 'error',
      reason: 'push-registration-failed',
      environment: getExecutionEnvironment(),
      message: message || 'Push notification setup failed.'
    };
  }
};

export const addNotificationReceivedListener = async (handler) => {
  if (isExpoGoEnvironment()) {
    return {
      remove: () => {}
    };
  }

  const Notifications = await loadNotificationsModule();
  return Notifications.addNotificationReceivedListener(handler);
};

export const addNotificationResponseListener = async (handler) => {
  if (isExpoGoEnvironment()) {
    return {
      remove: () => {}
    };
  }

  const Notifications = await loadNotificationsModule();
  return Notifications.addNotificationResponseReceivedListener(handler);
};

export const isExpoGoPushUnsupported = () => isExpoGoEnvironment();
