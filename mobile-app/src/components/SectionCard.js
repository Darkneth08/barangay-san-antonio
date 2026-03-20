import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../theme';

export function SectionCard({ title, subtitle, children, eyebrow, accentColor = palette.secondary }) {
  return (
    <View style={styles.card}>
      <View style={[styles.accentGlow, { backgroundColor: String(accentColor) + '16' }]} />
      <View style={[styles.accentGlowSoft, { backgroundColor: String(accentColor) + '0d' }]} />
      <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
      <View style={styles.header}>
        <View style={styles.copy}>
          {eyebrow ? (
            <View style={styles.eyebrowWrap}>
              <Text style={styles.eyebrow}>{eyebrow}</Text>
            </View>
          ) : null}
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderRadius: 32,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
    marginBottom: 20,
    shadowColor: palette.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 },
    elevation: 6,
    overflow: 'hidden'
  },
  accentGlow: {
    position: 'absolute',
    top: -34,
    right: -26,
    width: 150,
    height: 150,
    borderRadius: 999
  },
  accentGlowSoft: {
    position: 'absolute',
    bottom: -54,
    left: -40,
    width: 170,
    height: 170,
    borderRadius: 999
  },
  accentBar: {
    position: 'absolute',
    top: 18,
    left: 20,
    width: 44,
    height: 5,
    borderRadius: 999
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12
  },
  copy: {
    flex: 1
  },
  eyebrowWrap: {
    alignSelf: 'flex-start',
    marginTop: 10,
    marginBottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border
  },
  eyebrow: {
    color: palette.secondaryStrong,
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 1.15
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: palette.text,
    lineHeight: 28
  },
  subtitle: {
    marginTop: 8,
    color: palette.textSoft,
    lineHeight: 23,
    fontSize: 15
  },
  body: {
    marginTop: 18
  }
});
