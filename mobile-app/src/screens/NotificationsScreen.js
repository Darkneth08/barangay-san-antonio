import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHero } from '../components/ScreenHero';
import { SectionCard } from '../components/SectionCard';
import { StatusPill } from '../components/StatusPill';
import { palette } from '../theme';

const formatDateTime = (value) => {
  if (!value) {
    return 'No timestamp';
  }
  try {
    return new Date(value).toLocaleString();
  } catch (_) {
    return 'No timestamp';
  }
};

const getAlertTone = (item) => {
  const type = String(item && item.type || '').toLowerCase();
  const category = String(item && item.category || '').toLowerCase();
  if (category === 'emergency' || type === 'emergency') {
    return palette.danger;
  }
  if (category === 'booking' || type === 'booking') {
    return palette.secondary;
  }
  if (category === 'security' || type === 'auth') {
    return palette.warning;
  }
  if (category === 'announcement') {
    return palette.info;
  }
  return palette.accent;
};

function SummaryTile({ value, label, helper, tone = 'accent' }) {
  const dark = tone === 'navy';
  const stylesByTone = {
    accent: styles.summaryAccent,
    navy: styles.summaryNavy,
    warm: styles.summaryWarm,
    soft: styles.summarySoft
  };

  return (
    <View style={[styles.summaryTile, stylesByTone[tone] || styles.summaryAccent]}>
      <Text style={[styles.summaryValue, dark && styles.summaryValueLight]}>{value}</Text>
      <Text style={[styles.summaryLabel, dark && styles.summaryLabelLight]}>{label}</Text>
      <Text style={[styles.summaryHelper, dark && styles.summaryHelperLight]}>{helper}</Text>
    </View>
  );
}

function NotificationCard({ item, onMarkRead }) {
  const tone = getAlertTone(item);

  return (
    <View style={styles.notificationCard}>
      <View style={[styles.notificationGlow, { backgroundColor: `${tone}18` }]} />
      <View style={styles.notificationTopRow}>
        <View style={styles.notificationPills}>
          <StatusPill label={item.isRead ? 'Read' : 'Unread'} />
          <StatusPill label={item.type || 'notice'} />
        </View>
        <Text style={styles.notificationTime}>{formatDateTime(item.createdAt)}</Text>
      </View>

      <View style={styles.notificationHeadlineRow}>
        <View style={[styles.notificationDot, { backgroundColor: tone }]} />
        <Text style={styles.notificationTitle}>{item.title}</Text>
      </View>

      <Text style={styles.notificationBody}>{item.body || 'No notification content available.'}</Text>

      <View style={styles.notificationFooter}>
        <Text style={styles.notificationMeta}>
          {item.category ? `Category: ${item.category}` : 'Resident notification'}
        </Text>
        {!item.isRead ? (
          <PrimaryButton
            label="Mark Read"
            tone="ghost"
            onPress={() => onMarkRead(item.id)}
            style={styles.notificationButton}
            textStyle={styles.notificationButtonText}
          />
        ) : null}
      </View>
    </View>
  );
}

