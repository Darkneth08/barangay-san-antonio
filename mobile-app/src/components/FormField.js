import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { palette } from '../theme';

export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  hint,
  error,
  multiline = false,
  keyboardType = 'default',
  secureTextEntry = false,
  autoCapitalize = 'sentences',
  autoCorrect = false,
  autoComplete = 'off',
  textContentType = 'none',
  returnKeyType = 'done'
}) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.textarea, error && styles.inputError]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.textMuted}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        autoComplete={autoComplete}
        textContentType={textContentType}
        returnKeyType={returnKeyType}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.hintText}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 12
  },
  label: {
    marginBottom: 7,
    fontSize: 13,
    fontWeight: '800',
    color: palette.text
  },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 16,
    paddingHorizontal: 15,
    paddingVertical: 12,
    backgroundColor: 'rgba(247,250,254,0.98)',
    color: palette.text,
    shadowColor: palette.shadow,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1
  },
  inputError: {
    borderColor: palette.danger
  },
  textarea: {
    minHeight: 110
  },
  hintText: {
    marginTop: 6,
    color: palette.textMuted,
    fontSize: 12,
    lineHeight: 18
  },
  errorText: {
    marginTop: 6,
    color: palette.danger,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700'
  }
});
