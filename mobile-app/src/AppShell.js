import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { AuthScreen } from './screens/AuthScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { AnnouncementsScreen } from './screens/AnnouncementsScreen';
import { BookingsScreen } from './screens/BookingsScreen';
import { ServicesScreen } from './screens/ServicesScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { ContactScreen } from './screens/ContactScreen';
import { StaffPortalScreen } from './screens/StaffPortalScreen';
import { registerForPushNotificationsAsync } from './services/pushNotifications';
import {
  clearMobileAuthToken,
  setMobileAuthToken,
  fetchBootstrap,
  fetchAnnouncements,
  fetchContact,
  registerResident,
  verifyResidentEmail,
  resendResidentVerification,
  loginResident,
  requestResidentPasswordReset,
  resetResidentPassword,
  logoutResident,
  fetchResidentMe,
  requestMobileWebHandoff,
  registerResidentPushToken,
  removeResidentPushToken,
  updateResidentProfile,
  uploadResidentProfilePhoto,
  removeResidentProfilePhoto,
  changeResidentPassword,
  fetchResidentDashboard,
  fetchResidentBookings,
  submitResidentBooking,
  cancelResidentBooking,
  fetchResidentConcerns,
  submitResidentConcern,
  fetchResidentServiceRequests,
  submitResidentServiceRequest,
  fetchResidentDocumentRequests,
  submitResidentDocumentRequest,
  cancelResidentDocumentRequest,
  fetchResidentEmergencyReports,
  submitResidentEmergencyReport,
  fetchResidentEvents,
  fetchResidentPolls,
  voteResidentPoll,
  fetchResidentDigitalId,
  askBarangayAssistant,
  fetchResidentNotifications,
  markResidentNotificationRead,
  markAllResidentNotificationsRead,
  trackResidentAnalytics
} from './services/mobileApi';
import { clearResidentSession, loadResidentSession, saveResidentSession } from './services/sessionStorage';
import { mockBootstrap } from './data/mockData';
import { palette } from './theme';

const tabs = [
  { key: 'home', label: 'Home' },
  { key: 'announcements', label: 'News' },
  { key: 'bookings', label: 'Bookings' },
  { key: 'services', label: 'Services' },
  { key: 'contact', label: 'Contact' },
  { key: 'alerts', label: 'Alerts' },
  { key: 'profile', label: 'Profile' }
];

const defaultAnnouncementFilters = {
  search: '',
  category: 'all',
  archive: 'exclude',
  importantOnly: false
};

const emptyDashboard = {
  summary: {},
  savedProfile: {},
  announcements: [],
  recentNotifications: [],
  activity: []
};

