import { Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

const formatAssetName = (asset, fallbackPrefix, index) => {
  const provided = String(asset && (asset.name || asset.fileName) || '').trim();
  if (provided) {
    return provided;
  }

  const ext = String(asset && asset.mimeType || '').split('/')[1] || 'dat';
  return `${fallbackPrefix}-${Date.now()}-${index + 1}.${ext}`;
};

const normalizeAssets = (assets, fallbackPrefix) => (Array.isArray(assets) ? assets : []).map((asset, index) => ({
  uri: asset.uri,
  name: formatAssetName(asset, fallbackPrefix, index),
  mimeType: String(asset.mimeType || asset.type || 'application/octet-stream'),
  size: Number(asset.size || 0)
}));

const requestLibraryPermission = async (message) => {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    Alert.alert('Permission needed', message);
    return false;
  }
  return true;
};

const requestCameraPermission = async (message) => {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    Alert.alert('Permission needed', message);
    return false;
  }
  return true;
};

export const pickDocumentUploads = async () => {
  const result = await DocumentPicker.getDocumentAsync({
    multiple: true,
    copyToCacheDirectory: true,
    type: [
      'image/*',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ]
  });

  if (result.canceled) {
    return [];
  }

  return normalizeAssets(result.assets, 'document');
};

export const pickImageUploads = async () => {
  const granted = await requestLibraryPermission('Allow photo access to attach an image to your concern or request.');
  if (!granted) {
    return [];
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsMultipleSelection: true,
    quality: 0.8
  });

  if (result.canceled) {
    return [];
  }

  return normalizeAssets(result.assets, 'photo');
};

export const pickSingleImageUpload = async () => {
  const granted = await requestLibraryPermission('Allow photo access to choose a resident profile picture.');
  if (!granted) {
    return null;
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsMultipleSelection: false,
    quality: 0.85
  });

  if (result.canceled) {
    return null;
  }

  const normalized = normalizeAssets(result.assets, 'profile-photo');
  return normalized[0] || null;
};

export const captureSingleImageUpload = async () => {
  const granted = await requestCameraPermission('Allow camera access to take a resident profile picture.');
  if (!granted) {
    return null;
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    quality: 0.85,
    cameraType: ImagePicker.CameraType.front
  });

  if (result.canceled) {
    return null;
  }

  const normalized = normalizeAssets(result.assets, 'profile-camera');
  return normalized[0] || null;
};

export const mergeUploads = (existingUploads, nextUploads) => {
  const combined = [...(Array.isArray(existingUploads) ? existingUploads : []), ...(Array.isArray(nextUploads) ? nextUploads : [])];
  const unique = [];

  combined.forEach((item) => {
    const key = `${item.uri}|${item.name}`;
    if (!unique.some((entry) => `${entry.uri}|${entry.name}` === key)) {
      unique.push(item);
    }
  });

  return unique.slice(0, 5);
};
