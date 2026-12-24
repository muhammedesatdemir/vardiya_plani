/**
 * Revise Range Screen
 *
 * Apply bulk changes to a date range.
 */

import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScheduleStore, selectActiveTemplate } from '../src/stores';
import { showDialog } from '../src/stores/dialogStore';
import { getMonthNameTR } from '../src/utils/turkish';
import { getDayCount, formatDateShortTR, parseISODate } from '../src/utils/date';
import { useTheme } from '../src/context';
import { PressableScale } from '../src/components/ui';
import { isOffCode } from '../src/constants/shifts';
import { getTemplateDisplayName, sortTemplatesForDisplay } from '../src/utils/templateDisplay';

type RevisionMode = 'single_shift' | 'from_template';

// Helper to format year-month-day to ISO string
function formatISODate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export default function ReviseScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const shiftTypes = useScheduleStore((state) => state.shiftTypes);
  const templates = useScheduleStore((state) => state.templates);
  const activeTemplate = useScheduleStore(selectActiveTemplate);
  const reviseRange = useScheduleStore((state) => state.reviseRange);

  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;

  // Selection state
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [mode, setMode] = useState<RevisionMode>('single_shift');
  const [selectedShiftCode, setSelectedShiftCode] = useState<string | null>(
    null
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    activeTemplate?.id ?? null
  );
  // Listede başa gelecek şablon ekran açılışında sabitlenir.
  const [firstTemplateId] = useState(activeTemplate?.id ?? null);
  const [overrideLocked, setOverrideLocked] = useState(false);
  const [overrideManual, setOverrideManual] = useState(true);

  // Calendar state for date selection
  const [viewYear, setViewYear] = useState(currentYear);
  const [viewMonth, setViewMonth] = useState(currentMonth);

  const daysInMonth = getDayCount(viewYear, viewMonth);
  const firstDayOfMonth = new Date(viewYear, viewMonth - 1, 1).getDay();
  // Adjust for Monday start (0 = Monday, 6 = Sunday)
  const startOffset = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;

  // Filter visible shifts - only show one Off option
  const visibleShiftTypes = shiftTypes.filter(
    (st) => !['OFF1', 'OFF2'].includes(st.code)
  );

  // Helper to display shift pattern nicely
  const getShiftPatternDisplay = (steps: string[]): string => {
    return steps.slice(0, 8).map(code => {
      if (isOffCode(code)) return 'Off';
      const shift = shiftTypes.find(s => s.code === code);
      return shift?.shortName ?? code;
    }).join(' → ');
  };

  const handleDateSelect = (day: number) => {
    const dateStr = formatISODate(viewYear, viewMonth, day);

    if (!startDate || (startDate && endDate)) {
      // Start new selection
      setStartDate(dateStr);
      setEndDate(null);
    } else {
      // Complete selection
      if (dateStr < startDate) {
        setEndDate(startDate);
        setStartDate(dateStr);
      } else {
        setEndDate(dateStr);
      }
    }
  };

  const isDateInRange = (day: number): boolean => {
    if (!startDate) return false;
    const dateStr = formatISODate(viewYear, viewMonth, day);
    if (!endDate) return dateStr === startDate;
    return dateStr >= startDate && dateStr <= endDate;
  };

  const isStartDate = (day: number): boolean => {
    if (!startDate) return false;
    return formatISODate(viewYear, viewMonth, day) === startDate;
  };

  const isEndDate = (day: number): boolean => {
    if (!endDate) return false;
    return formatISODate(viewYear, viewMonth, day) === endDate;
  };

  const navigateMonth = (delta: number) => {
    let newMonth = viewMonth + delta;
    let newYear = viewYear;
    if (newMonth < 1) {
      newMonth = 12;
      newYear -= 1;
    } else if (newMonth > 12) {
      newMonth = 1;
      newYear += 1;
    }
    setViewMonth(newMonth);
    setViewYear(newYear);
  };

  const handleCreateTemplate = () => {
    router.push('/templates/new');
  };

  const handleRevise = () => {
    if (!startDate || !endDate) {
      showDialog({ title: 'Eksik seçim', message: 'Lütfen bir tarih aralığı seçin.' });
      return;
    }

    if (mode === 'single_shift' && !selectedShiftCode) {
      showDialog({ title: 'Eksik seçim', message: 'Lütfen bir vardiya seçin.' });
      return;
    }

    if (mode === 'from_template' && !selectedTemplateId) {
      showDialog({ title: 'Eksik seçim', message: 'Lütfen bir şablon seçin.' });
      return;
    }

    const result = reviseRange({
      startDate,
      endDate,
      mode,
      shiftCode: mode === 'single_shift' ? selectedShiftCode! : undefined,
      templateId: mode === 'from_template' ? selectedTemplateId! : undefined,
      phaseOffset: 0,
      overrideLocked,
      overrideManual,
    });

    showDialog({
      title: 'Tamamlandı',
      message: `${result.revised} gün güncellendi${result.skipped > 0 ? `, ${result.skipped} gün atlandı` : ''}.`,
      tone: 'success',
      buttons: [{ text: 'Tamam', onPress: () => router.back() }],
    });
  };

  const formatSelectedRange = (): string => {
    if (!startDate) return 'Başlangıç ve bitiş gününe dokunun';
    const start = formatDateShortTR(parseISODate(startDate));
    if (!endDate) return `${start} → bitiş gününe dokunun`;
    if (endDate === startDate) return start;
    return `${start} → ${formatDateShortTR(parseISODate(endDate))}`;
  };

  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }];
  const sectionTitle = [styles.sectionTitle, { color: colors.textMuted }];
  const divider = { borderBottomColor: colors.borderLight };
  const selectedRow = { backgroundColor: colors.primaryLight };
  const canApply = !!startDate && !!endDate;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.contentContainer,
        { paddingBottom: Math.max(insets.bottom, 16) + 16 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Date Range Selection */}
      <Text style={sectionTitle}>Tarih Aralığı</Text>
      <View style={[...card, styles.calendarCard]}>
        <Text style={[styles.selectedRange, { color: colors.text }]}>{formatSelectedRange()}</Text>

        {/* Month Navigation */}
        <View style={styles.monthNav}>
          <PressableScale
            style={[styles.monthNavButton, { backgroundColor: colors.surfaceSecondary }]}
            onPress={() => navigateMonth(-1)}
            borderRadius={10}
            accessibilityLabel="Önceki ay"
          >
            <Text style={[styles.monthNavText, { color: colors.text }]}>‹</Text>
          </PressableScale>
          <Text style={[styles.monthNavTitle, { color: colors.text }]}>
            {getMonthNameTR(viewMonth)} {viewYear}
          </Text>
          <PressableScale
            style={[styles.monthNavButton, { backgroundColor: colors.surfaceSecondary }]}
            onPress={() => navigateMonth(1)}
            borderRadius={10}
            accessibilityLabel="Sonraki ay"
          >
            <Text style={[styles.monthNavText, { color: colors.text }]}>›</Text>
          </PressableScale>
        </View>

        {/* Day Headers */}
        <View style={styles.dayHeaders}>
          {['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((d) => (
            <Text key={d} style={[styles.dayHeader, { color: colors.textMuted }]}>
              {d}
            </Text>
          ))}
        </View>

        {/* Calendar Grid */}
        <View style={styles.calendarGrid}>
          {Array.from({ length: startOffset }).map((_, i) => (
            <View key={`empty-${i}`} style={styles.dayCell} />
          ))}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const inRange = isDateInRange(day);
            const isStart = isStartDate(day);
            const isEnd = isEndDate(day);

            return (
              <Pressable
                key={day}
                style={[
                  styles.dayCell,
                  inRange && selectedRow,
                  isStart && styles.dayCellStart,
                  isEnd && styles.dayCellEnd,
                ]}
                onPress={() => handleDateSelect(day)}
              >
                <Text
                  style={[
                    styles.dayText,
                    { color: colors.text },
                    inRange && styles.dayTextInRange,
                    (isStart || isEnd) && styles.dayTextStartEnd,
                  ]}
                >
                  {day}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Mode Selection */}
      <Text style={sectionTitle}>Değişiklik Türü</Text>
      <View style={card}>
        <Pressable
          style={[styles.row, styles.rowDivider, divider, mode === 'single_shift' && selectedRow]}
          onPress={() => setMode('single_shift')}
        >
          <Text style={[styles.rowLabel, { color: colors.text }]}>Tek vardiya ata</Text>
          {mode === 'single_shift' && <Text style={styles.checkmark}>✓</Text>}
        </Pressable>
        <Pressable
          style={[styles.row, mode === 'from_template' && selectedRow]}
          onPress={() => setMode('from_template')}
        >
          <Text style={[styles.rowLabel, { color: colors.text }]}>Şablondan oluştur</Text>
          {mode === 'from_template' && <Text style={styles.checkmark}>✓</Text>}
        </Pressable>
      </View>

      {/* Shift Selection (single_shift mode) */}
      {mode === 'single_shift' && (
        <>
          <Text style={sectionTitle}>Vardiya</Text>
          <View style={styles.shiftGrid}>
            {visibleShiftTypes.map((shift) => (
              <Pressable
                key={shift.id}
                style={[
                  styles.shiftCard,
                  { borderColor: shift.color, backgroundColor: colors.surface },
                  selectedShiftCode === shift.code && {
                    backgroundColor: shift.color,
                  },
                ]}
                onPress={() => setSelectedShiftCode(shift.code)}
              >
                <Text
                  style={[
                    styles.shiftCode,
                    { color: colors.text },
                    selectedShiftCode === shift.code && styles.shiftCodeSelected,
                  ]}
                >
                  {shift.shortName}
                </Text>
                <Text
                  style={[
                    styles.shiftName,
                    { color: colors.textMuted },
                    selectedShiftCode === shift.code && styles.shiftNameSelected,
                  ]}
                >
                  {shift.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}

      {/* Template Selection (from_template mode) */}
      {mode === 'from_template' && (
        <>
          <Text style={sectionTitle}>Şablon</Text>
          <View style={card}>
            {sortTemplatesForDisplay(templates, firstTemplateId).map((template) => (
              <Pressable
                key={template.id}
                style={[
                  styles.row,
                  styles.rowDivider,
                  divider,
                  selectedTemplateId === template.id && selectedRow,
                ]}
                onPress={() => setSelectedTemplateId(template.id)}
              >
                <View style={styles.templateInfo}>
                  <Text style={[styles.templateName, { color: colors.text }]}>
                    {getTemplateDisplayName(template)}
                  </Text>
                  <Text style={[styles.templateCycle, { color: colors.textMuted }]}>
                    {template.cycleLength} günlük döngü
                  </Text>
                  <Text style={[styles.templatePattern, { color: colors.textSecondary }]}>
                    {getShiftPatternDisplay(template.steps)}
                  </Text>
                </View>
                {selectedTemplateId === template.id && (
                  <Text style={styles.checkmark}>✓</Text>
                )}
              </Pressable>
            ))}

            {/* Add New Template Button */}
            <Pressable
              style={styles.row}
              onPress={handleCreateTemplate}
            >
              <Text style={styles.addTemplateText}>+ Yeni Şablon Oluştur</Text>
            </Pressable>
          </View>
        </>
      )}

      {/* Options */}
      <Text style={sectionTitle}>Seçenekler</Text>
      <View style={card}>
        <Pressable
          style={[styles.row, styles.rowDivider, divider]}
          onPress={() => setOverrideLocked(!overrideLocked)}
        >
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            Korunan (🛡️) günlerin üzerine yaz
          </Text>
          <View
            style={[styles.checkbox, overrideLocked && styles.checkboxChecked]}
          >
            {overrideLocked && <Text style={styles.checkboxCheck}>✓</Text>}
          </View>
        </Pressable>
        <Pressable
          style={styles.row}
          onPress={() => setOverrideManual(!overrideManual)}
        >
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            Elle düzenlenen günlerin üzerine yaz
          </Text>
          <View
            style={[styles.checkbox, overrideManual && styles.checkboxChecked]}
          >
            {overrideManual && <Text style={styles.checkboxCheck}>✓</Text>}
          </View>
        </Pressable>
      </View>

      {/* Warning */}
      <View style={[styles.warning, { backgroundColor: colors.warning }]}>
        <Text style={[styles.warningText, { color: colors.warningText }]}>
          Seçili aralıktaki vardiyalar{' '}
          {overrideLocked ? '' : '(korunan günler hariç) '}
          değiştirilecek. Notlar, fazla mesai, eksik saat ve görev kayıtları
          korunur.
        </Text>
      </View>

      {/* Actions */}
      <View style={styles.actions}>
        <PressableScale
          style={[styles.cancelButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => router.back()}
          borderRadius={14}
          pressedScale={0.98}
        >
          <Text style={[styles.cancelButtonText, { color: colors.textMuted }]}>İptal</Text>
        </PressableScale>
        <PressableScale
          style={[styles.reviseButton, !canApply && styles.reviseButtonDisabled]}
          onPress={handleRevise}
          disabled={!canApply}
          borderRadius={14}
          pressedScale={0.98}
          rippleColor="rgba(255,255,255,0.22)"
        >
          <Text style={styles.reviseButtonText}>Uygula</Text>
        </PressableScale>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 12,
    marginLeft: 4,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 24,
  },
  calendarCard: {
    padding: 12,
  },
  selectedRange: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 12,
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  monthNavButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthNavText: {
    fontSize: 20,
    fontWeight: '600',
  },
  monthNavTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  dayHeaders: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  dayHeader: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellStart: {
    backgroundColor: '#3B82F6',
    borderTopLeftRadius: 10,
    borderBottomLeftRadius: 10,
  },
  dayCellEnd: {
    backgroundColor: '#3B82F6',
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
  },
  dayText: {
    fontSize: 14,
  },
  dayTextInRange: {
    fontWeight: '700',
  },
  dayTextStartEnd: {
    color: '#fff',
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowDivider: {
    borderBottomWidth: 1,
  },
  rowLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  checkmark: {
    fontSize: 20,
    color: '#3B82F6',
    fontWeight: 'bold',
  },
  shiftGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 24,
  },
  shiftCard: {
    width: '31%',
    padding: 12,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
  },
  shiftCode: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  shiftCodeSelected: {
    color: '#fff',
  },
  shiftName: {
    fontSize: 12,
    marginTop: 4,
  },
  shiftNameSelected: {
    color: '#fff',
  },
  templateInfo: {
    flex: 1,
  },
  templateName: {
    fontSize: 15,
    fontWeight: '600',
  },
  templateCycle: {
    fontSize: 13,
    marginTop: 2,
  },
  templatePattern: {
    fontSize: 12,
    marginTop: 4,
  },
  addTemplateText: {
    fontSize: 15,
    color: '#3B82F6',
    fontWeight: '600',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#9CA3AF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  checkboxCheck: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  warning: {
    padding: 14,
    borderRadius: 12,
    marginBottom: 24,
  },
  warningText: {
    fontSize: 14,
  },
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
  reviseButton: {
    flex: 1.5,
    paddingVertical: 16,
    borderRadius: 14,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
  },
  reviseButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  reviseButtonText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#fff',
  },
});
