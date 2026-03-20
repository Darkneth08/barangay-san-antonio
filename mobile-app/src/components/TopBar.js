import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../theme';

function AvatarBadge({ avatarUrl, avatarLabel }) {
  const initials = String(avatarLabel || 'Resident')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'R';

  return (
    <View style={styles.avatarShell}>
      {avatarUrl ? (
        <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
      ) : (
        <View style={styles.avatarFallback}>
          <Text style={styles.avatarFallbackText}>{initials}</Text>
        </View>
      )}
    </View>
  );
}

export function TopBar({ title, subtitle, onRefresh, avatarUrl = '', avatarLabel = '' }) {
  return (
    <View style={styles.hero}>
      <View style={styles.heroGlowTop} />
      <View style={styles.heroGlowBottom} />
      <View style={styles.heroGlowSide} />

      <View style={styles.headerRow}>
        <View style={styles.copy}>
          <View style={styles.brandRow}>
            <View style={styles.brandSeal}>
              <Text style={styles.brandSealText}>BSA</Text>
            </View>
            <View style={styles.brandCopy}>
              <Text style={styles.brandTitle}>Barangay San Antonio</Text>
              <Text style={styles.brandSubtitle}>Resident service portal</Text>
            </View>
          </View>
          <Text style={styles.eyebrow}>Resident Command Center</Text>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          <View style={styles.metaRow}>
            <View style={styles.metaPill}>
              <View style={styles.metaDot} />
              <Text style={styles.metaText}>Live sync</Text>
            </View>
            <View style={styles.metaPill}>
              <Text style={styles.metaText}>Official data</Text>
            </View>
            <View style={styles.metaPillWarm}>
              <Text style={styles.metaTextWarm}>Resident ready</Text>
            </View>
          </View>
        </View>

        <View style={styles.actionColumn}>
          <AvatarBadge avatarUrl={avatarUrl} avatarLabel={avatarLabel || title} />
          {onRefresh ? (
            <Pressable style={({ pressed }) => [styles.button, pressed ? styles.buttonPressed : null]} onPress={onRefresh}>
              <Text style={styles.buttonEyebrow}>Live</Text>
              <Text style={styles.buttonLabel}>Refresh</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    marginBottom: 18,
    borderRadius: 32,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 22,
    backgroundColor: palette.primary,
    overflow: 'hidden',
    shadowColor: palette.shadow,
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    elevation: 6
  },
  heroGlowTop: {
    position: 'absolute',
    top: -26,
    right: -30,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.1)'
  },
  heroGlowBottom: {
    position: 'absolute',
    bottom: -38,
    left: -22,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(229,138,31,0.18)'
  },
  heroGlowSide: {
    position: 'absolute',
    top: 90,
    right: -36,
    width: 120,
    height: 220,
    borderRadius: 60,
    backgroundColor: 'rgba(31,138,122,0.12)'
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12
  },
  actionColumn: {
    alignItems: 'flex-end',
    gap: 10
  },
  copy: {
    flex: 1
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14
  },
  brandSeal: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)'
  },
  brandSealText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8
  },
  brandCopy: {
    flex: 1
  },
  brandTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800'
  },
  brandSubtitle: {
    marginTop: 2,
    color: '#b6c8d9',
    fontSize: 12,
    fontWeight: '700'
  },
  eyebrow: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    color: '#f5f9ff',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.1,
    textTransform: 'uppercase'
  },
  title: {
    marginTop: 14,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '900',
    color: '#ffffff'
  },
  subtitle: {
    marginTop: 10,
    color: '#dce7f3',
    lineHeight: 23,
    fontSize: 15
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)'
  },
  metaPillWarm: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(229,138,31,0.16)'
  },
  metaDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#5ce1aa'
  },
  metaText: {
    color: '#eef5fb',
    fontSize: 12,
    fontWeight: '800'
  },
  metaTextWarm: {
    color: '#ffd7aa',
    fontSize: 12,
    fontWeight: '800'
  },
  avatarShell: {
    width: 58,
    height: 58,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)'
  },
  avatarImage: {
    width: '100%',
    height: '100%'
  },
  avatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatarFallbackText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.8
  },
  button: {
    minWidth: 86,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: palette.secondary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    shadowColor: palette.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5
  },
  buttonPressed: {
    transform: [{ scale: 0.98 }]
  },
  buttonEyebrow: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.9,
    textAlign: 'center'
  },
  buttonLabel: {
    marginTop: 2,
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center'
  }
});
