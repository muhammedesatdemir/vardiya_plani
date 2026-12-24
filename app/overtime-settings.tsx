/**
 * Mesai Hesabı ayarları (v1.1 Madde 7)
 *
 * - Varsayılan fazla mesai oranı (%150 · %200 · Diğer)
 * - İsteğe bağlı net maaş / saat ücreti, "hangi aydan itibaren" geçmişiyle
 *   (zam olunca geçmiş aylar eski maaşla hesaplanmaya devam eder)
 *
 * Maaş bilgisi cihazda tutulur; CSV'ye yazılmaz, yalnızca yedek dosyasına girer.
 */

import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScheduleStore } from '../src/stores';
import { showDialog } from '../src/stores/dialogStore';
import { useTheme } from '../src/context';
import { PressableScale, RateSelector } from '../src/components/ui';
import { getMonthNameTR } from '../src/utils/turkish';
import { getCurrentYearMonth } from '../src/utils/date';
import {
  getDefaultOvertimeRate,
  upsertSalaryEntry,
  removeSalaryEntry,
  parseAmountInput,
  formatThousands,
} from '../src/utils/overtimePay';
import type { SalaryEntry, SalaryKind } from '../src/types';

function formatAmount(n: number): string {
  if (Number.isInteger(n)) return formatThousands(n);
  const [int, dec] = n.toFixed(2).split('.');
  return `${formatThousands(Number(int))},${dec}`;
}

function describeEntry(e: SalaryEntry): string {
  const [y, m] = e.from.split('-').map(Number);
  const when = `${getMonthNameTR(m ?? 1)} ${y}`;
  const what = e.kind === 'hourly' ? `${formatAmount(e.amount)} TL / saat` : `${formatAmount(e.amount)} TL net / ay`;
  return `${when} itibarıyla · ${what}`;
}

