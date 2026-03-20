import React, { useMemo, useState } from 'react';
import { Alert, RefreshControl, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FormField } from '../components/FormField';
import { PrimaryButton } from '../components/PrimaryButton';
import { SectionCard } from '../components/SectionCard';
import { StatusPill } from '../components/StatusPill';
import { palette } from '../theme';

const concernTypeOptions = ['general', 'noise', 'waste', 'safety', 'health', 'facility', 'blotter', 'other'];
const concernKindOptions = ['concern', 'complaint', 'report', 'general-inquiry'];

export function RequestsScreen({
  requestData,
  loading,
  onRefresh,
  onSubmitServiceRequest,
  onSubmitConcern
}) {
  const [mode, setMode] = useState('service');
  const [busy, setBusy] = useState(false);
  const [serviceForm, setServiceForm] = useState({
    serviceId: '',
    purpose: '',
    details: ''
  });
  const [concernForm, setConcernForm] = useState({
    type: 'concern',
    concernType: 'general',
    subject: '',
    message: ''
  });

  const catalog = requestData.catalog || [];
  const requests = requestData.requests || [];
  const concerns = requestData.concerns || [];
  const selectedService = useMemo(
    () => catalog.find((item) => item.id === serviceForm.serviceId) || null,
    [catalog, serviceForm.serviceId]
  );

  const withBusy = async (handler) => {
    try {
      setBusy(true);
      await handler();
    } finally {
      setBusy(false);
    }
  };

  const submitServiceRequest = () => withBusy(async () => {
    try {
      await onSubmitServiceRequest(serviceForm);
      setServiceForm({ serviceId: '', purpose: '', details: '' });
      Alert.alert('Request submitted', 'Your service request is now pending review.');
    } catch (error) {
      Alert.alert('Unable to submit', error.message || 'Service request submission failed.');
    }
  });

  const submitConcern = () => withBusy(async () => {
    try {
      await onSubmitConcern(concernForm);
      setConcernForm({ type: 'concern', concernType: 'general', subject: '', message: '' });
      Alert.alert('Concern submitted', 'Your concern has been recorded for barangay review.');
    } catch (error) {
      Alert.alert('Unable to submit', error.message || 'Concern submission failed.');
    }
  });

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={palette.secondary} />}
    >
      <Text style={styles.heading}>Request Center</Text>
      <Text style={styles.subheading}>Send service requests and resident concerns from the same mobile workspace.</Text>

      <View style={styles.segmentRow}>
        <Pressable style={[styles.segment, mode === 'service' && styles.segmentActive]} onPress={() => setMode('service')}>
          <Text style={[styles.segmentText, mode === 'service' && styles.segmentTextActive]}>Service Requests</Text>
        </Pressable>
        <Pressable style={[styles.segment, mode === 'concern' && styles.segmentActive]} onPress={() => setMode('concern')}>
          <Text style={[styles.segmentText, mode === 'concern' && styles.segmentTextActive]}>Concerns</Text>
        </Pressable>
      </View>

      {mode === 'service' ? (
        <SectionCard title="Request Barangay Service" subtitle="Choose a service, review the requirements, and submit your request.">
          <Text style={styles.helperText}>Select Service</Text>
          <View style={styles.chipWrap}>
            {catalog.map((item) => {
              const active = item.id === serviceForm.serviceId;
              return (
                <Pressable
                  key={item.id}
                  style={[styles.choiceChip, active && styles.choiceChipActive]}
                  onPress={() => setServiceForm((current) => ({ ...current, serviceId: item.id }))}
                >
                  <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item.name}</Text>
                </Pressable>
              );
            })}
          </View>
          {selectedService ? (
            <View style={styles.requirementCard}>
              <Text style={styles.requirementTitle}>{selectedService.name}</Text>
              <Text style={styles.requirementText}>Requirements: {selectedService.requirements}</Text>
              <Text style={styles.requirementText}>Fee: {selectedService.fee}</Text>
              <Text style={styles.requirementText}>Processing Time: {selectedService.duration}</Text>
            </View>
          ) : null}
          <FormField
            label="Purpose"
            value={serviceForm.purpose}
            onChangeText={(value) => setServiceForm((current) => ({ ...current, purpose: value }))}
            placeholder="Why do you need this service?"
          />
          <FormField
            label="Additional Details"
            value={serviceForm.details}
            onChangeText={(value) => setServiceForm((current) => ({ ...current, details: value }))}
            placeholder="Extra request details, schedule notes, or document follow-up information"
            multiline
          />
          <PrimaryButton label={busy ? 'Submitting...' : 'Submit Service Request'} onPress={submitServiceRequest} disabled={busy} />
        </SectionCard>
      ) : null}

      {mode === 'concern' ? (
        <SectionCard title="Contact and Complaint System" subtitle="Submit concerns, complaints, and resident reports with status tracking.">
          <Text style={styles.helperText}>Concern Type</Text>
          <View style={styles.chipWrap}>
            {concernKindOptions.map((item) => {
              const active = item === concernForm.type;
              return (
                <Pressable
                  key={item}
                  style={[styles.choiceChip, active && styles.choiceChipActive]}
                  onPress={() => setConcernForm((current) => ({ ...current, type: item }))}
                >
                  <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.helperText}>Category</Text>
          <View style={styles.chipWrap}>
            {concernTypeOptions.map((item) => {
              const active = item === concernForm.concernType;
              return (
                <Pressable
                  key={item}
                  style={[styles.choiceChip, active && styles.choiceChipActive]}
                  onPress={() => setConcernForm((current) => ({ ...current, concernType: item }))}
                >
                  <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item}</Text>
                </Pressable>
              );
            })}
          </View>
          <FormField
            label="Subject"
            value={concernForm.subject}
            onChangeText={(value) => setConcernForm((current) => ({ ...current, subject: value }))}
            placeholder="Short concern summary"
          />
          <FormField
            label="Details"
            value={concernForm.message}
            onChangeText={(value) => setConcernForm((current) => ({ ...current, message: value }))}
            placeholder="Describe the complaint, issue, or concern in detail"
            multiline
          />
          <PrimaryButton label={busy ? 'Submitting...' : 'Submit Concern'} onPress={submitConcern} disabled={busy} />
        </SectionCard>
      ) : null}

      <SectionCard title="Service Request History" subtitle="Track pending, approved, and completed service requests.">
        {requests.length === 0 ? <Text style={styles.emptyText}>No service requests yet.</Text> : null}
        {requests.map((item) => (
          <View key={item.id} style={styles.recordRow}>
            <View style={styles.recordCopy}>
              <Text style={styles.recordTitle}>{item.serviceName}</Text>
              <Text style={styles.recordMeta}>{item.requestCode}</Text>
              <Text style={styles.recordMeta}>{item.purpose}</Text>
            </View>
            <StatusPill label={item.status} />
          </View>
        ))}
      </SectionCard>

      <SectionCard title="Concern Tracking" subtitle="View concern status and barangay responses in one place.">
        {concerns.length === 0 ? <Text style={styles.emptyText}>No concerns submitted yet.</Text> : null}
        {concerns.map((item) => (
          <View key={item.id} style={styles.recordRow}>
            <View style={styles.recordCopy}>
              <Text style={styles.recordTitle}>{item.subject}</Text>
              <Text style={styles.recordMeta}>{item.trackingCode}</Text>
              <Text style={styles.recordMeta}>{item.message}</Text>
              {item.adminResponse ? <Text style={styles.responseText}>Admin Response: {item.adminResponse}</Text> : null}
            </View>
            <StatusPill label={item.status} />
          </View>
        ))}
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 18,
    paddingBottom: 96
  },
  heading: {
    fontSize: 28,
    fontWeight: '900',
    color: palette.primary
  },
  subheading: {
    marginTop: 4,
    marginBottom: 16,
    color: palette.textSoft,
    lineHeight: 20
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14
  },
  segment: {
    flex: 1,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surface,
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center'
  },
  segmentActive: {
    backgroundColor: palette.secondary,
    borderColor: palette.secondary
  },
  segmentText: {
    fontWeight: '800',
    color: palette.text
  },
  segmentTextActive: {
    color: '#fff'
  },
  helperText: {
    marginBottom: 8,
    fontWeight: '800',
    color: palette.text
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
  requirementCard: {
    marginBottom: 12,
    borderRadius: 16,
    padding: 14,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border
  },
  requirementTitle: {
    fontWeight: '900',
    color: palette.primary,
    marginBottom: 8
  },
  requirementText: {
    color: palette.textSoft,
    marginBottom: 4
  },
  recordRow: {
    borderTopWidth: 1,
    borderTopColor: palette.border,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10
  },
  recordCopy: {
    flex: 1
  },
  recordTitle: {
    color: palette.text,
    fontWeight: '800'
  },
  recordMeta: {
    marginTop: 4,
    color: palette.textSoft,
    lineHeight: 20
  },
  responseText: {
    marginTop: 6,
    color: palette.info,
    fontWeight: '700'
  },
  emptyText: {
    color: palette.textSoft
  }
});
