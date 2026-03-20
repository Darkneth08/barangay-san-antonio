import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';

const barangaySeal = require('../../assets/logo.jpg');
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const codePattern = /^\d{6}$/;

const panelMeta = {
  login: {
    title: 'Login',
    subtitle: 'Secure Resident Access'
  },
  register: {
    title: 'Create Account',
    subtitle: 'Join Barangay San Antonio Community'
  },
  verify: {
    title: 'Verify Email',
    subtitle: 'Activate your resident account'
  },
  forgot: {
    title: 'Forgot Password',
    subtitle: 'Request a secure reset code'
  },
  reset: {
    title: 'Reset Password',
    subtitle: 'Set a new resident password'
  }
};

function AuthField({
  label,
  value,
  onChangeText,
  placeholder,
  prefix,
  error,
  secureTextEntry = false,
  keyboardType = 'default',
  autoCapitalize = 'sentences',
  autoComplete = 'off',
  textContentType = 'none',
  visible = false,
  onToggle,
  hint
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={[styles.fieldShell, error && styles.fieldShellError]}>
        <View style={styles.fieldPrefix}>
          <Text style={styles.fieldPrefixText}>{prefix}</Text>
        </View>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#98a5b4"
          style={styles.fieldInput}
          secureTextEntry={secureTextEntry && !visible}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          autoComplete={autoComplete}
          textContentType={textContentType}
        />
        {secureTextEntry ? (
          <Pressable style={styles.eyeButton} onPress={onToggle}>
            <Text style={styles.eyeButtonText}>{visible ? 'Hide' : 'Show'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.hintText}>{hint}</Text> : null}
    </View>
  );
}

function AuthButton({ label, onPress, tone = 'primary', disabled = false, style }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        tone === 'secondary' ? styles.buttonSecondary : styles.buttonPrimary,
        tone === 'ghost' ? styles.buttonGhost : null,
        pressed && !disabled ? styles.buttonPressed : null,
        disabled ? styles.buttonDisabled : null,
        style
      ]}
    >
      <Text style={[styles.buttonText, tone === 'secondary' ? styles.buttonTextSecondary : styles.buttonTextPrimary, tone === 'ghost' ? styles.buttonTextGhost : null]}>
        {label}
      </Text>
    </Pressable>
  );
}

