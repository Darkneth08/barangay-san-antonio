import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../theme';

export function ScreenHero({ eyebrow, title, subtitle, accent = palette.secondary, aside }) {
  return (
    <View style={styles.wrap}>
      <View style={[styles.topGlow, { backgroundColor: String(accent) + '1e' }]} />
      <View style={[styles.bottomGlow, { backgroundColor: String(accent) + '12' }]} />
      <View style={[styles.accentRail, { backgroundColor: accent }]} />
      <View style={styles.row}>
        <View style={styles.copy}>
          {eyebrow ? (
            <View style={styles.eyebrowWrap}>
              <View style={[styles.eyebrowDot, { backgroundColor: accent }]} />
              <Text style={styles.eyebrow}>{eyebrow}</Text>
            </View>
          ) : null}
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {aside ? <View style={styles.aside}>{aside}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 18,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 22,
    borderRadius: 32,
    backgroundColor: palette.primary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
    shadowColor: palette.shadow,
    shadowOpacity: 0.2,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8
  },
  topGlow: {
    position: 'absolute',
    top: -72,
    right: -18,
    width: 192,
    height: 192,
    borderRadius: 999
  },
  bottomGlow: {
    position: 'absolute',
    left: -72,
    bottom: -98,
    width: 220,
    height: 220,
    borderRadius: 999
  },
  accentRail: {
    position: 'absolute',
    top: 18,
    left: 20,
    width: 48,
    height: 5,
    borderRadius: 999
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 14,
    flexWrap: 'wrap'
  },
  copy: {
    flex: 1,
    minWidth: 220
  },
  eyebrowWrap: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)'
  },
  eyebrowDot: {
    width: 8,
    height: 8,
    borderRadius: 999
  },
  eyebrow: {
    color: '#d7e3ef',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.05,
    textTransform: 'uppercase'
  },
  title: {
    marginTop: 14,
    color: '#ffffff',
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '900'
  },
  subtitle: {
    marginTop: 10,
    color: 'rgba(226,236,247,0.92)',
    fontSize: 15,
    lineHeight: 24
  },
  aside: {
    alignItems: 'stretch',
    justifyContent: 'flex-start',
    minWidth: 108
  }
});
