import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHero } from '../components/ScreenHero';
import { SectionCard } from '../components/SectionCard';
import { StatusPill } from '../components/StatusPill';
import { palette } from '../theme';

const roleTitles = {
  'super-admin': 'Super Admin',
  admin: 'Admin',
  treasurer: 'Treasurer',
  'assistant-treasurer': 'Assistant Treasurer',
  secretary: 'Secretary',
  'assistant-secretary': 'Assistant Secretary'
};

export function StaffPortalScreen({
  user,
  loading,
  onRefresh,
  onOpenWorkspace,
  onLogout
}) {
  const roleTitle = roleTitles[user.role] || user.role || 'Staff';
  const primaryActionLabel = user.role === 'super-admin' ? 'Open Super Admin Panel' : 'Open Staff Workspace';

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={palette.secondary} />}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHero
        eyebrow="Staff Access"
        title={`${roleTitle} Portal`}
        subtitle="Your account uses the secure web workspace. Use the button below to open the live management panel from this device."
        accent={palette.primary}
        aside={(
          <View style={styles.heroAside}>
            <Text style={styles.heroAsideValue}>{roleTitle}</Text>
            <Text style={styles.heroAsideLabel}>Authenticated</Text>
          </View>
        )}
      />

      <SectionCard eyebrow="Access Mode" title="Mobile Access Summary" subtitle="Staff accounts authenticate here, then continue to the full management workspace on the web." accentColor={palette.primary}>
        <View style={styles.pillRow}>
          <StatusPill label={user.role} />
          <StatusPill label={user.emailVerified ? 'approved' : 'pending'} />
          <StatusPill label={user.isActive ? 'resolved' : 'rejected'} />
        </View>

        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Full Name</Text>
            <Text style={styles.infoValue}>{user.fullName || user.username}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Username</Text>
            <Text style={styles.infoValue}>{user.username}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Email</Text>
            <Text style={styles.infoValue}>{user.email || 'Not available'}</Text>
          </View>
        </View>
      </SectionCard>

      <SectionCard eyebrow="Workspace Link" title="Open Web Management Panel" subtitle="A secure one-time handoff will sign you into the correct admin workspace in your phone browser." accentColor={palette.secondary}>
        <View style={styles.actionStack}>
          <PrimaryButton label={primaryActionLabel} onPress={onOpenWorkspace} />
          <PrimaryButton label="Logout" tone="ghost" onPress={onLogout} />
        </View>
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 18,
    paddingBottom: 40
  },
  heroAside: {
    minWidth: 104,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: palette.primary,
    alignItems: 'center'
  },
  heroAsideValue: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center'
  },
  heroAsideLabel: {
    marginTop: 4,
    color: '#cad9e9',
    fontSize: 11,
    fontWeight: '800'
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12
  },
  infoCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: 'rgba(247,250,254,0.98)',
    overflow: 'hidden'
  },
  infoRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: palette.border
  },
  infoLabel: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8
  },
  infoValue: {
    marginTop: 5,
    color: palette.text,
    lineHeight: 22,
    fontWeight: '700'
  },
  actionStack: {
    gap: 12
  }
});
