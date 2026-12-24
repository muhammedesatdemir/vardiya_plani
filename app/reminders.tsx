import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../src/context';
import { useScheduleStore } from '../src/stores';
import type { InShiftReminder, ReminderSettings, ShiftType } from '../src/types';
import { isValidHM } from '../src/utils/shiftTime';
import {
  getReminderSyncStatus,
  scheduleReminderTest,
  subscribeReminderSyncStatus,
  type ReminderSyncStatus,
  REMINDER_CHANNEL_DEFAULT,
  REMINDER_CHANNEL_PROMINENT,
} from '../src/services/notificationSync';
import { canScheduleExactAlarms, openExactAlarmSettings } from '../modules/exact-alarm';
import { toISODateString } from '../src/utils/date';

const PRESET_MINUTES = [30, 45, 60, 90, 120];

interface InlineFeedback {
  kind: 'success' | 'warning' | 'error';
  message: string;
  action?: 'settings';
}

export default function RemindersScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const settings = useScheduleStore((state) => state.settings);
  const shiftTypes = useScheduleStore((state) => state.shiftTypes);
  const updateSettings = useScheduleStore((state) => state.updateSettings);
  const reminderSettings = settings.reminderSettings;
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [exactAllowed, setExactAllowed] = useState(canScheduleExactAlarms);
  const [channelBlocked, setChannelBlocked] = useState(false);
  const [syncStatus, setSyncStatus] = useState<ReminderSyncStatus>(getReminderSyncStatus);
  const [feedback, setFeedback] = useState<InlineFeedback | null>(null);
  const [customSelected, setCustomSelected] = useState(
    !PRESET_MINUTES.includes(reminderSettings.preShiftMinutes),
  );
  const [customMinutes, setCustomMinutes] = useState(String(reminderSettings.preShiftMinutes));
  const [ruleDraft, setRuleDraft] = useState<Record<string, string>>({});
  const [showShiftOverrides, setShowShiftOverrides] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    const checkPermission = async () => {
      if (Platform.OS === 'web') {
        setPermissionGranted(false);
        return;
      }
      try {
        const Notifications = await import('expo-notifications');
        const permission = await Notifications.getPermissionsAsync();
        if (active) {
          setPermissionGranted(permission.granted);
          setExactAllowed(canScheduleExactAlarms());
        }
      } catch (error) {
        console.error('[Reminders] Permission check failed:', error);
      }
    };
    void checkPermission();
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkPermission();
    });
    const unsubscribeSync = subscribeReminderSyncStatus(setSyncStatus);
    return () => {
      active = false;
      appStateSubscription.remove();
      unsubscribeSync();
    };
  }, []);

  // Kullanıcı kanalı telefon ayarlarından kapatmış olabilir; ayarlardan
  // dönüşte ve eşitleme bittiğinde yeniden bakılır.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let active = true;
    const checkChannel = async () => {
      try {
        const Notifications = await import('expo-notifications');
        const channel = await Notifications.getNotificationChannelAsync(
          reminderSettings.soundMode === 'prominent'
            ? REMINDER_CHANNEL_PROMINENT
            : REMINDER_CHANNEL_DEFAULT,
        );
        if (active) {
          setChannelBlocked(channel?.importance === Notifications.AndroidImportance.NONE);
        }
      } catch (error) {
        console.error('[Reminders] Channel check failed:', error);
      }
    };
    void checkChannel();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkChannel();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [reminderSettings.soundMode, syncStatus.state]);

  useEffect(() => () => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
  }, []);

  useEffect(() => {
    if (!PRESET_MINUTES.includes(reminderSettings.preShiftMinutes)) {
      setCustomSelected(true);
    }
    setCustomMinutes(String(reminderSettings.preShiftMinutes));
  }, [reminderSettings.preShiftMinutes]);

  const saveSettings = (patch: Partial<ReminderSettings>) => {
    updateSettings({
      reminderSettings: { ...reminderSettings, ...patch },
    });
  };

  const showFeedback = (next: InlineFeedback, dismissAfterMs?: number) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setFeedback(next);
    if (dismissAfterMs) {
      feedbackTimerRef.current = setTimeout(() => {
        setFeedback(null);
        feedbackTimerRef.current = null;
      }, dismissAfterMs);
    }
  };

  const openSystemSettings = async () => {
    try {
      await Linking.openSettings();
    } catch (error) {
      console.error('[Reminders] Could not open system settings:', error);
      showFeedback({ kind: 'error', message: 'Ayarlar açılamadı. Bildirim izinlerini cihaz ayarlarından açın.' });
    }
  };

  const handleOpenExactAlarmSettings = () => {
    try {
      openExactAlarmSettings();
    } catch (error) {
      console.error('[Reminders] Could not open alarm access settings:', error);
      void openSystemSettings();
    }
  };

  const requestReminderPermission = async () => {
    if (Platform.OS === 'web') {
      showFeedback({
        kind: 'warning',
        message: 'Vardiya hatırlatıcıları Android ve iOS uygulamasında kullanılabilir.',
      });
      return;
    }
    try {
      const Notifications = await import('expo-notifications');
      const current = await Notifications.getPermissionsAsync();
      const permission = current.granted
        ? current
        : await Notifications.requestPermissionsAsync();
      setPermissionGranted(permission.granted);
      if (!permission.granted) {
        showFeedback({
          kind: 'warning',
          message: 'Vardiya hatırlatıcıları için bildirim izni gerekli.',
          action: 'settings',
        });
        return;
      }
      saveSettings({ enabled: true });
      setFeedback(null);
    } catch (error) {
      console.error('[Reminders] Permission request failed:', error);
      showFeedback({
        kind: 'error',
        message: 'Bildirim izni istenirken bir hata oluştu.',
        action: 'settings',
      });
    }
  };

  const handleEnabledChange = (enabled: boolean) => {
    if (enabled) {
      void requestReminderPermission();
    } else {
      saveSettings({ enabled: false });
    }
  };

  const commitCustomMinutes = (value: string) => {
    const minutes = Number(value.trim());
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      showFeedback({ kind: 'error', message: 'Süre 1 ile 1440 dakika arasında olmalı.' });
      setCustomMinutes(String(reminderSettings.preShiftMinutes));
      return;
    }
    saveSettings({ preShiftMinutes: minutes });
    setCustomMinutes(String(minutes));
    setCustomSelected(true);
  };

  const updateRule = (id: string, transform: (rule: InShiftReminder) => InShiftReminder) => {
    saveSettings({
      inShiftReminders: reminderSettings.inShiftReminders.map((rule) =>
        rule.id === id ? transform(rule) : rule,
      ),
    });
  };

  const addRule = (mode: InShiftReminder['mode']) => {
    const id = `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const rule: InShiftReminder =
      mode === 'interval'
        ? { id, mode, intervalMinutes: 120 }
        : mode === 'offset'
          ? { id, mode, offsetMinutes: 120 }
          : { id, mode, time: '02:00' };
    saveSettings({ inShiftReminders: [...reminderSettings.inShiftReminders, rule] });
  };

  const commitRuleValue = (rule: InShiftReminder, value: string) => {
    if (rule.mode === 'fixed') {
      if (!isValidHM(value.trim())) {
        showFeedback({ kind: 'error', message: 'Saati SS:DD biçiminde girin (ör. 02:00).' });
        setRuleDraft((draft) => ({ ...draft, [rule.id]: rule.time }));
        return;
      }
      updateRule(rule.id, (current) =>
        current.mode === 'fixed' ? { ...current, time: value.trim() } : current,
      );
      setRuleDraft((draft) => ({ ...draft, [rule.id]: value.trim() }));
      return;
    }

    const minutes = Number(value.trim());
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      showFeedback({ kind: 'error', message: 'Süre 1 ile 1440 dakika arasında olmalı.' });
      const previous = rule.mode === 'interval' ? rule.intervalMinutes : rule.offsetMinutes;
      setRuleDraft((draft) => ({ ...draft, [rule.id]: String(previous) }));
      return;
    }
    updateRule(rule.id, (current) => {
      if (current.mode === 'interval') return { ...current, intervalMinutes: minutes };
      if (current.mode === 'offset') return { ...current, offsetMinutes: minutes };
      return current;
    });
    setRuleDraft((draft) => ({ ...draft, [rule.id]: String(minutes) }));
  };

  const removeRule = (id: string) => {
    saveSettings({
      inShiftReminders: reminderSettings.inShiftReminders.filter((rule) => rule.id !== id),
    });
    setRuleDraft((draft) => {
      const next = { ...draft };
      delete next[id];
      return next;
    });
  };

  const adjustShiftMinutes = (code: string, offset: number) => {
    const overrides = { ...reminderSettings.perShiftPreMinutes };
    const current = overrides[code] ?? reminderSettings.preShiftMinutes;
    overrides[code] = Math.max(1, Math.min(1440, current + offset));
    saveSettings({ perShiftPreMinutes: overrides });
  };

  const resetShiftMinutes = (code: string) => {
    const overrides = { ...reminderSettings.perShiftPreMinutes };
    delete overrides[code];
    saveSettings({ perShiftPreMinutes: overrides });
  };

  const handleTestNotification = async () => {
    setIsTesting(true);
    try {
      await scheduleReminderTest(reminderSettings.soundMode);
      showFeedback({
        kind: 'success',
        message: 'Test bildirimi 5 sn içinde gelecek. Ses için cihaz bildirim sesini kontrol edin.',
      }, 5000);
    } catch (error) {
      console.error('[Reminders] Test notification failed:', error);
      const message = error instanceof Error ? error.message : 'Bilinmeyen bir hata oluştu.';
      const needsSettings = message.includes('Bildirim izni');
      if (needsSettings) setPermissionGranted(false);
      showFeedback({
        kind: 'error',
        message,
        ...(needsSettings ? { action: 'settings' as const } : {}),
      });
    } finally {
      setIsTesting(false);
    }
  };

  const workingShifts = useMemo(
    () => shiftTypes.filter((shift) => shift.isWorking),
    [shiftTypes],
  );
  const overrideCount = Object.keys(reminderSettings.perShiftPreMinutes).length;
  // Eşitleme başarılı olsa da teslimatı engelleyen ya da geciktiren durumlar.
  const problem = reminderSettings.enabled && syncStatus.state === 'active'
    ? channelBlocked
      ? { label: 'Bildirim kanalı kapalı', color: colors.danger }
      : !exactAllowed
        ? { label: 'Bildirimler gecikebilir', color: '#D97706' }
        : null
    : null;
  const statusLabel = problem?.label ?? getStatusLabel(reminderSettings.enabled, syncStatus);
  const statusColor = problem?.color
    ?? getStatusColor(reminderSettings.enabled, syncStatus, colors);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={[
            styles.card,
            styles.heroCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.heroRow}>
            <View style={[styles.heroIconWrap, { backgroundColor: colors.iconChipBg }]}>
              <Text style={[styles.heroIcon, { color: colors.iconChipFg }]}>◷</Text>
            </View>
            <View style={styles.heroText}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Vardiya hatırlatıcıları</Text>
              <Text style={[styles.cardSubtitle, { color: colors.textMuted }]}>
                Vardiya öncesi hazırlık ve vardiya içi kontroller.
              </Text>
            </View>
            <Switch
              value={reminderSettings.enabled}
              onValueChange={handleEnabledChange}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Vardiya hatırlatıcılarını aç"
              disabled={Platform.OS === 'web'}
            />
          </View>

          <View
            style={[
              styles.statusBadge,
              { backgroundColor: isDark ? `${statusColor}24` : `${statusColor}15` },
            ]}
          >
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusText, { color: statusColor }]}>
              {problem ? statusLabel : formatStatus(statusLabel, syncStatus, reminderSettings.enabled)}
            </Text>
          </View>

          {feedback && (
            <InlineFeedback
              feedback={feedback}
              colors={colors}
              onAction={() => void openSystemSettings()}
              onDismiss={() => {
                if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
                feedbackTimerRef.current = null;
                setFeedback(null);
              }}
            />
          )}

          {reminderSettings.enabled && (
            <Pressable
              onPress={() => void handleTestNotification()}
              disabled={isTesting || Platform.OS === 'web'}
              style={[
                styles.testButton,
                { backgroundColor: colors.primaryLight, opacity: isTesting ? 0.65 : 1 },
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.testIcon, { color: colors.primary }]}>▷</Text>
              <Text style={[styles.testButtonText, { color: colors.primary }]}>
                {isTesting ? 'Planlanıyor…' : 'Test bildirimi gönder · 5 sn'}
              </Text>
            </Pressable>
          )}

          {permissionGranted === false && reminderSettings.enabled && (
            <Pressable
              onPress={() => void openSystemSettings()}
              style={[styles.permissionButton, { backgroundColor: colors.warning }]}
            >
              <Text style={[styles.permissionText, { color: colors.warningText }]}>
                Bildirim izni kapalı · Sistem ayarlarını aç
              </Text>
            </Pressable>
          )}

          {reminderSettings.enabled && channelBlocked && (
            <Pressable
              onPress={() => void openSystemSettings()}
              style={[styles.permissionButton, { backgroundColor: colors.warning }]}
              accessibilityRole="button"
            >
              <Text style={[styles.permissionText, { color: colors.warningText }]}>
                Seçili bildirim kanalı kapalı · Ayarlardan açın
              </Text>
            </Pressable>
          )}

          {reminderSettings.enabled && !exactAllowed && (
            <View style={[styles.exactAlarmCard, { backgroundColor: colors.warning }]}>
              <View style={styles.exactAlarmText}>
                <Text style={[styles.exactAlarmTitle, { color: colors.warningText }]}>
                  Tam zamanlı alarm izni kapalı
                </Text>
                <Text style={[styles.exactAlarmDescription, { color: colors.warningText }]}>
                  Hatırlatıcılar 1 saate kadar gecikebilir. “Alarmlar ve hatırlatıcılar” iznini açın.
                </Text>
              </View>
              <Pressable
                onPress={handleOpenExactAlarmSettings}
                style={[styles.exactAlarmButton, { backgroundColor: colors.surface }]}
                accessibilityRole="button"
                accessibilityLabel="Tam zamanlı alarm iznini aç"
              >
                <Text style={[styles.exactAlarmButtonText, { color: colors.primary }]}>
                  İzin ver
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {!reminderSettings.enabled ? (
          <View style={[styles.disabledHint, { backgroundColor: colors.surfaceSecondary }]}>
            <Text style={[styles.disabledHintText, { color: colors.textMuted }]}>
              Hatırlatıcıları açtığınızda vardiya öncesi süreleri ve kontrol noktalarını ayarlayabilirsiniz.
            </Text>
          </View>
        ) : (
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.sectionHeader}>
                <View style={[styles.sectionIcon, { backgroundColor: '#3B82F618' }]}>
                  <Text style={{ color: '#3B82F6', fontSize: 17 }}>◷</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>Vardiya öncesi</Text>
                  <Text style={[styles.cardSubtitle, { color: colors.textMuted }]}>
                    Başlangıçtan ne kadar önce hatırlatayım?
                  </Text>
                </View>
                <Switch
                  value={reminderSettings.preShiftEnabled}
                  onValueChange={(preShiftEnabled) => saveSettings({ preShiftEnabled })}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {reminderSettings.preShiftEnabled && (
                <>
                  <View style={styles.presetGrid}>
                    {PRESET_MINUTES.map((minutes) => (
                      <PresetChip
                        key={minutes}
                        label={formatMinutes(minutes)}
                        selected={!customSelected && reminderSettings.preShiftMinutes === minutes}
                        containerStyle={styles.presetGridItem}
                        onPress={() => {
                          setCustomSelected(false);
                          saveSettings({ preShiftMinutes: minutes });
                        }}
                        colors={colors}
                      />
                    ))}
                    <PresetChip
                      label="Özel"
                      selected={customSelected}
                      containerStyle={styles.presetGridItem}
                      onPress={() => setCustomSelected(true)}
                      colors={colors}
                    />
                    {customSelected && (
                      <View style={[styles.customInputWrap, styles.presetGridItem, { borderColor: colors.primary }]}>
                        <TextInput
                          value={customMinutes}
                          onChangeText={setCustomMinutes}
                          onEndEditing={(event) => commitCustomMinutes(event.nativeEvent.text)}
                          keyboardType="number-pad"
                          style={[styles.customInput, { color: colors.text }]}
                          accessibilityLabel="Özel vardiya öncesi süre dakika olarak"
                          selectTextOnFocus
                        />
                        <Text style={[styles.customUnit, { color: colors.textMuted }]}>dk</Text>
                      </View>
                    )}
                  </View>

                  <Pressable
                    onPress={() => setShowShiftOverrides((shown) => !shown)}
                    style={[styles.accordionRow, { borderTopColor: colors.borderLight }]}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showShiftOverrides }}
                  >
                    <View style={styles.flex}>
                      <Text style={[styles.accordionTitle, { color: colors.text }]}>
                        Vardiya türüne göre özelleştir
                      </Text>
                      {overrideCount > 0 && (
                        <Text style={[styles.accordionMeta, { color: colors.primary }]}>
                          {overrideCount} vardiya özelleştirildi
                        </Text>
                      )}
                    </View>
                    <Text style={[styles.chevron, { color: colors.textMuted }]}>
                      {showShiftOverrides ? '⌄' : '›'}
                    </Text>
                  </Pressable>

                  {showShiftOverrides && (
                    <View style={styles.overrideList}>
                      {workingShifts.map((shift) => (
                        <ShiftOverrideRow
                          key={shift.id}
                          shift={shift}
                          value={reminderSettings.perShiftPreMinutes[shift.code] ?? reminderSettings.preShiftMinutes}
                          isCustomized={reminderSettings.perShiftPreMinutes[shift.code] !== undefined}
                          colors={colors}
                          isDark={isDark}
                          onAdjust={(offset) => adjustShiftMinutes(shift.code, offset)}
                          onReset={() => resetShiftMinutes(shift.code)}
                        />
                      ))}
                      <Text style={[styles.overrideHint, { color: colors.textMuted }]}>
                        Boş bırakılan türler genel süreyi kullanır.
                      </Text>
                    </View>
                  )}
                </>
              )}
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.sectionHeader}>
                <View style={[styles.sectionIcon, { backgroundColor: '#8B5CF618' }]}>
                  <Text style={{ color: '#8B5CF6', fontSize: 17 }}>◉</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>
                    Vardiya içi kontrol noktaları
                  </Text>
                  <Text style={[styles.cardSubtitle, { color: colors.textMuted }]}>
                    Yalnızca planlı çalışma saatleri içinde bildirim gönderilir.
                  </Text>
                </View>
              </View>

              {reminderSettings.inShiftReminders.map((rule) => (
                <ReminderRuleRow
                  key={rule.id}
                  rule={rule}
                  value={ruleDraft[rule.id] ?? getRuleValue(rule)}
                  colors={colors}
                  onChange={(value) => setRuleDraft((draft) => ({ ...draft, [rule.id]: value }))}
                  onCommit={(value) => commitRuleValue(rule, value)}
                  onRemove={() => removeRule(rule.id)}
                />
              ))}

              <View style={styles.ruleActions}>
                <RuleAction
                  icon="↻"
                  label="Her X dakikada"
                  color="#3B82F6"
                  background="#3B82F614"
                  onPress={() => addRule('interval')}
                  textColor={colors.text}
                />
                <RuleAction
                  icon="+"
                  label="Başlangıçtan sonra"
                  color="#8B5CF6"
                  background="#8B5CF614"
                  onPress={() => addRule('offset')}
                  textColor={colors.text}
                />
                <RuleAction
                  icon="◷"
                  label="Sabit saat"
                  color="#0D9488"
                  background="#0D948814"
                  onPress={() => addRule('fixed')}
                  textColor={colors.text}
                />
              </View>
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.sectionHeader}>
                <View style={[styles.sectionIcon, { backgroundColor: '#F59E0B18' }]}>
                  <Text style={{ color: '#D97706', fontSize: 17 }}>♪</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>Bildirim sesi</Text>
                  <Text style={[styles.cardSubtitle, { color: colors.textMuted }]}>
                    Bildirim kanalının sesini ve önem düzeyini seçin.
                  </Text>
                </View>
              </View>
              <View style={styles.soundChoices}>
                {(['default', 'prominent'] as const).map((soundMode) => (
                  <PresetChip
                    key={soundMode}
                    label={soundMode === 'default' ? 'Standart (Kısa)' : 'Özel Zil Sesi (Uzun)'}
                    selected={reminderSettings.soundMode === soundMode}
                    onPress={() => saveSettings({ soundMode })}
                    colors={colors}
                  />
                ))}
              </View>
              <Text style={[styles.overrideHint, { color: colors.textMuted }]}>
                Özel seçenek yaklaşık 15 saniyelik bir ses kullanır. Cihazın bildirim ve kanal ayarları geçerlidir.
              </Text>
            </View>

            <View style={[styles.infoCard, { backgroundColor: colors.primaryLight }]}>
              <View style={[styles.infoIcon, { backgroundColor: colors.surface }]}>
                <Text style={{ color: colors.primary, fontSize: 15 }}>i</Text>
              </View>
              <Text style={[styles.infoText, { color: colors.textSecondary }]}>
                Hatırlatıcılar cihazınızın yerel bildirimlerini kullanır. Sessiz mod veya pil ayarları sesi etkileyebilir; kritik uyanma saatlerinde telefonunuzun alarmını yedek olarak kullanın.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function getRuleValue(rule: InShiftReminder): string {
  if (rule.mode === 'fixed') return rule.time;
  return String(rule.mode === 'interval' ? rule.intervalMinutes : rule.offsetMinutes);
}

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} dk`;
  if (minutes === 60) return '1 sa';
  return `${minutes / 60} sa`;
}