export function AppShell() {
  const [activeTab, setActiveTab] = useState('home');
  const [publicLoading, setPublicLoading] = useState(true);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [sessionBooting, setSessionBooting] = useState(true);
  const [bootstrap, setBootstrap] = useState(mockBootstrap);
  const [contact, setContact] = useState(mockBootstrap.contact);
  const [resident, setResident] = useState(null);
  const [announcementFilters, setAnnouncementFilters] = useState(defaultAnnouncementFilters);
  const [announcementData, setAnnouncementData] = useState({
    items: mockBootstrap.announcements,
    categories: []
  });
  const [dashboardData, setDashboardData] = useState(emptyDashboard);
  const [bookingData, setBookingData] = useState({
    bookingCatalog: mockBootstrap.bookingCatalog,
    bookings: [],
    residentProfile: {}
  });
  const [requestData, setRequestData] = useState({
    catalog: mockBootstrap.services,
    requests: [],
    concerns: [],
    documentCatalog: [],
    documents: [],
    emergencyTypes: [],
    emergencyReports: [],
    events: [],
    polls: [],
    residentId: null,
    assistant: null
  });
  const [notificationsData, setNotificationsData] = useState({
    unreadCount: 0,
    items: []
  });
  const [pushStatus, setPushStatus] = useState({
    enabled: false,
    permissionStatus: 'unknown',
    token: '',
    reason: '',
    environment: '',
    message: ''
  });
  const isResidentUser = resident && resident.role === 'user';
  const { width } = useWindowDimensions();
  const isLargePhone = width >= 480;
  const isTablet = width >= 820;
  const screenWidth = Math.min(width - (isTablet ? 40 : 0), isTablet ? 980 : 620);
  const dockWidth = Math.min(screenWidth, isTablet ? 760 : Math.max(320, width - 24));
  const tabWidth = isTablet ? 92 : (isLargePhone ? 80 : 74);
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const screenLift = useRef(new Animated.Value(0)).current;
  const dockMotion = useRef(new Animated.Value(0)).current;
  const screenMotionStyle = useMemo(() => ({
    opacity: screenOpacity,
    transform: [{ translateY: screenLift }]
  }), [screenOpacity, screenLift]);
  const dockMotionStyle = useMemo(() => ({
    transform: [{ translateY: dockMotion }]
  }), [dockMotion]);

  const resetResidentState = () => {
    setResident(null);
    setAnnouncementFilters(defaultAnnouncementFilters);
    setDashboardData(emptyDashboard);
    setBookingData({
      bookingCatalog: mockBootstrap.bookingCatalog,
      bookings: [],
      residentProfile: {}
    });
    setRequestData({
      catalog: mockBootstrap.services,
      requests: [],
      concerns: [],
      documentCatalog: [],
      documents: [],
      emergencyTypes: [],
      emergencyReports: [],
      events: [],
      polls: [],
      residentId: null,
      assistant: null
    });
    setNotificationsData({
      unreadCount: 0,
      items: []
    });
    setPushStatus({
      enabled: false,
      permissionStatus: 'unknown',
      token: '',
      reason: '',
      environment: '',
      message: ''
    });
    setActiveTab('home');
  };

  const loadPublicData = async (nextFilters = defaultAnnouncementFilters) => {
    setPublicLoading(true);
    try {
      const [bootstrapData, contactData, announcementsResponse] = await Promise.all([
        fetchBootstrap(),
        fetchContact(),
        fetchAnnouncements(nextFilters)
      ]);
      setBootstrap(bootstrapData || mockBootstrap);
      setContact(contactData || mockBootstrap.contact);
      setAnnouncementData(announcementsResponse || { items: [], categories: [] });
      setAnnouncementFilters(nextFilters);
    } catch (error) {
      setBootstrap(mockBootstrap);
      setContact(mockBootstrap.contact);
      setAnnouncementData({ items: mockBootstrap.announcements, categories: [] });
      setAnnouncementFilters(defaultAnnouncementFilters);
    } finally {
      setPublicLoading(false);
    }
  };

  const loadResidentWorkspace = async (options = {}) => {
    setWorkspaceLoading(true);
    const nextFilters = options.announcementFilters || announcementFilters;
    try {
      const [
        dashboardResult,
        bookingResult,
        serviceResult,
        concernResult,
        documentResult,
        emergencyResult,
        eventResult,
        pollResult,
        residentIdResult,
        notificationResult,
        announcementResult,
        contactResult
      ] = await Promise.allSettled([
        fetchResidentDashboard(),
        fetchResidentBookings('all'),
        fetchResidentServiceRequests(),
        fetchResidentConcerns(),
        fetchResidentDocumentRequests(),
        fetchResidentEmergencyReports(),
        fetchResidentEvents(),
        fetchResidentPolls(),
        fetchResidentDigitalId(),
        fetchResidentNotifications(),
        fetchAnnouncements(nextFilters),
        fetchContact()
      ]);

      const residentPayload = dashboardResult.status === 'fulfilled' && dashboardResult.value && dashboardResult.value.user
        ? dashboardResult.value.user
        : null;

      if (residentPayload) {
        setDashboardData(dashboardResult.value || emptyDashboard);
        setResident(residentPayload);
      } else if (options.requireResident) {
        throw new Error('Saved session expired. Please sign in again.');
      }

      if (bookingResult.status === 'fulfilled') {
        setBookingData(bookingResult.value || {
          bookingCatalog: mockBootstrap.bookingCatalog,
          bookings: [],
          residentProfile: {}
        });
      }

      setRequestData({
        catalog: serviceResult.status === 'fulfilled'
          ? (serviceResult.value.catalog || [])
          : (bootstrap.services || mockBootstrap.services || []),
        requests: serviceResult.status === 'fulfilled' ? (serviceResult.value.requests || []) : [],
        concerns: concernResult.status === 'fulfilled' ? (concernResult.value || []) : [],
        documentCatalog: documentResult.status === 'fulfilled'
          ? (documentResult.value.catalog || [])
          : [],
        documents: documentResult.status === 'fulfilled'
          ? (documentResult.value.requests || [])
          : (dashboardResult.status === 'fulfilled' ? (dashboardResult.value.documentRequests || []) : []),
        emergencyTypes: emergencyResult.status === 'fulfilled'
          ? (emergencyResult.value.emergencyTypes || [])
          : [],
        emergencyReports: emergencyResult.status === 'fulfilled'
          ? (emergencyResult.value.reports || [])
          : (dashboardResult.status === 'fulfilled' ? (dashboardResult.value.emergencyReports || []) : []),
        events: eventResult.status === 'fulfilled'
          ? (eventResult.value || [])
          : (dashboardResult.status === 'fulfilled' ? (dashboardResult.value.events || []) : []),
        polls: pollResult.status === 'fulfilled'
          ? (pollResult.value || [])
          : (dashboardResult.status === 'fulfilled' ? (dashboardResult.value.polls || []) : []),
        residentId: residentIdResult.status === 'fulfilled'
          ? (residentIdResult.value || null)
          : (dashboardResult.status === 'fulfilled' ? (dashboardResult.value.residentId || null) : null),
        assistant: null
      });

      if (notificationResult.status === 'fulfilled') {
        setNotificationsData(notificationResult.value || { unreadCount: 0, items: [] });
      }

      if (announcementResult.status === 'fulfilled') {
        setAnnouncementData(announcementResult.value || { items: [], categories: [] });
      }

      if (contactResult.status === 'fulfilled') {
        setContact(contactResult.value || mockBootstrap.contact);
      }

      setAnnouncementFilters(nextFilters);
      return residentPayload;
    } catch (error) {
      if (options.silent !== true) {
        Alert.alert('Sync failed', error.message || 'Unable to refresh resident workspace.');
      }
      throw error;
    } finally {
      setWorkspaceLoading(false);
    }
  };

  const loadAuthenticatedSession = async () => {
    const me = await fetchResidentMe();
    if (!me || !me.user) {
      throw new Error('Saved session expired. Please sign in again.');
    }

    setResident(me.user);

    if (me.user.role === 'user') {
      await loadResidentWorkspace({
        announcementFilters: defaultAnnouncementFilters,
        requireResident: true,
        silent: true
      });
    } else {
      setActiveTab('staff');
    }

    return me.user;
  };

  useEffect(() => {
    let mounted = true;

    const initializeApp = async () => {
      try {
        const storedSession = await loadResidentSession();
        await loadPublicData(defaultAnnouncementFilters);

        if (storedSession && storedSession.token) {
          setMobileAuthToken(storedSession.token);
          try {
            await loadAuthenticatedSession();
          } catch (error) {
            clearMobileAuthToken();
            try {
              await clearResidentSession();
            } catch (storageError) {
              // Ignore local storage cleanup issues during session recovery.
            }
            if (mounted) {
              resetResidentState();
            }
          }
        }
      } finally {
        if (mounted) {
          setSessionBooting(false);
        }
      }
    };

    initializeApp();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!resident || resident.role !== 'user') {
      return undefined;
    }

    trackResidentAnalytics({
      eventName: 'screen_view',
      screen: activeTab
    }).catch(() => {
      // Basic analytics should never block the resident session.
    });

    return undefined;
  }, [activeTab, resident]);

  useEffect(() => {
    screenOpacity.setValue(0.58);
    screenLift.setValue(16);
    Animated.parallel([
      Animated.timing(screenOpacity, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.spring(screenLift, {
        toValue: 0,
        friction: 8,
        tension: 74,
        useNativeDriver: true
      })
    ]).start();
  }, [activeTab, resident ? resident.role : 'guest', screenOpacity, screenLift]);

  useEffect(() => {
    if (!isResidentUser) {
      return undefined;
    }

    dockMotion.setValue(10);
    Animated.spring(dockMotion, {
      toValue: 0,
      friction: 8,
      tension: 72,
      useNativeDriver: true
    }).start();
    return undefined;
  }, [activeTab, isResidentUser, dockMotion]);

  const syncPushNotifications = async () => {
    try {
      const result = await registerForPushNotificationsAsync();
      if (!result.enabled || !result.token) {
        setPushStatus({
          enabled: false,
          permissionStatus: result.permissionStatus || 'denied',
          token: '',
          reason: result.reason || '',
          environment: result.environment || '',
          message: result.message || ''
        });
        return result;
      }

      await registerResidentPushToken({
        token: result.token,
        platform: result.platform,
        deviceName: result.deviceName,
        permissionStatus: result.permissionStatus
      });

      setPushStatus({
        enabled: true,
        permissionStatus: result.permissionStatus || 'granted',
        token: result.token,
        reason: '',
        environment: result.environment || '',
        message: result.message || ''
      });
      return result;
    } catch (error) {
      setPushStatus({
        enabled: false,
        permissionStatus: 'error',
        token: '',
        reason: 'push-registration-failed',
        environment: '',
        message: error.message || 'Push notification setup failed.'
      });
      return null;
    }
  };

  useEffect(() => {
    if (!resident || resident.role !== 'user') {
      return undefined;
    }

    syncPushNotifications();
    return undefined;
  }, [resident && resident.id]);

  const handleAuthSuccess = async (authData, options = {}) => {
    const persistSession = options.persistSession !== false;
    setMobileAuthToken(authData.token);
    if (persistSession) {
      try {
        await saveResidentSession(authData.token);
      } catch (error) {
        // Keep login working even if local secure storage is temporarily unavailable.
      }
    } else {
      try {
        await clearResidentSession();
      } catch (error) {
        // Local storage cleanup should not block login.
      }
    }
    setResident(authData.user);
    if (authData.user && authData.user.role === 'user') {
      setActiveTab('home');
      await loadResidentWorkspace({ announcementFilters: defaultAnnouncementFilters, requireResident: true });
    } else {
      setActiveTab('staff');
      try {
        const handoff = await requestMobileWebHandoff();
        if (handoff && handoff.url) {
          await Linking.openURL(handoff.url);
        }
      } catch (error) {
        // Keep the staff portal available when browser handoff is not possible.
      }
    }
  };

  const handleLogin = async (form) => {
    const credentials = {
      identifier: form.identifier,
      password: form.password
    };
    const data = await loginResident(credentials);
    await handleAuthSuccess(data, { persistSession: form.rememberMe !== false });
    return data;
  };

  const handleRegister = async (form) => registerResident(form);

  const handleVerify = async (form) => {
    const data = await verifyResidentEmail(form);
    await handleAuthSuccess(data);
    return data;
  };

  const handleLogout = async () => {
    try {
      if (resident) {
        if (pushStatus.token) {
          try {
            await removeResidentPushToken({ token: pushStatus.token });
          } catch (error) {
            // Push token cleanup should not block logout.
          }
        }
        await logoutResident();
      }
    } catch (error) {
      // Session may already be gone. Clear app state anyway.
    } finally {
      clearMobileAuthToken();
      try {
        await clearResidentSession();
      } catch (error) {
        // Local storage cleanup should not block logout.
      }
      resetResidentState();
      await loadPublicData(defaultAnnouncementFilters);
    }
  };

  const handleProtectedAction = async (handler) => {
    try {
      return await handler();
    } catch (error) {
      const message = String(error.message || '').toLowerCase();
      if (message.includes('session') || message.includes('sign in again') || message.includes('authentication')) {
        Alert.alert('Session expired', 'Please sign in again.');
        await handleLogout();
      }
      throw error;
    }
  };

  const handleOpenStaffWorkspace = async () => {
    try {
      const data = await handleProtectedAction(() => requestMobileWebHandoff());
      if (!data || !data.url) {
        throw new Error('Unable to prepare the web workspace link.');
      }
      await Linking.openURL(data.url);
    } catch (error) {
      Alert.alert('Unable to open workspace', error.message || 'Unable to open the web workspace right now.');
    }
  };

  if (sessionBooting && !resident) {
    return (
      <View style={styles.bootSplash}>
        <View style={styles.bootCard}>
          <ActivityIndicator size="large" color={palette.secondary} />
          <Text style={styles.bootTitle}>Checking saved resident session</Text>
          <Text style={styles.bootText}>Restoring secure mobile access and loading official barangay data.</Text>
        </View>
      </View>
    );
  }

  let screen = (
    <DashboardScreen
      resident={resident}
      dashboardData={dashboardData}
      contact={contact}
      requestData={requestData}
      loading={workspaceLoading}
      onRefresh={() => handleProtectedAction(() => loadResidentWorkspace())}
      onNavigate={setActiveTab}
      onRegisterEvent={(eventId, notes) => handleProtectedAction(async () => {
        const data = await registerResidentEvent(eventId, notes);
        await loadResidentWorkspace();
        Alert.alert('Event registration saved', 'Your event registration has been recorded.');
        return data;
      })}
      onCancelEventRegistration={(eventId, reason) => handleProtectedAction(async () => {
        const data = await cancelResidentEventRegistration(eventId, reason);
        await loadResidentWorkspace();
        Alert.alert('Event registration cancelled', 'Your event registration has been cancelled.');
        return data;
      })}
      onVotePoll={(pollId, optionId) => handleProtectedAction(async () => {
        const data = await voteResidentPoll(pollId, optionId);
        await loadResidentWorkspace();
        Alert.alert('Vote saved', 'Your community poll response was submitted successfully.');
        return data;
      })}
    />
  );

  if (!resident) {
    screen = (
      <AuthScreen
        bootstrap={bootstrap}
        loading={publicLoading || sessionBooting}
        onLogin={handleLogin}
        onRegister={handleRegister}
        onVerify={handleVerify}
        onResendVerification={resendResidentVerification}
        onForgotPassword={requestResidentPasswordReset}
        onResetPassword={resetResidentPassword}
      />
    );
  } else if (resident.role !== 'user') {
    screen = (
      <StaffPortalScreen
        user={resident}
        loading={workspaceLoading}
        onRefresh={loadPublicData}
        onOpenWorkspace={handleOpenStaffWorkspace}
        onLogout={handleLogout}
      />
    );
  } else if (activeTab === 'announcements') {
    screen = (
      <AnnouncementsScreen
        announcementData={announcementData}
        loading={workspaceLoading}
        onSearch={(filters) => handleProtectedAction(async () => {
          setAnnouncementFilters(filters);
          const data = await fetchAnnouncements(filters);
          setAnnouncementData(data);
        })}
      />
    );
  } else if (activeTab === 'bookings') {
    screen = (
      <BookingsScreen
        bookingData={bookingData}
        loading={workspaceLoading}
        onRefresh={() => handleProtectedAction(() => loadResidentWorkspace())}
        onSubmitBooking={(form) => handleProtectedAction(async () => {
          const data = await submitResidentBooking(form);
          await loadResidentWorkspace();
          return data;
        })}
        onCancelBooking={(bookingId) => handleProtectedAction(async () => {
          const data = await cancelResidentBooking(bookingId);
          await loadResidentWorkspace();
          return data;
        })}
      />
    );
  } else if (activeTab === 'services') {
    screen = (
      <ServicesScreen
        requestData={requestData}
        loading={workspaceLoading}
        onRefresh={() => handleProtectedAction(() => loadResidentWorkspace())}
        onSubmitServiceRequest={(form) => handleProtectedAction(async () => {
          const data = await submitResidentServiceRequest(form);
          await loadResidentWorkspace();
          return data;
        })}
        onSubmitDocumentRequest={(form) => handleProtectedAction(async () => {
          const data = await submitResidentDocumentRequest(form);
          await loadResidentWorkspace();
          return data;
        })}
        onCancelDocumentRequest={(requestId, reason) => handleProtectedAction(async () => {
          const data = await cancelResidentDocumentRequest(requestId, reason);
          await loadResidentWorkspace();
          return data;
        })}
        onAskAssistant={(question) => handleProtectedAction(async () => {
          const data = await askBarangayAssistant(question);
          setRequestData((current) => ({ ...current, assistant: data }));
          return data;
        })}
      />
    );
  } else if (activeTab === 'contact') {
    screen = (
      <ContactScreen
        contact={contact}
        concerns={requestData.concerns}
        emergencyReports={requestData.emergencyReports}
        emergencyTypes={requestData.emergencyTypes}
        loading={workspaceLoading}
        onRefresh={() => handleProtectedAction(() => loadResidentWorkspace())}
        onSubmitConcern={(form) => handleProtectedAction(async () => {
          const data = await submitResidentConcern(form);
          await loadResidentWorkspace();
          return data;
        })}
        onSubmitEmergencyReport={(form) => handleProtectedAction(async () => {
          const data = await submitResidentEmergencyReport(form);
          await loadResidentWorkspace();
          return data;
        })}
      />
    );
  } else if (activeTab === 'alerts') {
    screen = (
      <NotificationsScreen
        notifications={notificationsData}
        pushStatus={pushStatus}
        loading={workspaceLoading}
        onRefresh={() => handleProtectedAction(() => loadResidentWorkspace())}
        onEnablePush={() => handleProtectedAction(() => syncPushNotifications())}
        onMarkRead={(notificationId) => handleProtectedAction(async () => {
          await markResidentNotificationRead(notificationId);
          await loadResidentWorkspace();
        })}
        onMarkAllRead={() => handleProtectedAction(async () => {
          await markAllResidentNotificationsRead();
          await loadResidentWorkspace();
        })}
      />
    );
  } else if (activeTab === 'profile') {
    screen = (
      <ProfileScreen
        resident={resident}
        residentId={requestData.residentId || (resident ? resident.residentId : null)}
        contact={contact}
        loading={workspaceLoading}
        onRefresh={() => handleProtectedAction(() => loadResidentWorkspace())}
        onUpdateProfile={(form) => handleProtectedAction(async () => {
          const data = await updateResidentProfile(form);
          if (data && data.user) {
            setResident(data.user);
          }
          await loadResidentWorkspace();
          return data;
        })}
        onUploadProfilePhoto={(file) => handleProtectedAction(async () => {
          const data = await uploadResidentProfilePhoto(file);
          if (data && data.user) {
            setResident(data.user);
          }
          await loadResidentWorkspace();
          return data;
        })}
        onRemoveProfilePhoto={() => handleProtectedAction(async () => {
          const data = await removeResidentProfilePhoto();
          if (data && data.user) {
            setResident(data.user);
          }
          await loadResidentWorkspace();
          return data;
        })}
        onChangePassword={(form) => handleProtectedAction(async () => {
          const data = await changeResidentPassword(form);
          await loadResidentWorkspace();
          return data;
        })}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <View style={styles.page}>
      <View pointerEvents="none" style={styles.pageBackdrop}>
        <View style={[styles.pageOrb, styles.pageOrbWarm]} />
        <View style={[styles.pageOrb, styles.pageOrbCool]} />
        <View style={[styles.pageOrb, styles.pageOrbSoft]} />
      </View>
      <Animated.View style={[styles.screen, { width: screenWidth }, screenMotionStyle]}>{screen}</Animated.View>
      {isResidentUser ? (
        <Animated.View style={[styles.tabDock, { width: dockWidth }, dockMotionStyle]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.tabBar, isTablet && styles.tabBarWide]}>
            {tabs.map((tab) => {
              const isActive = activeTab === tab.key;
              const alertCount = tab.key === 'alerts' ? Number(notificationsData.unreadCount || 0) : 0;
              return (
                <View key={tab.key} style={[styles.tabWrap, { width: tabWidth }]}>
                  {alertCount > 0 ? (
                    <View style={styles.tabBadge}>
                      <Text style={styles.tabBadgeText}>{alertCount > 9 ? '9+' : String(alertCount)}</Text>
                    </View>
                  ) : null}
                  <Pressable
                    style={({ pressed }) => [
                      styles.tabButton,
                      isActive && styles.tabButtonActive,
                      pressed ? styles.tabButtonPressed : null
                    ]}
                    onPress={() => setActiveTab(tab.key)}
                  >
                    <View style={[styles.tabIndicator, isActive && styles.tabIndicatorActive]} />
                    <Text style={[styles.tabText, isActive && styles.tabTextActive]} numberOfLines={1}>{tab.label}</Text>
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: palette.page
  },
  pageBackdrop: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden'
  },
  pageOrb: {
    position: 'absolute',
    borderRadius: 999
  },
  pageOrbWarm: {
    top: -80,
    right: -60,
    width: 240,
    height: 240,
    backgroundColor: 'rgba(229,138,31,0.12)'
  },
  pageOrbCool: {
    top: 180,
    left: -90,
    width: 220,
    height: 220,
    backgroundColor: 'rgba(69,109,171,0.10)'
  },
  pageOrbSoft: {
    bottom: 120,
    right: -80,
    width: 260,
    height: 260,
    backgroundColor: 'rgba(31,138,122,0.08)'
  },
  screen: {
    flex: 1
  },
  bootSplash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: palette.page
  },
  bootCard: {
    width: '100%',
    maxWidth: 360,
    padding: 24,
    borderRadius: 24,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center'
  },
  bootTitle: {
    marginTop: 14,
    color: palette.primary,
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center'
  },
  bootText: {
    marginTop: 8,
    color: palette.textSoft,
    lineHeight: 20,
    textAlign: 'center'
  },
  tabDock: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 18,
    borderRadius: 28,
    backgroundColor: 'rgba(16,38,61,0.96)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    shadowColor: palette.shadow,
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 9
  },
  tabBar: {
    paddingHorizontal: 8,
    paddingVertical: 10,
    alignItems: 'center'
  },
  tabWrap: {
    alignItems: 'center',
    position: 'relative',
    width: 76,
    marginRight: 6
  },
  tabButton: {
    width: '100%',
    minHeight: 54,
    paddingVertical: 9,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent'
  },
  tabButtonActive: {
    backgroundColor: 'rgba(229,138,31,0.18)',
    borderColor: 'rgba(229,138,31,0.35)'
  },
  tabButtonPressed: {
    transform: [{ scale: 0.98 }]
  },
  tabIndicator: {
    width: 22,
    height: 4,
    borderRadius: 999,
    marginBottom: 8,
    backgroundColor: 'rgba(202,217,233,0.18)'
  },
  tabIndicatorActive: {
    backgroundColor: palette.secondary
  },
  tabText: {
    color: '#c4d0dc',
    fontWeight: '800',
    fontSize: 12
  },
  tabTextActive: {
    color: '#fff'
  },
  tabBadge: {
    position: 'absolute',
    top: 3,
    right: 4,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: palette.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    zIndex: 2
  },
  tabBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '900'
  }
});










