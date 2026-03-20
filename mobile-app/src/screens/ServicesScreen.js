import React, { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FormField } from '../components/FormField';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHero } from '../components/ScreenHero';
import { SectionCard } from '../components/SectionCard';
import { StatusPill } from '../components/StatusPill';
import { palette } from '../theme';
import { mergeUploads, pickDocumentUploads, pickImageUploads } from '../utils/uploadHelpers';

const requestStatusOptions = ['all', 'pending', 'in-review', 'approved', 'completed', 'rejected'];
const documentStatusOptions = ['all', 'submitted', 'in-review', 'approved', 'ready-for-release', 'completed', 'rejected', 'cancelled'];
const deliveryModes = ['pickup', 'download'];
const assistantPrompts = [
  'What are office hours?',
  'How do I request barangay clearance?',
  'What documents are needed for certificate of residency?'
];

const validateServiceRequest = (form) => {
  if (!String(form.serviceId || '').trim()) {
    return 'Select a barangay service first.';
  }
  if (!String(form.purpose || '').trim()) {
    return 'Purpose is required.';
  }
  return '';
};

const validateDocumentRequest = (form) => {
  if (!String(form.documentType || '').trim()) {
    return 'Select a document type first.';
  }
  if (!String(form.purpose || '').trim()) {
    return 'Document request purpose is required.';
  }
  return '';
};