function getStatusLabel(
  enabled: boolean,
  status: ReminderSyncStatus,
): string {
  if (!enabled) return 'Kapalı';
  if (status.state === 'syncing' || status.state === 'idle') return 'Hatırlatıcılar kontrol ediliyor';
  if (status.state === 'permission-denied') return 'Bildirim izni gerekli';
  if (status.state === 'error') return 'Hatırlatıcılar eşitlenemedi';
  if (status.state === 'disabled') return 'Kapalı';
  if (!status.nextReminder) return 'Planlı vardiya yok';
  return 'Aktif';
}

function getStatusColor(
  enabled: boolean,
  status: ReminderSyncStatus,
  colors: ReturnType<typeof useTheme>['colors'],
): string {
  if (!enabled || status.state === 'disabled') return colors.textMuted;
  if (status.state === 'error' || status.state === 'permission-denied') return colors.danger;
  if (status.state === 'active' && status.nextReminder) return '#16A34A';
  if (status.state === 'active') return colors.textMuted;
  return colors.primary;
}

function formatStatus(
  label: string,
  status: ReminderSyncStatus,
  enabled: boolean,
): string {
  if (!enabled || status.state !== 'active') return label;
  if (!status.nextReminder) return label;
  const next = new Date(status.nextReminder.timestamp);
  const today = toISODateString(new Date());
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const date = toISODateString(next);
  const dayLabel = date === today ? 'Bugün' : date === toISODateString(tomorrowDate)
    ? 'Yarın'
    : `${String(next.getDate()).padStart(2, '0')}.${String(next.getMonth() + 1).padStart(2, '0')}`;
  const time = `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`;
  return `${label} · Sıradaki: ${dayLabel} ${time} · ${status.nextReminder.shiftName}`;
}

