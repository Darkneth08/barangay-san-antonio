import React from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SectionCard } from '../components/SectionCard';
import { StatusPill } from '../components/StatusPill';
import { TopBar } from '../components/TopBar';
import { palette } from '../theme';

const formatDate = (value) => {
  if (!value) {
    return 'No date';
  }
  try {
    return new Date(value).toLocaleDateString();
  } catch (_) {
    return 'No date';
  }
};

const getCategoryColor = (category) => {
  const key = String(category || '').toLowerCase();
  if (key === 'event') return palette.info;
  if (key === 'notice') return palette.secondaryStrong;
  if (key === 'health') return palette.danger;
  if (key === 'emergency') return palette.danger;
  return palette.accent;
};

function MetricTile({ value, label, helper, tone = 'warm' }) {
  const darkSurface = tone === 'navy';

  return (
    <View
      style={[
        styles.metricTile,
        tone === 'navy' && styles.metricTileNavy,
        tone === 'teal' && styles.metricTileTeal,
        tone === 'light' && styles.metricTileLight
      ]}
    >
      <Text style={[styles.metricValue, darkSurface && styles.metricValueLight, tone === 'light' && styles.metricValueDark]}>{value}</Text>
      <Text style={[styles.metricLabel, darkSurface && styles.metricLabelLight, tone === 'light' && styles.metricLabelDark]}>{label}</Text>
      {helper ? (
        <Text style={[styles.metricHelper, darkSurface && styles.metricHelperLight, tone === 'light' && styles.metricHelperDark]}>
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

function ActionTile({ label, description, onPress, tone = 'light', compact = false, fullWidth = false }) {
  const darkTone = tone === 'gold' || tone === 'navy';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionTile,
        compact && styles.actionTileCompact,
        fullWidth && styles.actionTileWide,
        tone === 'gold' && styles.actionTileGold,
        tone === 'navy' && styles.actionTileNavy,
        tone === 'mint' && styles.actionTileMint,
        pressed ? styles.actionTilePressed : null
      ]}
    >
      <Text style={[
        styles.actionEyebrow,
        compact && styles.actionEyebrowCompact,
        darkTone && styles.actionEyebrowLight
      ]}>
        Resident Action
      </Text>
      <Text style={[
        styles.actionTitle,
        compact && styles.actionTitleCompact,
        darkTone && styles.actionTitleLight
      ]}>
        {label}
      </Text>
      <Text style={[
        styles.actionDescription,
        compact && styles.actionDescriptionCompact,
        darkTone && styles.actionDescriptionLight
      ]} numberOfLines={compact ? 4 : 3}>
        {description}
      </Text>
      <View style={styles.actionFooter}>
        <View style={[
          styles.actionCta,
          darkTone && styles.actionCtaLight
        ]}>
          <Text style={[
            styles.actionCtaText,
            darkTone && styles.actionCtaTextLight
          ]}>
            Open
          </Text>
          <Text style={[
            styles.actionCtaArrow,
            darkTone && styles.actionCtaTextLight
          ]}>
            >
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function FeedCard({ title, meta, body, badgeLabel, badgeColor = palette.accent }) {
  return (
    <View style={styles.feedCard}>
      <View style={[styles.feedAccent, { backgroundColor: badgeColor }]} />
      <View style={styles.feedHeader}>
        {badgeLabel ? (
          <View style={[styles.feedBadge, { backgroundColor: `${badgeColor}22` }]}>
            <Text style={[styles.feedBadgeText, { color: badgeColor }]}>{badgeLabel}</Text>
          </View>
        ) : null}
        {meta ? <Text style={styles.feedMetaTop}>{meta}</Text> : null}
      </View>
      <Text style={styles.feedCardTitle}>{title}</Text>
      {body ? <Text style={styles.feedCardBody}>{body}</Text> : null}
    </View>
  );
}

function InfoRow({ label, value, dark = false }) {
  return (
    <View style={[styles.infoRow, dark && styles.infoRowDark]}>
      <Text style={[styles.infoLabel, dark && styles.infoLabelLight]}>{label}</Text>
      <Text style={[styles.infoValue, dark && styles.infoValueLight]}>{value || 'Not available'}</Text>
    </View>
  );
}

export function DashboardScreen({ resident, dashboardData, contact, requestData, loading, onRefresh, onNavigate, onRegisterEvent, onCancelEventRegistration, onVotePoll }) {
  const { width } = useWindowDimensions();
  const summary = dashboardData.summary || {};
  const savedProfile = dashboardData.savedProfile || {};
  const activity = dashboardData.activity || [];
  const announcements = dashboardData.announcements || [];
  const notifications = dashboardData.recentNotifications || [];
  const events = (requestData && requestData.events) || dashboardData.events || [];
  const polls = (requestData && requestData.polls) || dashboardData.polls || [];
  const residentId = (requestData && requestData.residentId) || dashboardData.residentId || (resident && resident.residentId) || null;

  const urgentAnnouncements = announcements.filter((item) => item.pinned || item.important).slice(0, 2);
  const latestAnnouncements = announcements.slice(0, 3);
  const upcomingEvents = events.slice(0, 3);
  const openPolls = polls.slice(0, 2);
  const unreadNotifications = notifications.slice(0, 3);
  const compactActionTiles = width <= 430;
  const singleColumnActions = width <= 360;
  const eventCalendarGroups = events.reduce((groups, item) => {
    const date = item && item.startAt ? new Date(item.startAt) : null;
    const label = date && !Number.isNaN(date.getTime())
      ? date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : 'Schedule Pending';
    const existing = groups.find((group) => group.label === label);
    if (existing) {
      existing.items.push(item);
      return groups;
    }
    groups.push({ label, items: [item] });
    return groups;
  }, []);

  const metrics = [
    {
      value: String(summary.activeRequests || 0),
      label: 'Active Requests',
      helper: 'Services and documents in progress',
      tone: 'warm'
    },
    {
      value: String(summary.bookingStatusOpen || 0),
      label: 'Open Bookings',
      helper: 'Facility requests awaiting completion',
      tone: 'navy'
    },
    {
      value: String(summary.unreadNotifications || 0),
      label: 'Unread Alerts',
      helper: 'Latest updates from the barangay system',
      tone: 'teal'
    },
    {
      value: String(summary.openConcerns || 0),
      label: 'Open Concerns',
      helper: 'Community concerns still being reviewed',
      tone: 'light'
    }
  ];

  const actions = [
    {
      label: 'Book Facility',
      description: 'Reserve a vehicle or gym schedule in a few steps.',
      onPress: () => onNavigate('bookings'),
      tone: 'gold',
      wide: true
    },
    {
      label: 'Request Service',
      description: 'Submit resident document and service requests.',
      onPress: () => onNavigate('services'),
      tone: 'navy',
      wide: true
    },
    {
      label: 'Contact Barangay',
      description: 'Send a concern or follow up with the office.',
      onPress: () => onNavigate('contact'),
      tone: 'light'
    },
    {
      label: 'View News',
      description: 'Check latest advisories and community updates.',
      onPress: () => onNavigate('announcements'),
      tone: 'mint'
    },
    {
      label: 'Open Alerts',
      description: 'Review approvals, reminders, and notices.',
      onPress: () => onNavigate('alerts'),
      tone: 'light'
    }
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={palette.secondary} />}
      showsVerticalScrollIndicator={false}
    >
      <TopBar
        title={`Welcome, ${resident && resident.fullName ? resident.fullName.split(' ')[0] : 'Resident'}`}
        subtitle="Announcements, bookings, requests, alerts, and official barangay contact details in one resident dashboard."
        onRefresh={onRefresh}
        avatarUrl={resident && resident.profileImageUrl ? resident.profileImageUrl : ''}
        avatarLabel={resident && resident.fullName ? resident.fullName : 'Resident'}
      />

      <SectionCard
        eyebrow="Live Overview"
        title="Resident Activity Snapshot"
        subtitle="Track the items that matter most before you open the full modules."
        accentColor={palette.accent}
      >
        <View style={styles.metricGrid}>
          {metrics.map((item) => (
            <MetricTile
              key={item.label}
              value={item.value}
              label={item.label}
              helper={item.helper}
              tone={item.tone}
            />
          ))}
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Fast Access"
        title="Quick Actions"
        subtitle="Open the features residents actually use in the morning, during office hours, or in an urgent situation."
        accentColor={palette.secondary}
      >
        <View style={[styles.actionGrid, compactActionTiles && styles.actionGridCompact]}>
          {actions.map((action) => (
            <ActionTile
              key={action.label}
              label={action.label}
              description={action.description}
              onPress={action.onPress}
              tone={action.tone}
              compact={compactActionTiles}
              fullWidth={singleColumnActions || (action.wide && !compactActionTiles)}
            />
          ))}
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Smart Resident Tools"
        title="Digital ID, Events, and Community Polls"
        subtitle="This dashboard now uses the real smart-barangay data stream instead of only static announcement cards."
        accentColor={palette.primary}
      >
        <View style={styles.dualPanel}>
          <View style={[styles.infoPanel, styles.infoPanelDark]}>
            <Text style={[styles.infoPanelTitle, styles.infoPanelTitleLight]}>Digital Resident ID</Text>
            <InfoRow label="Resident ID" value={residentId && residentId.residentIdNumber} dark />
            <InfoRow label="Digital Code" value={residentId && residentId.residentDigitalCode} dark />
            <InfoRow label="Issued" value={formatDate(residentId && residentId.issuedAt)} dark />
          </View>

          <View style={styles.infoPanel}>
            <Text style={styles.infoPanelTitle}>Upcoming Events</Text>
            {upcomingEvents.length === 0 ? (
              <Text style={styles.emptyInlineText}>No upcoming barangay events are published yet.</Text>
            ) : (
              upcomingEvents.map((item) => (
                <View key={item.id} style={styles.eventMiniRow}>
                  <View style={styles.eventDot} />
                  <View style={styles.eventCopy}>
                    <Text style={styles.eventTitleDark}>{item.title}</Text>
                    <Text style={styles.eventMetaDark}>{formatDate(item.startAt)} | {item.location || 'Barangay Hall'}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        </View>

        <View style={styles.pollCardWrap}>
          <Text style={styles.infoPanelTitle}>Community Polls</Text>
          {openPolls.length === 0 ? (
            <Text style={styles.emptyInlineText}>No published resident polls are open right now.</Text>
          ) : (
            openPolls.map((poll) => (
              <View key={poll.id} style={styles.pollCard}>
                <View style={styles.pollHeader}>
                  <View style={styles.pollCopy}>
                    <Text style={styles.pollTitle}>{poll.title}</Text>
                    <Text style={styles.pollMeta}>{poll.category || 'Community'} | {poll.totalVotes || 0} votes</Text>
                  </View>
                  <StatusPill label={poll.hasVoted ? 'voted' : 'open'} />
                </View>
                {poll.description ? <Text style={styles.pollDescription}>{poll.description}</Text> : null}
                <View style={styles.pollOptions}>
                  {(poll.options || []).map((option) => (
                    <Pressable
                      key={option.optionId}
                      style={[styles.pollOption, poll.userVotes && poll.userVotes.includes(option.optionId) ? styles.pollOptionActive : null]}
                      onPress={() => {
                        if (onVotePoll) {
                          Promise.resolve(onVotePoll(poll.id, option.optionId)).catch(() => {});
                        }
                      }}
                    >
                      <Text style={[styles.pollOptionText, poll.userVotes && poll.userVotes.includes(option.optionId) ? styles.pollOptionTextActive : null]}>
                        {option.label}
                      </Text>
                      <Text style={[styles.pollOptionVotes, poll.userVotes && poll.userVotes.includes(option.optionId) ? styles.pollOptionTextActive : null]}>
                        {option.votes || 0}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))
          )}
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Calendar Desk"
        title="Event Calendar and Registration"
        subtitle="Browse upcoming barangay events by month, review capacity, and register directly from the resident dashboard."
        accentColor={palette.warning}
      >
        {eventCalendarGroups.length === 0 ? (
          <FeedCard
            title="No published calendar items"
            body="When the barangay publishes meetings, assemblies, or community drives, they will appear here by month."
            badgeLabel="Calendar"
            badgeColor={palette.textMuted}
          />
        ) : (
          eventCalendarGroups.map((group) => (
            <View key={group.label} style={styles.calendarGroup}>
              <Text style={styles.calendarGroupTitle}>{group.label}</Text>
              {group.items.map((item) => {
                const activeRegistration = item.userRegistration && ['registered', 'waitlisted'].includes(String(item.userRegistration.status || '').toLowerCase());
                const registrationSummary = item.registrationEnabled === false
                  ? 'Registration closed'
                  : (item.capacity > 0
                    ? `${item.registrationCount || 0}/${item.capacity} confirmed${item.waitlistCount ? ` | ${item.waitlistCount} waitlisted` : ''}`
                    : `${item.registrationCount || 0} confirmed${item.waitlistCount ? ` | ${item.waitlistCount} waitlisted` : ''}`);
                return (
                  <View key={item.id} style={styles.calendarCard}>
                    <View style={styles.calendarCardHeader}>
                      <View style={styles.calendarCardCopy}>
                        <Text style={styles.calendarCardTitle}>{item.title}</Text>
                        <Text style={styles.calendarCardMeta}>{formatDate(item.startAt)} | {item.location || 'Barangay Hall'}</Text>
                      </View>
                      <StatusPill label={activeRegistration ? item.userRegistration.status : (item.registrationEnabled === false ? 'closed' : 'open')} />
                    </View>
                    {item.description ? <Text style={styles.calendarCardBody}>{item.description}</Text> : null}
                    <Text style={styles.calendarCardMeta}>Category: {item.category || 'community'}</Text>
                    <Text style={styles.calendarCardMeta}>Registration: {registrationSummary}</Text>
                    {item.registrationNotes ? <Text style={styles.calendarCardMeta}>Notes: {item.registrationNotes}</Text> : null}
                    <View style={styles.calendarActionRow}>
                      {activeRegistration ? (
                        <Pressable
                          style={[styles.calendarActionButton, styles.calendarActionButtonGhost]}
                          onPress={() => {
                            if (onCancelEventRegistration) {
                              Promise.resolve(onCancelEventRegistration(item.id, 'Cancelled by resident from dashboard.')).catch(() => {});
                            }
                          }}
                        >
                          <Text style={styles.calendarActionButtonGhostText}>Cancel Registration</Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          style={[
                            styles.calendarActionButton,
                            (item.registrationEnabled === false || item.isPast) && styles.calendarActionButtonDisabled
                          ]}
                          disabled={item.registrationEnabled === false || item.isPast}
                          onPress={() => {
                            if (onRegisterEvent) {
                              Promise.resolve(onRegisterEvent(item.id, 'Resident registration from mobile dashboard.')).catch(() => {});
                            }
                          }}
                        >
                          <Text style={styles.calendarActionButtonText}>
                            {item.registrationEnabled === false ? 'Registration Closed' : (item.isPast ? 'Event Closed' : 'Register Now')}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          ))
        )}
      </SectionCard>

      <SectionCard
        eyebrow="Priority Feed"
        title="Urgent Notices and Alerts"
        subtitle="Pinned announcements and unread resident alerts are surfaced here first."
        accentColor={palette.danger}
      >
        <View style={styles.feedGroup}>
          {urgentAnnouncements.length === 0 ? (
            <FeedCard
              title="No urgent announcements right now"
              body="The dashboard will place emergency notices and pinned barangay advisories here."
              badgeLabel="Stable"
              badgeColor={palette.success}
            />
          ) : (
            urgentAnnouncements.map((item) => (
              <FeedCard
                key={`urgent-${item.id}`}
                title={item.title}
                meta={formatDate(item.date)}
                body={item.excerpt || item.content}
                badgeLabel={String(item.category || 'Notice').toUpperCase()}
                badgeColor={getCategoryColor(item.category)}
              />
            ))
          )}

          {unreadNotifications.map((item) => (
            <FeedCard
              key={`notification-${item.id}`}
              title={item.title}
              meta={formatDate(item.createdAt)}
              body={item.body}
              badgeLabel="ALERT"
              badgeColor={palette.warning}
            />
          ))}
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Community Bulletin"
        title="Announcements and Events"
        subtitle="Latest advisories and upcoming barangay activities in a cleaner reading layout."
        accentColor={palette.info}
      >
        <View style={styles.feedGroup}>
          {latestAnnouncements.length === 0 ? (
            <FeedCard
              title="No announcements available"
              body="Recent barangay notices will appear here once new content is published."
              badgeLabel="Waiting"
              badgeColor={palette.textMuted}
            />
          ) : (
            latestAnnouncements.map((item) => (
              <FeedCard
                key={`announcement-${item.id}`}
                title={item.title}
                meta={formatDate(item.date)}
                body={item.excerpt || item.content}
                badgeLabel={String(item.category || 'General').toUpperCase()}
                badgeColor={getCategoryColor(item.category)}
              />
            ))
          )}

          {upcomingEvents.length > 0 ? (
            <View style={styles.eventStrip}>
              <Text style={styles.eventStripTitle}>Upcoming Community Items</Text>
              {upcomingEvents.map((item) => (
                <View key={`event-${item.id}`} style={styles.eventRow}>
                  <View style={styles.eventDot} />
                  <View style={styles.eventCopy}>
                    <Text style={styles.eventTitle}>{item.title}</Text>
                    <Text style={styles.eventMeta}>{formatDate(item.date)}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Resident Record"
        title="Profile and Office Contact"
        subtitle="Keep your profile updated and keep the official office details within reach."
        accentColor={palette.accent}
      >
        <View style={styles.dualPanel}>
          <View style={styles.infoPanel}>
            <Text style={styles.infoPanelTitle}>Profile Snapshot</Text>
            <InfoRow label="Full Name" value={savedProfile.fullName || resident.fullName} />
            <InfoRow label="Email" value={savedProfile.email || resident.email} />
            <InfoRow label="Contact" value={savedProfile.contactNumber || resident.contactNumber} />
            <InfoRow label="Address" value={savedProfile.address || resident.address} />
          </View>

          <View style={[styles.infoPanel, styles.infoPanelWarm]}>
            <Text style={styles.infoPanelTitle}>Barangay Office</Text>
            <InfoRow label="Address" value={contact && contact.address} />
            <InfoRow label="Primary Phone" value={contact && contact.phonePrimary} />
            <InfoRow label="Primary Email" value={contact && contact.emailPrimary} />
            <InfoRow label="Weekdays" value={contact && contact.officeHoursWeekday} />
            <InfoRow label="Weekend" value={contact && contact.officeHoursWeekend} />
          </View>
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Tracking"
        title="Recent Activity"
        subtitle="Follow the latest changes to your bookings, requests, and concerns."
        accentColor={palette.primary}
      >
        {activity.length === 0 ? (
          <FeedCard
            title="No recent activity yet"
            body="Once you submit bookings, concerns, or service requests, the latest changes will appear here."
            badgeLabel="New Account"
            badgeColor={palette.info}
          />
        ) : (
          activity.map((item) => (
            <View key={item.id} style={styles.timelineRow}>
              <View style={styles.timelineLine} />
              <View style={styles.timelineBody}>
                <Text style={styles.timelineTitle}>{item.title}</Text>
                <Text style={styles.timelineMeta}>{item.meta}</Text>
              </View>
              <StatusPill label={item.status} />
            </View>
          ))
        )}
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 156
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12
  },
  metricTile: {
    width: '48%',
    minHeight: 126,
    borderRadius: 26,
    padding: 18,
    backgroundColor: '#fff3df',
    borderWidth: 1,
    borderColor: '#f3d7a9',
    shadowColor: palette.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4
  },
  metricTileNavy: {
    backgroundColor: '#1f456d',
    borderColor: '#1f456d'
  },
  metricTileTeal: {
    backgroundColor: '#dff4ef',
    borderColor: '#b9e7dc'
  },
  metricTileLight: {
    backgroundColor: palette.surfaceMuted,
    borderColor: palette.border
  },
  metricValue: {
    color: palette.primary,
    fontSize: 28,
    fontWeight: '900'
  },
  metricValueDark: {
    color: palette.primary
  },
  metricValueLight: {
    color: '#ffffff'
  },
  metricLabel: {
    marginTop: 14,
    color: palette.primaryStrong,
    fontSize: 16,
    fontWeight: '900'
  },
  metricLabelDark: {
    color: palette.primaryStrong
  },
  metricLabelLight: {
    color: '#ffffff'
  },
  metricHelper: {
    marginTop: 8,
    color: palette.textSoft,
    fontSize: 12,
    lineHeight: 18
  },
  metricHelperDark: {
    color: palette.textSoft
  },
  metricHelperLight: {
    color: 'rgba(255,255,255,0.8)'
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12
  },
  actionGridCompact: {
    gap: 10
  },
  actionTile: {
    width: '48%',
    minHeight: 138,
    borderRadius: 26,
    padding: 18,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border,
    justifyContent: 'space-between',
    shadowColor: palette.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3
  },
  actionTileCompact: {
    minHeight: 124,
    borderRadius: 22,
    padding: 16
  },
  actionTileWide: {
    width: '100%',
    minHeight: 128
  },
  actionTileGold: {
    backgroundColor: palette.secondary,
    borderColor: palette.secondary
  },
  actionTileNavy: {
    backgroundColor: palette.primary,
    borderColor: palette.primary
  },
  actionTileMint: {
    backgroundColor: palette.accentSoft,
    borderColor: '#bde7dd'
  },
  actionTilePressed: {
    transform: [{ scale: 0.985 }]
  },
  actionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    rowGap: 8,
    columnGap: 10
  },
  actionEyebrow: {
    color: palette.secondaryStrong,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.9,
    flexShrink: 1
  },
  actionEyebrowCompact: {
    fontSize: 10,
    letterSpacing: 0.75
  },
  actionEyebrowLight: {
    color: 'rgba(255,255,255,0.78)'
  },
  actionBadge: {
    minWidth: 58,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 'auto'
  },
  actionBadgeLight: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderColor: 'rgba(255,255,255,0.2)'
  },
  actionBadgeText: {
    color: palette.primary,
    fontSize: 11,
    fontWeight: '800'
  },
  actionBadgeTextLight: {
    color: '#ffffff'
  },
  actionTitle: {
    marginTop: 18,
    color: palette.primary,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '900'
  },
  actionTitleLight: {
    color: '#ffffff'
  },
  actionTitleCompact: {
    marginTop: 10,
    fontSize: 18,
    lineHeight: 24
  },
  actionDescription: {
    marginTop: 10,
    color: palette.textSoft,
    lineHeight: 20,
    fontSize: 13
  },
  actionDescriptionCompact: {
    marginTop: 8,
    lineHeight: 18,
    fontSize: 12
  },
  actionDescriptionLight: {
    color: 'rgba(255,255,255,0.84)'
  },
  actionFooter: {
    marginTop: 14,
    flexDirection: 'row',
    justifyContent: 'flex-start'
  },
  actionCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: palette.border
  },
  actionCtaLight: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderColor: 'rgba(255,255,255,0.2)'
  },
  actionCtaText: {
    color: palette.primary,
    fontSize: 12,
    fontWeight: '900'
  },
  actionCtaArrow: {
    color: palette.primary,
    fontSize: 15,
    fontWeight: '900',
    marginTop: -1
  },
  actionCtaTextLight: {
    color: '#ffffff'
  },
  feedGroup: {
    gap: 12
  },
  feedCard: {
    padding: 18,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: palette.border,
    shadowColor: palette.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
    overflow: 'hidden'
  },
  feedAccent: {
    position: 'absolute',
    left: 0,
    top: 18,
    bottom: 18,
    width: 4,
    borderRadius: 999
  },
  feedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12
  },
  feedBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999
  },
  feedBadgeText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7
  },
  feedMetaTop: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700'
  },
  feedCardTitle: {
    color: palette.text,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '900'
  },
  feedCardBody: {
    marginTop: 8,
    color: palette.textSoft,
    lineHeight: 22,
    fontSize: 14
  },
  eventStrip: {
    marginTop: 4,
    padding: 18,
    borderRadius: 24,
    backgroundColor: '#173451',
    borderWidth: 1,
    borderColor: '#173451',
    shadowColor: palette.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4
  },
  eventStripTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '900',
    marginBottom: 8
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingTop: 12,
    paddingBottom: 4
  },
  eventDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 7,
    backgroundColor: palette.secondary
  },
  eventCopy: {
    flex: 1
  },
  eventTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800'
  },
  eventMeta: {
    marginTop: 4,
    color: '#cad9e9',
    fontSize: 13
  },
  dualPanel: {
    gap: 12
  },
  infoPanelDark: {
    backgroundColor: palette.primary,
    borderColor: palette.primary
  },
  infoPanel: {
    padding: 18,
    borderRadius: 24,
    backgroundColor: 'rgba(247,250,254,0.96)',
    borderWidth: 1,
    borderColor: palette.border,
    shadowColor: palette.shadow,
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2
  },
  infoPanelWarm: {
    backgroundColor: '#fff7ec'
  },
  infoPanelTitle: {
    color: palette.primary,
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 10
  },
  infoPanelTitleLight: {
    color: '#ffffff'
  },
  emptyInlineText: {
    color: palette.textSoft,
    lineHeight: 21
  },
  infoRow: {
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: palette.border
  },
  infoRowDark: {
    borderTopColor: 'rgba(255,255,255,0.12)'
  },
  infoLabel: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8
  },
  infoLabelLight: {
    color: 'rgba(255,255,255,0.74)'
  },
  infoValue: {
    marginTop: 5,
    color: palette.text,
    lineHeight: 22,
    fontSize: 15,
    fontWeight: '700'
  },
  infoValueLight: {
    color: '#ffffff'
  },
  eventMiniRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 9,
    alignItems: 'flex-start',
    borderTopWidth: 1,
    borderTopColor: palette.border
  },
  eventTitleDark: {
    color: palette.text,
    fontSize: 15,
    fontWeight: '800'
  },
  eventMetaDark: {
    marginTop: 4,
    color: palette.textSoft,
    fontSize: 13
  },
  pollCardWrap: {
    marginTop: 12,
    padding: 18,
    borderRadius: 24,
    backgroundColor: 'rgba(247,250,254,0.96)',
    borderWidth: 1,
    borderColor: palette.border
  },
  pollCard: {
    marginTop: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: '#ffffff'
  },
  pollHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10
  },
  pollCopy: {
    flex: 1
  },
  pollTitle: {
    color: palette.primary,
    fontWeight: '900',
    fontSize: 16
  },
  pollMeta: {
    marginTop: 4,
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700'
  },
  pollDescription: {
    marginTop: 8,
    color: palette.textSoft,
    lineHeight: 20
  },
  pollOptions: {
    marginTop: 12,
    gap: 8
  },
  pollOption: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  pollOptionActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary
  },
  pollOptionText: {
    flex: 1,
    color: palette.text,
    fontWeight: '800',
    marginRight: 10
  },
  pollOptionTextActive: {
    color: '#ffffff'
  },
  pollOptionVotes: {
    color: palette.textSoft,
    fontWeight: '900'
  },
  calendarGroup: {
    marginBottom: 16
  },
  calendarGroupTitle: {
    marginBottom: 10,
    color: palette.primary,
    fontSize: 16,
    fontWeight: '900'
  },
  calendarCard: {
    padding: 16,
    borderRadius: 22,
    backgroundColor: 'rgba(247,250,254,0.98)',
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: 10
  },
  calendarCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 8
  },
  calendarCardCopy: {
    flex: 1
  },
  calendarCardTitle: {
    color: palette.text,
    fontSize: 16,
    fontWeight: '900'
  },
  calendarCardBody: {
    marginBottom: 8,
    color: palette.textSoft,
    lineHeight: 21
  },
  calendarCardMeta: {
    color: palette.textMuted,
    lineHeight: 20,
    marginBottom: 4
  },
  calendarActionRow: {
    marginTop: 10
  },
  calendarActionButton: {
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: palette.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16
  },
  calendarActionButtonDisabled: {
    backgroundColor: '#d6dde7'
  },
  calendarActionButtonText: {
    color: '#ffffff',
    fontWeight: '900'
  },
  calendarActionButtonGhost: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: palette.border
  },
  calendarActionButtonGhostText: {
    color: palette.primary,
    fontWeight: '900'
  },
  timelineRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(247,250,254,0.96)',
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: 10
  },
  timelineLine: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 7,
    backgroundColor: palette.secondary
  },
  timelineBody: {
    flex: 1,
    minHeight: 44
  },
  timelineTitle: {
    color: palette.text,
    fontWeight: '900',
    fontSize: 15
  },
  timelineMeta: {
    marginTop: 5,
    color: palette.textSoft,
    lineHeight: 20
  }
});
