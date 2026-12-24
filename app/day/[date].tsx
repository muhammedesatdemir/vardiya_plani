/**
 * Day Edit Screen
 *
 * Edit a single day's shift, time, note, and protection status.
 * Premium, user-friendly design with clear Turkish language.
 */

import { useRef, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
  Platform,
  KeyboardAvoidingView,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useScheduleStore, selectActiveTemplate } from '../../src/stores';
import { isOffCode } from '../../src/constants/shifts';
import { formatDateTR, parseISODate, isValidISODate } from '../../src/utils/date';
import { getHolidayName, isFullDayHoliday } from '../../src/constants/holidays';
import { normalizeCustomTime } from '../../src/utils/shiftTime';
import { hmToMinutes, minutesToHM } from '../../src/utils/duration';
import { getDefaultOvertimeRate, isValidRate } from '../../src/utils/overtimePay';
import { getDefaultPositionAt } from '../../src/utils/positions';
import { useTheme } from '../../src/context';
import { TimeInput, normalizeTimeString, RateSelector } from '../../src/components/ui';
import type { PlannedDay } from '../../src/types';

export default function DayEditScreen() {
  const { date: rawDate } = useLocalSearchParams<{ date: string }>();
  // Validate ISO format — parseISODate throws on invalid input which would
  // crash the screen if a malformed path param is ever passed.
  const date = rawDate && isValidISODate(rawDate) ? rawDate : null;
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);

  const plannedDays = useScheduleStore((state) => state.plannedDays);
  const shiftTypes = useScheduleStore((state) => state.shiftTypes);
  const setPlannedDay = useScheduleStore((state) => state.setPlannedDay);
  const deleteDay = useScheduleStore((state) => state.deleteDay);
  const activeTemplate = useScheduleStore(selectActiveTemplate);
  const settings = useScheduleStore((state) => state.settings);
  const positions = useScheduleStore((state) => state.positions);
  const [showAllShifts, setShowAllShifts] = useState(false);

  const existingDay = date ? plannedDays[date] : null;

  // Form state
  const [selectedShiftCode, setSelectedShiftCode] = useState<string | null>(
    existingDay?.shiftCode ?? null
  );
  const [isProtected, setIsProtected] = useState(existingDay?.isLocked ?? false);
  const [note, setNote] = useState(existingDay?.note ?? '');
  const [customStartTime, setCustomStartTime] = useState(existingDay?.customStartTime ?? '');
  const [customEndTime, setCustomEndTime] = useState(existingDay?.customEndTime ?? '');

  // Fazla mesai ve eksik saat — saat ve dakika ayrı tutulur. Yokluk = boş string.
  const initialOvertime = minutesToHM(existingDay?.overtimeMinutes ?? 0);
  const initialShortage = minutesToHM(existingDay?.shortageMinutes ?? 0);
  const [overtimeHours, setOvertimeHours] = useState(
    existingDay?.overtimeMinutes ? String(initialOvertime.h) : ''
  );
  const [overtimeMinutesStr, setOvertimeMinutesStr] = useState(
    existingDay?.overtimeMinutes ? String(initialOvertime.m) : ''
  );
  const [shortageHours, setShortageHours] = useState(
    existingDay?.shortageMinutes ? String(initialShortage.h) : ''
  );
  const [shortageMinutesStr, setShortageMinutesStr] = useState(
    existingDay?.shortageMinutes ? String(initialShortage.m) : ''
  );

  // Fazla mesai oranı — günde kayıtlıysa o, yoksa ayardaki varsayılan.
  // Kaydedilirken her zaman güne yazılır; böylece varsayılan sonradan
  // değişse de geçmiş günlerin oranı değişmez.
  const defaultRate = getDefaultOvertimeRate(settings);
  // Görev: yalnızca istisna günler kaydedilir; boşsa o tarihteki varsayılan geçerli.
  const [positionException, setPositionException] = useState<string | null>(
    existingDay?.positionId ?? null
  );

  const savedRate = existingDay?.overtimeRate;
  const [overtimeRate, setOvertimeRate] = useState<number>(
    isValidRate(savedRate) ? savedRate : defaultRate
  );

  // Get selected shift type details
  const selectedShiftType = useMemo(() => {
    return shiftTypes.find((st) => st.code === selectedShiftCode) ?? null;
  }, [shiftTypes, selectedShiftCode]);

  // Tek bir "Off" seçeneği gösterilir (OFF1/OFF2 iç varyantlardır).
  // Liste kısa kalsın diye önce aktif şablondaki vardiyalar + İzin + bu günün
  // vardiyası gösterilir; diğerleri "Diğer vardiyalar" altında açılır.
  const { primaryShiftTypes, otherShiftTypes } = useMemo(() => {
    const all = shiftTypes.filter((st) => !['OFF1', 'OFF2'].includes(st.code));
    if (!activeTemplate) return { primaryShiftTypes: all, otherShiftTypes: [] };
    const templateCodes = new Set(activeTemplate.steps);
    const isPrimary = (code: string) =>
      isOffCode(code) || templateCodes.has(code) || code === existingDay?.shiftCode;
    return {
      primaryShiftTypes: all.filter((st) => isPrimary(st.code)),
      otherShiftTypes: all.filter((st) => !isPrimary(st.code)),
    };
  }, [shiftTypes, activeTemplate, existingDay?.shiftCode]);
  const selectedIsInOthers = otherShiftTypes.some((st) => st.code === selectedShiftCode);
  const visibleShiftTypes =
    showAllShifts || selectedIsInOthers
      ? [...primaryShiftTypes, ...otherShiftTypes]
      : primaryShiftTypes;

  // Parse date for display
  const dateObj = date ? parseISODate(date) : new Date();
  const formattedDate = date ? formatDateTR(dateObj) : '';
  const dayName = new Intl.DateTimeFormat('tr-TR', { weekday: 'long' }).format(dateObj);
  const holidayName = date ? getHolidayName(date) : null;

  // Get existing shift type for summary
  const existingShiftType = existingDay
    ? shiftTypes.find((st) => st.code === existingDay.shiftCode)
    : null;

  if (!date) {
    return (
      <View style={[styles.container, styles.errorContainer, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.text }]}>Geçersiz tarih</Text>
        <Pressable
          style={({ pressed }) => [
            styles.cancelButton,
            { backgroundColor: colors.surface, borderColor: colors.border },
            pressed && styles.buttonPressed,
          ]}
          onPress={() => router.back()}
        >
          <Text style={[styles.cancelButtonText, { color: colors.textSecondary }]}>
            Geri
          </Text>
        </Pressable>
      </View>
    );
  }

  const handleSave = () => {
    if (!selectedShiftCode) {
      if (existingDay) {
        deleteDay(date);
      }
      router.back();
      return;
    }

    // Custom times come from TimeInput as "HH:mm" (or a partial like "07:"
    // while mid-edit). Run them through normalizeTimeString first so partial
    // or invalid entries are discarded (→ falls back to the shift default),
    // then normalizeCustomTime drops anything equal to the default.
    const normalizedStart = normalizeCustomTime(
      normalizeTimeString(customStartTime) ?? '',
      selectedShiftType?.startTime ?? null
    );
    const normalizedEnd = normalizeCustomTime(
      normalizeTimeString(customEndTime) ?? '',
      selectedShiftType?.endTime ?? null
    );

    // Preserve cycleIndex and templateId if the shift code did not change —
    // this keeps month-to-month phase continuity correct when only the note
    // or custom times are edited.
    const shiftUnchanged =
      !!existingDay && existingDay.shiftCode === selectedShiftCode;

    // Fazla mesai ve eksik saat kişisel kayıttır: vardiya izne dönse bile
    // silinmez (kullanıcı o gün gerçekten çalışmış olabilir). Kullanıcı
    // alanı kendisi temizlerse kayıt kalkar. 0 dakika kaydedilmez.
    const overtimeTotal = hmToMinutes(Number(overtimeHours), Number(overtimeMinutesStr));
    const shortageTotal = hmToMinutes(Number(shortageHours), Number(shortageMinutesStr));

    const newDay: PlannedDay = {
      date,
      shiftCode: selectedShiftCode,
      isLocked: isProtected,
      source: 'manual',
      templateId: shiftUnchanged && existingDay ? existingDay.templateId : null,
      note: note.trim() || null,
      customStartTime: normalizedStart,
      customEndTime: normalizedEnd,
      ...(shiftUnchanged && existingDay && existingDay.cycleIndex !== undefined
        ? { cycleIndex: existingDay.cycleIndex }
        : {}),
      ...(overtimeTotal > 0 ? { overtimeMinutes: overtimeTotal } : {}),
      ...(overtimeTotal > 0
        ? { overtimeRate: isValidRate(overtimeRate) ? overtimeRate : defaultRate }
        : {}),
      ...(shortageTotal > 0 ? { shortageMinutes: shortageTotal } : {}),
      ...(positionException ? { positionId: positionException } : {}),
    };

    setPlannedDay(newDay);
    router.back();
  };

  const handleClear = () => {
    const clear = () => {
      deleteDay(date);
      router.back();
    };
    const message = 'Bu günün vardiyası, notu ve mesai kayıtları silinecek.';
    if (Platform.OS === 'web') {
      if (window.confirm(message)) clear();
      return;
    }
    Alert.alert('Günü temizle?', message, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: clear },
    ]);
  };

  const handleShiftSelect = (code: string) => {
    setSelectedShiftCode(code);
    // Güne özel saat eski vardiyaya aittir → sıfırlanır. Fazla mesai / eksik
    // saat kişisel kayıttır → korunur (yanlış vardiya düzeltilirken
    // girilen süre kaybolmasın).
    setCustomStartTime('');
    setCustomEndTime('');
  };

  // İzin gününde süre kartları yalnızca kayıtlı bir süre varsa görünür
  // (ör. plan yeniden oluşturulunca çalışma günü izne döndüyse).
  const hasSavedDurations = !!(existingDay?.overtimeMinutes || existingDay?.shortageMinutes);
  const showDurationCards = !!selectedShiftType && (selectedShiftType.isWorking || hasSavedDurations);
  const hasOvertimeInput = hmToMinutes(Number(overtimeHours), Number(overtimeMinutesStr)) > 0;
  const isHolidayFull = isFullDayHoliday(date);

  // Görev seçici: aktif görevler + (arşivlenmiş olsa da) bu günün istisnası.
  const defaultPositionId = getDefaultPositionAt(settings.defaultPositionHistory, date);
  const dayPositions = positions.filter((p) => !p.archived || p.id === positionException);
  const selectedPositionId = positionException ?? defaultPositionId;
  const handlePositionSelect = (id: string) => {
    if (id === defaultPositionId) {
      setPositionException(null); // varsayılana dönüş → istisna kaydı kalkar
    } else if (id === positionException) {
      setPositionException(null); // seçili istisnaya tekrar dokunma → kaldır
    } else {
      setPositionException(id);
    }
  };

  // Modal presentation pushes content below a translucent header on iOS, so
  // we need a vertical offset equal to the safe-area top + header height to
  // keep the focused input fully visible above the keyboard.
  const keyboardOffset = Platform.OS === 'ios' ? insets.top + 44 : 0;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={keyboardOffset}
    >
      <ScrollView
        ref={scrollRef}
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {/* Day Summary Card */}
        <View style={[styles.summaryCard, { backgroundColor: colors.surface }]}>
          <View style={styles.summaryMain}>
            <Text style={[styles.summaryDate, { color: colors.text }]}>
              {formattedDate}
            </Text>
            <Text style={[styles.summaryDay, { color: colors.textSecondary }]}>
              {dayName}
            </Text>
            {holidayName && (
              <Text style={styles.summaryHoliday}>
                🇹🇷 Resmi Tatil — {holidayName}
              </Text>
            )}
          </View>
          {existingShiftType && (
            <View style={[styles.summaryBadge, { backgroundColor: existingShiftType.color }]}>
              <Text style={styles.summaryBadgeText}>{existingShiftType.name}</Text>
            </View>
          )}
          {existingDay?.isLocked && (
            <Text style={styles.summaryProtectedIcon}>🛡️</Text>
          )}
        </View>

        {/* Shift Selection */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          Vardiya Seçin
        </Text>
        <View style={styles.shiftGrid}>
          {visibleShiftTypes.map((st) => {
            const isSelected = selectedShiftCode === st.code;
            return (
              <Pressable
                key={st.id}
                style={({ pressed }) => [
                  styles.shiftCard,
                  { backgroundColor: st.color },
                  isSelected && styles.shiftCardSelected,
                  pressed && styles.shiftCardPressed,
                ]}
                onPress={() => handleShiftSelect(st.code)}
              >
                <View style={styles.shiftCardContent}>
                  <Text style={styles.shiftName}>{st.name}</Text>
                  {st.startTime && st.endTime && (
                    <Text style={styles.shiftTime}>
                      {st.startTime} – {st.endTime}
                    </Text>
                  )}
                  {!st.isWorking && (
                    <Text style={styles.shiftOffLabel}>İzin günü</Text>
                  )}
                </View>
                {isSelected && (
                  <View style={styles.checkContainer}>
                    <Text style={styles.checkIcon}>✓</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
          {otherShiftTypes.length > 0 && !selectedIsInOthers && (
            <Pressable
              style={({ pressed }) => [styles.moreShiftsButton, pressed && { opacity: 0.7 }]}
              onPress={() => setShowAllShifts((v) => !v)}
              accessibilityRole="button"
            >
              <Text style={[styles.moreShiftsText, { color: colors.primary }]}>
                {showAllShifts
                  ? 'Daha az göster'
                  : `Diğer vardiyalar (${otherShiftTypes.length})`}
              </Text>
            </Pressable>
          )}
        </View>

        {/* Time Editor - Only for working shifts */}
        {selectedShiftType?.isWorking && (
          <View style={[styles.timeSection, { backgroundColor: colors.surface }]}>
            <View style={styles.timeSectionHeader}>
              <Text style={[styles.timeSectionTitle, { color: colors.text }]}>
                Bu Güne Özel Saat
              </Text>
              <Text style={[styles.timeSectionHint, { color: colors.textMuted }]}>
                Sadece bu gün için geçerli
              </Text>
            </View>
            <View style={styles.timeInputs}>
              <View style={styles.timeInputGroup}>
                <Text style={[styles.timeLabel, { color: colors.textSecondary }]}>
                  Başlangıç
                </Text>
                <TimeInput
                  value={customStartTime}
                  onChangeValue={setCustomStartTime}
                  accentColor={selectedShiftType.color}
                  colors={colors}
                  placeholderHours={
                    selectedShiftType.startTime?.slice(0, 2) ?? '00'
                  }
                  placeholderMinutes={
                    selectedShiftType.startTime?.slice(3, 5) ?? '00'
                  }
                />
              </View>
              <Text style={[styles.timeSeparator, { color: colors.textMuted }]}>–</Text>
              <View style={styles.timeInputGroup}>
                <Text style={[styles.timeLabel, { color: colors.textSecondary }]}>
                  Bitiş
                </Text>
                <TimeInput
                  value={customEndTime}
                  onChangeValue={setCustomEndTime}
                  accentColor={selectedShiftType.color}
                  colors={colors}
                  placeholderHours={
                    selectedShiftType.endTime?.slice(0, 2) ?? '00'
                  }
                  placeholderMinutes={
                    selectedShiftType.endTime?.slice(3, 5) ?? '00'
                  }
                />
              </View>
            </View>
            {(customStartTime || customEndTime) && (
              <Pressable
                style={styles.resetTimesButton}
                onPress={() => {
                  setCustomStartTime('');
                  setCustomEndTime('');
                }}
              >
                <Text style={[styles.resetTimesText, { color: colors.primary }]}>
                  Varsayılana döndür
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Görev / Bölüm — yalnızca çalışma vardiyasında ve görev tanımlıysa */}
        {selectedShiftType?.isWorking && dayPositions.length > 0 && (
          <View style={[styles.rateCard, styles.positionCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.rateTitle, { color: colors.text }]}>Görev / Bölüm</Text>
            <View style={styles.positionChips}>
              {dayPositions.map((p) => {
                const selected = p.id === selectedPositionId;
                const isDefault = p.id === defaultPositionId;
                return (
                  <Pressable
                    key={p.id}
                    style={({ pressed }) => [
                      styles.positionChip,
                      {
                        backgroundColor: selected ? colors.primary : colors.surfaceSecondary,
                        borderColor: selected ? colors.primary : colors.border,
                      },
                      pressed && { opacity: 0.8 },
                    ]}
                    onPress={() => handlePositionSelect(p.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.positionChipText, { color: selected ? '#FFFFFF' : colors.text }]}>
                      {p.name}
                      {isDefault ? ' (varsayılan)' : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {positionException && (
              <Text style={[styles.rateHint, { color: colors.textMuted }]}>
                Bu gün için özel olarak işaretlendi.
              </Text>
            )}
          </View>
        )}

        {/* Fazla Mesai & Eksik Saat — çalışma vardiyalarında; izin gününde
            yalnızca kayıtlı süre varsa (kayıt silinmesin diye) */}
        {showDurationCards && (
          <>
            {!selectedShiftType?.isWorking && (
              <Text style={[styles.offDayDurationNote, { color: colors.textSecondary }]}>
                Bu günde kayıtlı fazla mesai / eksik saat var. Kayıt korunur ve
                Mesai Özeti'nde sayılır; istemiyorsanız alanları temizleyin.
              </Text>
            )}
            <DurationCard
              title="Fazla Mesai"
              icon="⏫"
              accentColor="#10B981"
              hours={overtimeHours}
              minutes={overtimeMinutesStr}
              onHoursChange={setOvertimeHours}
              onMinutesChange={setOvertimeMinutesStr}
              colors={colors}
            />
            {hasOvertimeInput && (
              <View style={[styles.rateCard, { backgroundColor: colors.surface }]}>
                <Text style={[styles.rateTitle, { color: colors.text }]}>Mesai oranı</Text>
                <RateSelector
                  value={overtimeRate}
                  onChange={setOvertimeRate}
                  colors={colors}
                  suggestedRate={isHolidayFull ? 200 : undefined}
                />
                {isHolidayFull && overtimeRate !== 200 && (
                  <Text style={[styles.rateHint, { color: colors.textMuted }]}>
                    Bugün resmî tatil — işyerinizde %200 uygulanıyorsa seçin.
                  </Text>
                )}
              </View>
            )}
            <DurationCard
              title="Eksik Saat"
              icon="⏬"
              accentColor="#F59E0B"
              hours={shortageHours}
              minutes={shortageMinutesStr}
              onHoursChange={setShortageHours}
              onMinutesChange={setShortageMinutesStr}
              colors={colors}
            />
          </>
        )}

        {/* Protection Toggle */}
        <Pressable
          style={[styles.protectRow, { backgroundColor: colors.surface }]}
          onPress={() => setIsProtected(!isProtected)}
        >
          <View style={styles.protectInfo}>
            <View style={styles.protectHeader}>
              <Text style={styles.protectIcon}>🛡️</Text>
              <Text style={[styles.protectLabel, { color: colors.text }]}>
                Bu Günü Koru
              </Text>
            </View>
            <Text style={[styles.protectHint, { color: colors.textMuted }]}>
              Plan oluştururken bu gün otomatik değişmesin
            </Text>
          </View>
          <View style={[styles.toggle, isProtected && styles.toggleActive]}>
            <View style={[styles.toggleKnob, isProtected && styles.toggleKnobActive]} />
          </View>
        </Pressable>

        {/* Note Section */}
        <View style={[styles.noteSection, { backgroundColor: colors.surface }]}>
          <Text style={[styles.noteSectionTitle, { color: colors.text }]}>
            📝 Not
          </Text>
          <TextInput
            style={[
              styles.noteInput,
              { backgroundColor: colors.surfaceSecondary, color: colors.text },
            ]}
            value={note}
            onChangeText={setNote}
            placeholder="Bugüne özel not ekle..."
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            onFocus={() => {
              // Note input sits near the bottom of the form. Scroll the
              // form so the field stays visible above the keyboard.
              setTimeout(() => {
                scrollRef.current?.scrollToEnd({ animated: true });
              }, 200);
            }}
          />
          <Text style={[styles.noteHint, { color: colors.textMuted }]}>
            Örn: İzin değişti, nöbet kaydırıldı...
          </Text>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <Pressable
            style={({ pressed }) => [
              styles.cancelButton,
              { backgroundColor: colors.surface, borderColor: colors.border },
              pressed && styles.buttonPressed,
            ]}
            onPress={() => router.back()}
          >
            <Text style={[styles.cancelButtonText, { color: colors.textSecondary }]}>
              İptal
            </Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [
              styles.saveButton,
              pressed && styles.buttonPressed,
            ]}
            onPress={handleSave}
          >
            <Text style={styles.saveButtonText}>Kaydet</Text>
          </Pressable>
        </View>

        {/* Clear Day Option */}
        {existingDay && (
          <Pressable
            style={({ pressed }) => [
              styles.clearButton,
              pressed && { opacity: 0.7 },
            ]}
            onPress={handleClear}
          >
            <Text style={styles.clearButtonText}>Günü Temizle</Text>
          </Pressable>
        )}

        {/* Bottom spacing */}
        {/* Alt sistem çubuğu (3 tuşlu gezinmede ~48dp) son butonların üstüne binmesin */}
        <View style={[styles.bottomSpacer, { height: 20 + insets.bottom }]} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ----------------------------------------------------------------------------
// DurationCard — saat/dakika girişi için kart bileşeni
// (Fazla Mesai ve Eksik Saat tarafından kullanılır)
// ----------------------------------------------------------------------------

interface DurationCardProps {
  title: string;
  icon: string;
  accentColor: string;
  hours: string;
  minutes: string;
  onHoursChange: (v: string) => void;
  onMinutesChange: (v: string) => void;
  colors: ReturnType<typeof useTheme>['colors'];
}

function DurationCard({
  title,
  icon,
  accentColor,
  hours,
  minutes,
  onHoursChange,
  onMinutesChange,
  colors,
}: DurationCardProps) {
  // Saat: rakam, en fazla 3 hane (sıkı sınır yok ama 999 saat kafi)
  const handleHours = (v: string) => {
    const cleaned = v.replace(/[^0-9]/g, '').slice(0, 3);
    onHoursChange(cleaned);
  };
  // Dakika: rakam, 0-59 ile sınırla
  const handleMinutes = (v: string) => {
    const cleaned = v.replace(/[^0-9]/g, '').slice(0, 2);
    if (cleaned === '') {
      onMinutesChange('');
      return;
    }
    const n = Number(cleaned);
    onMinutesChange(String(Math.min(59, n)));
  };

  const hasValue = hours !== '' || minutes !== '';

  return (
    <View style={[styles.durationCard, { backgroundColor: colors.surface }]}>
      <View style={styles.durationHeader}>
        <View style={[styles.durationIconBox, { backgroundColor: accentColor + '20' }]}>
          <Text style={styles.durationIcon}>{icon}</Text>
        </View>
        <Text style={[styles.durationTitle, { color: colors.text }]}>{title}</Text>
      </View>
      <View style={styles.durationInputs}>
        <View style={styles.durationInputGroup}>
          <Text style={[styles.durationLabel, { color: colors.textSecondary }]}>
            Saat
          </Text>
          <View
            style={[
              styles.durationInputBox,
              { backgroundColor: colors.surfaceSecondary },
            ]}
          >
            <TextInput
              style={[styles.durationInput, { color: colors.text }]}
              value={hours}
              onChangeText={handleHours}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={3}
              textAlign="center"
              textAlignVertical="center"
              selectTextOnFocus
              underlineColorAndroid="transparent"
            />
          </View>
        </View>
        <View style={styles.durationInputGroup}>
          <Text style={[styles.durationLabel, { color: colors.textSecondary }]}>
            Dakika
          </Text>
          <View
            style={[
              styles.durationInputBox,
              { backgroundColor: colors.surfaceSecondary },
            ]}
          >
            <TextInput
              style={[styles.durationInput, { color: colors.text }]}
              value={minutes}
              onChangeText={handleMinutes}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={2}
              textAlign="center"
              textAlignVertical="center"
              selectTextOnFocus
              underlineColorAndroid="transparent"
            />
          </View>
        </View>
        {hasValue && (
          <Pressable
            style={styles.durationResetButton}
            onPress={() => {
              onHoursChange('');
              onMinutesChange('');
            }}
            hitSlop={8}
          >
            <Text style={[styles.durationResetText, { color: colors.primary }]}>
              Sıfırla
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  errorContainer: {
    padding: 16,
    gap: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
  },

  // Summary Card
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  summaryMain: {
    flex: 1,
  },
  summaryDate: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 2,
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  summaryDay: {
    fontSize: 14,
    fontWeight: '500',
    textTransform: 'capitalize',
  },
  summaryHoliday: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  summaryBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginRight: 8,
  },
  summaryBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fff',
  },
  summaryProtectedIcon: {
    fontSize: 18,
  },

  // Section Title
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 12,
    marginLeft: 4,
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },

  // Shift Grid
  shiftGrid: {
    gap: 10,
    marginBottom: 20,
  },
  shiftCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  shiftCardSelected: {
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.9)',
    shadowOpacity: 0.2,
    elevation: 5,
  },
  shiftCardPressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.9,
  },
  shiftCardContent: {
    flex: 1,
  },
  shiftName: {
    fontSize: 17,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 2,
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  shiftTime: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '500',
  },
  shiftOffLabel: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '500',
  },
  moreShiftsButton: {
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  moreShiftsText: {
    fontSize: 14,
    fontWeight: '600',
  },
  checkContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkIcon: {
    fontSize: 16,
    color: '#fff',
    fontWeight: 'bold',
  },

  // Time Section
  timeSection: {
    padding: 16,
    borderRadius: 14,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  timeSectionHeader: {
    marginBottom: 12,
  },
  timeSectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  timeSectionHint: {
    fontSize: 12,
  },
  timeInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  timeInputGroup: {
    flex: 1,
  },
  timeLabel: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 6,
  },
  timeSeparator: {
    fontSize: 18,
    fontWeight: '500',
    // Offsets the label height above each TimeInput box so the dash lines
    // up with the input fields rather than the labels.
    marginTop: 40,
  },
  resetTimesButton: {
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  resetTimesText: {
    fontSize: 13,
    fontWeight: '500',
  },

  // Protection Toggle
  protectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 14,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  protectInfo: {
    flex: 1,
  },
  protectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  protectIcon: {
    fontSize: 16,
  },
  protectLabel: {
    fontSize: 15,
    fontWeight: '600',
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  protectHint: {
    fontSize: 12,
    marginLeft: 22,
  },
  toggle: {
    width: 52,
    height: 32,
    backgroundColor: '#E5E7EB',
    borderRadius: 16,
    padding: 2,
    justifyContent: 'center',
  },
  toggleActive: {
    backgroundColor: '#3B82F6',
  },
  toggleKnob: {
    width: 28,
    height: 28,
    backgroundColor: '#fff',
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
  toggleKnobActive: {
    transform: [{ translateX: 20 }],
  },

  // Note Section
  noteSection: {
    padding: 16,
    borderRadius: 14,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  noteSectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 10,
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  noteInput: {
    padding: 12,
    borderRadius: 10,
    fontSize: 15,
    minHeight: 80,
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif' },
    }),
  },
  noteHint: {
    fontSize: 11,
    marginTop: 8,
    fontStyle: 'italic',
  },

  // Actions
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  cancelButton: {
    flex: 1,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  saveButton: {
    flex: 1.2,
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  buttonPressed: {
    transform: [{ scale: 0.97 }],
    opacity: 0.9,
  },

  // Clear Button
  clearButton: {
    padding: 14,
    alignItems: 'center',
  },
  clearButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#EF4444',
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif' },
    }),
  },

  rateCard: {
    padding: 16,
    borderRadius: 14,
    marginTop: -6,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  positionCard: {
    marginTop: 0,
  },
  positionChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  positionChip: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  positionChipText: {
    fontSize: 15,
    fontWeight: '600',
  },
  rateTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
  },
  rateHint: {
    fontSize: 12,
    marginTop: 8,
  },
  offDayDurationNote: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
    marginHorizontal: 4,
  },

  // Duration Card (Fazla Mesai / Eksik Saat)
  durationCard: {
    padding: 16,
    borderRadius: 14,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  durationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  durationIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  durationIcon: {
    fontSize: 16,
  },
  durationTitle: {
    fontSize: 15,
    fontWeight: '600',
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  durationInputs: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
  },
  durationInputGroup: {
    flex: 1,
  },
  durationLabel: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 6,
  },
  // Outer pressable-sized box owns padding + background.
  // The inner TextInput only renders text/cursor — that keeps the cursor
  // visually centered on Android, where padding on the TextInput itself
  // can shift the caret toward the right edge.
  durationInputBox: {
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'stretch',
    justifyContent: 'center',
  },
  durationInput: {
    fontSize: 16,
    fontWeight: '600',
    padding: 0,
    margin: 0,
    textAlign: 'center',
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium', includeFontPadding: false },
    }),
  },
  durationResetButton: {
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  durationResetText: {
    fontSize: 13,
    fontWeight: '500',
  },

  // Bottom Spacer
  bottomSpacer: {
    height: 20,
  },
});
