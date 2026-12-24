/**
 * Root Layout
 *
 * Startup orchestration:
 *
 *   1. preventAutoHide() runs at module load, before React renders anything.
 *      This freezes the native splash so it won't disappear the moment the
 *      JS bundle is evaluated — which is what caused the 2–9s blank screen
 *      between the too-early splash hide and the first painted UI.
 *
 *   2. The schedule store has already hydrated synchronously from disk
 *      (see scheduleStore.ts — file.textSync read at module load), so the
 *      first render already has shifts / templates / planned days / settings.
 *
 *   3. The first visible screen calls notifyFirstScreenReady() from its
 *      onLayout. splashController waits one animation frame, then dismisses
 *      the native splash exactly once. User sees: splash → real UI.
 *
 *   4. A 4s watchdog runs from here so the user is never trapped behind a
 *      splash if the first screen fails to signal readiness.
 *
 * Reminder synchronization reads the locally hydrated schedule and settings;
 * it does not use a network service. Splash lifecycle remains independent
 * from persistence.
 */

import { useEffect, useRef } from 'react';
import { AppState, View, useWindowDimensions } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useTheme } from '../src/context';
import { useScheduleStore } from '../src/stores';
import { showDialog } from '../src/stores/dialogStore';
import { DialogHost } from '../src/components/ui';
import { getFileRepository } from '../src/repositories/fileRepository';
import { mark as startupMark } from '../src/utils/startupTimer';
import {
  preventAutoHide,
  startSplashWatchdog,
} from '../src/utils/splashController';
import {
  configureReminderNotificationHandler,
  syncReminders,
} from '../src/services/notificationSync';

startupMark('root layout: module evaluated');
preventAutoHide();

function NavigationContent() {
  const { colors, isDark } = useTheme();
  // Başlık çubuğu tek satırdır; çok büyük yazı ayarında "Vardiy…" diye kesilmesin.
  const { fontScale } = useWindowDimensions();
  const headerTitleSize = fontScale > 1.15 ? Math.floor((20 * 1.15) / fontScale) : undefined;
  const shellLaidOutRef = useRef(false);
  const plannedDays = useScheduleStore((state) => state.plannedDays);
  const shiftTypes = useScheduleStore((state) => state.shiftTypes);
  const reminderSettings = useScheduleStore((state) => state.settings.reminderSettings);
  const isHydrated = useScheduleStore((state) => state.isHydrated);
  const reminderSnapshot = { plannedDays, shiftTypes, reminderSettings };
  const reminderSnapshotRef = useRef(reminderSnapshot);
  const isHydratedRef = useRef(isHydrated);
  reminderSnapshotRef.current = reminderSnapshot;
  isHydratedRef.current = isHydrated;

  useEffect(() => {
    void configureReminderNotificationHandler().catch((error) => {
      console.error('[Reminders] Notification handler setup failed:', error);
    });
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    void syncReminders(reminderSnapshot).catch((error) => {
      console.error('[Reminders] Startup synchronization failed:', error);
    });
  }, [isHydrated, plannedDays, shiftTypes, reminderSettings]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && isHydratedRef.current) {
        void syncReminders(reminderSnapshotRef.current).catch((error) => {
          console.error('[Reminders] Foreground synchronization failed:', error);
        });
      }
    });
    return () => subscription.remove();
  }, []);

  startupMark('root layout: render');

  const onShellLayout = () => {
    if (shellLaidOutRef.current) return;
    shellLaidOutRef.current = true;
    startupMark('root layout: first shell layout');
  };

  return (
    <View
      style={{ flex: 1, backgroundColor: colors.background }}
      onLayout={onShellLayout}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: colors.primary,
          },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: 'bold',
            fontSize: headerTitleSize,
          },
          headerTitleAlign: 'center',
          // iOS: hide the previous route's title next to the back chevron
          // (otherwise '(tabs)' from the parent group leaks into the UI).
          headerBackTitle: '',
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: {
            backgroundColor: colors.background,
          },
        }}
      >
        <Stack.Screen
          name="(tabs)"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="day/[date]"
          options={{
            title: 'Gün Düzenle',
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="generate"
          options={{
            title: 'Ay Oluştur',
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="revise"
          options={{
            title: 'Toplu Değiştir',
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="templates/index"
          options={{
            title: 'Şablonlar',
          }}
        />
        <Stack.Screen
          name="templates/[id]"
          options={{
            title: 'Şablon Düzenle',
          }}
        />
        <Stack.Screen
          name="shift-times"
          options={{
            title: 'Vardiya Saatleri',
          }}
        />
        <Stack.Screen
          name="reminders"
          options={{
            title: 'Vardiya Hatırlatıcıları',
          }}
        />
        <Stack.Screen
          name="overtime-settings"
          options={{
            title: 'Mesai Hesabı',
          }}
        />
        <Stack.Screen
          name="positions"
          options={{
            title: 'Görev / Bölümlerim',
          }}
        />
        <Stack.Screen
          name="position-history"
          options={{
            title: 'Görev Geçmişi',
          }}
        />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  useEffect(() => startSplashWatchdog(4000), []);

  useEffect(() => {
    const issue = getFileRepository().consumeLoadIssue();
    if (!issue) return;
    showDialog({
      title: 'Kayıtlı veri okunamadı',
      message:
        issue === 'restored-from-backup'
          ? 'Bir önceki kayıt geri yüklendi. Son yaptığınız değişikliği kontrol edin.'
          : 'Uygulama varsayılan ayarlarla açıldı. Okunamayan dosya cihazda saklanıyor.',
      tone: 'danger',
    });
  }, []);

  return (
    <ThemeProvider>
      <NavigationContent />
      <DialogHost />
    </ThemeProvider>
  );
}
