import { API_BASE_URL, API_BASE_URLS, REQUEST_TIMEOUT_MS } from '../config/appConfig';
import { mockBootstrap } from '../data/mockData';

let mobileAuthToken = '';
let activeApiBaseUrl = API_BASE_URL;

const inferMimeTypeFromName = (name) => {
  const lower = String(name || '').toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  return 'application/octet-stream';
};

const normalizeUploadFile = (file, fieldName, index) => {
  if (!file || !file.uri) {
    return null;
  }

  const providedName = String(file.name || file.fileName || '').trim();
  const inferredName = providedName || `${fieldName}-${Date.now()}-${index + 1}`;
  return {
    uri: file.uri,
    name: inferredName,
    type: String(file.mimeType || file.type || inferMimeTypeFromName(inferredName))
  };
};

const buildMultipartBody = (form, fileFieldName) => {
  const data = new FormData();
  Object.entries(form || {}).forEach(([key, value]) => {
    if (key === fileFieldName) {
      return;
    }
    if (value === undefined || value === null) {
      return;
    }
    data.append(key, String(value));
  });

  const sourceValue = form && form[fileFieldName];
  const files = Array.isArray(sourceValue)
    ? sourceValue
    : (sourceValue ? [sourceValue] : []);
  files.forEach((file, index) => {
    const normalized = normalizeUploadFile(file, fileFieldName, index);
    if (normalized) {
      data.append(fileFieldName, normalized);
    }
  });
  return data;
};

const withTimeout = async (promise, timeoutMs) => {
  let timerId;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timerId = setTimeout(() => reject(new Error('Request timeout')), timeoutMs);
      })
    ]);
  } finally {
    clearTimeout(timerId);
  }
};

const normalizePayload = async (response) => {
  const text = await response.text();
  if (!text) {
    return {};
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error('Invalid server response');
  }
};

const createRequestError = (message, payload = {}) => {
  const error = new Error(message || 'Request failed');
  error.payload = payload;
  return error;
};

const isRetryableNetworkError = (error) => {
  const message = String((error && error.message) || '').toLowerCase();
  return (
    message.includes('request timeout') ||
    message.includes('network request failed') ||
    message.includes('failed to fetch') ||
    message.includes('networkerror')
  );
};

const createConnectivityError = () => createRequestError(
  'Unable to reach the mobile server. Make sure the web server is running and your phone is connected to the same Wi-Fi as this PC.',
  { connectivity: true }
);

const buildRequestOptions = (options = {}) => {
  const headers = {
    Accept: 'application/json',
    ...(mobileAuthToken ? { Authorization: `Bearer ${mobileAuthToken}` } : {}),
    ...(options.headers || {})
  };

  const requestOptions = {
    method: options.method || 'GET',
    headers
  };

  if (options.body !== undefined) {
    if (options.body instanceof FormData) {
      requestOptions.body = options.body;
    } else {
      requestOptions.body = JSON.stringify(options.body);
      requestOptions.headers['Content-Type'] = 'application/json';
    }
  }

  return requestOptions;
};

const requestJson = async (path, options = {}) => {
  const requestOptions = buildRequestOptions(options);
  const candidates = [activeApiBaseUrl, ...API_BASE_URLS.filter((origin) => origin !== activeApiBaseUrl)];
  let sawConnectivityFailure = false;

  for (const baseUrl of candidates) {
    try {
      const response = await withTimeout(
        fetch(`${baseUrl}${path}`, requestOptions),
        REQUEST_TIMEOUT_MS
      );

      const payload = await normalizePayload(response);
      if (!response.ok || payload.success === false) {
        throw createRequestError((payload && payload.error) || 'Request failed', payload || {});
      }

      activeApiBaseUrl = baseUrl;
      return payload.data;
    } catch (error) {
      if (isRetryableNetworkError(error)) {
        sawConnectivityFailure = true;
        continue;
      }
      throw error;
    }
  }

  if (sawConnectivityFailure) {
    throw createConnectivityError();
  }

  throw createRequestError('Request failed');
};

export const setMobileAuthToken = (token) => {
  mobileAuthToken = String(token || '').trim();
};

export const clearMobileAuthToken = () => {
  mobileAuthToken = '';
};

export const fetchBootstrap = async () => {
  try {
    return await requestJson('/bootstrap');
  } catch (error) {
    return mockBootstrap;
  }
};

export const fetchAnnouncements = async (filters = {}) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  });

  try {
    return await requestJson(`/announcements${params.toString() ? `?${params.toString()}` : ''}`);
  } catch (error) {
    return {
      items: mockBootstrap.announcements,
      categories: []
    };
  }
};

export const fetchAnnouncementDetail = async (id) => requestJson(`/announcements/${id}`);
export const fetchServices = async () => requestJson('/services');
export const fetchContact = async () => requestJson('/contact');
export const fetchBookingCatalog = async () => requestJson('/booking-catalog');

