/**
 * SummarySheet
 *
 * Seçili ay için mesai özeti: fazla mesai (oranlara göre kırılım), ücret
 * karşılığı saat, resmî tatilde çalışılan gün, eksik saat ve — maaş
 * girilmişse — yaklaşık tutarlar. Paylaş butonuyla sistem paylaşım menüsünü
 * açar; TL tutarları her seferinde sorularak eklenir.
 *
 * Kurallar (v1.1 Madde 7):
 * - Fazla mesai ile eksik saat mahsup edilmez; eksik saat için TL yoktur.
 * - Kesin bilgi "ücret karşılığı saat"tir; TL yalnızca yaklaşık gösterilir.
 */

import { useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Share,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScheduleStore } from '../../stores';
import { showDialog } from '../../stores/dialogStore';
import { useTheme } from '../../context';
import { formatDurationTR } from '../../utils/duration';
import {
  summarizeMonthPay,
  formatApproxTL,
  formatEquivalentHours,
  buildSummaryShareText,
} from '../../utils/overtimePay';
import { PressableScale } from '../ui';
import { MonthPicker, formatSummaryMonthLabel } from './MonthPicker';

interface SummarySheetProps {
  visible: boolean;
  onClose: () => void;
}

export function SummarySheet({ visible, onClose }: SummarySheetProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const plannedDays = useScheduleStore((state) => state.plannedDays);
  const shiftTypes = useScheduleStore((state) => state.shiftTypes);
  const settings = useScheduleStore((state) => state.settings);
  const summaryYear = useScheduleStore((state) => state.summaryYear);
  const summaryMonth = useScheduleStore((state) => state.summaryMonth);
  const resetSummaryToCurrentMonth = useScheduleStore(
    (state) => state.resetSummaryToCurrentMonth,
  );

  // Sheet her açıldığında "bugünün ayı"na sıfırlıyoruz. Session içinde
  // kullanıcı oklarla geziniyor olsa bile, modal kapanıp tekrar açılınca
  // varsayılan deneyim (içinde bulunulan ay) korunsun.
  useEffect(() => {
    if (visible) {
      resetSummaryToCurrentMonth();
    }
  }, [visible, resetSummaryToCurrentMonth]);

  const summary = useMemo(
    () =>
      summarizeMonthPay({
        plannedDays,
        shiftTypes,
        settings,
        year: summaryYear,
        month: summaryMonth,
      }),
    [plannedDays, shiftTypes, settings, summaryYear, summaryMonth],
  );

  const monthLabel = formatSummaryMonthLabel(summaryYear, summaryMonth);
  const hasSalary = summary.salary !== null;

  // Sistem navigation bar / home indicator için minimum güvenli boşluk.
  // Android üç-tuşlu çubukta insets.bottom 0 dönebildiği için ekstra
  // tampon ekliyoruz. iOS home indicator'da insets.bottom ~34 gelir.
  const MIN_ANDROID_GAP = 24;
  const safeBottomPadding = Math.max(
    insets.bottom + 16,
    Platform.OS === 'android' ? MIN_ANDROID_GAP : 16,
  );

  // Sheet içeriği büyürse (uzun ay isimleri vs) ekranı taşmasın.
  // Üstte sistem statusbar ve sayfa içeriği için makul bir tampon bırakıyoruz.
  const sheetMaxHeight = windowHeight - insets.top - 64;

  const shareText = async (includeAmounts: boolean) => {
    try {
      await Share.share({ message: buildSummaryShareText(monthLabel, summary, includeAmounts) });
    } catch (error) {
      if (__DEV__) {
        console.error('[SummarySheet] Share failed:', error);
      }
    }
  };

  const handleShare = () => {
    // Maaş girilmemişse paylaşılacak tutar yok — doğrudan paylaş.
    if (!hasSalary) {
      shareText(false);
      return;
    }
    showDialog({
      title: 'Tutarlar da eklensin mi?',
      message: 'Saatler her zaman paylaşılır.',
      buttons: [
        { text: 'Yalnızca saatler', onPress: () => shareText(false) },
        { text: 'Tutarlarla', onPress: () => shareText(true) },
        { text: 'Vazgeç', style: 'cancel' },
      ],
    });
  };

  const openOvertimeSettings = () => {
    onClose();
    router.push('/overtime-settings');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      // Android: pencere her cihazda sistem çubuklarının arkasına çizilsin;
      // alt boşluk aşağıda insets.bottom ile tutarlı hesaplanır (bazı
      // üreticilerde Modal'ın kendi davranışı cihaza göre değişiyordu).
      statusBarTranslucent
      navigationBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        {/* Backdrop tap closes; inner Pressable absorbs taps so sheet stays open */}
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, maxHeight: sheetMaxHeight },
          ]}
          onPress={() => {}}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: safeBottomPadding },
            ]}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <Text style={[styles.title, { color: colors.text }]}>
              Mesai Özeti
            </Text>

            {/* Ortak MonthPicker — Aylık Notlar sheet'i de aynısını kullanır. */}
            <MonthPicker />

            {/* Fazla mesai + oran kırılımı */}
            <View style={styles.row}>
              <View style={[styles.iconBox, { backgroundColor: '#10B98120' }]}>
                <Text style={styles.icon}>⏫</Text>
              </View>
              <View style={styles.rowText}>
                <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                  Toplam Fazla Mesai
                </Text>
                <Text style={[styles.rowValue, { color: colors.text }]}>
                  {formatDurationTR(summary.overtimeMinutes)}
                </Text>
                {summary.byRate.map((r) => (
                  <Text key={r.rate} style={[styles.subLine, { color: colors.textMuted }]}>
                    %{r.rate} ile {formatDurationTR(r.minutes)}
                  </Text>
                ))}
              </View>
            </View>

            {summary.overtimeMinutes > 0 && (
              <>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <View style={styles.row}>
                  <View style={[styles.iconBox, { backgroundColor: '#3B82F620' }]}>
                    <Text style={styles.icon}>🧮</Text>
                  </View>
                  <View style={styles.rowText}>
                    <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                      Ücret Karşılığı
                    </Text>
                    <Text style={[styles.rowValue, { color: colors.text }]}>
                      {formatEquivalentHours(summary.equivalentMinutes)}
                    </Text>
                    {hasSalary && summary.overtimePay !== null && (
                      <Text style={[styles.amountLine, { color: colors.primary }]}>
                        Tahmini tutar: {formatApproxTL(summary.overtimePay)}
                      </Text>
                    )}
                  </View>
                </View>
              </>
            )}

            {summary.holidayWorkDays > 0 && (
              <>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <View style={styles.row}>
                  <View style={[styles.iconBox, { backgroundColor: '#DC262620' }]}>
                    <Text style={styles.icon}>🇹🇷</Text>
                  </View>
                  <View style={styles.rowText}>
                    <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                      Resmî Tatilde Çalışma
                    </Text>
                    <Text style={[styles.rowValue, { color: colors.text }]}>
                      {summary.holidayWorkDays} gün
                    </Text>
                    {hasSalary && summary.holidayPay !== null && (
                      <Text style={[styles.amountLine, { color: colors.primary }]}>
                        Tahmini tutar: {formatApproxTL(summary.holidayPay)}
                      </Text>
                    )}
                  </View>
                </View>
              </>
            )}

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.row}>
              <View style={[styles.iconBox, { backgroundColor: '#F59E0B20' }]}>
                <Text style={styles.icon}>⏬</Text>
              </View>
              <View style={styles.rowText}>
                <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
                  Toplam Eksik Saat
                </Text>
                <Text style={[styles.rowValue, { color: colors.text }]}>
                  {formatDurationTR(summary.shortageMinutes)}
                </Text>
                <Text style={[styles.subLine, { color: colors.textMuted }]}>
                  Fazla mesaiden düşülmez
                </Text>
              </View>
            </View>

            {hasSalary ? (
              <Text style={[styles.disclaimer, { color: colors.textMuted }]}>
                Tutarlar net maaşınıza göre yaklaşıktır. Fazla mesaiden vergi
                kesildiği için bordronuzda biraz daha düşük çıkabilir.
              </Text>
            ) : (
              <Pressable onPress={openOvertimeSettings} accessibilityRole="link">
                <Text style={[styles.disclaimer, { color: colors.primary }]}>
                  Maaşınızı girerseniz yaklaşık tutar da gösterilir ›
                </Text>
              </Pressable>
            )}

            <View style={styles.actions}>
              <PressableScale
                style={[
                  styles.button,
                  styles.buttonSecondary,
                  { backgroundColor: colors.surfaceSecondary },
                ]}
                onPress={onClose}
                borderRadius={12}
                pressedScale={0.98}
              >
                <Text style={[styles.buttonText, { color: colors.text }]}>
                  Kapat
                </Text>
              </PressableScale>
              <PressableScale
                style={[styles.button, styles.buttonPrimary]}
                onPress={handleShare}
                borderRadius={12}
                pressedScale={0.98}
                rippleColor="rgba(255,255,255,0.22)"
              >
                <Text style={[styles.buttonText, styles.buttonTextPrimary]}>
                  📤 Paylaş
                </Text>
              </PressableScale>
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
  },
  scrollContent: {
    paddingHorizontal: 20,
    // paddingBottom dinamik olarak insets.bottom + 16 (Android min 24) ile
    // override edilir; buton grubu sistem nav bar ile çakışmasın diye.
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 14,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 20,
  },
  rowText: {
    flex: 1,
  },
  rowLabel: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 2,
  },
  rowValue: {
    fontSize: 18,
    fontWeight: '700',
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  subLine: {
    fontSize: 13,
    marginTop: 2,
  },
  amountLine: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 12,
    textAlign: 'center',
  },
  divider: {
    height: 1,
    opacity: 0.5,
    marginVertical: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSecondary: {
    // bg dynamic
  },
  buttonPrimary: {
    backgroundColor: '#3B82F6',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  buttonTextPrimary: {
    color: '#fff',
  },
});
