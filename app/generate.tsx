/**
 * Generate Month Screen - Modern & Premium
 *
 * Yeni plan oluşturma ekranı.
 * Hızlı, net, güçlü ve sade tasarım.
 */

import { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Platform,
  Modal,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScheduleStore, selectActiveTemplate } from '../src/stores';
import { PressableScale } from '../src/components/ui';
import { getMonthNameTR } from '../src/utils/turkish';
import { getCurrentYearMonth, getTodayISO } from '../src/utils/date';
import { useTheme } from '../src/context';
import { isOffCode } from '../src/constants/shifts';
import type { StartPoint } from '../src/services/schedulingEngine';
import type { ShiftType } from '../src/types';

type RangePreset = 'this_month' | 'next_3_months' | 'next_6_months' | 'until_year_end';

const SEGMENT_TRACK_PADDING = 4;
const SEGMENT_GAP = 2;

// Success modal state tipi
interface SuccessModalState {
  visible: boolean;
  generated: number;
  skipped: number;
}

// Şablon için kullanıcı dostu isim ve açıklama oluştur
function getTemplateDisplayInfo(
  template: { name: string; steps: string[]; cycleLength: number; isDefault?: boolean },
  shiftTypes: ShiftType[]
) {
  const { name, steps, cycleLength } = template;

  // İzin günü sayısını hesapla
  const offDays = steps.filter(code => isOffCode(code)).length;
  const workDays = cycleLength - offDays;

  // Adım kodundan okunur ad: izin günleri tek "İzin" olarak gruplanır.
  const getShiftName = (code: string): string => {
    if (isOffCode(code)) return 'İzin';
    const shift = shiftTypes.find(s => s.code === code);
    return shift?.name || code;
  };

  // Grupla ve say
  const groups: { name: string; count: number }[] = [];
  let currentShift = '';
  let currentCount = 0;

  for (const code of steps) {
    const shiftName = getShiftName(code);
    if (shiftName === currentShift) {
      currentCount++;
    } else {
      if (currentShift) {
        groups.push({ name: currentShift, count: currentCount });
      }
      currentShift = shiftName;
      currentCount = 1;
    }
  }
  if (currentShift) {
    groups.push({ name: currentShift, count: currentCount });
  }

  // Açıklama oluştur (örn: "2 izin → 2 sabah → 2 öğle → 2 gece")
  const description = groups
    .map(g => `${g.count} ${g.name.toLocaleLowerCase('tr-TR')}`)
    .join(' → ');

  // Kullanıcı dostu başlık
  const trimmed = name.trim();
  let friendlyName = trimmed;
  if (trimmed.startsWith('BYG-') || /^[A-Z]+-[A-Z0-9]+$/.test(trimmed)) {
    friendlyName = `Standart ${cycleLength} Gün Döngü`;
  } else if (!template.isDefault && trimmed.length < 2) {
    friendlyName = trimmed.length === 0 ? 'Özel Düzen' : `${trimmed} (Özel Düzen)`;
  }

  return {
    title: friendlyName,
    subtitle: `${cycleLength} günlük döngü • ${workDays} iş, ${offDays} izin`,
    pattern: description,
  };
}

// ============================================
// SUCCESS MODAL COMPONENT
// ============================================

interface SuccessModalProps {
  visible: boolean;
  generated: number;
  skipped: number;
  onClose: () => void;
}