export const registerResident = async (form) => requestJson('/auth/register', {
  method: 'POST',
  body: form
});

export const verifyResidentEmail = async (form) => requestJson('/auth/verify-email', {
  method: 'POST',
  body: form
});

export const resendResidentVerification = async (form) => requestJson('/auth/resend-verification', {
  method: 'POST',
  body: form
});

export const loginResident = async (form) => requestJson('/auth/login', {
  method: 'POST',
  body: form
});

export const requestResidentPasswordReset = async (form) => requestJson('/auth/forgot-password', {
  method: 'POST',
  body: form
});

export const resetResidentPassword = async (form) => requestJson('/auth/reset-password', {
  method: 'POST',
  body: form
});

export const fetchResidentMe = async () => requestJson('/auth/me');

export const registerResidentPushToken = async (form) => requestJson('/auth/push-token', {
  method: 'POST',
  body: form
});

export const removeResidentPushToken = async (form = {}) => requestJson('/auth/push-token/remove', {
  method: 'POST',
  body: form
});

export const logoutResident = async () => requestJson('/auth/logout', {
  method: 'POST'
});

export const requestMobileWebHandoff = async () => requestJson('/auth/web-handoff', {
  method: 'POST'
});

export const updateResidentProfile = async (form) => requestJson('/profile', {
  method: 'PUT',
  body: form
});

export const uploadResidentProfilePhoto = async (file) => requestJson('/profile/photo', {
  method: 'POST',
  body: buildMultipartBody({ profileImage: file }, 'profileImage')
});

export const removeResidentProfilePhoto = async () => requestJson('/profile/photo/remove', {
  method: 'POST'
});

export const changeResidentPassword = async (form) => requestJson('/profile/change-password', {
  method: 'POST',
  body: form
});

export const fetchResidentDashboard = async () => requestJson('/dashboard');

export const fetchResidentBookings = async (status = 'all') => requestJson(`/bookings?status=${encodeURIComponent(status)}`);

export const submitResidentBooking = async (form) => requestJson('/bookings', {
  method: 'POST',
  body: form
});

export const cancelResidentBooking = async (bookingId, reason = '') => requestJson(`/bookings/${bookingId}/cancel`, {
  method: 'POST',
  body: { reason }
});

export const fetchResidentConcerns = async () => requestJson('/concerns');

export const submitResidentConcern = async (form) => requestJson('/concerns', {
  method: 'POST',
  body: buildMultipartBody(form, 'attachments')
});

export const fetchResidentServiceRequests = async () => requestJson('/service-requests');

export const submitResidentServiceRequest = async (form) => requestJson('/service-requests', {
  method: 'POST',
  body: buildMultipartBody(form, 'documents')
});

export const fetchResidentDocumentRequests = async () => requestJson('/documents');

export const submitResidentDocumentRequest = async (form) => requestJson('/documents', {
  method: 'POST',
  body: buildMultipartBody(form, 'documents')
});

export const cancelResidentDocumentRequest = async (requestId, reason = '') => requestJson(`/documents/${requestId}/cancel`, {
  method: 'POST',
  body: { reason }
});

export const fetchResidentEmergencyReports = async () => requestJson('/emergency-reports');

export const submitResidentEmergencyReport = async (form) => requestJson('/emergency-reports', {
  method: 'POST',
  body: buildMultipartBody(form, 'attachments')
});

export const fetchResidentEvents = async (filters = {}) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  });
  return requestJson(`/events${params.toString() ? `?${params.toString()}` : ''}`);
};

export const registerResidentEvent = async (eventId, notes = '') => requestJson(`/events/${eventId}/register`, {
  method: 'POST',
  body: { notes }
});

export const cancelResidentEventRegistration = async (eventId, reason = '') => requestJson(`/events/${eventId}/cancel`, {
  method: 'POST',
  body: { reason }
});

export const fetchResidentPolls = async () => requestJson('/polls');

export const voteResidentPoll = async (pollId, optionId) => requestJson(`/polls/${pollId}/vote`, {
  method: 'POST',
  body: { optionId }
});

export const fetchResidentDigitalId = async () => requestJson('/resident-id');

export const askBarangayAssistant = async (question) => requestJson('/assistant/query', {
  method: 'POST',
  body: { question }
});

export const fetchResidentNotifications = async () => requestJson('/notifications');

export const markResidentNotificationRead = async (notificationId) => requestJson(`/notifications/${notificationId}/read`, {
  method: 'POST'
});

export const markAllResidentNotificationsRead = async () => requestJson('/notifications/read-all', {
  method: 'POST'
});

export const sendContactMessage = async (form) => requestJson('/contact', {
  method: 'POST',
  body: form
});

export const trackResidentAnalytics = async (form) => requestJson('/analytics/event', {
  method: 'POST',
  body: form
});