function ModeChip({ label, active, onPress, compact = false }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.modeChip,
        compact && styles.modeChipCompact,
        active && styles.modeChipActive,
        pressed ? styles.modeChipPressed : null
      ]}
    >
      <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function SnapshotCard({ value, label, helper, tone = 'light' }) {
  return (
    <View
      style={[
        styles.snapshotCard,
        tone === 'primary' && styles.snapshotCardPrimary,
        tone === 'accent' && styles.snapshotCardAccent
      ]}
    >
      <Text style={[styles.snapshotValue, tone !== 'light' && styles.snapshotValueLight]}>{value}</Text>
      <Text style={[styles.snapshotLabel, tone !== 'light' && styles.snapshotLabelLight]}>{label}</Text>
      <Text style={[styles.snapshotHelper, tone !== 'light' && styles.snapshotHelperLight]}>{helper}</Text>
    </View>
  );
}
export function AuthScreen({
  bootstrap,
  loading,
  onLogin,
  onRegister,
  onVerify,
  onResendVerification,
  onForgotPassword,
  onResetPassword
}) {
  const [panel, setPanel] = useState('login');
  const [busy, setBusy] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [errors, setErrors] = useState({});
  const [loginPasswordVisible, setLoginPasswordVisible] = useState(false);
  const [registerPasswordVisible, setRegisterPasswordVisible] = useState(false);
  const [registerConfirmVisible, setRegisterConfirmVisible] = useState(false);
  const [resetPasswordVisible, setResetPasswordVisible] = useState(false);
  const [resetConfirmVisible, setResetConfirmVisible] = useState(false);
  const [loginForm, setLoginForm] = useState({
    identifier: '',
    password: '',
    rememberMe: true
  });
  const [registerForm, setRegisterForm] = useState({
    fullName: '',
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
    contactNumber: '',
    address: '',
    acceptTerms: false
  });
  const [verifyForm, setVerifyForm] = useState({ email: '', code: '' });
  const [forgotForm, setForgotForm] = useState({ email: '' });
  const [resetForm, setResetForm] = useState({
    email: '',
    code: '',
    newPassword: '',
    confirmPassword: ''
  });

  const meta = panelMeta[panel] || panelMeta.login;
  const disabled = busy || loading;
  const { width } = useWindowDimensions();
  const isCompact = width < 390;
  const isLargePhone = width >= 520;
  const isTablet = width >= 860;
  const shellWidth = Math.min(width - 28, isTablet ? 980 : 440);
  const panelOpacity = useRef(new Animated.Value(1)).current;
  const panelLift = useRef(new Animated.Value(0)).current;
  const quickStats = useMemo(() => {
    const announcementCount = Array.isArray(bootstrap && bootstrap.announcements) ? bootstrap.announcements.length : 0;
    const serviceCount = Array.isArray(bootstrap && bootstrap.services) ? bootstrap.services.length : 0;
    const officialCount = Array.isArray(bootstrap && bootstrap.officials) ? bootstrap.officials.length : 0;
    return [
      { value: String(announcementCount), label: 'Live News', helper: 'Official updates', tone: 'primary' },
      { value: String(serviceCount), label: 'Services', helper: 'Resident requests', tone: 'light' },
      { value: String(officialCount), label: 'Officials', helper: 'Verified contacts', tone: 'accent' }
    ];
  }, [bootstrap]);
  const trustPoints = useMemo(() => ([
    'Track bookings, documents, and service requests in one secure resident workspace.',
    'Receive official advisories and community notices directly from the barangay system.',
    'Use one verified profile for follow-up history, contact updates, and approvals.'
  ]), []);

  useEffect(() => {
    panelOpacity.setValue(0.32);
    panelLift.setValue(18);
    Animated.parallel([
      Animated.timing(panelOpacity, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.spring(panelLift, {
        toValue: 0,
        friction: 8,
        tension: 72,
        useNativeDriver: true
      })
    ]).start();
  }, [panel, panelOpacity, panelLift]);

  const openPanel = (nextPanel) => {
    setPanel(nextPanel);
    setErrors({});
    if (nextPanel === 'login' || nextPanel === 'register') {
      setDevCode('');
    }
  };

  const clearError = (field) => {
    setErrors((current) => ({ ...current, [field]: '' }));
  };

  const updateLoginField = (field, value) => {
    setLoginForm((current) => ({ ...current, [field]: value }));
    clearError(field);
  };

  const updateRegisterField = (field, value) => {
    setRegisterForm((current) => ({ ...current, [field]: value }));
    clearError(field);
  };

  const updateVerifyField = (field, value) => {
    setVerifyForm((current) => ({ ...current, [field]: value }));
    clearError(field === 'email' ? 'verifyEmail' : field);
  };

  const updateForgotField = (value) => {
    setForgotForm({ email: value });
    clearError('forgotEmail');
  };

  const updateResetField = (field, value) => {
    setResetForm((current) => ({ ...current, [field]: value }));
    clearError(field === 'email' ? 'resetEmail' : field === 'code' ? 'resetCode' : field);
  };

  const run = async (handler) => {
    try {
      setBusy(true);
      await handler();
    } finally {
      setBusy(false);
    }
  };

  const validateLogin = () => {
    const nextErrors = {};
    if (!String(loginForm.identifier || '').trim()) {
      nextErrors.identifier = 'Enter your username or email.';
    }
    if (!String(loginForm.password || '')) {
      nextErrors.password = 'Enter your password.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validateRegister = () => {
    const nextErrors = {};
    if (!String(registerForm.fullName || '').trim()) nextErrors.fullName = 'Full name is required.';
    if (!String(registerForm.email || '').trim()) nextErrors.email = 'Email address is required.';
    if (String(registerForm.email || '').trim() && !emailPattern.test(String(registerForm.email || '').trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (!String(registerForm.username || '').trim()) nextErrors.username = 'Username is required.';
    if (!String(registerForm.password || '')) nextErrors.password = 'Password is required.';
    if (String(registerForm.password || '').length > 0 && String(registerForm.password || '').length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }
    if (!String(registerForm.confirmPassword || '')) nextErrors.confirmPassword = 'Confirm your password.';
    if (
      String(registerForm.password || '') &&
      String(registerForm.confirmPassword || '') &&
      registerForm.password !== registerForm.confirmPassword
    ) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    if (!String(registerForm.contactNumber || '').trim()) nextErrors.contactNumber = 'Contact number is required.';
    if (!String(registerForm.address || '').trim()) nextErrors.address = 'Address is required.';
    if (!registerForm.acceptTerms) nextErrors.acceptTerms = 'You must agree to the terms and privacy policy.';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validateVerify = () => {
    const nextErrors = {};
    if (!String(verifyForm.email || '').trim()) nextErrors.verifyEmail = 'Enter your email address.';
    if (String(verifyForm.email || '').trim() && !emailPattern.test(String(verifyForm.email || '').trim())) {
      nextErrors.verifyEmail = 'Enter a valid email address.';
    }
    if (!codePattern.test(String(verifyForm.code || '').trim())) nextErrors.code = 'Enter the 6-digit verification code.';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validateForgot = () => {
    const nextErrors = {};
    if (!String(forgotForm.email || '').trim()) nextErrors.forgotEmail = 'Enter your resident email address.';
    if (String(forgotForm.email || '').trim() && !emailPattern.test(String(forgotForm.email || '').trim())) {
      nextErrors.forgotEmail = 'Enter a valid email address.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validateReset = () => {
    const nextErrors = {};
    if (!String(resetForm.email || '').trim()) nextErrors.resetEmail = 'Enter your resident email address.';
    if (String(resetForm.email || '').trim() && !emailPattern.test(String(resetForm.email || '').trim())) {
      nextErrors.resetEmail = 'Enter a valid email address.';
    }
    if (!codePattern.test(String(resetForm.code || '').trim())) nextErrors.resetCode = 'Enter the 6-digit reset code.';
    if (!String(resetForm.newPassword || '')) nextErrors.newPassword = 'Enter your new password.';
    if (String(resetForm.newPassword || '').length > 0 && String(resetForm.newPassword || '').length < 8) {
      nextErrors.newPassword = 'Password must be at least 8 characters.';
    }
    if (!String(resetForm.confirmPassword || '')) nextErrors.confirmPassword = 'Confirm your new password.';
    if (
      String(resetForm.newPassword || '') &&
      String(resetForm.confirmPassword || '') &&
      resetForm.newPassword !== resetForm.confirmPassword
    ) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submitLogin = () => run(async () => {
    if (!validateLogin()) return;
    try {
      await onLogin(loginForm);
    } catch (error) {
      if (error.payload && error.payload.requiresVerification) {
        const guessedEmail = String(loginForm.identifier || '').includes('@') ? loginForm.identifier : '';
        setVerifyForm((current) => ({ ...current, email: guessedEmail }));
        setDevCode(error.payload.previewCode || '');
        openPanel('verify');
        Alert.alert('Verification required', 'Verify your email before using the resident app.');
        return;
      }
      Alert.alert('Login failed', error.message || 'Unable to sign in.');
    }
  });

  const submitRegister = () => run(async () => {
    if (!validateRegister()) return;
    try {
      const result = await onRegister({
        ...registerForm,
        acceptTerms: registerForm.acceptTerms,
        acceptPrivacy: registerForm.acceptTerms
      });
      setVerifyForm({ email: result.email || registerForm.email, code: '' });
      setDevCode(result.previewCode || '');
      openPanel('verify');
      Alert.alert('Account created', 'Enter the verification code to activate your resident account.');
    } catch (error) {
      Alert.alert('Registration failed', error.message || 'Unable to create your resident account.');
    }
  });

  const submitVerify = () => run(async () => {
    if (!validateVerify()) return;
    try {
      await onVerify(verifyForm);
    } catch (error) {
      Alert.alert('Verification failed', error.message || 'Unable to verify your email.');
    }
  });

  const submitResend = () => run(async () => {
    if (!String(verifyForm.email || '').trim()) {
      setErrors({ verifyEmail: 'Enter your email address.' });
      return;
    }
    try {
      const result = await onResendVerification({ email: verifyForm.email });
      setDevCode(result.previewCode || '');
      Alert.alert('Code sent', 'A new verification code has been prepared for this account.');
    } catch (error) {
      Alert.alert('Unable to resend', error.message || 'Unable to resend verification code.');
    }
  });

  const submitForgot = () => run(async () => {
    if (!validateForgot()) return;
    try {
      const result = await onForgotPassword(forgotForm);
      setResetForm({
        email: forgotForm.email,
        code: '',
        newPassword: '',
        confirmPassword: ''
      });
      setDevCode(result.previewCode || '');
      openPanel('reset');
      Alert.alert('Reset requested', result.message || 'A password reset code has been prepared.');
    } catch (error) {
      Alert.alert('Unable to continue', error.message || 'Unable to prepare password reset.');
    }
  });

  const submitReset = () => run(async () => {
    if (!validateReset()) return;
    try {
      await onResetPassword(resetForm);
      setLoginForm((current) => ({ ...current, identifier: resetForm.email, password: '' }));
      setDevCode('');
      openPanel('login');
      Alert.alert('Password reset complete', 'You can now sign in with your new password.');
    } catch (error) {
      Alert.alert('Reset failed', error.message || 'Unable to reset the password.');
    }
  });

  const renderBackLink = (target = 'login', label = 'Back to Login') => (
    <Pressable onPress={() => openPanel(target)}>
      <Text style={styles.backLink}>{label}</Text>
    </Pressable>
  );

  const renderLoginPanel = () => (
    <>
      <AuthField
        label="Username or Email"
        value={loginForm.identifier}
        onChangeText={(value) => updateLoginField('identifier', value)}
        placeholder="Enter your username or email"
        prefix="U"
        autoCapitalize="none"
        autoComplete="username"
        textContentType="username"
        keyboardType="email-address"
        error={errors.identifier}
      />
      <AuthField
        label="Password"
        value={loginForm.password}
        onChangeText={(value) => updateLoginField('password', value)}
        placeholder="Enter your password"
        prefix="P"
        secureTextEntry
        visible={loginPasswordVisible}
        onToggle={() => setLoginPasswordVisible((current) => !current)}
        autoCapitalize="none"
        autoComplete="password"
        textContentType="password"
        error={errors.password}
      />

      <View style={styles.utilityRow}>
        <Pressable style={styles.checkboxRow} onPress={() => updateLoginField('rememberMe', !loginForm.rememberMe)}>
          <View style={[styles.checkbox, loginForm.rememberMe && styles.checkboxActive]}>
            {loginForm.rememberMe ? <Text style={styles.checkboxTick}>{'\u2713'}</Text> : null}
          </View>
          <Text style={styles.checkboxText}>Remember me</Text>
        </Pressable>
      </View>

      <View style={styles.actionRow}>
        <AuthButton
          label={disabled ? 'Signing In...' : 'Login to Dashboard'}
          onPress={submitLogin}
          disabled={disabled}
          style={styles.primaryWideButton}
        />
        <AuthButton
          label="Forgot Password"
          tone="secondary"
          onPress={() => openPanel('forgot')}
          disabled={disabled}
          style={styles.secondaryWideButton}
        />
      </View>

      <View style={styles.bottomPrompt}>
        <Text style={styles.bottomPromptText}>Don't have an account? </Text>
        <Pressable onPress={() => openPanel('register')}>
          <Text style={styles.bottomPromptLink}>Register here</Text>
        </Pressable>
      </View>
    </>
  );

  const renderRegisterPanel = () => (
    <>
      <AuthField
        label="Full Name"
        value={registerForm.fullName}
        onChangeText={(value) => updateRegisterField('fullName', value)}
        placeholder="Enter your full name"
        prefix="N"
        autoComplete="name"
        textContentType="name"
        error={errors.fullName}
      />
      <AuthField
        label="Email Address"
        value={registerForm.email}
        onChangeText={(value) => updateRegisterField('email', value)}
        placeholder="Enter your email"
        prefix="@"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        error={errors.email}
      />
      <AuthField
        label="Username"
        value={registerForm.username}
        onChangeText={(value) => updateRegisterField('username', value)}
        placeholder="Choose a username"
        prefix="U"
        autoCapitalize="none"
        autoComplete="username-new"
        textContentType="username"
        error={errors.username}
      />
      <AuthField
        label="Password"
        value={registerForm.password}
        onChangeText={(value) => updateRegisterField('password', value)}
        placeholder="Create a password"
        prefix="P"
        secureTextEntry
        visible={registerPasswordVisible}
        onToggle={() => setRegisterPasswordVisible((current) => !current)}
        autoCapitalize="none"
        autoComplete="password-new"
        textContentType="newPassword"
        error={errors.password}
        hint="Password must be at least 8 characters."
      />
      <AuthField
        label="Confirm Password"
        value={registerForm.confirmPassword}
        onChangeText={(value) => updateRegisterField('confirmPassword', value)}
        placeholder="Confirm your password"
        prefix="C"
        secureTextEntry
        visible={registerConfirmVisible}
        onToggle={() => setRegisterConfirmVisible((current) => !current)}
        autoCapitalize="none"
        autoComplete="password-new"
        textContentType="newPassword"
        error={errors.confirmPassword}
      />
      <AuthField
        label="Contact Number"
        value={registerForm.contactNumber}
        onChangeText={(value) => updateRegisterField('contactNumber', value)}
        placeholder="Enter your contact number"
        prefix="T"
        keyboardType="phone-pad"
        autoCapitalize="none"
        autoComplete="tel"
        textContentType="telephoneNumber"
        error={errors.contactNumber}
      />
      <AuthField
        label="Address"
        value={registerForm.address}
        onChangeText={(value) => updateRegisterField('address', value)}
        placeholder="Enter your address"
        prefix="A"
        autoComplete="street-address"
        textContentType="fullStreetAddress"
        error={errors.address}
      />

      <Pressable style={styles.checkboxRow} onPress={() => updateRegisterField('acceptTerms', !registerForm.acceptTerms)}>
        <View style={[styles.checkbox, registerForm.acceptTerms && styles.checkboxActive]}>
          {registerForm.acceptTerms ? <Text style={styles.checkboxTick}>{'\u2713'}</Text> : null}
        </View>
        <Text style={styles.checkboxText}>
          I agree to the <Text style={styles.inlineLink}>Terms of Service</Text> and <Text style={styles.inlineLink}>Privacy Policy</Text>
        </Text>
      </Pressable>
      {errors.acceptTerms ? <Text style={styles.errorText}>{errors.acceptTerms}</Text> : null}

      <AuthButton
        label={disabled ? 'Creating Account...' : 'Create Account'}
        onPress={submitRegister}
        disabled={disabled}
        style={styles.fullWidthButton}
      />

      <View style={styles.bottomPrompt}>
        <Text style={styles.bottomPromptText}>Already have an account? </Text>
        <Pressable onPress={() => openPanel('login')}>
          <Text style={styles.bottomPromptLink}>Login here</Text>
        </Pressable>
      </View>
    </>
  );

  const renderVerifyPanel = () => (
    <>
      {renderBackLink('login')}
      <Text style={styles.supportCopy}>Enter the code sent to your email to activate your account.</Text>
      <AuthField
        label="Email Address"
        value={verifyForm.email}
        onChangeText={(value) => updateVerifyField('email', value)}
        placeholder="Enter your email"
        prefix="@"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        error={errors.verifyEmail}
      />
      <AuthField
        label="Verification Code"
        value={verifyForm.code}
        onChangeText={(value) => updateVerifyField('code', value)}
        placeholder="Enter 6-digit code"
        prefix="6"
        keyboardType="number-pad"
        autoCapitalize="none"
        error={errors.code}
      />
      <AuthButton label={disabled ? 'Verifying...' : 'Verify Email'} onPress={submitVerify} disabled={disabled} style={styles.fullWidthButton} />
      <AuthButton label="Resend Code" tone="secondary" onPress={submitResend} disabled={disabled} style={styles.fullWidthSecondaryButton} />
    </>
  );

  const renderForgotPanel = () => (
    <>
      {renderBackLink('login')}
      <Text style={styles.supportCopy}>Request a secure reset code for your resident account.</Text>
      <AuthField
        label="Resident Email"
        value={forgotForm.email}
        onChangeText={updateForgotField}
        placeholder="Enter your resident email"
        prefix="@"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        error={errors.forgotEmail}
      />
      <AuthButton label={disabled ? 'Preparing...' : 'Request Reset Code'} onPress={submitForgot} disabled={disabled} style={styles.fullWidthButton} />
    </>
  );

  const renderResetPanel = () => (
    <>
      {renderBackLink('login')}
      <Text style={styles.supportCopy}>Use the reset code to create a new resident password.</Text>
      <AuthField
        label="Resident Email"
        value={resetForm.email}
        onChangeText={(value) => updateResetField('email', value)}
        placeholder="Enter your resident email"
        prefix="@"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        error={errors.resetEmail}
      />
      <AuthField
        label="Reset Code"
        value={resetForm.code}
        onChangeText={(value) => updateResetField('code', value)}
        placeholder="Enter 6-digit code"
        prefix="6"
        keyboardType="number-pad"
        autoCapitalize="none"
        error={errors.resetCode}
      />
      <AuthField
        label="New Password"
        value={resetForm.newPassword}
        onChangeText={(value) => updateResetField('newPassword', value)}
        placeholder="Create a new password"
        prefix="P"
        secureTextEntry
        visible={resetPasswordVisible}
        onToggle={() => setResetPasswordVisible((current) => !current)}
        autoCapitalize="none"
        autoComplete="password-new"
        textContentType="newPassword"
        error={errors.newPassword}
      />
      <AuthField
        label="Confirm Password"
        value={resetForm.confirmPassword}
        onChangeText={(value) => updateResetField('confirmPassword', value)}
        placeholder="Confirm your new password"
        prefix="C"
        secureTextEntry
        visible={resetConfirmVisible}
        onToggle={() => setResetConfirmVisible((current) => !current)}
        autoCapitalize="none"
        autoComplete="password-new"
        textContentType="newPassword"
        error={errors.confirmPassword}
      />
      <AuthButton label={disabled ? 'Resetting...' : 'Reset Password'} onPress={submitReset} disabled={disabled} style={styles.fullWidthButton} />
    </>
  );

  const renderPanelBody = () => {
    if (panel === 'register') return renderRegisterPanel();
    if (panel === 'verify') return renderVerifyPanel();
    if (panel === 'forgot') return renderForgotPanel();
    if (panel === 'reset') return renderResetPanel();
    return renderLoginPanel();
  };

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.backgroundLayer}>
        <View style={styles.backgroundDark} />
        <View style={styles.backgroundWarm} />
        <View style={styles.backgroundGlowLarge} />
        <View style={styles.backgroundGlowSmall} />

        <View style={[styles.authCard, isTablet && styles.authCardWide, { maxWidth: shellWidth }]}>
          <View style={styles.logoOuterRing}>
            <Image source={barangaySeal} style={styles.logoImage} />
          </View>

          <View style={styles.headerBlock}>
            <Text style={styles.title}>{meta.title}</Text>
            <Text style={styles.subtitle}>{meta.subtitle}</Text>
          </View>

          <View style={styles.modeSection}>
            <View style={styles.modeRow}>
              <ModeChip label="Login" active={panel === 'login'} onPress={() => openPanel('login')} />
              <ModeChip label="Register" active={panel === 'register'} onPress={() => openPanel('register')} />
            </View>
            <View style={styles.supportRow}>
              <ModeChip compact label="Verify" active={panel === 'verify'} onPress={() => openPanel('verify')} />
              <ModeChip compact label="Forgot" active={panel === 'forgot'} onPress={() => openPanel('forgot')} />
              <ModeChip compact label="Reset" active={panel === 'reset'} onPress={() => openPanel('reset')} />
            </View>
          </View>

          <View style={styles.snapshotGrid}>
            {quickStats.map((item) => (
              <SnapshotCard
                key={item.label}
                value={item.value}
                label={item.label}
                helper={item.helper}
                tone={item.tone}
              />
            ))}
          </View>

          <View style={styles.trustPanel}>
            {trustPoints.map((point, index) => (
              <View key={point} style={[styles.trustRow, index > 0 && styles.trustRowSpaced]}>
                <View style={styles.trustDot} />
                <Text style={styles.trustText}>{point}</Text>
              </View>
            ))}
          </View>

          {devCode ? (
            <View style={styles.devCodeBanner}>
              <Text style={styles.devCodeCaption}>Development Code</Text>
              <Text style={styles.devCodeValue}>{devCode}</Text>
            </View>
          ) : null}

          <Animated.View
            style={[
              styles.formBlock,
              {
                opacity: panelOpacity,
                transform: [{ translateY: panelLift }]
              }
            ]}
          >
            {renderPanelBody()}
          </Animated.View>

          <View style={styles.footerNotice}>
            <Text style={styles.footerShield}>[!]</Text>
            <Text style={styles.footerText}>Secure resident login area. Unauthorized access is prohibited.</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    backgroundColor: '#8f6034'
  },
  backgroundLayer: {
    flex: 1,
    minHeight: '100%',
    paddingHorizontal: 20,
    paddingVertical: 30,
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden'
  },
  backgroundDark: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    width: '40%',
    backgroundColor: '#40444d'
  },
  backgroundWarm: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '72%',
    backgroundColor: '#b26f2f'
  },
  backgroundGlowLarge: {
    position: 'absolute',
    top: 80,
    right: -50,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(255,255,255,0.08)'
  },
  backgroundGlowSmall: {
    position: 'absolute',
    bottom: 90,
    left: -40,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.06)'
  },
  authCard: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    backgroundColor: '#f7f7f8',
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 20,
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10
  },
  logoOuterRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignSelf: 'center',
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: '#e5c57a',
    backgroundColor: '#ffffff',
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5
  },
  logoImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover'
  },
  headerBlock: {
    alignItems: 'center',
    marginBottom: 16
  },
  title: {
    color: '#20354c',
    fontSize: 24,
    fontWeight: '900'
  },
  subtitle: {
    marginTop: 6,
    fontSize: 14,
    color: '#5f6f80',
    textAlign: 'center'
  },
  devCodeBanner: {
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#fff1df',
    borderWidth: 1,
    borderColor: '#f1d1a3'
  },
  devCodeCaption: {
    color: '#8b5b1c',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase'
  },
  devCodeValue: {
    marginTop: 4,
    color: '#20354c',
    fontSize: 22,
    fontWeight: '900'
  },
  formBlock: {
    marginTop: 4
  },
  fieldGroup: {
    marginBottom: 14
  },
  fieldLabel: {
    marginBottom: 7,
    color: '#2f455d',
    fontSize: 13,
    fontWeight: '800'
  },
  fieldShell: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#d5dde6',
    backgroundColor: '#eef2f6',
    flexDirection: 'row',
    alignItems: 'center'
  },
  fieldShellError: {
    borderColor: '#dc6d62'
  },
  fieldPrefix: {
    width: 46,
    alignItems: 'center',
    justifyContent: 'center'
  },
  fieldPrefixText: {
    color: '#7a8795',
    fontSize: 14,
    fontWeight: '900'
  },
  fieldInput: {
    flex: 1,
    minHeight: 52,
    color: '#20354c',
    fontSize: 15,
    paddingRight: 10
  },
  eyeButton: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: 14
  },
  eyeButtonText: {
    color: '#7a8795',
    fontSize: 12,
    fontWeight: '800'
  },
  hintText: {
    marginTop: 5,
    color: '#8a96a3',
    fontSize: 11
  },
  errorText: {
    marginTop: 5,
    color: '#c85c56',
    fontSize: 11,
    fontWeight: '700'
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    marginBottom: 16
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start'
  },
  checkbox: {
    width: 16,
    height: 16,
    marginTop: 2,
    marginRight: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#cdd6df',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center'
  },
  checkboxActive: {
    backgroundColor: '#ea8820',
    borderColor: '#ea8820'
  },
  checkboxTick: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    lineHeight: 15
  },
  checkboxText: {
    flex: 1,
    color: '#5e6d7d',
    fontSize: 12,
    lineHeight: 18
  },
  inlineLink: {
    color: '#c3731a'
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14
  },
  button: {
    minHeight: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderWidth: 1
  },
  buttonPrimary: {
    backgroundColor: '#ea8820',
    borderColor: '#ea8820'
  },
  buttonSecondary: {
    backgroundColor: '#f2f5f8',
    borderColor: '#d5dde6'
  },
  buttonPressed: {
    opacity: 0.9
  },
  buttonDisabled: {
    opacity: 0.6
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center'
  },
  buttonTextPrimary: {
    color: '#ffffff'
  },
  buttonTextSecondary: {
    color: '#22374d'
  },
  primaryWideButton: {
    flex: 1.15
  },
  secondaryWideButton: {
    flex: 1
  },
  fullWidthButton: {
    width: '100%',
    marginTop: 10
  },
  fullWidthSecondaryButton: {
    width: '100%',
    marginTop: 10
  },
  supportCopy: {
    marginBottom: 14,
    color: '#607182',
    fontSize: 13,
    lineHeight: 20
  },
  backLink: {
    marginBottom: 12,
    color: '#c3731a',
    fontSize: 13,
    fontWeight: '800'
  },
  bottomPrompt: {
    marginTop: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap'
  },
  bottomPromptText: {
    color: '#6d7b89',
    fontSize: 13
  },
  bottomPromptLink: {
    color: '#c3731a',
    fontSize: 13,
    fontWeight: '800'
  },
  footerNotice: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#e0e5ea',
    flexDirection: 'row',
    alignItems: 'center'
  },
  footerShield: {
    marginRight: 8,
    color: '#ea8820',
    fontSize: 12,
    fontWeight: '900'
  },
  footerText: {
    flex: 1,
    color: '#7b8793',
    fontSize: 12,
    lineHeight: 18
  }
  ,authCardWide: {
    maxWidth: 860,
    paddingHorizontal: 28,
    paddingVertical: 28
  }
  ,modeSection: {
    marginBottom: 16
  }
  ,modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  }
  ,supportRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10
  }
  ,modeChip: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: '#eef3f8',
    borderWidth: 1,
    borderColor: '#d5dde6',
    alignItems: 'center',
    justifyContent: 'center'
  }
  ,modeChipCompact: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 13,
    backgroundColor: '#ffffff'
  }
  ,modeChipActive: {
    backgroundColor: '#ea8820',
    borderColor: '#ea8820',
    shadowColor: '#091729',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3
  }
  ,modeChipPressed: {
    transform: [{ scale: 0.985 }]
  }
  ,modeChipText: {
    color: '#17314a',
    fontSize: 13,
    fontWeight: '900'
  }
  ,modeChipTextActive: {
    color: '#ffffff'
  }
  ,snapshotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16
  }
  ,snapshotCard: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 106,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: '#eef3f8',
    borderWidth: 1,
    borderColor: '#d8e2ec'
  }
  ,snapshotCardPrimary: {
    backgroundColor: '#ea8820',
    borderColor: '#ea8820'
  }
  ,snapshotCardAccent: {
    backgroundColor: '#1f8a7a',
    borderColor: '#1f8a7a'
  }
  ,snapshotValue: {
    color: '#17314a',
    fontSize: 24,
    fontWeight: '900'
  }
  ,snapshotValueLight: {
    color: '#ffffff'
  }
  ,snapshotLabel: {
    marginTop: 4,
    color: '#17314a',
    fontSize: 13,
    fontWeight: '800'
  }
  ,snapshotLabelLight: {
    color: '#ffffff'
  }
  ,snapshotHelper: {
    marginTop: 5,
    color: '#718392',
    fontSize: 11,
    lineHeight: 16
  }
  ,snapshotHelperLight: {
    color: 'rgba(255,255,255,0.86)'
  }
  ,trustPanel: {
    marginBottom: 16,
    borderRadius: 18,
    paddingHorizontal: 15,
    paddingVertical: 14,
    backgroundColor: '#fbfdff',
    borderWidth: 1,
    borderColor: '#e2e9f0'
  }
  ,trustRow: {
    flexDirection: 'row',
    alignItems: 'flex-start'
  }
  ,trustRowSpaced: {
    marginTop: 10
  }
  ,trustDot: {
    width: 8,
    height: 8,
    marginTop: 7,
    marginRight: 10,
    borderRadius: 999,
    backgroundColor: '#ea8820'
  }
  ,trustText: {
    flex: 1,
    color: '#5f7082',
    fontSize: 12,
    lineHeight: 19
  }
  ,fieldShellMultiline: {
    alignItems: 'flex-start'
  }
  ,fieldInputMultiline: {
    minHeight: 88,
    textAlignVertical: 'top',
    paddingTop: 14,
    paddingBottom: 14
  }
  ,actionRowStack: {
    flexDirection: 'column'
  }
  ,buttonGhost: {
    backgroundColor: '#ffffff',
    borderColor: '#d5dde6'
  }
  ,buttonTextGhost: {
    color: '#17314a'
  }
});






