import React from 'react';
import { SafeAreaView, StatusBar } from 'react-native';
import { AppShell } from './src/AppShell';
import { palette } from './src/theme';

export default function App() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.page }}>
      <StatusBar barStyle="dark-content" backgroundColor={palette.page} />
      <AppShell />
    </SafeAreaView>
  );
}
