import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FormField } from '../components/FormField';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHero } from '../components/ScreenHero';
import { SectionCard } from '../components/SectionCard';
import { StatusPill } from '../components/StatusPill';
import { captureSingleImageUpload, pickSingleImageUpload } from '../utils/uploadHelpers';
import { palette } from '../theme';

const roleTitles = {
  user: 'Resident Account',
  admin: 'Admin Account',
  treasurer: 'Treasurer Account',
  'assistant-treasurer': 'Assistant Treasurer',
  secretary: 'Secretary Account',
  'assistant-secretary': 'Assistant Secretary',
  'super-admin': 'Super Admin'
};

const formatDate = (value) => {
  if (!value) {
    return 'Not available';
  }
  try {
    return new Date(value).toLocaleDateString();
  } catch (_) {
    return 'Not available';
  }
};

const formatDateTime = (value) => {
  if (!value) {
    return 'Not available';
  }
  try {
    return new Date(value).toLocaleString();
  } catch (_) {
    return 'Not available';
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

function InfoLine({ label, value }) {
  return (
    <View style={styles.infoLine}>
      <Text style={styles.infoLineLabel}>{label}</Text>
      <Text style={styles.infoLineValue}>{value || 'Not available'}</Text>
    </View>
  );
}

function AvatarInitials({ fullName }) {
  const initials = String(fullName || 'Resident')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'R';

  return (
    <View style={styles.avatarFallback}>
      <Text style={styles.avatarFallbackText}>{initials}</Text>
    </View>
  );
}

export function ProfileScreen({
  resident,
  residentId,
  contact,
  loading,
  onRefresh,
  onUpdateProfile,
  onUploadProfilePhoto,
  onRemoveProfilePhoto,
  onChangePassword,
  onLogout
}) {
  const [busy, setBusy] = useState(false);
  const [profileForm, setProfileForm] = useState({
    fullName: resident.fullName || '',
    email: resident.email || '',
    contactNumber: resident.contactNumber || '',
    address: resident.address || ''
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  useEffect(() => {
    setProfileForm({
      fullName: resident.fullName || '',
      email: resident.email || '',
      contactNumber: resident.contactNumber || '',
      address: resident.address || ''
    });
  }, [resident]);

  const consent = resident.consent || {};
  const profileCompletion = useMemo(() => {
    const fields = [
      resident.fullName,
      resident.email,
      resident.contactNumber,
      resident.address
    ];
    const complete = fields.filter((item) => String(item || '').trim()).length;
    return `${complete}/4`;
  }, [resident]);

  const roleTitle = roleTitles[resident.role] || resident.role || 'Resident Account';
  const consentStatus = consent.privacyAccepted && consent.termsAccepted ? 'Complete' : 'Pending';
  const securityState = resident.emailVerified ? 'Protected' : 'Review';
  const avatarUrl = resident.profileImageUrl || '';
  const hasCustomPhoto = Boolean(avatarUrl && !avatarUrl.includes('/images/logo.jpg') && !avatarUrl.includes('/uploads/default-user.jpg'));
  const digitalResidentId = residentId || resident.residentId || null;

  const withBusy = async (handler) => {
    try {
      setBusy(true);
      await handler();
    } finally {
      setBusy(false);
    }
  };

  const submitProfile = () => withBusy(async () => {
    try {
      const result = await onUpdateProfile(profileForm);
      if (result && result.previewCode) {
        Alert.alert('Email verification required', `Development verification code: ${result.previewCode}`);
      } else {
        Alert.alert('Profile updated', 'Your resident profile was updated successfully.');
      }
    } catch (error) {
      Alert.alert('Unable to update', error.message || 'Profile update failed.');
    }
  });

  const submitPassword = () => withBusy(async () => {
    try {
      await onChangePassword(passwordForm);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      Alert.alert('Password updated', 'Your resident password was changed successfully.');
    } catch (error) {
      Alert.alert('Unable to update', error.message || 'Password change failed.');
    }
  });

  const handleUploadFromLibrary = () => withBusy(async () => {
    const file = await pickSingleImageUpload();
    if (!file) {
      return;
    }
    await onUploadProfilePhoto(file);
    Alert.alert('Profile picture updated', 'Your resident profile photo was updated from your gallery.');
  });

  const handleTakePhoto = () => withBusy(async () => {
    const file = await captureSingleImageUpload();
    if (!file) {
      return;
    }
    await onUploadProfilePhoto(file);
    Alert.alert('Profile picture updated', 'Your resident profile photo was captured successfully.');
  });

  const handleRemovePhoto = () => withBusy(async () => {
    await onRemoveProfilePhoto();
    Alert.alert('Profile picture removed', 'Your resident profile photo has been reset to the default avatar.');
  });

  const confirmLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: onLogout }
    ]);
  };

  const officeActions = [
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
      tone: 'ghost',
      onPress: () => openExternalLink(
        contact.emailPrimary ? `mailto:${contact.emailPrimary}` : '',
        'Primary office email is not available.'
      )
    }
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={palette.secondary} />}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHero
        eyebrow="Resident Account"
        title="Profile and Security"
        subtitle="Manage your profile photo, identity record, security controls, privacy consent, and official barangay contact access from one polished workspace."
        accent={palette.primary}
        aside={(
          <View style={styles.heroAside}>
            <Text style={styles.heroAsideValue}>{resident.emailVerified ? 'Live' : 'Hold'}</Text>
            <Text style={styles.heroAsideLabel}>{resident.emailVerified ? 'Verified' : 'Pending'}</Text>
          </View>
        )}
      />

      <SectionCard
        eyebrow="Identity Photo"
        title="Resident Profile Picture"
        subtitle="Add a real resident photo so bookings, service requests, and account reviews are easier to validate."
        accentColor={palette.secondaryStrong}
      >
        <View style={styles.avatarPanel}>
          <View style={styles.avatarWrap}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
            ) : (
              <AvatarInitials fullName={resident.fullName} />
            )}
          </View>

          <View style={styles.avatarMeta}>
            <Text style={styles.avatarName}>{resident.fullName || resident.username}</Text>
            <Text style={styles.avatarSubtext}>{roleTitle}</Text>
            <Text style={styles.avatarSubtext}>Member since {formatDate(resident.createdAt)}</Text>
            <Text style={styles.avatarSubtext}>Last mobile access {formatDateTime(resident.lastMobileLogin)}</Text>
          </View>
        </View>

        <View style={styles.avatarActionStack}>
          <PrimaryButton label={busy ? 'Working...' : 'Choose from Gallery'} onPress={handleUploadFromLibrary} disabled={busy} />
          <PrimaryButton label="Take Photo" tone="secondary" onPress={handleTakePhoto} disabled={busy} />
          <PrimaryButton label="Remove Photo" tone="ghost" onPress={handleRemovePhoto} disabled={busy || !hasCustomPhoto} />
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Account Snapshot"
        title="Resident Access Overview"
        subtitle="Your profile strength, security readiness, and official contact access are summarized here before you update anything."
        accentColor={palette.secondary}
      >
        <View style={styles.summaryGrid}>
          <SummaryTile value={roleTitle} label="Account Role" helper="Current mobile access profile" tone="navy" />
          <SummaryTile value={profileCompletion} label="Profile Complete" helper="Core resident identity fields on file" tone="warm" />
          <SummaryTile value={securityState} label="Security State" helper="Email verification and login readiness" tone="mint" />
          <SummaryTile value={consentStatus} label="Consent State" helper="Privacy and terms acceptance status" tone="light" />
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Digital Identity"
        title="Digital Resident ID"
        subtitle="Your mobile resident identity can be used for bookings, service requests, and quicker verification at the barangay desk."
        accentColor={palette.info}
      >
        <View style={styles.digitalIdentityRow}>
          <View style={styles.digitalIdentityCopy}>
            <View style={styles.infoCard}>
              <InfoLine label="Resident ID Number" value={digitalResidentId && digitalResidentId.residentIdNumber} />
              <InfoLine label="Digital Code" value={digitalResidentId && digitalResidentId.residentDigitalCode} />
              <InfoLine label="Issued At" value={formatDate(digitalResidentId && digitalResidentId.issuedAt)} />
              <InfoLine label="Resident Label" value={digitalResidentId && digitalResidentId.label} />
              <InfoLine label="Verification Text" value={digitalResidentId && digitalResidentId.verificationText} />
            </View>
          </View>

          <View style={styles.qrCard}>
            {digitalResidentId && digitalResidentId.qrCodeDataUrl ? (
              <>
                <Image source={{ uri: digitalResidentId.qrCodeDataUrl }} style={styles.qrImage} />
                <Text style={styles.qrCaption}>Scan for resident ID verification</Text>
              </>
            ) : (
              <View style={styles.qrPlaceholder}>
                <Text style={styles.qrPlaceholderTitle}>QR unavailable</Text>
                <Text style={styles.qrPlaceholderBody}>Refresh the profile to regenerate your digital resident code.</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.pillRow}>
          <StatusPill label="digital-id" />
          <StatusPill label={resident.emailVerified ? 'verified' : 'pending'} />
          <StatusPill label="resident-use" />
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Identity Desk"
        title="Resident Profile Record"
        subtitle={`Role: ${roleTitle}. Keep this information accurate for smoother booking approvals and service verification.`}
        accentColor={palette.primary}
      >
        <View style={styles.pillRow}>
          <StatusPill label={resident.role} />
          <StatusPill label={resident.emailVerified ? 'approved' : 'pending'} />
          <StatusPill label={String(resident.isActive === false ? 'rejected' : 'resolved')} />
        </View>

        <FormField
          label="Full Name"
          value={profileForm.fullName}
          onChangeText={(value) => setProfileForm((current) => ({ ...current, fullName: value }))}
          placeholder="Resident full name"
        />
        <FormField
          label="Email"
          value={profileForm.email}
          onChangeText={(value) => setProfileForm((current) => ({ ...current, email: value }))}
          placeholder="resident@email.com"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <FormField
          label="Contact Number"
          value={profileForm.contactNumber}
          onChangeText={(value) => setProfileForm((current) => ({ ...current, contactNumber: value }))}
          placeholder="09xx xxx xxxx"
          keyboardType="phone-pad"
          autoCapitalize="none"
        />
        <FormField
          label="Address"
          value={profileForm.address}
          onChangeText={(value) => setProfileForm((current) => ({ ...current, address: value }))}
          placeholder="Street, Purok, Barangay"
        />

        <View style={styles.actionStack}>
          <PrimaryButton label={busy ? 'Saving...' : 'Save Profile'} onPress={submitProfile} disabled={busy} />
          <PrimaryButton label="Refresh Record" tone="ghost" onPress={onRefresh} disabled={busy || loading} />
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Security Controls"
        title="Password and Access Protection"
        subtitle="Use a strong password and review your account state regularly so resident requests remain secure."
        accentColor={palette.warning}
      >
        <View style={styles.securityBanner}>
          <Text style={styles.securityBannerTitle}>Current Security State</Text>
          <Text style={styles.securityBannerBody}>
            {resident.emailVerified
              ? 'Your email is verified. Change your password anytime to keep your resident access protected.'
              : 'Your email still needs verification. Complete verification to avoid interruptions in mobile services.'}
          </Text>
        </View>

        <FormField
          label="Current Password"
          value={passwordForm.currentPassword}
          onChangeText={(value) => setPasswordForm((current) => ({ ...current, currentPassword: value }))}
          placeholder="Current password"
          secureTextEntry
          autoCapitalize="none"
        />
        <FormField
          label="New Password"
          value={passwordForm.newPassword}
          onChangeText={(value) => setPasswordForm((current) => ({ ...current, newPassword: value }))}
          placeholder="At least 8 characters"
          hint="Use a password that you do not reuse elsewhere."
          secureTextEntry
          autoCapitalize="none"
        />
        <FormField
          label="Confirm Password"
          value={passwordForm.confirmPassword}
          onChangeText={(value) => setPasswordForm((current) => ({ ...current, confirmPassword: value }))}
          placeholder="Repeat new password"
          secureTextEntry
          autoCapitalize="none"
        />

        <PrimaryButton label={busy ? 'Updating...' : 'Change Password'} tone="secondary" onPress={submitPassword} disabled={busy} />
      </SectionCard>

      <SectionCard
        eyebrow="Official Contact"
        title="Barangay Office Access"
        subtitle={contact.address || 'Barangay Hall'}
        accentColor={palette.info}
      >
        <View style={styles.infoCard}>
          <InfoLine label="Primary Phone" value={contact.phonePrimary} />
          <InfoLine label="Secondary Phone" value={contact.phoneSecondary} />
          <InfoLine label="Primary Email" value={contact.emailPrimary} />
          <InfoLine label="Office Hours" value={contact.officeHoursWeekday} />
          <InfoLine label="Weekend Hours" value={contact.officeHoursWeekend} />
        </View>

        <View style={styles.officeActionRow}>
          {officeActions.map((action) => (
            <PrimaryButton
              key={action.label}
              label={action.label}
              tone={action.tone}
              onPress={action.onPress}
              style={styles.officeActionButton}
            />
          ))}
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Privacy and Consent"
        title="Consent Record"
        subtitle="The mobile app records your privacy and terms acceptance so service submissions and resident actions stay compliant."
        accentColor={palette.accent}
      >
        <View style={styles.pillRow}>
          <StatusPill label={consent.privacyAccepted ? 'resolved' : 'pending'} />
          <StatusPill label={consent.termsAccepted ? 'approved' : 'pending'} />
        </View>

        <View style={styles.infoCard}>
          <InfoLine label="Privacy Accepted" value={consent.privacyAccepted ? 'Yes' : 'No'} />
          <InfoLine label="Terms Accepted" value={consent.termsAccepted ? 'Yes' : 'No'} />
          <InfoLine label="Consent Version" value={consent.consentVersion || 'N/A'} />
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Session Control"
        title="Resident Session Actions"
        subtitle="Refresh the current resident workspace or sign out from this device."
        accentColor={palette.secondaryStrong}
      >
        <View style={styles.actionStack}>
          <PrimaryButton label="Refresh Workspace" tone="soft" onPress={onRefresh} disabled={loading} />
          <PrimaryButton label="Logout" onPress={confirmLogout} tone="ghost" />
        </View>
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
    minWidth: 90,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: palette.primary,
    alignItems: 'center'
  },
  heroAsideValue: {
    color: '#ffffff',
    fontSize: 20,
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
  avatarPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 16
  },
  avatarWrap: {
    width: 108,
    height: 108,
    borderRadius: 30,
    overflow: 'hidden',
    backgroundColor: '#ecf3fb',
    borderWidth: 1,
    borderColor: palette.border
  },
  avatarImage: {
    width: '100%',
    height: '100%'
  },
  avatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.primary
  },
  avatarFallbackText: {
    color: '#ffffff',
    fontSize: 34,
    fontWeight: '900'
  },
  avatarMeta: {
    flex: 1
  },
  avatarName: {
    color: palette.text,
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 26
  },
  avatarSubtext: {
    marginTop: 5,
    color: palette.textSoft,
    lineHeight: 20
  },
  avatarActionStack: {
    gap: 10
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
    fontSize: 24,
    lineHeight: 30,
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
  digitalIdentityRow: {
    gap: 14,
    marginBottom: 12
  },
  digitalIdentityCopy: {
    flex: 1
  },
  qrCard: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: 'rgba(247,250,254,0.98)',
    paddingHorizontal: 16,
    paddingVertical: 18
  },
  qrImage: {
    width: 178,
    height: 178,
    borderRadius: 18,
    backgroundColor: '#ffffff'
  },
  qrCaption: {
    marginTop: 10,
    color: palette.textSoft,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center'
  },
  qrPlaceholder: {
    alignItems: 'center',
    gap: 6
  },
  qrPlaceholderTitle: {
    color: palette.primary,
    fontSize: 16,
    fontWeight: '900'
  },
  qrPlaceholderBody: {
    color: palette.textSoft,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center'
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12
  },
  actionStack: {
    gap: 10
  },
  securityBanner: {
    marginBottom: 14,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: '#fff5e7',
    borderWidth: 1,
    borderColor: '#f2ddba'
  },
  securityBannerTitle: {
    color: '#7a5117',
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.7
  },
  securityBannerBody: {
    marginTop: 6,
    color: '#6e5c41',
    fontSize: 14,
    lineHeight: 21
  },
  infoCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: 'rgba(247,250,254,0.98)',
    overflow: 'hidden'
  },
  infoLine: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderTopWidth: 1,
    borderTopColor: palette.border
  },
  infoLineLabel: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8
  },
  infoLineValue: {
    marginTop: 5,
    color: palette.text,
    fontWeight: '700',
    lineHeight: 22
  },
  officeActionRow: {
    marginTop: 14,
    gap: 10
  },
  officeActionButton: {
    minHeight: 50
  }
});