function SuccessModal({ visible, generated, skipped, onClose }: SuccessModalProps) {
  const { colors } = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
    >
      <View style={successModalStyles.overlay}>
        <View style={[successModalStyles.container, { backgroundColor: colors.surface }]}>
          {/* Success Icon */}
          <View style={successModalStyles.iconContainer}>
            <LinearGradient
              colors={['#10B981', '#059669']}
              style={successModalStyles.iconGradient}
            >
              <Text style={successModalStyles.iconText}>✓</Text>
            </LinearGradient>
          </View>

          {/* Title */}
          <Text style={[successModalStyles.title, { color: colors.text }]}>
            Plan Hazır
          </Text>

          {/* Stats */}
          <View style={successModalStyles.statsContainer}>
            <View style={[successModalStyles.statBox, { backgroundColor: colors.surfaceSecondary }]}>
              <Text style={[successModalStyles.statNumber, { color: colors.primary }]}>
                {generated}
              </Text>
              <Text style={[successModalStyles.statLabel, { color: colors.textMuted }]}>
                gün oluşturuldu
              </Text>
            </View>

            {skipped > 0 && (
              <View style={[successModalStyles.statBox, { backgroundColor: colors.surfaceSecondary }]}>
                <Text style={[successModalStyles.statNumber, { color: '#F59E0B' }]}>
                  {skipped}
                </Text>
                <Text style={[successModalStyles.statLabel, { color: colors.textMuted }]}>
                  gün korundu
                </Text>
              </View>
            )}
          </View>

          {/* Action Button */}
          <PressableScale
            style={successModalStyles.button}
            onPress={onClose}
            rippleColor="rgba(255,255,255,0.2)"
            borderRadius={14}
          >
            <Text style={successModalStyles.buttonText}>Tamam</Text>
          </PressableScale>
        </View>
      </View>
    </Modal>
  );
}

const successModalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  container: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 24,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  iconContainer: {
    marginBottom: 20,
  },
  iconGradient: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: 'bold',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 20,
  },
  statsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
    width: '100%',
  },
  statBox: {
    flex: 1,
    padding: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    textAlign: 'center',
  },
  button: {
    width: '100%',
    paddingVertical: 16,
    borderRadius: 14,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#3B82F6',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '600',
  },
});

// ============================================
// MAIN COMPONENT
// ============================================

