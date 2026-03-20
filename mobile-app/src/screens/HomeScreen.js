import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SectionCard } from '../components/SectionCard';
import { TopBar } from '../components/TopBar';
import { palette } from '../theme';

export function HomeScreen({ bootstrap, loading, onRefresh }) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <TopBar
        title="Barangay Mobile"
        subtitle="Resident information, announcements, services, and contact details."
        onRefresh={onRefresh}
      />

      {loading ? <ActivityIndicator size="large" color={palette.secondary} style={styles.loader} /> : null}

      <SectionCard title="Quick Overview" subtitle="Core information from the barangay system.">
        <View style={styles.statRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{bootstrap.announcements.length}</Text>
            <Text style={styles.statLabel}>Announcements</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{bootstrap.services.length}</Text>
            <Text style={styles.statLabel}>Services</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{bootstrap.officials.length}</Text>
            <Text style={styles.statLabel}>Officials</Text>
          </View>
        </View>
      </SectionCard>

      <SectionCard title="Contact Office" subtitle={bootstrap.contact.address}>
        <Text style={styles.detailLine}>Primary: {bootstrap.contact.phonePrimary}</Text>
        <Text style={styles.detailLine}>Email: {bootstrap.contact.emailPrimary}</Text>
        <Text style={styles.detailLine}>Weekday Hours: {bootstrap.contact.officeHoursWeekday}</Text>
        <Text style={styles.detailLine}>Weekend Hours: {bootstrap.contact.officeHoursWeekend}</Text>
      </SectionCard>

      <SectionCard title="Resident Booking Facilities" subtitle="Available catalog from the web system.">
        <Text style={styles.detailLine}>Vehicles: {(bootstrap.bookingCatalog.vehicles || []).length}</Text>
        <Text style={styles.detailLine}>Gyms: {(bootstrap.bookingCatalog.gyms || []).length}</Text>
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 18,
    paddingBottom: 90
  },
  loader: {
    marginVertical: 18
  },
  statRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  statBox: {
    flexGrow: 1,
    minWidth: 92,
    padding: 14,
    borderRadius: 16,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border
  },
  statValue: {
    fontSize: 24,
    fontWeight: '900',
    color: palette.primary
  },
  statLabel: {
    marginTop: 4,
    color: palette.textSoft,
    fontWeight: '700'
  },
  detailLine: {
    color: palette.text,
    lineHeight: 22,
    marginBottom: 6
  }
});
