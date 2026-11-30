import { useEffect, useState } from 'react';
import {
  Alert,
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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../src/context';
import { useScheduleStore } from '../src/stores';
import type { InShiftReminder, ReminderSettings } from '../src/types';
import { isValidHM } from '../src/utils/shiftTime';

const PRESET_MINUTES = [30, 45, 60, 90, 120];

export default function RemindersScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const settings = useScheduleStore((state) => state.settings);
  const shiftTypes = useScheduleStore((state) => state.shiftTypes);
  const updateSettings = useScheduleStore((state) => state.updateSettings);
  const reminderSettings = settings.reminderSettings;
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [customMinutes, setCustomMinutes] = useState(String(reminderSettings.preShiftMinutes));
  const [perShiftDraft, setPerShiftDraft] = useState<Record<string, string>>({});
  const [ruleDraft, setRuleDraft] = useState<Record<string, string>>({});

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
        if (active) setPermissionGranted(permission.granted);
      } catch (error) {
        console.error('[Reminders] Permission check failed:', error);
      }
    };
    void checkPermission();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkPermission();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const saveSettings = (patch: Partial<ReminderSettings>) => {
    updateSettings({
      reminderSettings: { ...reminderSettings, ...patch },
    });
  };

  const requestReminderPermission = async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Kullanılamıyor', 'Vardiya hatırlatıcıları Android ve iOS uygulamasında kullanılabilir.');
      return;
    }
    try {
      const Notifications = await import('expo-notifications');
      const current = await Notifications.getPermissionsAsync();
      const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
      setPermissionGranted(permission.granted);
      if (!permission.granted) {
        Alert.alert(
          'Bildirim izni gerekli',
          'Vardiya hatırlatıcılarını kullanmak için bildirim iznini açın.',
          [
            { text: 'Daha sonra', style: 'cancel' },
            { text: 'Ayarları aç', onPress: () => void openSystemSettings() },
          ],
        );
        return;
      }
      saveSettings({ enabled: true });
    } catch (error) {
      console.error('[Reminders] Permission request failed:', error);
      Alert.alert('İzin alınamadı', 'Bildirim izni istenirken bir hata oluştu.');
    }
  };

  const handleEnabledChange = (enabled: boolean) => {
    if (enabled) {
      void requestReminderPermission();
    } else {
      saveSettings({ enabled: false });
    }
  };

  const openSystemSettings = async () => {
    try {
      await Linking.openSettings();
    } catch (error) {
      console.error('[Reminders] Could not open system settings:', error);
      Alert.alert('Ayarlar açılamadı', 'Bildirim izinlerini cihaz ayarlarından açın.');
    }
  };

  const commitCustomMinutes = (value: string) => {
    const minutes = Number(value.trim());
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      Alert.alert('Geçersiz süre', '1 ile 1440 dakika arasında bir değer girin.');
      setCustomMinutes(String(reminderSettings.preShiftMinutes));
      return;
    }
    saveSettings({ preShiftMinutes: minutes });
    setCustomMinutes(String(minutes));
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
        Alert.alert('Geçersiz saat', 'Saati SS:DD biçiminde girin (ör. 02:00).');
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
      Alert.alert('Geçersiz süre', '1 ile 1440 dakika arasında bir değer girin.');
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

  const commitShiftMinutes = (code: string, value: string) => {
    const overrides = { ...reminderSettings.perShiftPreMinutes };
    if (!value.trim()) {
      delete overrides[code];
    } else {
      const minutes = Number(value.trim());
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
        Alert.alert('Geçersiz süre', '1 ile 1440 dakika arasında bir değer girin.');
        setPerShiftDraft((draft) => ({ ...draft, [code]: String(overrides[code] ?? '') }));
        return;
      }
      overrides[code] = minutes;
    }
    saveSettings({ perShiftPreMinutes: overrides });
    setPerShiftDraft((draft) => ({ ...draft, [code]: value.trim() }));
  };

  const workingShifts = shiftTypes.filter((shift) => shift.isWorking);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text style={[styles.title, { color: colors.text }]}>Vardiya hatırlatıcıları</Text>
            <Text style={[styles.description, { color: colors.textMuted }]}>
              Yerel bildirimlerle vardiya öncesi ve vardiya içi kontrol noktalarını hatırlayın.
            </Text>
          </View>
          <Switch
            value={reminderSettings.enabled}
            onValueChange={handleEnabledChange}
            trackColor={{ false: colors.border, true: colors.primary }}
            accessibilityLabel="Vardiya hatırlatıcılarını aç"
            disabled={Platform.OS === 'web'}
          />
        </View>
        {Platform.OS === 'web' && (
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            Yerel bildirimler Android ve iOS uygulamasında kullanılabilir.
          </Text>
        )}
        {permissionGranted === false && (
          <Pressable
            onPress={() => void openSystemSettings()}
            style={[styles.permissionButton, { backgroundColor: colors.surfaceSecondary }]}
          >
            <Text style={[styles.permissionText, { color: colors.primary }]}>
              Bildirim izni kapalı · Sistem ayarlarını aç
            </Text>
          </Pressable>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text style={[styles.title, { color: colors.text }]}>Vardiya öncesi</Text>
            <Text style={[styles.description, { color: colors.textMuted }]}>
              Çalışma vardiyası başlamadan önce bildirim gönder.
            </Text>
          </View>
          <Switch
            value={reminderSettings.preShiftEnabled}
            onValueChange={(preShiftEnabled) => saveSettings({ preShiftEnabled })}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>
        <Text style={[styles.label, { color: colors.text }]}>Ne kadar önce?</Text>
        <View style={styles.chips}>
          {PRESET_MINUTES.map((minutes) => (
            <Pressable
              key={minutes}
              onPress={() => {
                saveSettings({ preShiftMinutes: minutes });
                setCustomMinutes(String(minutes));
              }}
              style={[
                styles.chip,
                { backgroundColor: colors.surfaceSecondary },
                reminderSettings.preShiftMinutes === minutes && { backgroundColor: colors.primary },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: reminderSettings.preShiftMinutes === minutes ? '#FFFFFF' : colors.text },
                ]}
              >
                {minutes < 60 ? `${minutes} dk` : `${minutes / 60} sa`}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.inputRow}>
          <Text style={[styles.label, styles.flex, { color: colors.text }]}>Özel süre (dakika)</Text>
          <TextInput
            value={customMinutes}
            onChangeText={setCustomMinutes}
            onEndEditing={(event) => commitCustomMinutes(event.nativeEvent.text)}
            keyboardType="number-pad"
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
            accessibilityLabel="Özel vardiya öncesi hatırlatma süresi"
          />
        </View>
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          Seçilen süre genel varsayılandır. İsterseniz vardiya türlerine özel süre belirleyin.
        </Text>
        {workingShifts.map((shift) => (
          <View key={shift.id} style={styles.inputRow}>
            <Text style={[styles.label, styles.flex, { color: colors.text }]}>{shift.name}</Text>
            <TextInput
              value={perShiftDraft[shift.code] ?? String(reminderSettings.perShiftPreMinutes[shift.code] ?? '')}
              onChangeText={(value) => setPerShiftDraft((draft) => ({ ...draft, [shift.code]: value }))}
              onEndEditing={(event) => commitShiftMinutes(shift.code, event.nativeEvent.text)}
              placeholder={`${reminderSettings.preShiftMinutes}`}
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              accessibilityLabel={`${shift.name} vardiyası için özel süre`}
            />
            <Text style={[styles.unit, { color: colors.textMuted }]}>dk</Text>
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <Text style={[styles.title, { color: colors.text }]}>Vardiya içi kontrol noktaları</Text>
        <Text style={[styles.description, { color: colors.textMuted }]}>
          Yalnızca planlı çalışma vardiyalarında ve vardiya saatleri içinde bildirim gönderilir.
        </Text>
        {reminderSettings.inShiftReminders.map((rule) => {
          const value = ruleDraft[rule.id] ?? (
            rule.mode === 'fixed'
              ? rule.time
              : String(rule.mode === 'interval' ? rule.intervalMinutes : rule.offsetMinutes)
          );
          const label =
            rule.mode === 'interval'
              ? 'Her ... dakikada bir'
              : rule.mode === 'offset'
                ? 'Vardiya başlangıcından ... dakika sonra'
                : 'Sabit saat';
          return (
            <View key={rule.id} style={styles.ruleRow}>
              <View style={styles.flex}>
                <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
                <TextInput
                  value={value}
                  onChangeText={(text) => setRuleDraft((draft) => ({ ...draft, [rule.id]: text }))}
                  onEndEditing={(event) => commitRuleValue(rule, event.nativeEvent.text)}
                  keyboardType={rule.mode === 'fixed' ? 'default' : 'number-pad'}
                  placeholder={rule.mode === 'fixed' ? '02:00' : '120'}
                  style={[styles.input, styles.ruleInput, { color: colors.text, borderColor: colors.border }]}
                  accessibilityLabel={label}
                />
              </View>
              <Pressable
                onPress={() => removeRule(rule.id)}
                accessibilityRole="button"
                accessibilityLabel="Kontrol noktasını sil"
                hitSlop={8}
                style={styles.removeButton}
              >
                <Text style={styles.removeText}>Sil</Text>
              </Pressable>
            </View>
          );
        })}
        <View style={styles.addRuleButtons}>
          <Pressable
            onPress={() => addRule('interval')}
            style={[styles.addButton, { backgroundColor: colors.surfaceSecondary }]}
          >
            <Text style={[styles.addText, { color: colors.text }]}>+ Her X dakikada</Text>
          </Pressable>
          <Pressable
            onPress={() => addRule('offset')}
            style={[styles.addButton, { backgroundColor: colors.surfaceSecondary }]}
          >
            <Text style={[styles.addText, { color: colors.text }]}>+ Başlangıçtan sonra</Text>
          </Pressable>
          <Pressable
            onPress={() => addRule('fixed')}
            style={[styles.addButton, { backgroundColor: colors.surfaceSecondary }]}
          >
            <Text style={[styles.addText, { color: colors.text }]}>+ Sabit saat</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <Text style={[styles.title, { color: colors.text }]}>Bildirim sesi</Text>
        <View style={styles.chips}>
          {(['default', 'prominent'] as const).map((soundMode) => (
            <Pressable
              key={soundMode}
              onPress={() => saveSettings({ soundMode })}
              style={[
                styles.chip,
                { backgroundColor: colors.surfaceSecondary },
                reminderSettings.soundMode === soundMode && { backgroundColor: colors.primary },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: reminderSettings.soundMode === soundMode ? '#FFFFFF' : colors.text },
                ]}
              >
                {soundMode === 'default' ? 'Standart' : 'Yüksek öncelik (Android)'}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          Android’de bu seçenek yalnızca bildirim kanalının önemini yükseltir. İki seçenek de varsayılan bildirim sesini kullanır; özel/uzun ses veya sessiz modu aşma sağlamaz.
          {Platform.OS === 'ios' ? ' iOS’ta iki seçenek de aynı varsayılan bildirim sesini kullanır.' : ''}
        </Text>
      </View>

      <View style={[styles.notice, { backgroundColor: colors.surfaceSecondary }]}>
        <Text style={[styles.noticeText, { color: colors.text }]}>
          {`Hatırlatıcılar cihazınızın yerel bildirim sistemini kullanır. Telefonunuz sessiz moddayken veya pil tasarrufu aktifken bildirim sesi kısıtlanabilir; kritik uyanma saatleri için telefonunuzun kendi çalar saatini yedek olarak kullanmanızı öneririz.\n\nUygulama, ileriye dönük 30 günlük planı en fazla 55 bildirimle eşitler. Sınır aşılırsa vardiya öncesi bildirimler ve en yakın kontrol noktaları önceliklendirilir. Plan uygulama açıldığında ve öne geldiğinde yenilenir.`}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14 },
  card: { borderRadius: 16, padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  title: { fontSize: 16, fontWeight: '600' },
  description: { fontSize: 13, lineHeight: 19, marginTop: 3 },
  label: { fontSize: 14, fontWeight: '500' },
  hint: { fontSize: 12, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8 },
  chipText: { fontSize: 13, fontWeight: '500' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    minWidth: 76,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    textAlign: 'center',
    fontSize: 14,
  },
  unit: { fontSize: 12 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ruleInput: { alignSelf: 'flex-start', marginTop: 6 },
  removeButton: { padding: 8 },
  removeText: { color: '#DC2626', fontSize: 13, fontWeight: '600' },
  addRuleButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  addButton: { borderRadius: 9, paddingHorizontal: 10, paddingVertical: 9 },
  addText: { fontSize: 12, fontWeight: '500' },
  permissionButton: { borderRadius: 9, padding: 10 },
  permissionText: { fontSize: 13, fontWeight: '600' },
  notice: { borderRadius: 12, padding: 14 },
  noticeText: { fontSize: 12, lineHeight: 19 },
});