export default function GenerateScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const templates = useScheduleStore((state) => state.templates);
  const shiftTypes = useScheduleStore((state) => state.shiftTypes);
  const activeTemplate = useScheduleStore(selectActiveTemplate);
  const generateMonth = useScheduleStore((state) => state.generateMonth);
  const setActiveTemplate = useScheduleStore((state) => state.setActiveTemplate);

  const { year: currentYear, month: currentMonth } = getCurrentYearMonth();
  const today = getTodayISO();
  const todayDay = parseInt(today.split('-')[2] ?? '1', 10);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    activeTemplate?.id ?? null
  );

  // When the user creates a custom template from this screen (via the
  // "Kendi Düzenini Oluştur" CTA), navigation pushes templates/new and pops
  // back without unmounting Generate. The active template in the store is
  // now the new custom one, but our local selection still points at the
  // previous default. Sync to the active template whenever it changes from
  // under us, or when the previously selected template no longer exists.
  useEffect(() => {
    if (!activeTemplate?.id) return;

    const selectionIsStale =
      !selectedTemplateId ||
      !templates.some((t) => t.id === selectedTemplateId);

    if (selectionIsStale || selectedTemplateId !== activeTemplate.id) {
      setSelectedTemplateId(activeTemplate.id);
    }
    // We intentionally don't depend on selectedTemplateId here: that would
    // immediately re-sync after the user picks a different card on this
    // screen. We only want to follow store-driven changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTemplate?.id, templates]);

  const [startPoint, setStartPoint] = useState<StartPoint>('month_start');
  // "Bugünden" / "Hafta Başı" için başlangıç gününün döngüdeki yeri (0 tabanlı)
  const [startCycleIndex, setStartCycleIndex] = useState(0);
  const [rangePreset, setRangePreset] = useState<RangePreset>('this_month');
  const [preserveCustomDays, setPreserveCustomDays] = useState(true);
  const [rangeTrackWidth, setRangeTrackWidth] = useState(0);
  const [startTrackWidth, setStartTrackWidth] = useState(0);

  // Success modal state
  const [successModal, setSuccessModal] = useState<SuccessModalState>({
    visible: false,
    generated: 0,
    skipped: 0,
  });

  // Calculate months based on range preset
  const selectedMonths = useMemo(() => {
    const months: { year: number; month: number }[] = [];

    if (rangePreset === 'this_month') {
      months.push({ year: currentYear, month: currentMonth });
    } else if (rangePreset === 'next_3_months') {
      for (let i = 0; i < 3; i++) {
        let m = currentMonth + i;
        let y = currentYear;
        while (m > 12) {
          m -= 12;
          y += 1;
        }
        months.push({ year: y, month: m });
      }
    } else if (rangePreset === 'next_6_months') {
      for (let i = 0; i < 6; i++) {
        let m = currentMonth + i;
        let y = currentYear;
        while (m > 12) {
          m -= 12;
          y += 1;
        }
        months.push({ year: y, month: m });
      }
    } else if (rangePreset === 'until_year_end') {
      for (let m = currentMonth; m <= 12; m++) {
        months.push({ year: currentYear, month: m });
      }
    }

    return months;
  }, [rangePreset, currentYear, currentMonth]);

  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId) ?? null;

  // Şablon değişince döngü adımı seçimi başa döner (eski adım yeni şablonda
  // anlamsız olabilir).
  useEffect(() => {
    setStartCycleIndex(0);
  }, [selectedTemplateId]);

  const handleCreateTemplate = () => {
    router.push('/templates/new');
  };

  const handleGenerate = () => {
    if (!selectedTemplateId) {
      // Simple alert for validation errors only
      return;
    }

    if (selectedMonths.length === 0) {
      return;
    }

    // Set active template if different
    if (selectedTemplateId !== activeTemplate?.id) {
      setActiveTemplate(selectedTemplateId);
    }

    let totalGenerated = 0;
    let totalSkipped = 0;

    // Sort months chronologically
    const sortedMonths = [...selectedMonths].sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      return a.month - b.month;
    });

    sortedMonths.forEach(({ year, month }, index) => {
      // Başlangıç noktası yalnızca dönemin ilk ayına uygulanır; sonraki aylar
      // önceki ayın son gününden döngüyü sürdürür.
      const isFirstMonth = index === 0;
      const result = generateMonth(year, month, {
        preserveLocked: preserveCustomDays,
        preserveManual: preserveCustomDays,
        startPoint: isFirstMonth ? startPoint : 'month_start',
        todayDay,
        startCycleIndex,
      });
      totalGenerated += result.generated;
      totalSkipped += result.skipped;
    });

    // Success modal'ı göster
    setSuccessModal({
      visible: true,
      generated: totalGenerated,
      skipped: totalSkipped,
    });
  };

  const handleSuccessModalClose = () => {
    setSuccessModal({ visible: false, generated: 0, skipped: 0 });
    router.back();
  };

  // Dönem butonları için bilgi
  const rangeOptions: { key: RangePreset; label: string; subLabel?: string }[] = [
    { key: 'this_month', label: 'Bu Ay' },
    { key: 'next_3_months', label: '3 Ay' },
    { key: 'next_6_months', label: '6 Ay' },
    { key: 'until_year_end', label: 'Yıl Sonu' },
  ];
  const rangeSelectedIndex = rangeOptions.findIndex(o => o.key === rangePreset);

  // Başlangıç noktası seçenekleri (3 buton)
  const startOptions: { key: StartPoint; label: string; description: string }[] = [
    {
      key: 'month_start',
      label: 'Ay Başından',
      description: 'Önceki aydan devam eder'
    },
    {
      key: 'today',
      label: 'Bugünden',
      description: 'Bugünden itibaren doldurur'
    },
    {
      key: 'week_start',
      label: 'Hafta Başı',
      description: "Ayın ilk Pazartesi'sinden başlar; önceki günler önceki döngüden devam eder"
    },
  ];
  const showCycleStepPicker =
    (startPoint === 'today' || startPoint === 'week_start') && !!selectedTemplate;
  const startSelectedIndex = startOptions.findIndex(o => o.key === startPoint);

  return (
    <>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={[
          styles.contentContainer,
          { paddingBottom: Math.max(insets.bottom, 16) + 16 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ========== ŞABLON SEÇİMİ ========== */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            Vardiya Şablonu
          </Text>

          <View style={styles.templateGrid}>
            {templates.map((template) => {
              const isSelected = selectedTemplateId === template.id;
              const info = getTemplateDisplayInfo(template, shiftTypes);

              return (
                <PressableScale
                  key={template.id}
                  style={[
                    styles.templateCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: isSelected ? colors.primary : colors.border,
                      borderWidth: isSelected ? 2 : 1,
                    },
                    isSelected && styles.templateCardSelected,
                  ]}
                  onPress={() => setSelectedTemplateId(template.id)}
                  borderRadius={16}
                  pressedScale={0.98}
                >
                  {/* Seçili göstergesi */}
                  {isSelected && (
                    <View style={[styles.selectedBadge, { backgroundColor: colors.primary }]}>
                      <Text style={styles.selectedBadgeText}>✓</Text>
                    </View>
                  )}

                  <Text style={[
                    styles.templateTitle,
                    { color: colors.text },
                    isSelected && { color: colors.primary }
                  ]}>
                    {info.title}
                  </Text>

                  <Text style={[styles.templateSubtitle, { color: colors.textMuted }]}>
                    {info.subtitle}
                  </Text>

                  <View style={[styles.patternContainer, { backgroundColor: colors.surfaceSecondary }]}>
                    <Text style={[styles.templatePattern, { color: colors.textSecondary }]}>
                      {info.pattern}
                    </Text>
                  </View>
                </PressableScale>
              );
            })}
          </View>

          {/* Yeni Şablon Oluştur - Premium Hero Card */}
          <PressableScale
            style={styles.createTemplateCard}
            onPress={handleCreateTemplate}
            borderRadius={16}
            pressedScale={0.98}
            rippleColor="rgba(99, 102, 241, 0.14)"
          >
            <LinearGradient
              colors={isDark
                ? ['#1E3A5F', '#2D1B4E', '#1E3A5F']
                : ['#EEF2FF', '#F5F3FF', '#EFF6FF']
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.createTemplateGradient}
            >
              <View style={styles.createTemplateContent}>
                <LinearGradient
                  colors={['#3B82F6', '#8B5CF6']}
                  style={styles.createTemplateIcon}
                >
                  <Text style={styles.createTemplateIconText}>+</Text>
                </LinearGradient>
                <View style={styles.createTemplateText}>
                  <Text style={[
                    styles.createTemplateTitle,
                    { color: isDark ? '#93C5FD' : '#3B82F6' }
                  ]}>
                    Kendi Düzenini Oluştur
                  </Text>
                  <Text style={[
                    styles.createTemplateSubtitle,
                    { color: isDark ? '#A5B4FC' : '#6366F1' }
                  ]}>
                    Özel vardiya döngüsü tasarla
                  </Text>
                </View>
                <Text style={[
                  styles.createTemplateArrow,
                  { color: isDark ? '#93C5FD' : '#3B82F6' }
                ]}>
                  →
                </Text>
              </View>
            </LinearGradient>
          </PressableScale>
        </View>

        {/* ========== DÖNEM SEÇİMİ ========== */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            Dönem
          </Text>

          <View style={[styles.rangeCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View
              style={[styles.segmentTrack, { backgroundColor: colors.surfaceSecondary }]}
              onLayout={(e) => setRangeTrackWidth(e.nativeEvent.layout.width)}
            >
              {/* Single sliding indicator — tek kaynaktan yönetilen seçili background */}
              {rangeTrackWidth > 0 && rangeSelectedIndex >= 0 && (() => {
                const innerWidth = rangeTrackWidth - SEGMENT_TRACK_PADDING * 2;
                const totalGap = SEGMENT_GAP * (rangeOptions.length - 1);
                const itemWidth = (innerWidth - totalGap) / rangeOptions.length;
                const left = SEGMENT_TRACK_PADDING + rangeSelectedIndex * (itemWidth + SEGMENT_GAP);
                return (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.segmentIndicator,
                      {
                        backgroundColor: colors.primary,
                        width: itemWidth,
                        left,
                        borderRadius: 9,
                      },
                    ]}
                  />
                );
              })()}

              {rangeOptions.map((option) => {
                const isSelected = rangePreset === option.key;
                return (
                  <PressableScale
                    key={option.key}
                    style={styles.segmentItem}
                    onPress={() => setRangePreset(option.key)}
                    pressedScale={1}
                    pressedOpacity={1}
                    rippleColor={isSelected ? 'rgba(255,255,255,0.18)' : 'rgba(59,130,246,0.08)'}
                  >
                    <Text
                      style={[
                        styles.segmentItemText,
                        { color: isSelected ? '#FFFFFF' : colors.textSecondary },
                        isSelected && styles.segmentItemTextSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>

            {/* Dönem özeti */}
            <View style={[styles.rangeSummary, { borderTopColor: colors.borderLight }]}>
              <Text style={[styles.rangeSummaryText, { color: colors.textSecondary }]}>
                {(() => {
                  const first = selectedMonths[0];
                  const last = selectedMonths[selectedMonths.length - 1];
                  if (!first || !last) return 'Dönem seçilmedi';
                  if (first === last) {
                    return `${getMonthNameTR(first.month)} ${first.year}`;
                  }
                  return `${getMonthNameTR(first.month)} → ${getMonthNameTR(last.month)} ${last.year}`;
                })()}
              </Text>
              <Text style={[styles.rangeSummaryCount, { color: colors.primary }]}>
                {selectedMonths.length} ay
              </Text>
            </View>
          </View>
        </View>

        {/* ========== BAŞLANGIÇ NOKTASI ========== */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            Başlangıç Noktası
          </Text>

          <View style={[styles.startCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View
              style={[styles.segmentTrack, { backgroundColor: colors.surfaceSecondary }]}
              onLayout={(e) => setStartTrackWidth(e.nativeEvent.layout.width)}
            >
              {/* Single sliding indicator — tek kaynaktan yönetilen seçili background */}
              {startTrackWidth > 0 && startSelectedIndex >= 0 && (() => {
                const innerWidth = startTrackWidth - SEGMENT_TRACK_PADDING * 2;
                const totalGap = SEGMENT_GAP * (startOptions.length - 1);
                const itemWidth = (innerWidth - totalGap) / startOptions.length;
                const left = SEGMENT_TRACK_PADDING + startSelectedIndex * (itemWidth + SEGMENT_GAP);
                return (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.segmentIndicator,
                      {
                        backgroundColor: colors.primary,
                        width: itemWidth,
                        left,
                        borderRadius: 10,
                      },
                    ]}
                  />
                );
              })()}

              {startOptions.map((option) => {
                const isSelected = startPoint === option.key;
                return (
                  <PressableScale
                    key={option.key}
                    style={[styles.segmentItem, styles.segmentItemLarge]}
                    onPress={() => setStartPoint(option.key)}
                    pressedScale={1}
                    pressedOpacity={1}
                    rippleColor={isSelected ? 'rgba(255,255,255,0.2)' : 'rgba(59,130,246,0.08)'}
                  >
                    <Text
                      style={[
                        styles.segmentItemText,
                        { color: isSelected ? '#FFFFFF' : colors.textSecondary },
                        isSelected && styles.segmentItemTextSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>

            <Text style={[styles.startHint, { color: colors.textMuted }]}>
              {startOptions.find(o => o.key === startPoint)?.description}
            </Text>

            {/* Döngünün hangi gününden başlanacağı */}
            {showCycleStepPicker && selectedTemplate && (
              <View style={[styles.cycleStepBox, { borderTopColor: colors.borderLight }]}>
                <Text style={[styles.cycleStepTitle, { color: colors.text }]}>
                  {startPoint === 'today' ? 'Bugün' : 'Pazartesi'} döngünün kaçıncı günü?
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.cycleStepRow}
                >
                  {selectedTemplate.steps.map((code, i) => {
                    const isSel = i === startCycleIndex;
                    const st = shiftTypes.find((s) => s.code === code);
                    const label = isOffCode(code) ? 'İzin' : st?.shortName ?? code;
                    const a11yName = isOffCode(code) ? 'izin' : st?.name ?? code;
                    return (
                      <PressableScale
                        key={`${code}-${i}`}
                        style={[
                          styles.cycleStepChip,
                          {
                            backgroundColor: isSel ? colors.primary : colors.surfaceSecondary,
                            borderColor: isSel ? colors.primary : colors.border,
                          },
                        ]}
                        onPress={() => setStartCycleIndex(i)}
                        borderRadius={10}
                        pressedScale={0.96}
                        accessibilityLabel={`Döngünün ${i + 1}. günü, ${a11yName}`}
                      >
                        <Text style={[styles.cycleStepNumber, { color: isSel ? '#FFFFFF' : colors.text }]}>
                          {i + 1}
                        </Text>
                        <Text style={[styles.cycleStepShift, { color: isSel ? '#FFFFFF' : colors.textMuted }]}>
                          {label}
                        </Text>
                      </PressableScale>
                    );
                  })}
                </ScrollView>
              </View>
            )}
          </View>
        </View>

        {/* ========== SEÇENEKLER ========== */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            Koruma Seçenekleri
          </Text>

          <View style={[styles.optionsCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <PressableScale
              style={styles.optionRowSingle}
              onPress={() => setPreserveCustomDays(!preserveCustomDays)}
              borderRadius={16}
              pressedScale={0.99}
              pressedOpacity={0.96}
            >
              <View style={styles.optionContent}>
                <Text style={[styles.optionLabel, { color: colors.text }]}>
                  Özel ayarladığım günleri koru
                </Text>
                <Text style={[styles.optionDescription, { color: colors.textMuted }]}>
                  Elle değiştirdiğiniz veya sabitlediğiniz günler korunur
                </Text>
              </View>
              <View style={[
                styles.toggle,
                { backgroundColor: preserveCustomDays ? colors.primary : colors.surfaceSecondary }
              ]}>
                <View style={[
                  styles.toggleKnob,
                  preserveCustomDays && styles.toggleKnobActive
                ]} />
              </View>
            </PressableScale>
          </View>
        </View>

        {/* ========== UYARI ========== */}
        <View style={[styles.warningBox, { backgroundColor: colors.warning }]}>
          <Text style={[styles.warningIcon]}>⚠️</Text>
          <Text style={[styles.warningText, { color: colors.warningText }]}>
            Yeni plan, mevcut vardiyaların üzerine yazılır. Notlar ve mesai
            kayıtları korunur.
          </Text>
        </View>

        {/* ========== BUTONLAR ========== */}
        <View style={styles.actions}>
          <PressableScale
            style={[styles.cancelButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => router.back()}
            borderRadius={14}
            pressedScale={0.98}
          >
            <Text style={[styles.cancelButtonText, { color: colors.textMuted }]}>
              İptal
            </Text>
          </PressableScale>

          <PressableScale
            style={[
              styles.generateButton,
              !selectedTemplateId && styles.generateButtonDisabled
            ]}
            onPress={handleGenerate}
            disabled={!selectedTemplateId}
            borderRadius={14}
            pressedScale={0.98}
            rippleColor="rgba(255,255,255,0.22)"
          >
            <Text style={styles.generateButtonText}>
              {selectedMonths.length === 1 ? '1 Ay' : `${selectedMonths.length} Ay`} Oluştur
            </Text>
          </PressableScale>
        </View>
      </ScrollView>

      {/* Success Modal */}
      <SuccessModal
        visible={successModal.visible}
        generated={successModal.generated}
        skipped={successModal.skipped}
        onClose={handleSuccessModalClose}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },

  // Section
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 12,
    marginLeft: 4,
  },

  // Template Cards
  templateGrid: {
    gap: 12,
  },
  templateCard: {
    padding: 16,
    borderRadius: 16,
    position: 'relative',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  templateCardSelected: {
    ...Platform.select({
      ios: {
        shadowOpacity: 0.1,
        shadowRadius: 12,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  selectedBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedBadgeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  templateTitle: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 4,
  },
  templateSubtitle: {
    fontSize: 13,
    marginBottom: 12,
  },
  patternContainer: {
    padding: 10,
    borderRadius: 8,
  },
  templatePattern: {
    fontSize: 12,
    textAlign: 'center',
  },

  // Create Template Hero Card - Premium Design
  createTemplateCard: {
    marginTop: 12,
    borderRadius: 16,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#6366F1',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  createTemplateGradient: {
    padding: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.3)',
    borderRadius: 16,
  },
  createTemplateContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  createTemplateIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  createTemplateIconText: {
    fontSize: 26,
    fontWeight: '400',
    color: '#FFFFFF',
  },
  createTemplateText: {
    flex: 1,
  },
  createTemplateTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 3,
  },
  createTemplateSubtitle: {
    fontSize: 13,
    fontWeight: '500',
  },
  createTemplateArrow: {
    fontSize: 24,
    fontWeight: '300',
    marginLeft: 8,
  },

  // Range Selection
  rangeCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  // Segmented control (single-select group) — shared between Dönem & Başlangıç
  segmentTrack: {
    flexDirection: 'row',
    padding: SEGMENT_TRACK_PADDING,
    margin: 8,
    borderRadius: 12,
    gap: SEGMENT_GAP,
    overflow: 'hidden',
    position: 'relative',
  },
  segmentIndicator: {
    position: 'absolute',
    top: SEGMENT_TRACK_PADDING,
    bottom: SEGMENT_TRACK_PADDING,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    overflow: Platform.OS === 'android' ? 'hidden' : 'visible',
  },
  segmentItemLarge: {
    paddingVertical: 13,
    borderRadius: 10,
  },
  segmentItemText: {
    fontSize: 14,
    fontWeight: '600',
    includeFontPadding: false,
  },
  segmentItemTextSelected: {
    fontWeight: '700',
  },
  rangeSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  rangeSummaryText: {
    fontSize: 14,
  },
  rangeSummaryCount: {
    fontSize: 14,
    fontWeight: '600',
  },

  // Start Point
  startCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingBottom: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  startHint: {
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  cycleStepBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  cycleStepTitle: {
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  cycleStepRow: {
    paddingHorizontal: 12,
    gap: 8,
  },
  cycleStepChip: {
    minWidth: 48,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    overflow: Platform.OS === 'android' ? 'hidden' : 'visible',
  },
  cycleStepNumber: {
    fontSize: 15,
    fontWeight: '700',
  },
  cycleStepShift: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },

  // Options
  optionsCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  optionRowSingle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  optionContent: {
    flex: 1,
    marginRight: 12,
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '500',
    marginBottom: 2,
  },
  optionDescription: {
    fontSize: 12,
  },
  toggle: {
    width: 50,
    height: 30,
    borderRadius: 15,
    padding: 2,
    justifyContent: 'center',
  },
  toggleKnob: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  toggleKnobActive: {
    transform: [{ translateX: 20 }],
  },

  // Warning
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    marginBottom: 24,
  },
  warningIcon: {
    fontSize: 16,
    marginRight: 10,
  },
  warningText: {
    fontSize: 14,
    flex: 1,
  },

  // Actions
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  generateButton: {
    flex: 1.5,
    paddingVertical: 16,
    borderRadius: 14,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#3B82F6',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  generateButtonDisabled: {
    backgroundColor: '#9CA3AF',
    ...Platform.select({
      ios: {
        shadowOpacity: 0,
      },
      android: {
        elevation: 0,
      },
    }),
  },
  generateButtonText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
