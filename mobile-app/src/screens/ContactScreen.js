import React, { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FormField } from '../components/FormField';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHero } from '../components/ScreenHero';
import { SectionCard } from '../components/SectionCard';
import { StatusPill } from '../components/StatusPill';
import { palette } from '../theme';
import { mergeUploads, pickDocumentUploads, pickImageUploads } from '../utils/uploadHelpers';

const concernTypeOptions = ['general', 'noise', 'waste', 'safety', 'health', 'facility', 'blotter', 'other'];
const concernKindOptions = ['concern', 'complaint', 'report', 'general-inquiry'];
const defaultEmergencyTypeOptions = ['fire', 'crime', 'medical', 'disaster', 'rescue', 'other'];

const validateConcern = (form) => {
  if (!String(form.subject || '').trim()) {
    return 'Subject is required.';
  }
  if (!String(form.message || '').trim()) {
    return 'Concern details are required.';
  }
  return '';
};

const validateEmergencyReport = (form) => {
  if (!String(form.emergencyType || '').trim()) {
    return 'Emergency type is required.';
  }
  if (!String(form.locationLabel || '').trim()) {
    return 'Emergency location is required.';
  }
  if (!String(form.details || '').trim()) {
    return 'Emergency details are required.';
  }
  return '';
};

const formatDateTime = (value) => {
  if (!value) {
    return 'No date';
  }
  try {
    return new Date(value).toLocaleString();
  } catch (_) {
    return 'No date';
  }
};

const openExternalLink = async (url, fallbackMessage) => {
  try {
    if (!url) {
      throw new Error(fallbackMessage);
    }
    await Linking.openURL(url);
  } catch (error) {
    Alert.alert('Unable to open', error.message || fallbackMessage);
  }
};

function SummaryTile({ value, label, helper, tone = 'warm' }) {
  const dark = tone === 'navy';

  return (
    <View
      style={[
        styles.summaryTile,
        tone === 'navy' && styles.summaryTileNavy,
        tone === 'mint' && styles.summaryTileMint,
        tone === 'light' && styles.summaryTileLight
      ]}
    >
      <Text style={[styles.summaryValue, dark && styles.summaryValueLight]}>{value}</Text>
      <Text style={[styles.summaryLabel, dark && styles.summaryLabelLight]}>{label}</Text>
      <Text style={[styles.summaryHelper, dark && styles.summaryHelperLight]}>{helper}</Text>
    </View>
  );
}

function ContactRow({ label, value }) {
  return (
    <View style={styles.contactRow}>
      <Text style={styles.contactLabel}>{label}</Text>
      <Text style={styles.contactValue}>{value || 'Not available'}</Text>
    </View>
  );
}

function ConcernRecordCard({ item }) {
  return (
    <View style={styles.recordCard}>
      <View style={styles.recordHeader}>
        <View style={styles.recordHeadline}>
          <Text style={styles.recordTitle}>{item.subject || 'Resident concern'}</Text>
          <Text style={styles.recordTracking}>{item.trackingCode || 'Pending tracking code'}</Text>
        </View>
        <StatusPill label={item.status || 'submitted'} />
      </View>

      <View style={styles.recordMetaRow}>
        <StatusPill label={item.type || 'concern'} />
        <StatusPill label={item.concernType || 'general'} />
      </View>

      <Text style={styles.recordBody}>{item.message || 'No concern details provided.'}</Text>
      <Text style={styles.recordTimestamp}>Submitted: {formatDateTime(item.createdAt)}</Text>

      {Array.isArray(item.attachments) && item.attachments.length > 0 ? (
        <Text style={styles.recordSecondary}>Attached files: {item.attachments.length}</Text>
      ) : null}

      {item.adminResponse ? (
        <View style={styles.responseBox}>
          <Text style={styles.responseLabel}>Barangay Response</Text>
          <Text style={styles.responseText}>{item.adminResponse}</Text>
        </View>
      ) : null}
    </View>
  );
}

