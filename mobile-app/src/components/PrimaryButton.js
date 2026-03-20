import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { palette } from '../theme';

export function PrimaryButton({ label, onPress, disabled = false, tone = 'primary', style, textStyle }) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        tone === 'secondary' && styles.secondary,
        tone === 'ghost' && styles.ghost,
        tone === 'soft' && styles.soft,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
        style
      ]}
    >
      <Text
        style={[
          styles.text,
          tone === 'secondary' && styles.secondaryText,
          tone === 'ghost' && styles.ghostText,
          tone === 'soft' && styles.softText,
          textStyle
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: palette.secondary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: palette.secondary,
    shadowColor: palette.shadow,
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4
  },
  secondary: {
    backgroundColor: palette.primary,
    borderColor: palette.primary
  },
  ghost: {
    backgroundColor: palette.surface,
    borderColor: palette.borderStrong,
    shadowOpacity: 0.04,
    elevation: 1
  },
  soft: {
    backgroundColor: palette.surfaceMuted,
    borderColor: palette.border
  },
  pressed: {
    transform: [{ scale: 0.985 }]
  },
  disabled: {
    opacity: 0.55
  },
  text: {
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 15
  },
  secondaryText: {
    color: '#ffffff'
  },
  ghostText: {
    color: palette.text
  },
  softText: {
    color: palette.primary
  }
});