function PresetChip({
  label,
  selected,
  onPress,
  colors,
  containerStyle,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
  containerStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.presetChip,
        containerStyle,
        {
          backgroundColor: selected ? colors.primary : colors.surfaceSecondary,
          borderColor: selected ? colors.primary : 'transparent',
        },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <Text style={[styles.presetText, { color: selected ? '#FFFFFF' : colors.textSecondary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function ShiftOverrideRow({
  shift,
  value,
  isCustomized,
  colors,
  isDark,
  onAdjust,
  onReset,
}: {
  shift: ShiftType;
  value: number;
  isCustomized: boolean;
  colors: ReturnType<typeof useTheme>['colors'];
  isDark: boolean;
  onAdjust: (offset: number) => void;
  onReset: () => void;
}) {
  return (
    <View
      style={[
        styles.overrideRow,
        isCustomized && {
          backgroundColor: isDark ? `${shift.color}15` : `${shift.color}0D`,
          borderColor: `${shift.color}45`,
        },
        !isCustomized && { borderColor: colors.borderLight },
      ]}
    >
      <View
        style={[
          styles.shiftBadgeOuter,
          { backgroundColor: isDark ? `${shift.color}30` : `${shift.color}1A` },
        ]}
      >
        <View style={[styles.shiftBadge, { backgroundColor: shift.color }]}>
          <Text style={styles.shiftBadgeText}>{shift.shortName}</Text>
        </View>
      </View>
      <Text style={[styles.overrideName, { color: colors.text }]} numberOfLines={1}>
        {shift.name}
      </Text>
      <Pressable
        onPress={() => onAdjust(-15)}
        style={[styles.stepButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        accessibilityRole="button"
        accessibilityLabel={`${shift.name} süresini 15 dakika azalt`}
        hitSlop={4}
      >
        <Text style={[styles.stepButtonText, { color: colors.textSecondary }]}>−</Text>
      </Pressable>
      <View style={styles.stepValueWrap}>
        <Text style={[styles.stepValue, { color: isCustomized ? shift.color : colors.text }]}>
          {value}
        </Text>
        <Text style={[styles.stepUnit, { color: colors.textMuted }]}>dk</Text>
      </View>
      <Pressable
        onPress={() => onAdjust(15)}
        style={[styles.stepButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        accessibilityRole="button"
        accessibilityLabel={`${shift.name} süresini 15 dakika artır`}
        hitSlop={4}
      >
        <Text style={[styles.stepButtonText, { color: colors.textSecondary }]}>+</Text>
      </Pressable>
      {isCustomized && (
        <Pressable
          onPress={onReset}
          style={[styles.resetButton, { backgroundColor: colors.surface }]}
          accessibilityRole="button"
          accessibilityLabel={`${shift.name} süresini varsayılana döndür`}
          hitSlop={4}
        >
            <Text style={[styles.resetText, { color: colors.primary }]}>↺</Text>
        </Pressable>
      )}
    </View>
  );
}

function InlineFeedback({
  feedback,
  colors,
  onAction,
  onDismiss,
}: {
  feedback: InlineFeedback;
  colors: ReturnType<typeof useTheme>['colors'];
  onAction: () => void;
  onDismiss: () => void;
}) {
  const isError = feedback.kind === 'error';
  const isWarning = feedback.kind === 'warning';
  const accent = isError ? colors.danger : isWarning ? colors.warningText : '#15803D';
  const background = isError ? colors.dangerLight : isWarning ? colors.warning : '#DCFCE7';
  return (
    <View style={[styles.feedback, { backgroundColor: background }]}>
      <View style={[styles.feedbackDot, { backgroundColor: accent }]} />
      <Text style={[styles.feedbackText, { color: accent }]}>{feedback.message}</Text>
      {feedback.action === 'settings' && (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={6}>
          <Text style={[styles.feedbackAction, { color: accent }]}>Ayarlar</Text>
        </Pressable>
      )}
      <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Uyarıyı kapat" hitSlop={8}>
        <Text style={[styles.feedbackClose, { color: accent }]}>×</Text>
      </Pressable>
    </View>
  );
}

function ReminderRuleRow({
  rule,
  value,
  colors,
  onChange,
  onCommit,
  onRemove,
}: {
  rule: InShiftReminder;
  value: string;
  colors: ReturnType<typeof useTheme>['colors'];
  onChange: (value: string) => void;
  onCommit: (value: string) => void;
  onRemove: () => void;
}) {
  const label =
    rule.mode === 'interval'
      ? 'Her X dakikada'
      : rule.mode === 'offset'
        ? 'Başlangıçtan sonra'
        : 'Sabit saat';
  const unit = rule.mode === 'fixed' ? '' : 'dk';
  return (
    <View
      style={[
        styles.ruleRow,
        { backgroundColor: colors.surfaceSecondary, borderColor: colors.borderLight },
      ]}
    >
      <Text style={[styles.ruleMode, { color: colors.text }]}>{label}</Text>
      <View style={[styles.ruleValueWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <TextInput
          value={value}
          onChangeText={onChange}
          onEndEditing={(event) => onCommit(event.nativeEvent.text)}
          keyboardType={rule.mode === 'fixed' ? 'default' : 'number-pad'}
          placeholder={rule.mode === 'fixed' ? '02:00' : '120'}
          style={[styles.ruleValue, { color: colors.text }]}
          accessibilityLabel={label}
          selectTextOnFocus
        />
        {unit ? <Text style={[styles.ruleUnit, { color: colors.textMuted }]}>{unit}</Text> : null}
      </View>
      <Pressable
        onPress={onRemove}
        style={[styles.removeButton, { backgroundColor: colors.surface }]}
        accessibilityRole="button"
        accessibilityLabel="Kontrol noktasını sil"
        hitSlop={8}
      >
        <Text style={[styles.removeText, { color: colors.danger }]}>×</Text>
      </Pressable>
    </View>
  );
}

function RuleAction({
  icon,
  label,
  color,
  background,
  onPress,
  textColor,
}: {
  icon: string;
  label: string;
  color: string;
  background: string;
  onPress: () => void;
  textColor: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.ruleAction, { backgroundColor: background, opacity: pressed ? 0.75 : 1 }]}
      accessibilityRole="button"
    >
      <Text style={[styles.ruleActionIcon, { color }]}>{icon}</Text>
      <Text style={[styles.ruleActionText, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 12, gap: 14 },
  card: {
    borderRadius: 20,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 9,
    elevation: 2,
  },
  heroCard: { padding: 18 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIconWrap: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  heroIcon: { fontSize: 26, fontWeight: '700' },
  heroText: { flex: 1 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  cardSubtitle: { fontSize: 13, lineHeight: 18, marginTop: 3 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: 18, paddingHorizontal: 11, paddingVertical: 7, marginTop: 16, gap: 7 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 12, lineHeight: 17, fontWeight: '600', flexShrink: 1 },
  testButton: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: 12, marginTop: 12, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  testIcon: { fontSize: 14, fontWeight: '700' },
  testButtonText: { flexShrink: 1, fontSize: 13, fontWeight: '600' },
  permissionButton: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginTop: 11 },
  permissionText: { fontSize: 12, fontWeight: '600' },
  exactAlarmCard: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 13, marginTop: 12, padding: 11 },
  exactAlarmText: { flex: 1, gap: 3 },
  exactAlarmTitle: { fontSize: 12, fontWeight: '700' },
  exactAlarmDescription: { fontSize: 11, lineHeight: 16 },
  exactAlarmButton: { minWidth: 48, minHeight: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  exactAlarmButtonText: { fontSize: 12, fontWeight: '700' },
  disabledHint: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  disabledHintText: { fontSize: 12, lineHeight: 18 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  sectionIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 2 },
  presetGridItem: { width: '31%', flexGrow: 0, flexShrink: 0 },
  presetChip: { minHeight: 40, borderRadius: 18, borderWidth: 1, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  presetText: { fontSize: 12, fontWeight: '600' },
  customInputWrap: { minHeight: 40, borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' },
  customInput: { minWidth: 38, paddingVertical: 0, textAlign: 'center', fontSize: 13, fontWeight: '600' },
  customUnit: { fontSize: 11, marginLeft: 2 },
  accordionRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 13, marginTop: 2, flexDirection: 'row', alignItems: 'center' },
  accordionTitle: { fontSize: 13, fontWeight: '600' },
  accordionMeta: { fontSize: 11, fontWeight: '600', marginTop: 3 },
  chevron: { fontSize: 23, paddingHorizontal: 4 },
  overrideList: { gap: 10, paddingTop: 5 },
  overrideRow: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 13, padding: 7 },
  shiftBadgeOuter: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  shiftBadge: { width: 26, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  shiftBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  overrideName: { flex: 1, fontSize: 13, fontWeight: '500' },
  stepButton: { width: 32, height: 36, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  stepButtonText: { fontSize: 20, lineHeight: 23, fontWeight: '600' },
  stepValueWrap: { minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  stepValue: { fontSize: 13, fontWeight: '700' },
  stepUnit: { fontSize: 9, lineHeight: 11 },
  resetButton: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  resetText: { fontSize: 19, lineHeight: 21, fontWeight: '700' },
  overrideHint: { fontSize: 11, lineHeight: 16 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, padding: 9 },
  ruleMode: { flex: 1, fontSize: 12, fontWeight: '500' },
  ruleValueWrap: { minHeight: 35, minWidth: 72, borderRadius: 9, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 7 },
  ruleValue: { minWidth: 38, flex: 1, textAlign: 'center', paddingVertical: 4, fontSize: 12, fontWeight: '600' },
  ruleUnit: { fontSize: 10 },
  removeButton: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  removeText: { fontSize: 24, lineHeight: 26, fontWeight: '400' },
  ruleActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 },
  ruleAction: { flexGrow: 1, flexBasis: '45%', minHeight: 42, borderRadius: 12, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  ruleActionIcon: { fontSize: 15, fontWeight: '700' },
  ruleActionText: { fontSize: 11, fontWeight: '600' },
  soundChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  infoCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 15, padding: 14 },
  infoIcon: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  infoText: { flex: 1, fontSize: 12, lineHeight: 18 },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12 },
  feedbackDot: { width: 7, height: 7, borderRadius: 4 },
  feedbackText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '500' },
  feedbackAction: { fontSize: 12, fontWeight: '700' },
  feedbackClose: { fontSize: 21, lineHeight: 22, paddingHorizontal: 2 },
});