function EmergencyRecordCard({ item }) {
  return (
    <View style={[styles.recordCard, styles.recordCardEmergency]}>
      <View style={styles.recordHeader}>
        <View style={styles.recordHeadline}>
          <Text style={styles.recordTitle}>{item.title || 'Emergency report'}</Text>
          <Text style={styles.recordTracking}>{item.reportCode || 'Pending code'}</Text>
        </View>
        <StatusPill label={item.status || 'submitted'} />
      </View>

      <View style={styles.recordMetaRow}>
        <StatusPill label={item.emergencyType || 'other'} />
        <StatusPill label={item.priority || 'urgent'} />
      </View>

      <Text style={styles.recordBody}>{item.details || 'No emergency details provided.'}</Text>
      <Text style={styles.recordSecondary}>Location: {item.locationLabel || 'Not provided'}</Text>
      <Text style={styles.recordTimestamp}>Submitted: {formatDateTime(item.createdAt)}</Text>
      {item.adminResponse ? (
        <View style={styles.responseBox}>
          <Text style={styles.responseLabel}>Emergency Desk Update</Text>
          <Text style={styles.responseText}>{item.adminResponse}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function ContactScreen({
  contact,
  concerns,
  emergencyReports,
  emergencyTypes,
  loading,
  onRefresh,
  onSubmitConcern,
  onSubmitEmergencyReport
}) {
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    type: 'concern',
    concernType: 'general',
    subject: '',
    message: '',
    attachments: []
  });
  const [emergencyForm, setEmergencyForm] = useState({
    emergencyType: 'medical',
    title: '',
    details: '',
    locationLabel: '',
    contactNumber: contact.phonePrimary || '',
    attachments: []
  });
  const concernItems = concerns || [];
  const emergencyItems = emergencyReports || [];
  const emergencyTypeItems = Array.isArray(emergencyTypes) && emergencyTypes.length > 0
    ? emergencyTypes
    : defaultEmergencyTypeOptions;

  const openConcernsCount = useMemo(
    () => concernItems.filter((item) => ['submitted', 'in-review', 'responded'].includes(String(item.status || '').toLowerCase())).length,
    [concernItems]
  );

  const resolvedConcernsCount = useMemo(
    () => concernItems.filter((item) => ['resolved', 'closed'].includes(String(item.status || '').toLowerCase())).length,
    [concernItems]
  );

  const respondedCount = useMemo(
    () => concernItems.filter((item) => String(item.adminResponse || '').trim()).length,
    [concernItems]
  );
  const openEmergencyCount = useMemo(
    () => emergencyItems.filter((item) => ['submitted', 'dispatched', 'in-progress'].includes(String(item.status || '').toLowerCase())).length,
    [emergencyItems]
  );

  const withBusy = async (handler) => {
    try {
      setBusy(true);
      await handler();
    } finally {
      setBusy(false);
    }
  };

  const submitConcern = () => withBusy(async () => {
    const validationError = validateConcern(form);
    if (validationError) {
      Alert.alert('Missing information', validationError);
      return;
    }

    try {
      await onSubmitConcern(form);
      setForm({
        type: 'concern',
        concernType: 'general',
        subject: '',
        message: '',
        attachments: []
      });
      Alert.alert('Concern submitted', 'Your concern has been recorded and will appear in your status history.');
    } catch (error) {
      Alert.alert('Unable to submit', error.message || 'Concern submission failed.');
    }
  });

  const submitEmergencyReport = () => withBusy(async () => {
    const validationError = validateEmergencyReport(emergencyForm);
    if (validationError) {
      Alert.alert('Missing information', validationError);
      return;
    }

    try {
      await onSubmitEmergencyReport(emergencyForm);
      setEmergencyForm({
        emergencyType: 'medical',
        title: '',
        details: '',
        locationLabel: '',
        contactNumber: contact.phonePrimary || '',
        attachments: []
      });
      Alert.alert('Emergency report sent', 'The emergency desk received your report and updated tracking is now active.');
    } catch (error) {
      Alert.alert('Unable to send', error.message || 'Emergency report submission failed.');
    }
  });

  const addConcernPhoto = () => withBusy(async () => {
    const nextFiles = await pickImageUploads();
    if (nextFiles.length > 0) {
      setForm((current) => ({
        ...current,
        attachments: mergeUploads(current.attachments, nextFiles)
      }));
    }
  });

  const addConcernDocument = () => withBusy(async () => {
    const nextFiles = await pickDocumentUploads();
    if (nextFiles.length > 0) {
      setForm((current) => ({
        ...current,
        attachments: mergeUploads(current.attachments, nextFiles)
      }));
    }
  });

  const removeAttachment = (index) => {
    setForm((current) => ({
      ...current,
      attachments: current.attachments.filter((_, itemIndex) => itemIndex !== index)
    }));
  };

  const addEmergencyPhoto = () => withBusy(async () => {
    const nextFiles = await pickImageUploads();
    if (nextFiles.length > 0) {
      setEmergencyForm((current) => ({
        ...current,
        attachments: mergeUploads(current.attachments, nextFiles)
      }));
    }
  });

  const addEmergencyDocument = () => withBusy(async () => {
    const nextFiles = await pickDocumentUploads();
    if (nextFiles.length > 0) {
      setEmergencyForm((current) => ({
        ...current,
        attachments: mergeUploads(current.attachments, nextFiles)
      }));
    }
  });

  const removeEmergencyAttachment = (index) => {
    setEmergencyForm((current) => ({
      ...current,
      attachments: current.attachments.filter((_, itemIndex) => itemIndex !== index)
    }));
  };

  const quickActions = [
    {
      label: 'Call Office',
      tone: 'primary',
      onPress: () => openExternalLink(
        contact.phonePrimary ? `tel:${contact.phonePrimary}` : '',
        'Primary office phone is not available.'
      )
    },
    {
      label: 'Email Office',
      tone: 'secondary',
      onPress: () => openExternalLink(
        contact.emailPrimary ? `mailto:${contact.emailPrimary}` : '',
        'Primary office email is not available.'
      )
    },
    {
      label: 'Refresh Status',
      tone: 'ghost',
      onPress: onRefresh
    }
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={palette.secondary} />}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHero
        eyebrow="Office and Concern Desk"
        title="Contact and Complaint Center"
        subtitle="Reach the barangay office fast, submit concerns with attachments, and track responses in one resident service desk."
        accent={palette.danger}
        aside={(
          <View style={styles.heroAside}>
            <Text style={styles.heroAsideValue}>{openConcernsCount}</Text>
            <Text style={styles.heroAsideLabel}>Open Cases</Text>
          </View>
        )}
      />

      <SectionCard
        eyebrow="Support Snapshot"
        title="Resident Concern Overview"
        subtitle="See how many concerns are still open, how many already have responses, and how many are fully resolved."
        accentColor={palette.secondary}
      >
        <View style={styles.summaryGrid}>
          <SummaryTile value={String(concernItems.length)} label="Total Concerns" helper="All submissions in your mobile history" tone="navy" />
          <SummaryTile value={String(openConcernsCount)} label="Open Cases" helper="Still in review or waiting for closure" tone="warm" />
          <SummaryTile value={String(respondedCount)} label="With Response" helper="Items that already have staff feedback" tone="mint" />
          <SummaryTile value={String(openEmergencyCount)} label="Emergency Cases" helper="Reports currently under emergency desk action" tone="light" />
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Office Contact"
        title="Official Barangay Contact Desk"
        subtitle={contact.address || 'Barangay Hall'}
        accentColor={palette.info}
      >
        <View style={styles.contactPanel}>
          <ContactRow label="Primary Phone" value={contact.phonePrimary} />
          <ContactRow label="Secondary Phone" value={contact.phoneSecondary} />
          <ContactRow label="Primary Email" value={contact.emailPrimary} />
          <ContactRow label="Office Hours" value={contact.officeHoursWeekday} />
          <ContactRow label="Weekend Hours" value={contact.officeHoursWeekend} />
        </View>

        <View style={styles.quickActionStack}>
          {quickActions.map((action) => (
            <PrimaryButton
              key={action.label}
              label={action.label}
              tone={action.tone}
              onPress={action.onPress}
              style={styles.quickActionButton}
            />
          ))}
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Emergency Desk"
        title="Emergency Alert System"
        subtitle="Send urgent resident reports for fire, crime, medical, disaster, or rescue cases straight to the admin emergency desk."
        accentColor={palette.warning}
      >
        <Text style={styles.helperText}>Emergency Type</Text>
        <View style={styles.chipWrap}>
          {emergencyTypeItems.map((item) => {
            const active = item === emergencyForm.emergencyType;
            return (
              <Pressable
                key={item}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
                onPress={() => setEmergencyForm((current) => ({ ...current, emergencyType: item }))}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>

        <FormField
          label="Emergency Title"
          value={emergencyForm.title}
          onChangeText={(value) => setEmergencyForm((current) => ({ ...current, title: value }))}
          placeholder="Short emergency summary"
        />
        <FormField
          label="Location"
          value={emergencyForm.locationLabel}
          onChangeText={(value) => setEmergencyForm((current) => ({ ...current, locationLabel: value }))}
          placeholder="Exact place or landmark"
        />
        <FormField
          label="Contact Number"
          value={emergencyForm.contactNumber}
          onChangeText={(value) => setEmergencyForm((current) => ({ ...current, contactNumber: value }))}
          placeholder="Contact number for quick response"
          keyboardType="phone-pad"
        />
        <FormField
          label="Emergency Details"
          value={emergencyForm.details}
          onChangeText={(value) => setEmergencyForm((current) => ({ ...current, details: value }))}
          placeholder="Describe the emergency clearly"
          multiline
        />

        <Text style={styles.helperText}>Emergency Attachments</Text>
        <View style={styles.uploadButtonRow}>
          <PrimaryButton label="Add Photo" tone="ghost" onPress={addEmergencyPhoto} disabled={busy} style={styles.uploadButton} />
          <PrimaryButton label="Add Document" tone="ghost" onPress={addEmergencyDocument} disabled={busy} style={styles.uploadButton} />
        </View>

        {emergencyForm.attachments.length === 0 ? (
          <View style={styles.emptyAttachmentBox}>
            <Text style={styles.emptyAttachmentTitle}>No emergency files selected</Text>
            <Text style={styles.emptyAttachmentText}>You can still send the alert without files, but photos can help dispatch teams faster.</Text>
          </View>
        ) : (
          <View style={styles.uploadStack}>
            {emergencyForm.attachments.map((item, index) => (
              <View key={`${item.uri}-${index}`} style={styles.uploadRow}>
                <View style={styles.uploadCopy}>
                  <Text style={styles.uploadName}>{item.name}</Text>
                  <Text style={styles.uploadMeta}>{item.mimeType || 'file'}</Text>
                </View>
                <PrimaryButton label="Remove" tone="ghost" onPress={() => removeEmergencyAttachment(index)} style={styles.removeButton} />
              </View>
            ))}
          </View>
        )}

        <PrimaryButton label={busy ? 'Sending...' : 'Send Emergency Report'} tone="secondary" onPress={submitEmergencyReport} disabled={busy} />
      </SectionCard>

      <SectionCard
        eyebrow="Submission Form"
        title="Submit Complaint or Concern"
        subtitle="Create a trackable concern with category, description, and supporting files. The status feed below updates as staff review it."
        accentColor={palette.danger}
      >
        <Text style={styles.helperText}>Submission Type</Text>
        <View style={styles.chipWrap}>
          {concernKindOptions.map((item) => {
            const active = item === form.type;
            return (
              <Pressable
                key={item}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
                onPress={() => setForm((current) => ({ ...current, type: item }))}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.helperText}>Concern Category</Text>
        <View style={styles.chipWrap}>
          {concernTypeOptions.map((item) => {
            const active = item === form.concernType;
            return (
              <Pressable
                key={item}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
                onPress={() => setForm((current) => ({ ...current, concernType: item }))}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>

        <FormField
          label="Subject"
          value={form.subject}
          onChangeText={(value) => setForm((current) => ({ ...current, subject: value }))}
          placeholder="Short concern summary"
        />
        <FormField
          label="Details"
          value={form.message}
          onChangeText={(value) => setForm((current) => ({ ...current, message: value }))}
          placeholder="Describe the complaint, issue, or concern in detail"
          multiline
        />

        <View style={styles.attachmentHeader}>
          <View>
            <Text style={styles.helperText}>Attachments</Text>
            <Text style={styles.attachmentCaption}>Add photos or supporting documents before sending the concern.</Text>
          </View>
        </View>

        <View style={styles.uploadButtonRow}>
          <PrimaryButton label="Add Photo" tone="ghost" onPress={addConcernPhoto} disabled={busy} style={styles.uploadButton} />
          <PrimaryButton label="Add Document" tone="ghost" onPress={addConcernDocument} disabled={busy} style={styles.uploadButton} />
        </View>

        {form.attachments.length === 0 ? (
          <View style={styles.emptyAttachmentBox}>
            <Text style={styles.emptyAttachmentTitle}>No files selected yet</Text>
            <Text style={styles.emptyAttachmentText}>You can still submit a concern without files, but photos and documents help staff validate issues faster.</Text>
          </View>
        ) : (
          <View style={styles.uploadStack}>
            {form.attachments.map((item, index) => (
              <View key={`${item.uri}-${index}`} style={styles.uploadRow}>
                <View style={styles.uploadCopy}>
                  <Text style={styles.uploadName}>{item.name}</Text>
                  <Text style={styles.uploadMeta}>{item.mimeType || 'file'}</Text>
                </View>
                <PrimaryButton label="Remove" tone="ghost" onPress={() => removeAttachment(index)} style={styles.removeButton} />
              </View>
            ))}
          </View>
        )}

        <PrimaryButton label={busy ? 'Submitting...' : 'Submit Concern'} onPress={submitConcern} disabled={busy} />
      </SectionCard>

      <SectionCard
        eyebrow="Resident Tracking"
        title="Concern Status Timeline"
        subtitle="Review tracking codes, submission time, category, and staff responses in a cleaner resident history feed."
        accentColor={palette.warning}
      >
        {concernItems.length === 0 ? (
          <View style={styles.emptyHistoryBox}>
            <Text style={styles.emptyHistoryTitle}>No concerns submitted yet</Text>
            <Text style={styles.emptyHistoryText}>
              Use the form above to send your first complaint or concern. The status and any staff response will appear here automatically.
            </Text>
          </View>
        ) : (
          <View style={styles.recordStack}>
            {concernItems.map((item) => (
              <ConcernRecordCard key={item.id} item={item} />
            ))}
          </View>
        )}
      </SectionCard>

      <SectionCard
        eyebrow="Emergency Tracking"
        title="Emergency Report History"
        subtitle="Follow emergency desk updates, dispatch status, and resolution notes for the reports you already submitted."
        accentColor={palette.danger}
      >
        {emergencyItems.length === 0 ? (
          <View style={styles.emptyHistoryBox}>
            <Text style={styles.emptyHistoryTitle}>No emergency reports submitted yet</Text>
            <Text style={styles.emptyHistoryText}>
              Use the emergency desk above if you need to report a fire, crime, medical emergency, disaster, or rescue situation.
            </Text>
          </View>
        ) : (
          <View style={styles.recordStack}>
            {emergencyItems.map((item) => (
              <EmergencyRecordCard key={item.id} item={item} />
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
    paddingBottom: 112
  },
  heroAside: {
    minWidth: 92,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: palette.primary,
    alignItems: 'center'
  },
  heroAsideValue: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900'
  },
  heroAsideLabel: {
    marginTop: 3,
    color: '#cad9e9',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12
  },
  summaryTile: {
    minHeight: 136,
    width: '48%',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderWidth: 1
  },
  summaryTileNavy: {
    backgroundColor: palette.primary,
    borderColor: palette.primary
  },
  summaryTileMint: {
    backgroundColor: '#eef8f6',
    borderColor: '#d9f1ec'
  },
  summaryTileLight: {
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
    fontSize: 13,
    lineHeight: 20
  },
  summaryHelperLight: {
    color: '#cad9e9'
  },
  contactPanel: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: 'rgba(247,250,254,0.98)',
    overflow: 'hidden'
  },
  contactRow: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderTopWidth: 1,
    borderTopColor: palette.border
  },
  contactLabel: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8
  },
  contactValue: {
    marginTop: 5,
    color: palette.text,
    lineHeight: 22,
    fontWeight: '700'
  },
  quickActionStack: {
    marginTop: 14,
    gap: 10
  },
  quickActionButton: {
    minHeight: 52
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
    color: '#ffffff'
  },
  attachmentHeader: {
    marginTop: 4,
    marginBottom: 8
  },
  attachmentCaption: {
    color: palette.textSoft,
    lineHeight: 20
  },
  uploadButtonRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12
  },
  uploadButton: {
    flex: 1
  },
  emptyAttachmentBox: {
    marginBottom: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surfaceMuted,
    paddingHorizontal: 14,
    paddingVertical: 14
  },
  emptyAttachmentTitle: {
    color: palette.text,
    fontSize: 15,
    fontWeight: '900'
  },
  emptyAttachmentText: {
    marginTop: 6,
    color: palette.textSoft,
    lineHeight: 21
  },
  uploadStack: {
    marginBottom: 12,
    gap: 10
  },
  uploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: 'rgba(247,250,254,0.98)',
    padding: 14
  },
  uploadCopy: {
    flex: 1
  },
  uploadName: {
    color: palette.text,
    fontWeight: '800'
  },
  uploadMeta: {
    marginTop: 4,
    color: palette.textMuted,
    fontSize: 12
  },
  removeButton: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 14
  },
  recordStack: {
    gap: 12
  },
  recordCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: 'rgba(248,250,253,0.98)',
    paddingHorizontal: 16,
    paddingVertical: 16
  },
  recordCardEmergency: {
    backgroundColor: '#fff8f3',
    borderColor: '#f0d6c1'
  },
  recordHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12
  },
  recordHeadline: {
    flex: 1
  },
  recordTitle: {
    color: palette.text,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '900'
  },
  recordTracking: {
    marginTop: 5,
    color: palette.info,
    fontSize: 12,
    fontWeight: '800'
  },
  recordMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12
  },
  recordBody: {
    marginTop: 12,
    color: palette.textSoft,
    lineHeight: 22
  },
  recordTimestamp: {
    marginTop: 10,
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700'
  },
  recordSecondary: {
    marginTop: 6,
    color: palette.textMuted,
    fontSize: 12
  },
  responseBox: {
    marginTop: 12,
    borderRadius: 18,
    backgroundColor: '#eef7ff',
    borderWidth: 1,
    borderColor: '#d4e6fb',
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  responseLabel: {
    color: palette.info,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.7
  },
  responseText: {
    marginTop: 6,
    color: palette.text,
    lineHeight: 21
  },
  emptyHistoryBox: {
    borderRadius: 22,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 16,
    paddingVertical: 18
  },
  emptyHistoryTitle: {
    color: palette.text,
    fontSize: 16,
    fontWeight: '900'
  },
  emptyHistoryText: {
    marginTop: 8,
    color: palette.textSoft,
    lineHeight: 22
  }
});