const formatDateTime = (value) => {
  if (!value) return 'No date';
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
export function ServicesScreen({
  requestData,
  loading,
  onRefresh,
  onSubmitServiceRequest,
  onSubmitDocumentRequest,
  onCancelDocumentRequest,
  onAskAssistant
}) {
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [documentFilter, setDocumentFilter] = useState('all');
  const [assistantQuestion, setAssistantQuestion] = useState('');
  const [serviceForm, setServiceForm] = useState({
    serviceId: '',
    purpose: '',
    details: '',
    documents: []
  });
  const [documentForm, setDocumentForm] = useState({
    documentType: '',
    purpose: '',
    details: '',
    deliveryMode: 'pickup',
    documents: []
  });

  const catalog = requestData.catalog || [];
  const requests = requestData.requests || [];
  const documentCatalog = requestData.documentCatalog || [];
  const documentRequests = requestData.documents || [];
  const assistantResponse = requestData.assistant || null;

  const selectedService = useMemo(
    () => catalog.find((item) => item.id === serviceForm.serviceId) || null,
    [catalog, serviceForm.serviceId]
  );
  const selectedDocument = useMemo(
    () => documentCatalog.find((item) => item.key === documentForm.documentType) || null,
    [documentCatalog, documentForm.documentType]
  );
  const filteredRequests = useMemo(() => {
    if (statusFilter === 'all') {
      return requests;
    }
    return requests.filter((item) => item.status === statusFilter);
  }, [requests, statusFilter]);
  const filteredDocuments = useMemo(() => {
    if (documentFilter === 'all') {
      return documentRequests;
    }
    return documentRequests.filter((item) => item.status === documentFilter);
  }, [documentRequests, documentFilter]);

  const summary = useMemo(() => ({
    totalServices: requests.length,
    openServices: requests.filter((item) => ['pending', 'in-review', 'approved'].includes(String(item.status || '').toLowerCase())).length,
    totalDocuments: documentRequests.length,
    readyDocuments: documentRequests.filter((item) => String(item.status || '').toLowerCase() === 'ready-for-release' || item.releaseAvailable).length
  }), [requests, documentRequests]);

  const withBusy = async (handler) => {
    try {
      setBusy(true);
      await handler();
    } finally {
      setBusy(false);
    }
  };

  const submitServiceRequest = () => withBusy(async () => {
    const validationError = validateServiceRequest(serviceForm);
    if (validationError) {
      Alert.alert('Missing information', validationError);
      return;
    }

    try {
      await onSubmitServiceRequest(serviceForm);
      setServiceForm({ serviceId: '', purpose: '', details: '', documents: [] });
      Alert.alert('Request submitted', 'Your service request is now pending barangay review.');
    } catch (error) {
      Alert.alert('Unable to submit', error.message || 'Service request submission failed.');
    }
  });

  const submitDocumentRequest = () => withBusy(async () => {
    const validationError = validateDocumentRequest(documentForm);
    if (validationError) {
      Alert.alert('Missing information', validationError);
      return;
    }

    try {
      await onSubmitDocumentRequest(documentForm);
      setDocumentForm({
        documentType: '',
        purpose: '',
        details: '',
        deliveryMode: 'pickup',
        documents: []
      });
      Alert.alert('Document request submitted', 'Your document request is now waiting for barangay review.');
    } catch (error) {
      Alert.alert('Unable to submit', error.message || 'Document request submission failed.');
    }
  });

  const askAssistant = () => withBusy(async () => {
    if (!String(assistantQuestion || '').trim()) {
      Alert.alert('Missing question', 'Type a resident question for the assistant first.');
      return;
    }

    try {
      await onAskAssistant(assistantQuestion);
    } catch (error) {
      Alert.alert('Assistant unavailable', error.message || 'Unable to answer the question right now.');
    }
  });

  const addServicePhotos = () => withBusy(async () => {
    const nextFiles = await pickImageUploads();
    if (nextFiles.length > 0) {
      setServiceForm((current) => ({
        ...current,
        documents: mergeUploads(current.documents, nextFiles)
      }));
    }
  });

  const addServiceDocuments = () => withBusy(async () => {
    const nextFiles = await pickDocumentUploads();
    if (nextFiles.length > 0) {
      setServiceForm((current) => ({
        ...current,
        documents: mergeUploads(current.documents, nextFiles)
      }));
    }
  });

  const addDocumentPhotos = () => withBusy(async () => {
    const nextFiles = await pickImageUploads();
    if (nextFiles.length > 0) {
      setDocumentForm((current) => ({
        ...current,
        documents: mergeUploads(current.documents, nextFiles)
      }));
    }
  });

  const addDocumentFiles = () => withBusy(async () => {
    const nextFiles = await pickDocumentUploads();
    if (nextFiles.length > 0) {
      setDocumentForm((current) => ({
        ...current,
        documents: mergeUploads(current.documents, nextFiles)
      }));
    }
  });

  const removeServiceDocument = (index) => {
    setServiceForm((current) => ({
      ...current,
      documents: current.documents.filter((_, itemIndex) => itemIndex !== index)
    }));
  };

  const removeDocumentAttachment = (index) => {
    setDocumentForm((current) => ({
      ...current,
      documents: current.documents.filter((_, itemIndex) => itemIndex !== index)
    }));
  };

  const cancelDocumentRequest = (item) => withBusy(async () => {
    try {
      await onCancelDocumentRequest(item.id, 'Cancelled by resident from the service desk.');
      Alert.alert('Request cancelled', `${item.requestCode} was cancelled successfully.`);
    } catch (error) {
      Alert.alert('Unable to cancel', error.message || 'This document request could not be cancelled.');
    }
  });

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={palette.secondary} />}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHero
        eyebrow="Resident Service Center"
        title="Services, Documents, and Assistant"
        subtitle="Handle barangay requests, track document release, and ask workflow questions from one resident workbench."
        accent={palette.accent}
        aside={(
          <View style={styles.heroAside}>
            <Text style={styles.heroAsideValue}>{summary.totalServices + summary.totalDocuments}</Text>
            <Text style={styles.heroAsideLabel}>Requests tracked</Text>
            <Text style={styles.heroAsideMeta}>{summary.readyDocuments} release ready</Text>
          </View>
        )}
      />

      <SectionCard
        eyebrow="Resident Workbench"
        title="Service Snapshot"
        subtitle="This section shows your live request volume before you open the full forms and tracking tables below."
        accentColor={palette.accent}
      >
        <View style={styles.summaryGrid}>
          <SummaryTile label="Service Requests" value={String(summary.totalServices)} helper="All recorded service workflows" tone="primary" />
          <SummaryTile label="Open Service Queue" value={String(summary.openServices)} helper="Still waiting for barangay action" tone="accent" />
          <SummaryTile label="Document Requests" value={String(summary.totalDocuments)} helper="Formal barangay document applications" />
          <SummaryTile label="Release Ready" value={String(summary.readyDocuments)} helper="Approved files ready for pickup or download" />
        </View>
      </SectionCard>

      <SectionCard eyebrow="Document Desk" title="Document Request System" subtitle="Submit formal barangay document requests with requirements, delivery mode, and supporting file uploads." accentColor={palette.secondary}>
        <Text style={styles.helperText}>Available Documents</Text>
        <View style={styles.chipWrap}>
          {documentCatalog.map((item) => {
            const active = item.key === documentForm.documentType;
            return (
              <Pressable
                key={item.key}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
                onPress={() => setDocumentForm((current) => ({ ...current, documentType: item.key }))}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item.title}</Text>
              </Pressable>
            );
          })}
        </View>
        {selectedDocument ? (
          <View style={styles.serviceCard}>
            <View style={styles.serviceBadgeRow}>
              <StatusPill label="document" />
              <StatusPill label={selectedDocument.processingTime || 'standard'} />
            </View>
            <Text style={styles.serviceTitle}>{selectedDocument.title}</Text>
            <Text style={styles.serviceMeta}>Requirements: {Array.isArray(selectedDocument.requirements) ? selectedDocument.requirements.join(', ') : 'None listed'}</Text>
            <Text style={styles.serviceMeta}>Processing Time: {selectedDocument.processingTime || 'Not set'}</Text>
            <Text style={styles.serviceMeta}>Release Mode: Pickup or secure digital release after approval.</Text>
          </View>
        ) : null}
        <Text style={styles.helperText}>Delivery Mode</Text>
        <View style={styles.chipWrap}>
          {deliveryModes.map((item) => {
            const active = item === documentForm.deliveryMode;
            return (
              <Pressable
                key={item}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
                onPress={() => setDocumentForm((current) => ({ ...current, deliveryMode: item }))}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>
        <FormField
          label="Purpose"
          value={documentForm.purpose}
          onChangeText={(value) => setDocumentForm((current) => ({ ...current, purpose: value }))}
          placeholder="Why do you need this document?"
        />
        <FormField
          label="Additional Details"
          value={documentForm.details}
          onChangeText={(value) => setDocumentForm((current) => ({ ...current, details: value }))}
          placeholder="Reference details, delivery notes, or urgency explanation"
          multiline
        />
        <Text style={styles.helperText}>Supporting Files</Text>
        <View style={styles.uploadButtonRow}>
          <PrimaryButton label="Add Photo" tone="ghost" onPress={addDocumentPhotos} disabled={busy} style={styles.uploadButton} />
          <PrimaryButton label="Add Document" tone="ghost" onPress={addDocumentFiles} disabled={busy} style={styles.uploadButton} />
        </View>
        {documentForm.documents.map((item, index) => (
          <View key={`${item.uri}-${index}`} style={styles.uploadRow}>
            <View style={styles.uploadCopy}>
              <Text style={styles.uploadName}>{item.name}</Text>
              <Text style={styles.uploadMeta}>{item.mimeType || 'file'}</Text>
            </View>
            <PrimaryButton label="Remove" tone="ghost" onPress={() => removeDocumentAttachment(index)} style={styles.removeButton} />
          </View>
        ))}
        {documentForm.documents.length === 0 ? (
          <Text style={styles.emptyText}>No files selected yet. Attach a valid ID photo or supporting document if required.</Text>
        ) : null}
        <PrimaryButton label={busy ? 'Submitting...' : 'Submit Document Request'} onPress={submitDocumentRequest} disabled={busy} />
      </SectionCard>

      <SectionCard eyebrow="Release Tracking" title="Document Request History" subtitle="Track approval, release status, and digital file availability for your submitted document requests." accentColor={palette.info}>
        <Text style={styles.helperText}>Filter by Status</Text>
        <View style={styles.chipWrap}>
          {documentStatusOptions.map((item) => {
            const active = documentFilter === item;
            return (
              <Pressable
                key={item}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
                onPress={() => setDocumentFilter(item)}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>
        {filteredDocuments.length === 0 ? (
          <Text style={styles.emptyText}>No document requests found for this filter. Submit your first barangay document request above.</Text>
        ) : null}
        {filteredDocuments.map((item) => {
          const recentTimeline = Array.isArray(item.timeline)
            ? [...item.timeline]
              .sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime())
              .slice(0, 4)
            : [];

          return (
            <View key={item.id} style={styles.recordRow}>
              <View style={styles.recordCopy}>
                <Text style={styles.recordTitle}>{item.title}</Text>
                <Text style={styles.recordMeta}>Reference: {item.requestCode}</Text>
                <Text style={styles.recordMeta}>Purpose: {item.purpose}</Text>
                <Text style={styles.recordMeta}>Delivery: {item.deliveryMode}</Text>
                <Text style={styles.recordMeta}>Submitted: {formatDateTime(item.submittedAt)}</Text>
                {item.approvedAt ? <Text style={styles.recordMeta}>Approved: {formatDateTime(item.approvedAt)}</Text> : null}
                {item.releasedAt ? <Text style={styles.recordMeta}>Released: {formatDateTime(item.releasedAt)}</Text> : null}
                {item.releaseAvailable ? (
                  <Text style={styles.releaseReadyText}>
                    {item.deliveryMode === 'download'
                      ? 'Secure PDF is ready for download.'
                      : 'Release file is ready for pickup verification at the barangay desk.'}
                  </Text>
                ) : null}
                {item.generatedFile ? (
                  <Pressable onPress={() => openExternalLink(item.generatedFile.fileUrl, 'Generated file is not available right now.')}>
                    <Text style={styles.linkText}>Open Released File: {item.generatedFile.fileName}</Text>
                  </Pressable>
                ) : null}
                {recentTimeline.length > 0 ? (
                  <View style={styles.timelineCard}>
                    <Text style={styles.timelineTitle}>Recent Timeline</Text>
                    {recentTimeline.map((entry, index) => (
                      <View
                        key={item.id + '-timeline-' + index}
                        style={[styles.timelineRow, index === recentTimeline.length - 1 && styles.timelineRowLast]}
                      >
                        <Text style={styles.timelineAction}>{String(entry.action || 'update').replace(/-/g, ' ')}</Text>
                        <Text style={styles.timelineNote}>{entry.note || 'Status updated from the barangay desk.'}</Text>
                        <Text style={styles.timelineMeta}>{formatDateTime(entry.at) + ' | ' + (entry.actorName || 'Barangay desk')}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {item.adminResponse ? <Text style={styles.responseText}>Admin Response: {item.adminResponse}</Text> : null}
              </View>
              <View style={styles.recordActionColumn}>
                <StatusPill label={item.status} />
                {['submitted', 'in-review', 'approved'].includes(String(item.status || '').toLowerCase()) ? (
                  <PrimaryButton label="Cancel" tone="ghost" onPress={() => cancelDocumentRequest(item)} style={styles.smallButton} />
                ) : null}
              </View>
            </View>
          );
        })}
      </SectionCard>

      <SectionCard eyebrow="Resident Service Form" title="Request Barangay Service" subtitle="Use the tracked workflow for services that require review, documents, or barangay follow-up." accentColor={palette.accent}>
        <Text style={styles.helperText}>Available Services</Text>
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
        {catalog.length === 0 ? <Text style={styles.emptyText}>No active services are available yet.</Text> : null}

        {selectedService ? (
          <View style={styles.serviceCard}>
            <View style={styles.serviceBadgeRow}>
              <StatusPill label={selectedService.category || 'service'} />
              <StatusPill label="open" />
            </View>
            <Text style={styles.serviceTitle}>{selectedService.name}</Text>
            <Text style={styles.serviceMeta}>Category: {selectedService.category || 'General'}</Text>
            <Text style={styles.serviceMeta}>Requirements: {selectedService.requirements || 'None listed'}</Text>
            <Text style={styles.serviceMeta}>Fee: {selectedService.fee || 'Free'}</Text>
            <Text style={styles.serviceMeta}>Processing Time: {selectedService.duration || 'Not set'}</Text>
            <Text style={styles.serviceMeta}>Office Location: {selectedService.officeLocation || 'Barangay Hall Main Office'}</Text>
            <Text style={styles.serviceMeta}>Who Can Apply: {selectedService.whoCanApply || 'All residents'}</Text>
            <Text style={styles.serviceMeta}>Follow-up: {selectedService.trackingInfo || 'Visit the barangay office for updates.'}</Text>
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
          placeholder="Reference details, schedule notes, or follow-up instructions"
          multiline
        />
        <Text style={styles.helperText}>Supporting Files</Text>
        <View style={styles.uploadButtonRow}>
          <PrimaryButton label="Add Photo" tone="ghost" onPress={addServicePhotos} disabled={busy} style={styles.uploadButton} />
          <PrimaryButton label="Add Document" tone="ghost" onPress={addServiceDocuments} disabled={busy} style={styles.uploadButton} />
        </View>
        {serviceForm.documents.length === 0 ? (
          <Text style={styles.emptyText}>No files selected yet. You can attach photos or documents if needed.</Text>
        ) : null}
        {serviceForm.documents.map((item, index) => (
          <View key={`${item.uri}-${index}`} style={styles.uploadRow}>
            <View style={styles.uploadCopy}>
              <Text style={styles.uploadName}>{item.name}</Text>
              <Text style={styles.uploadMeta}>{item.mimeType || 'file'}</Text>
            </View>
            <PrimaryButton label="Remove" tone="ghost" onPress={() => removeServiceDocument(index)} style={styles.removeButton} />
          </View>
        ))}
        <PrimaryButton label={busy ? 'Submitting...' : 'Submit Service Request'} onPress={submitServiceRequest} disabled={busy} />
      </SectionCard>

      <SectionCard eyebrow="Resident Tracking" title="Service Request History" subtitle="Track the current status of your submitted service requests." accentColor={palette.info}>
        <Text style={styles.helperText}>Filter by Status</Text>
        <View style={styles.chipWrap}>
          {requestStatusOptions.map((item) => {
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
        {filteredRequests.length === 0 ? (
          <Text style={styles.emptyText}>No service requests found for this filter. Submit your first service request to start tracking.</Text>
        ) : null}
        {filteredRequests.map((item) => (
          <View key={item.id} style={styles.recordRow}>
            <View style={styles.recordCopy}>
              <Text style={styles.recordTitle}>{item.serviceName}</Text>
              <Text style={styles.recordMeta}>Reference: {item.requestCode}</Text>
              <Text style={styles.recordMeta}>Purpose: {item.purpose}</Text>
              <Text style={styles.recordMeta}>Submitted: {formatDateTime(item.submittedAt)}</Text>
              {Array.isArray(item.uploadedDocuments) && item.uploadedDocuments.length > 0 ? (
                <Text style={styles.recordMeta}>Uploaded Files: {item.uploadedDocuments.length}</Text>
              ) : null}
              {item.adminResponse ? <Text style={styles.responseText}>Admin Response: {item.adminResponse}</Text> : null}
            </View>
            <StatusPill label={item.status} />
          </View>
        ))}
      </SectionCard>

      <SectionCard eyebrow="Practical Assistant" title="Barangay Assistant" subtitle="Ask quick questions about office hours, requirements, workflows, or upcoming barangay events." accentColor={palette.primary}>
        <View style={styles.chipWrap}>
          {assistantPrompts.map((item) => (
            <Pressable key={item} style={styles.choiceChip} onPress={() => setAssistantQuestion(item)}>
              <Text style={styles.choiceChipText}>{item}</Text>
            </Pressable>
          ))}
        </View>
        <FormField
          label="Ask a question"
          value={assistantQuestion}
          onChangeText={setAssistantQuestion}
          placeholder="Type a resident question"
          multiline
        />
        <PrimaryButton label={busy ? 'Checking...' : 'Ask Assistant'} tone="secondary" onPress={askAssistant} disabled={busy} />
        {assistantResponse ? (
          <View style={styles.assistantCard}>
            <Text style={styles.assistantQuestion}>Q: {assistantResponse.question || assistantQuestion}</Text>
            <Text style={styles.assistantAnswer}>{assistantResponse.answer || assistantResponse.body || 'No answer available.'}</Text>
            {Array.isArray(assistantResponse.suggestions) && assistantResponse.suggestions.length > 0 ? (
              <View style={styles.suggestionRow}>
                {assistantResponse.suggestions.map((item) => (
                  <Pressable key={item} style={styles.suggestionChip} onPress={() => setAssistantQuestion(item)}>
                    <Text style={styles.suggestionChipText}>{item}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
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
    minWidth: 112,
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
  serviceCard: {
    marginBottom: 12,
    borderRadius: 22,
    padding: 16,
    backgroundColor: 'rgba(247,250,254,0.98)',
    borderWidth: 1,
    borderColor: palette.border,
    shadowColor: palette.shadow,
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2
  },
  serviceBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10
  },
  serviceTitle: {
    marginBottom: 8,
    color: palette.primary,
    fontWeight: '900',
    fontSize: 18
  },
  serviceMeta: {
    color: palette.textSoft,
    marginBottom: 4,
    lineHeight: 20
  },
  uploadButtonRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10
  },
  uploadButton: {
    flex: 1
  },
  uploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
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
    color: palette.textSoft,
    fontSize: 12
  },
  removeButton: {
    minWidth: 88
  },
  recordRow: {
    padding: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: 'rgba(247,250,254,0.98)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10
  },
  recordCopy: {
    flex: 1
  },
  recordTitle: {
    color: palette.primary,
    fontWeight: '900',
    fontSize: 16,
    marginBottom: 4
  },
  recordMeta: {
    color: palette.textSoft,
    marginBottom: 4,
    lineHeight: 19
  },
  responseText: {
    marginTop: 6,
    color: palette.text,
    fontWeight: '700',
    lineHeight: 20
  },
  emptyText: {
    color: palette.textSoft,
    lineHeight: 21,
    marginBottom: 8
  },
  recordActionColumn: {
    alignItems: 'flex-end',
    gap: 8
  },
  smallButton: {
    minWidth: 90,
    minHeight: 42
  },
  linkText: {
    marginTop: 6,
    color: palette.info,
    fontWeight: '800'
  },
  releaseReadyText: {
    marginTop: 6,
    color: palette.success,
    fontWeight: '800',
    lineHeight: 20
  },
  timelineCard: {
    marginTop: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: '#ffffff',
    overflow: 'hidden'
  },
  timelineTitle: {
    paddingHorizontal: 14,
    paddingTop: 12,
    color: palette.primary,
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.7
  },
  timelineRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: palette.border
  },
  timelineRowLast: {
    borderBottomWidth: 0
  },
  timelineAction: {
    color: palette.primary,
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'capitalize'
  },
  timelineNote: {
    marginTop: 4,
    color: palette.text,
    lineHeight: 20
  },
  timelineMeta: {
    marginTop: 4,
    color: palette.textMuted,
    fontSize: 12,
    lineHeight: 18
  },
  assistantCard: {
    marginTop: 14,
    borderRadius: 22,
    padding: 16,
    backgroundColor: palette.primary,
    borderWidth: 1,
    borderColor: palette.primaryStrong
  },
  assistantQuestion: {
    color: '#d8e6f5',
    fontWeight: '800',
    marginBottom: 8
  },
  assistantAnswer: {
    color: '#ffffff',
    lineHeight: 21,
    fontSize: 15
  },
  suggestionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12
  },
  suggestionChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)'
  },
  suggestionChipText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 12
  }
});

