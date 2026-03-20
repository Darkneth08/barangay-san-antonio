import React, { useEffect, useMemo, useState } from 'react';
import { Alert, RefreshControl, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FormField } from '../components/FormField';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHero } from '../components/ScreenHero';
import { SectionCard } from '../components/SectionCard';
import { StatusPill } from '../components/StatusPill';
import { palette } from '../theme';

const bookingStatuses = ['all', 'pending', 'approved', 'rejected', 'cancelled', 'completed'];

const validateBooking = (form) => {
  if (!String(form.bookingDate || '').trim()) return 'Booking date is required.';
  if (!String(form.startTime || '').trim()) return 'Start time is required.';
  if (!String(form.endTime || '').trim()) return 'End time is required.';
  if (!String(form.purpose || '').trim()) return 'Purpose is required.';
  if (!String(form.bookingFullName || '').trim()) return 'Full name is required.';
  if (!String(form.bookingEmail || '').trim()) return 'Booking email is required.';
  if (!String(form.contactNumber || '').trim()) return 'Contact number is required.';
  if (form.facilityType === 'vehicle' && !String(form.vehicleType || '').trim()) return 'Select a vehicle option.';
  if (form.facilityType === 'basketball_gym' && !String(form.gymName || '').trim()) return 'Select a gym option.';
  return '';
};

function SummaryTile({ label, value, helper, tone = 'light' }) {
  return (
    <View
      style={[
        styles.summaryTile,
        tone === 'primary' && styles.summaryTilePrimary,
        tone === 'accent' && styles.summaryTileAccent
      ]}
    >
      <Text style={[styles.summaryValue, tone !== 'light' && styles.summaryValueLight]}>{value}</Text>
      <Text style={[styles.summaryLabel, tone !== 'light' && styles.summaryLabelLight]}>{label}</Text>
      <Text style={[styles.summaryHelper, tone !== 'light' && styles.summaryHelperLight]}>{helper}</Text>
    </View>
  );
}

