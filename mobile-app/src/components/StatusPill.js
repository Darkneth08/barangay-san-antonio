import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../theme';

const toneMap = {
  pending: { backgroundColor: '#fff1cf', color: '#926000' },
  approved: { backgroundColor: '#d9f7e4', color: '#13673c' },
  rejected: { backgroundColor: '#ffdfe0', color: '#a3353d' },
  cancelled: { backgroundColor: '#eceff5', color: '#516273' },
  completed: { backgroundColor: '#dff2ff', color: '#1f5d8d' },
  registered: { backgroundColor: '#d9f7e4', color: '#13673c' },
  attended: { backgroundColor: '#dff2ff', color: '#1f5d8d' },
  waitlisted: { backgroundColor: '#fff1cf', color: '#926000' },
  'ready-for-release': { backgroundColor: '#e6f9f7', color: '#207a71' },
  'in-review': { backgroundColor: '#e7ecff', color: '#445eb0' },
  submitted: { backgroundColor: '#eef3ff', color: '#4461b1' },
  responded: { backgroundColor: '#e6f9f7', color: '#207a71' },
  resolved: { backgroundColor: '#d9f7e4', color: '#13673c' },
  closed: { backgroundColor: '#eceff5', color: '#516273' },
  unread: { backgroundColor: '#fff1cf', color: '#926000' },
  read: { backgroundColor: '#eceff5', color: '#516273' },
  booking: { backgroundColor: '#e7ecff', color: '#445eb0' },
  concern: { backgroundColor: '#ffe8da', color: '#ad5d10' },
  announcement: { backgroundColor: '#e6f9f7', color: '#207a71' },
  'service-request': { backgroundColor: '#eef3ff', color: '#4461b1' },
  auth: { backgroundColor: '#f3e8ff', color: '#7847a7' },
  pinned: { backgroundColor: '#fff1cf', color: '#926000' },
  archived: { backgroundColor: '#eceff5', color: '#516273' }
};

export function StatusPill({ label }) {
  const key = String(label || '').toLowerCase();
  const tone = toneMap[key] || { backgroundColor: palette.surfaceMuted, color: palette.textSoft };
  return (
    <View style={[styles.pill, { backgroundColor: tone.backgroundColor, borderColor: `${tone.color}22` }]}>
      <Text style={[styles.text, { color: tone.color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1
  },
  text: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'capitalize',
    letterSpacing: 0.2
  }
});