export function NotificationsScreen({
  notifications,
  pushStatus,
  loading,
  onRefresh,
  onEnablePush,
  onMarkRead,
  onMarkAllRead
}) {
  const items = notifications.items || [];
  const unreadCount = Number(notifications.unreadCount || 0);
  const pushUnsupported = pushStatus && pushStatus.permissionStatus === 'unsupported';
  const pushEnabled = pushStatus && pushStatus.enabled;
  const latestAlert = items[0];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={palette.secondary} />}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHero
        eyebrow="Resident Alerts"
        title="Notifications Center"
        subtitle="Booking updates, approval reminders, emergency notices, and resident account activity in one live feed."
        accent={palette.secondary}
        aside={(
          <View style={styles.heroAside}>
            <Text style={styles.heroAsideValue}>{unreadCount}</Text>
            <Text style={styles.heroAsideLabel}>Unread</Text>
          </View>
        )}
      />

      <SectionCard
        eyebrow="Alert Health"
        title="Notification Snapshot"
        subtitle="Check unread volume, push delivery readiness, and the latest activity before opening the full feed."
        accentColor={palette.info}
      >
        <View style={styles.summaryGrid}>
          <SummaryTile value={String(unreadCount)} label="Unread Alerts" helper="Items still waiting for review" tone="warm" />
          <SummaryTile value={pushEnabled ? 'Live' : 'Off'} label="Push Status" helper={pushUnsupported ? 'Expo Go fallback mode' : 'Device notification status'} tone="navy" />
          <SummaryTile value={String(items.length)} label="Feed Items" helper="Server notifications currently loaded" tone="accent" />
          <SummaryTile value={latestAlert ? 'Active' : 'Quiet'} label="Latest Signal" helper={latestAlert ? 'A recent update is available' : 'No new alerts right now'} tone="soft" />
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Delivery Setup"
        title="Push Notification Access"
        subtitle="Enable device alerts for emergency notices, booking approvals, and account reminders."
        accentColor={palette.secondary}
      >
        <View style={styles.pushStatusCard}>
          <View style={styles.pushStatusRow}>
            <Text style={styles.pushStatusLabel}>Delivery State</Text>
            <StatusPill label={pushEnabled ? 'enabled' : 'not enabled'} />
          </View>
          <View style={styles.pushStatusRow}>
            <Text style={styles.pushStatusLabel}>Permission</Text>
            <Text style={styles.pushStatusValue}>{pushStatus && pushStatus.permissionStatus ? pushStatus.permissionStatus : 'unknown'}</Text>
          </View>
          {pushStatus && pushStatus.environment ? (
            <View style={styles.pushStatusRow}>
              <Text style={styles.pushStatusLabel}>Environment</Text>
              <Text style={styles.pushStatusValue}>{pushStatus.environment}</Text>
            </View>
          ) : null}
          {pushStatus && pushStatus.message ? (
            <Text style={[styles.pushMessage, pushUnsupported && styles.pushMessageWarning]}>
              {pushStatus.message}
            </Text>
          ) : null}
        </View>

        <View style={styles.pushActionRow}>
          <PrimaryButton
            label={pushUnsupported ? 'Use Development Build' : (pushEnabled ? 'Refresh Push Setup' : 'Enable Push Alerts')}
            tone={pushUnsupported ? 'soft' : 'primary'}
            disabled={pushUnsupported}
            onPress={onEnablePush}
            style={styles.pushButton}
          />
          <PrimaryButton
            label="Mark All Read"
            tone="ghost"
            onPress={onMarkAllRead}
            disabled={items.length === 0 || unreadCount === 0}
            style={styles.pushButton}
          />
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Live Feed"
        title="Resident Notification Feed"
        subtitle="Unread alerts stay at the top so you can clear important updates quickly."
        accentColor={palette.accent}
      >
        {items.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateTitle}>No alerts yet</Text>
            <Text style={styles.emptyStateBody}>
              Booking approvals, announcement notices, and account updates will appear here as soon as the barangay system posts them.
            </Text>
          </View>
        ) : (
          <View style={styles.feedStack}>
            {items.map((item) => (
              <NotificationCard key={item.id} item={item} onMarkRead={onMarkRead} />
            ))}
          </View>
        )}
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 18,
    paddingBottom: 116
  },
  heroAside: {
    minWidth: 92,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: palette.secondary,
    alignItems: 'center'
  },
  heroAsideValue: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900'
  },
  heroAsideLabel: {
    marginTop: 4,
    color: '#fff1d8',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.9
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12
  },
  summaryTile: {
    minHeight: 132,
    width: '48%',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderWidth: 1
  },
  summaryAccent: {
    backgroundColor: '#eef8f6',
    borderColor: '#d7eee8'
  },
  summaryNavy: {
    backgroundColor: palette.primary,
    borderColor: palette.primary
  },
  summaryWarm: {
    backgroundColor: '#fff4e8',
    borderColor: '#f6debe'
  },
  summarySoft: {
    backgroundColor: '#f7f9fd',
    borderColor: palette.border
  },
  summaryValue: {
    color: palette.primary,
    fontSize: 28,
    fontWeight: '900'
  },
  summaryValueLight: {
    color: '#ffffff'
  },
  summaryLabel: {
    marginTop: 8,
    color: palette.text,
    fontSize: 15,
    fontWeight: '900'
  },
  summaryLabelLight: {
    color: '#ffffff'
  },
  summaryHelper: {
    marginTop: 8,
    color: palette.textSoft,
    lineHeight: 20,
    fontSize: 13
  },
  summaryHelperLight: {
    color: '#cad9e9'
  },
  pushStatusCard: {
    borderRadius: 22,
    backgroundColor: 'rgba(247,250,254,0.98)',
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 16,
    paddingVertical: 14
  },
  pushStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 6
  },
  pushStatusLabel: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8
  },
  pushStatusValue: {
    color: palette.text,
    fontWeight: '800'
  },
  pushMessage: {
    marginTop: 8,
    color: palette.textSoft,
    lineHeight: 21
  },
  pushMessageWarning: {
    color: palette.warning
  },
  pushActionRow: {
    marginTop: 14,
    gap: 10
  },
  pushButton: {
    minHeight: 54
  },
  feedStack: {
    gap: 12
  },
  notificationCard: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 24,
    backgroundColor: 'rgba(248,250,253,0.98)',
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 16,
    paddingVertical: 16
  },
  notificationGlow: {
    position: 'absolute',
    top: -30,
    right: -24,
    width: 120,
    height: 120,
    borderRadius: 60
  },
  notificationTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10
  },
  notificationPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    flex: 1
  },
  notificationTime: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'right'
  },
  notificationHeadlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 14
  },
  notificationDot: {
    width: 12,
    height: 12,
    borderRadius: 999,
    marginTop: 6
  },
  notificationTitle: {
    flex: 1,
    color: palette.text,
    fontSize: 18,
    fontWeight: '900',
    lineHeight: 24
  },
  notificationBody: {
    marginTop: 10,
    color: palette.textSoft,
    lineHeight: 23,
    fontSize: 14
  },
  notificationFooter: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  notificationMeta: {
    flex: 1,
    color: palette.textMuted,
    fontSize: 12,
    lineHeight: 18
  },
  notificationButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 14
  },
  notificationButtonText: {
    fontSize: 13
  },
  emptyState: {
    borderRadius: 22,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 16,
    paddingVertical: 18
  },
  emptyStateTitle: {
    color: palette.text,
    fontSize: 17,
    fontWeight: '900'
  },
  emptyStateBody: {
    marginTop: 8,
    color: palette.textSoft,
    lineHeight: 22
  }
});