export function BookingsScreen({
  bookingData,
  loading,
  onRefresh,
  onSubmitBooking,
  onCancelBooking
}) {
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [form, setForm] = useState({
    facilityType: 'vehicle',
    bookingDate: '',
    startTime: '',
    endTime: '',
    purpose: '',
    bookingFullName: bookingData.residentProfile.fullName || '',
    bookingEmail: bookingData.residentProfile.email || '',
    contactNumber: bookingData.residentProfile.contactNumber || '',
    vehicleType: '',
    gymName: '',
    pickupLocation: '',
    destination: '',
    teamName: '',
    playersCount: ''
  });

  const vehicles = bookingData.bookingCatalog.vehicles || [];
  const gyms = bookingData.bookingCatalog.gyms || [];
  const currentOptions = form.facilityType === 'vehicle' ? vehicles : gyms;
  const selectedOption = useMemo(() => {
    if (form.facilityType === 'vehicle') {
      return vehicles.find((item) => item.code === form.vehicleType) || null;
    }
    return gyms.find((item) => item.code === form.gymName) || null;
  }, [form.facilityType, form.vehicleType, form.gymName, vehicles, gyms]);

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'all') return bookingData.bookings || [];
    return (bookingData.bookings || []).filter((item) => item.status === statusFilter);
  }, [bookingData.bookings, statusFilter]);

  const bookingSummary = useMemo(() => {
    const bookings = bookingData.bookings || [];
    return {
      total: bookings.length,
      pending: bookings.filter((item) => item.status === 'pending').length,
      approved: bookings.filter((item) => item.status === 'approved').length,
      completed: bookings.filter((item) => item.status === 'completed').length
    };
  }, [bookingData.bookings]);

  useEffect(() => {
    setForm((current) => ({
      ...current,
      bookingFullName: bookingData.residentProfile.fullName || current.bookingFullName,
      bookingEmail: bookingData.residentProfile.email || current.bookingEmail,
      contactNumber: bookingData.residentProfile.contactNumber || current.contactNumber
    }));
  }, [bookingData.residentProfile]);

  const withBusy = async (handler) => {
    try {
      setBusy(true);
      await handler();
    } finally {
      setBusy(false);
    }
  };

  const submitBooking = () => withBusy(async () => {
    const validationError = validateBooking(form);
    if (validationError) {
      Alert.alert('Missing information', validationError);
      return;
    }

    try {
      await onSubmitBooking(form);
      setForm((current) => ({
        ...current,
        bookingDate: '',
        startTime: '',
        endTime: '',
        purpose: '',
        vehicleType: '',
        gymName: '',
        pickupLocation: '',
        destination: '',
        teamName: '',
        playersCount: ''
      }));
      Alert.alert('Booking submitted', 'Your booking request is now pending review.');
    } catch (error) {
      Alert.alert('Unable to submit', error.message || 'Booking submission failed.');
    }
  });

  const cancelBooking = (bookingId) => {
    Alert.alert('Cancel booking', 'Do you want to cancel this booking request?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes',
        style: 'destructive',
        onPress: () => withBusy(async () => {
          try {
            await onCancelBooking(bookingId);
            Alert.alert('Booking cancelled', 'The booking status was updated successfully.');
          } catch (error) {
            Alert.alert('Unable to cancel', error.message || 'Booking cancellation failed.');
          }
        })
      }
    ]);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={palette.secondary} />}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHero
        eyebrow="Facility Desk"
        title="Facility Booking"
        subtitle="Reserve a barangay vehicle or basketball gym, then track approval and schedule updates from one resident screen."
        accent={palette.secondary}
        aside={(
          <View style={styles.heroAside}>
            <Text style={styles.heroAsideValue}>{bookingSummary.total}</Text>
            <Text style={styles.heroAsideLabel}>Requests filed</Text>
            <Text style={styles.heroAsideMeta}>{bookingSummary.pending} pending review</Text>
          </View>
        )}
      />

      <SectionCard
        eyebrow="Booking Snapshot"
        title="Current Facility Status"
        subtitle="Use this summary before creating a new request so you can see if anything is already under review or completed."
        accentColor={palette.secondary}
      >
        <View style={styles.summaryGrid}>
          <SummaryTile label="All Requests" value={String(bookingSummary.total)} helper="Full booking history in your account" tone="primary" />
          <SummaryTile label="Pending" value={String(bookingSummary.pending)} helper="Requests waiting for admin action" tone="accent" />
          <SummaryTile label="Approved" value={String(bookingSummary.approved)} helper="Already cleared for use" />
          <SummaryTile label="Completed" value={String(bookingSummary.completed)} helper="Finished facility schedules" />
        </View>
      </SectionCard>

      <SectionCard eyebrow="Create Request" title="Create Booking" subtitle="Use 24-hour time format such as 08:00, 13:30, or 17:00 to avoid schedule confusion." accentColor={palette.secondary}>
        <Text style={styles.helperText}>Facility Type</Text>
        <View style={styles.chipWrap}>
          {['vehicle', 'basketball_gym'].map((item) => {
            const active = form.facilityType === item;
            return (
              <Pressable
                key={item}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
                onPress={() => setForm((current) => ({
                  ...current,
                  facilityType: item,
                  vehicleType: '',
                  gymName: ''
                }))}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item === 'vehicle' ? 'Vehicle' : 'Basketball Gym'}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.helperText}>{form.facilityType === 'vehicle' ? 'Vehicle Options' : 'Gym Options'}</Text>
        <View style={styles.chipWrap}>
          {currentOptions.map((item) => {
            const code = item.code;
            const active = form.facilityType === 'vehicle' ? form.vehicleType === code : form.gymName === code;
            return (
              <Pressable
                key={code}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
                onPress={() => setForm((current) => ({
                  ...current,
                  vehicleType: current.facilityType === 'vehicle' ? code : '',
                  gymName: current.facilityType === 'basketball_gym' ? code : ''
                }))}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item.name}</Text>
              </Pressable>
            );
          })}
        </View>
        {currentOptions.length === 0 ? <Text style={styles.emptyText}>No facility options are available yet.</Text> : null}
        {selectedOption ? (
          <View style={styles.optionCard}>
            <View style={styles.optionHeader}>
              <View style={styles.optionCopy}>
                <View style={styles.optionBadgeRow}>
                  <StatusPill label={form.facilityType === 'vehicle' ? 'vehicle' : 'basketball_gym'} />
                  <StatusPill label="available" />
                </View>
                <Text style={styles.optionTitle}>{selectedOption.name}</Text>
                <Text style={styles.optionMeta}>This option is ready for schedule review after you complete the request form below.</Text>
              </View>
            </View>
            {form.facilityType === 'vehicle' ? (
              <View style={styles.optionInfoGrid}>
                <View style={styles.optionInfoTile}>
                  <Text style={styles.optionInfoLabel}>Driver</Text>
                  <Text style={styles.optionInfoValue}>{selectedOption.driverName || 'Not assigned'}</Text>
                </View>
                <View style={styles.optionInfoTile}>
                  <Text style={styles.optionInfoLabel}>Contact</Text>
                  <Text style={styles.optionInfoValue}>{selectedOption.driverContact || 'Not available'}</Text>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}
        <FormField label="Booking Date" value={form.bookingDate} onChangeText={(value) => setForm((current) => ({ ...current, bookingDate: value }))} placeholder="YYYY-MM-DD" autoCapitalize="none" />
        <View style={styles.inlineFields}>
          <View style={styles.inlineField}>
            <FormField label="Start Time" value={form.startTime} onChangeText={(value) => setForm((current) => ({ ...current, startTime: value }))} placeholder="08:00" autoCapitalize="none" />
          </View>
          <View style={styles.inlineField}>
            <FormField label="End Time" value={form.endTime} onChangeText={(value) => setForm((current) => ({ ...current, endTime: value }))} placeholder="10:00" autoCapitalize="none" />
          </View>
        </View>
        <FormField label="Purpose" value={form.purpose} onChangeText={(value) => setForm((current) => ({ ...current, purpose: value }))} placeholder="Purpose of booking" multiline />
        <FormField label="Full Name" value={form.bookingFullName} onChangeText={(value) => setForm((current) => ({ ...current, bookingFullName: value }))} placeholder="Resident full name" />
        <FormField label="Email" value={form.bookingEmail} onChangeText={(value) => setForm((current) => ({ ...current, bookingEmail: value }))} placeholder="resident@email.com" keyboardType="email-address" autoCapitalize="none" />
        <FormField label="Contact Number" value={form.contactNumber} onChangeText={(value) => setForm((current) => ({ ...current, contactNumber: value }))} placeholder="09xx xxx xxxx" keyboardType="phone-pad" autoCapitalize="none" />
        {form.facilityType === 'vehicle' ? (
          <>
            <FormField label="Pickup Location" value={form.pickupLocation} onChangeText={(value) => setForm((current) => ({ ...current, pickupLocation: value }))} placeholder="Pickup point" />
            <FormField label="Destination" value={form.destination} onChangeText={(value) => setForm((current) => ({ ...current, destination: value }))} placeholder="Destination" />
          </>
        ) : (
          <>
            <FormField label="Team Name" value={form.teamName} onChangeText={(value) => setForm((current) => ({ ...current, teamName: value }))} placeholder="Team or group name" />
            <FormField label="Players Count" value={form.playersCount} onChangeText={(value) => setForm((current) => ({ ...current, playersCount: value }))} placeholder="10" keyboardType="number-pad" autoCapitalize="none" />
          </>
        )}
        <PrimaryButton label={busy ? 'Submitting...' : 'Submit Booking'} onPress={submitBooking} disabled={busy} />
      </SectionCard>

      <SectionCard eyebrow="Status Tracking" title="Booking Status" subtitle="Filter your booking history by approval stage and cancel pending items before they are finalized." accentColor={palette.info}>
        <View style={styles.chipWrap}>
          {bookingStatuses.map((item) => {
            const active = statusFilter === item;
            return (
              <Pressable
                key={item}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
                onPress={() => setStatusFilter(item)}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>
        {filteredBookings.length === 0 ? <Text style={styles.emptyText}>No bookings found for this filter. Submit your first facility booking to start tracking approvals.</Text> : null}
        {filteredBookings.map((item) => (
          <View key={item.id} style={styles.bookingRow}>
            <View style={styles.bookingCopy}>
              <View style={styles.bookingBadgeRow}>
                <StatusPill label={item.status} />
                <StatusPill label={item.facilityType === 'vehicle' ? 'vehicle' : 'basketball_gym'} />
              </View>
              <Text style={styles.bookingTitle}>{item.vehicleName || item.gymName || 'Facility Booking'}</Text>
              <Text style={styles.bookingMeta}>{new Date(item.bookingDate).toLocaleDateString()} | {item.startTime} - {item.endTime}</Text>
              <Text style={styles.bookingMeta}>Purpose: {item.purpose}</Text>
              {item.adminRemarks ? <Text style={styles.bookingMeta}>Admin: {item.adminRemarks}</Text> : null}
            </View>
            <View style={styles.bookingActions}>
              {['pending', 'approved'].includes(item.status) ? (
                <PrimaryButton label="Cancel" tone="ghost" onPress={() => cancelBooking(item.id)} />
              ) : (
                <View style={styles.bookingStatePill}>
                  <Text style={styles.bookingStateText}>Tracked</Text>
                </View>
              )}
            </View>
          </View>
        ))}
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 18,
    paddingBottom: 156
  },
  heroAside: {
    minWidth: 108,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center'
  },
  heroAsideValue: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '900'
  },
  heroAsideLabel: {
    marginTop: 4,
    color: '#d5e1ed',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center'
  },
  heroAsideMeta: {
    marginTop: 8,
    color: 'rgba(255,255,255,0.76)',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center'
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12
  },
  summaryTile: {
    width: '48%',
    minHeight: 118,
    borderRadius: 24,
    padding: 16,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border,
    shadowColor: palette.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3
  },
  summaryTilePrimary: {
    backgroundColor: palette.primary,
    borderColor: palette.primary
  },
  summaryTileAccent: {
    backgroundColor: palette.accentSoft,
    borderColor: '#b9e7dc'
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
    marginTop: 12,
    color: palette.primaryStrong,
    fontSize: 15,
    fontWeight: '900'
  },
  summaryLabelLight: {
    color: '#ffffff'
  },
  summaryHelper: {
    marginTop: 8,
    color: palette.textSoft,
    fontSize: 12,
    lineHeight: 18
  },
  summaryHelperLight: {
    color: 'rgba(255,255,255,0.8)'
  },
  helperText: {
    marginBottom: 8,
    color: palette.text,
    fontWeight: '800'
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12
  },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border
  },
  choiceChipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary
  },
  choiceChipText: {
    color: palette.text,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'capitalize'
  },
  choiceChipTextActive: {
    color: '#fff'
  },
  optionCard: {
    marginBottom: 12,
    padding: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: 'rgba(247,250,254,0.98)',
    shadowColor: palette.shadow,
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2
  },
  optionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10
  },
  optionCopy: {
    flex: 1
  },
  optionBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10
  },
  optionTitle: {
    color: palette.primary,
    fontWeight: '900',
    fontSize: 18
  },
  optionMeta: {
    marginTop: 6,
    color: palette.textSoft,
    lineHeight: 21
  },
  optionInfoGrid: {
    marginTop: 14,
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap'
  },
  optionInfoTile: {
    flexGrow: 1,
    minWidth: 120,
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: palette.border
  },
  optionInfoLabel: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.7
  },
  optionInfoValue: {
    marginTop: 7,
    color: palette.text,
    fontSize: 15,
    fontWeight: '800'
  },
  inlineFields: {
    flexDirection: 'row',
    gap: 10
  },
  inlineField: {
    flex: 1
  },
  bookingRow: {
    padding: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: 'rgba(247,250,254,0.98)',
    flexDirection: 'row',
    gap: 12,
    marginBottom: 10,
    shadowColor: palette.shadow,
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2
  },
  bookingCopy: {
    flex: 1
  },
  bookingBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10
  },
  bookingTitle: {
    color: palette.text,
    fontWeight: '900',
    fontSize: 18
  },
  bookingMeta: {
    marginTop: 5,
    color: palette.textSoft,
    lineHeight: 20
  },
  bookingActions: {
    width: 102,
    justifyContent: 'space-between',
    alignItems: 'stretch'
  },
  bookingStatePill: {
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center'
  },
  bookingStateText: {
    color: palette.primary,
    fontSize: 12,
    fontWeight: '900'
  },
  emptyText: {
    color: palette.textSoft,
    lineHeight: 21
  }
});
