import { Amiri_700Bold } from '@expo-google-fonts/amiri/700Bold';
import { Antonio_700Bold } from '@expo-google-fonts/antonio/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useAlerts } from '@/lib/alerts';
import { loadCatalogue, refresh } from '@/lib/catalogue';
import { downloads } from '@/lib/downloads';
import { color } from '@/lib/theme';
import { following, progress, saved, settings } from '@/lib/user';

void SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: color.bg, card: color.bg, primary: color.gold, text: color.text, border: color.line },
};

export default function RootLayout() {
  const [fonts, fontError] = useFonts({ Amiri_700Bold, Antonio_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  const [restored, setRestored] = useState(false);
  useAlerts();

  useEffect(() => {
    void Promise.all([loadCatalogue(), saved.ready, following.ready, progress.ready, settings.ready, downloads.ready]).then(() => {
      setRestored(true);
      void refresh();
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refresh();
    });
    return () => sub.remove();
  }, []);

  const ready = (fonts || fontError) && restored;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }} />
    </ThemeProvider>
  );
}
