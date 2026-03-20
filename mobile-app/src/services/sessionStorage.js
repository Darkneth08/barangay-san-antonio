import * as SecureStore from 'expo-secure-store';

const MOBILE_SESSION_KEY = 'barangay_resident_mobile_session';

let inMemoryToken = '';

const canUseSecureStore = async () => {
  try {
    return await SecureStore.isAvailableAsync();
  } catch (error) {
    return false;
  }
};

export const saveResidentSession = async (token) => {
  const cleanToken = String(token || '').trim();
  inMemoryToken = cleanToken;

  if (!cleanToken) {
    return;
  }

  if (await canUseSecureStore()) {
    await SecureStore.setItemAsync(MOBILE_SESSION_KEY, JSON.stringify({
      token: cleanToken,
      savedAt: new Date().toISOString()
    }));
  }
};

export const loadResidentSession = async () => {
  if (await canUseSecureStore()) {
    const rawValue = await SecureStore.getItemAsync(MOBILE_SESSION_KEY);
    if (!rawValue) {
      return inMemoryToken ? { token: inMemoryToken } : null;
    }

    try {
      const parsed = JSON.parse(rawValue);
      const token = String(parsed && parsed.token ? parsed.token : '').trim();
      inMemoryToken = token;
      return token ? { token, savedAt: parsed.savedAt || null } : null;
    } catch (error) {
      await SecureStore.deleteItemAsync(MOBILE_SESSION_KEY);
      inMemoryToken = '';
      return null;
    }
  }

  return inMemoryToken ? { token: inMemoryToken } : null;
};

export const clearResidentSession = async () => {
  inMemoryToken = '';
  if (await canUseSecureStore()) {
    await SecureStore.deleteItemAsync(MOBILE_SESSION_KEY);
  }
};