export default function OvertimeSettingsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const settings = useScheduleStore((state) => state.settings);
  const updateSettings = useScheduleStore((state) => state.updateSettings);

  const defaultRate = getDefaultOvertimeRate(settings);
  const history = settings.salaryHistory ?? [];

  const current = getCurrentYearMonth();
  const [kind, setKind] = useState<SalaryKind>('monthly_net');
  const [amountText, setAmountText] = useState('');
  const [fromYear, setFromYear] = useState(current.year);
  const [fromMonth, setFromMonth] = useState(current.month);

  const shiftMonth = (delta: number) => {
    let m = fromMonth + delta;
    let y = fromYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setFromMonth(m);
    setFromYear(y);
  };

  const handleSaveSalary = () => {
    const amount = parseAmountInput(amountText);
    if (amount === null) {
      showDialog({
        title: 'Tutar geçersiz',
        message: 'Lütfen sıfırdan büyük bir tutar girin (örn. 30.000).',
      });
      return;
    }
    const from = `${fromYear}-${String(fromMonth).padStart(2, '0')}`;
    updateSettings({ salaryHistory: upsertSalaryEntry(history, { amount, kind, from }) });
    setAmountText('');
  };

  const handleRemove = (entry: SalaryEntry) => {
    showDialog({
      title: 'Kayıt silinsin mi?',
      message: describeEntry(entry),
      buttons: [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: () => updateSettings({ salaryHistory: removeSalaryEntry(history, entry.from) }),
        },
      ],
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 44 : 0}
    >
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Varsayılan oran */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>VARSAYILAN ORAN</Text>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <RateSelector
            value={defaultRate}
            onChange={(rate) => updateSettings({ defaultOvertimeRate: rate })}
            colors={colors}
          />
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            Fazla mesai girdiğiniz günlerde bu oran seçili gelir; farklı oranlı
            bir günde gün detayından değiştirebilirsiniz. Daha önce kaydettiğiniz
            günlerin oranı değişmez.
          </Text>
        </View>

        {/* Maaş */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>MAAŞ (İSTEĞE BAĞLI)</Text>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Girerseniz Mesai Özeti'nde yaklaşık tutar da gösterilir. Boş
            bırakırsanız yalnızca saatler gösterilir.
          </Text>

          <View style={[styles.segment, { backgroundColor: colors.surfaceSecondary }]}>
            {(['monthly_net', 'hourly'] as const).map((k) => {
              const selected = kind === k;
              return (
                <PressableScale
                  key={k}
                  style={[styles.segmentItem, selected && { backgroundColor: colors.surface }]}
                  onPress={() => setKind(k)}
                  borderRadius={8}
                  pressedScale={0.97}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      { color: selected ? colors.text : colors.textMuted },
                      selected && styles.segmentTextActive,
                    ]}
                  >
                    {k === 'monthly_net' ? 'Aylık net maaş' : 'Saat ücreti'}
                  </Text>
                </PressableScale>
              );
            })}
          </View>

          <Text style={[styles.fieldLabel, { color: colors.text }]}>
            {kind === 'monthly_net' ? 'Aylık net maaşınız (TL)' : 'Saat ücretiniz (TL)'}
          </Text>
          <View style={[styles.inputBox, { backgroundColor: colors.surfaceSecondary }]}>
            <TextInput
              style={[styles.input, { color: colors.text }]}
              value={amountText}
              onChangeText={(t) => setAmountText(t.replace(/[^0-9.,\s]/g, '').slice(0, 14))}
              placeholder={kind === 'monthly_net' ? 'Örn: 30.000' : 'Örn: 150'}
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              underlineColorAndroid="transparent"
              accessibilityLabel={kind === 'monthly_net' ? 'Aylık net maaş' : 'Saat ücreti'}
            />
          </View>
          {kind === 'monthly_net' && (
            <Text style={[styles.hint, { color: colors.textMuted }]}>
              Fazla mesai, prim, ikramiye ve yol/yemek hariç, elinize geçen normal maaş.
            </Text>
          )}

          <Text style={[styles.fieldLabel, { color: colors.text }]}>Hangi aydan itibaren?</Text>
          <View style={styles.monthRow}>
            <PressableScale
              style={[styles.monthArrow, { backgroundColor: colors.surfaceSecondary }]}
              onPress={() => shiftMonth(-1)}
              borderRadius={10}
              accessibilityLabel="Önceki ay"
            >
              <Text style={[styles.monthArrowText, { color: colors.text }]}>‹</Text>
            </PressableScale>
            <Text style={[styles.monthText, { color: colors.text }]}>
              {getMonthNameTR(fromMonth)} {fromYear}
            </Text>
            <PressableScale
              style={[styles.monthArrow, { backgroundColor: colors.surfaceSecondary }]}
              onPress={() => shiftMonth(1)}
              borderRadius={10}
              accessibilityLabel="Sonraki ay"
            >
              <Text style={[styles.monthArrowText, { color: colors.text }]}>›</Text>
            </PressableScale>
          </View>
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            Zam aldığınızda yeni maaşı zammın geldiği aydan itibaren ekleyin;
            önceki aylar eski maaşla hesaplanmaya devam eder.
          </Text>

          <PressableScale
            style={[styles.saveButton, !amountText.trim() && styles.saveButtonDisabled]}
            onPress={handleSaveSalary}
            disabled={!amountText.trim()}
            borderRadius={12}
            pressedScale={0.98}
            rippleColor="rgba(255,255,255,0.22)"
          >
            <Text style={styles.saveButtonText}>Kaydet</Text>
          </PressableScale>

          {history.length > 0 && (
            <View style={[styles.historyList, { borderTopColor: colors.border }]}>
              {[...history].reverse().map((entry) => (
                <View key={entry.from} style={styles.historyRow}>
                  <Text style={[styles.historyText, { color: colors.text }]}>{describeEntry(entry)}</Text>
                  <PressableScale
                    onPress={() => handleRemove(entry)}
                    style={styles.historyRemove}
                    borderRadius={8}
                    accessibilityLabel="Maaş kaydını sil"
                  >
                    <Text style={styles.historyRemoveText}>Sil</Text>
                  </PressableScale>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Bilgi */}
        <View style={[styles.infoBox, { backgroundColor: colors.surfaceSecondary }]}>
          <Text style={[styles.infoText, { color: colors.textSecondary }]}>
            🔒 Uygulama maaş bilginizi hiçbir yere göndermez ve CSV dosyasına yazmaz.
            Maaş yalnızca sizin aldığınız yedek dosyasında yer alır.
          </Text>
          <Text style={[styles.infoText, { color: colors.textSecondary }]}>
            Tutarlar net maaşınıza göre yaklaşıktır. Fazla mesaiden vergi kesildiği
            için bordronuzda biraz daha düşük çıkabilir. Bordroyla karşılaştırırken
            "ücret karşılığı saat" değerini esas alın.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1 },
  content: { padding: 16 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 14,
  },
  hint: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
  },
  segment: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    marginBottom: 14,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '500',
  },
  segmentTextActive: {
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 6,
    marginBottom: 8,
  },
  inputBox: {
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  input: {
    fontSize: 17,
    fontWeight: '600',
    padding: 0,
    margin: 0,
    ...Platform.select({ android: { includeFontPadding: false } }),
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthArrow: {
    width: 44,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthArrowText: {
    fontSize: 22,
    fontWeight: '600',
  },
  monthText: {
    fontSize: 16,
    fontWeight: '600',
  },
  saveButton: {
    marginTop: 16,
    backgroundColor: '#3B82F6',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  historyList: {
    marginTop: 16,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 8,
  },
  historyText: {
    flex: 1,
    fontSize: 14,
  },
  historyRemove: {
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  historyRemoveText: {
    color: '#EF4444',
    fontSize: 14,
    fontWeight: '600',
  },
  infoBox: {
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  infoText: {
    fontSize: 13,
    lineHeight: 19,
  },
});
