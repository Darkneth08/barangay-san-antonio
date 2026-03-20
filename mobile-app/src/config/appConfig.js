import { NativeModules, Platform } from 'react-native';
import Constants from 'expo-constants';

export const APP_NAME = 'Barangay San Antonio';

const API_PORT = '3000';
const API_PATH = '/api/mobile';
const MANUAL_API_HOST = '192.168.1.141';

const normalizeHost = (value) => {
  const rawValue = String(value || '').trim();
  if (!rawValue) {
    return '';
  }

  const sanitized = rawValue
    .replace(/^exp:\/\//i, '')
    .replace(/^exps:\/\//i, '')
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/\?.*$/, '')
    .trim();

  if (!sanitized) {
    return '';
  }

  return sanitized.split(':')[0].trim();
};

const normalizeApiBaseUrl = (value) => String(value || '').trim().replace(/\/+$/, '');
const extractHost = (value) => normalizeHost(value);

const getWindowHost = () => (
  Platform.OS === 'web'
  && typeof window !== 'undefined'
  && window.location
  && window.location.hostname
    ? String(window.location.hostname || '').trim()
    : ''
);

const getConfiguredApiBaseUrl = () => {
  const expoConfig = Constants.expoConfig || {};
  const expoExtra = expoConfig.extra || {};
  const candidate = String(
    expoExtra.apiBaseUrl
    || (typeof process !== 'undefined' && process.env ? process.env.EXPO_PUBLIC_API_BASE_URL : '')
    || ''
  ).trim();

  return normalizeApiBaseUrl(candidate);
};

const collectRuntimeCandidates = () => {
  const expoConfig = Constants.expoConfig || {};
  const manifest2 = Constants.manifest2 || {};
  const manifest = Constants.manifest || {};
  const expoClient = manifest2.extra && manifest2.extra.expoClient ? manifest2.extra.expoClient : {};
  const runtimeCandidates = [
    getWindowHost(),
    expoConfig.hostUri,
    expoConfig.debuggerHost,
    expoClient.hostUri,
    expoClient.bundleUrl,
    manifest2.launchAsset ? manifest2.launchAsset.url : '',
    manifest.debuggerHost,
    manifest.bundleUrl,
    NativeModules && NativeModules.SourceCode ? NativeModules.SourceCode.scriptURL : '',
    NativeModules && NativeModules.PlatformConstants ? NativeModules.PlatformConstants.ServerHost : '',
    typeof global !== 'undefined' && global.location ? global.location.href : ''
  ];

  return runtimeCandidates
    .map(extractHost)
    .filter(Boolean);
};

const buildApiOrigin = (host) => `http://${host}:${API_PORT}${API_PATH}`;
const CONFIGURED_API_BASE_URL = getConfiguredApiBaseUrl();

export const API_HOST_CANDIDATES = Array.from(new Set([
  ...collectRuntimeCandidates(),
  MANUAL_API_HOST,
  '10.0.2.2',
  'localhost',
  '127.0.0.1'
].map((host) => String(host || '').trim()).filter(Boolean)));

export const API_HOST = API_HOST_CANDIDATES[0] || MANUAL_API_HOST;
export const API_BASE_URL = CONFIGURED_API_BASE_URL || buildApiOrigin(API_HOST);
export const API_BASE_URLS = Array.from(new Set([
  ...(CONFIGURED_API_BASE_URL ? [CONFIGURED_API_BASE_URL] : []),
  ...API_HOST_CANDIDATES.map(buildApiOrigin)
]));

export const REQUEST_TIMEOUT_MS = 20000;
