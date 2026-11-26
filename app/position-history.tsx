/**
 * Görev Geçmişi (v1.1 Madde 8) — "O gün nerede çalıştım?"
 *
 * Görev + dönem seçilir → o görevde çalışılan günler, gün sayısı ve o
 * günlerin toplam fazla mesaisi. Elle işaretlenen (istisna) günler belirgin,
 * varsayılandan gelen günler soluk gösterilir.
 */

import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Share } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScheduleStore } from '../src/stores';
import { useTheme } from '../src/context';
import { PressableScale } from '../src/components/ui';
import { getMonthNameTR } from '../src/utils/turkish';
import {
  formatDateTR,
  getCurrentYearMonth,
  getFirstDayOfMonth,
  getLastDayOfMonth,
  getTodayISO,
  parseISODate,
} from '../src/utils/date';
import { formatDurationTR } from '../src/utils/duration';
import { getDefaultPositionAt, getPositionHistory } from '../src/utils/positions';

type Period = 'month' | 'last3' | 'all';

export default function PositionHistoryScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const positions = useScheduleStore((state) => state.positions);
  const plannedDays = useScheduleStore((state) => state.plannedDays);
  const shiftTypes = useScheduleStore((state) => state.shiftTypes);
  const settings = useScheduleStore((state) => state.settings);

  const history = settings.defaultPositionHistory;
  const today = getTodayISO();
  const current = getCurrentYearMonth();

  const [positionId, setPositionId] = useState<string | null>(
    getDefaultPositionAt(history, today) ?? positions.find((p) => !p.archived)?.id ?? positions[0]?.id ?? null,
  );
  const [period, setPeriod] = useState<Period>('month');
  const [year, setYear] = useState(current.year);
  const [month, setMonth] = useState(current.month);

  const shiftMonth = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setMonth(m);
    setYear(y);
  };

  const range = useMemo(() => {
    if (period === 'month') {
      return { start: getFirstDayOfMonth(year, month), end: getLastDayOfMonth(year, month), label: `${getMonthNameTR(month)} ${year}` };
    }
    if (period === 'last3') {
      let m = current.month - 2;
      let y = current.year;
      while (m < 1) {
        m += 12;
        y -= 1;
      }
      return { start: getFirstDayOfMonth(y, m), end: getLastDayOfMonth(current.year, current.month), label: 'Son 3 ay' };
    }
    return { start: '0000-01-01', end: '9999-12-31', label: 'Tüm kayıtlar' };
  }, [period, year, month, current.year, current.month]);

  const result = useMemo(
    () =>
      positionId
        ? getPositionHistory({
            plannedDays,
            shiftTypes,
            history,
            positionId,
            startDate: range.start,
            endDate: range.end,
          })
        : null,
    [plannedDays, shiftTypes, history, positionId, range.start, range.end],
  );

  const positionName = positions.find((p) => p.id === positionId)?.name ?? '';
  const shiftName = (code: string) => shiftTypes.find((s) => s.code === code)?.name ?? code;

  const handleShare = async () => {
    if (!result) return;
    const lines = [
      `${positionName} — ${range.label}`,
      `${result.dayCount} gün${result.overtimeMinutes > 0 ? ` · fazla mesai ${formatDurationTR(result.overtimeMinutes)}` : ''}`,
      '',
      ...result.rows.map((r) => `${formatDateTR(parseISODate(r.date))} · ${shiftName(r.shiftCode)}`),
    ];
    try {
      await Share.share({ message: lines.join('\n') });
    } catch (error) {
      if (__DEV__) console.error('[PositionHistory] Share failed:', error);
    }
  };

  if (positions.length === 0) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.empty, { color: colors.textMuted }]}>
          Önce Ayarlar → Görev / Bölümlerim'den görev ekleyin.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Görev seçimi */}
      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>GÖREV</Text>
      <View style={styles.chips}>
        {positions.map((p) => {
          const selected = p.id === positionId;
          return (
            <PressableScale
              key={p.id}
              style={[
                styles.chip,
                {
                  backgroundColor: selected ? colors.primary : colors.surface,
                  borderColor: selected ? colors.primary : colors.border,
                },
              ]}
              onPress={() => setPositionId(p.id)}
              borderRadius={10}
              pressedScale={0.96}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : p.archived ? colors.textMuted : colors.text }]}>
                {p.name}
                {p.archived ? ' (arşiv)' : ''}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      {/* Dönem seçimi */}
      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>DÖNEM</Text>
      <View style={[styles.segment, { backgroundColor: colors.surfaceSecondary }]}>
        {([
          ['month', 'Ay'],
          ['last3', 'Son 3 ay'],
          ['all', 'Tümü'],
        ] as const).map(([key, label]) => {
          const selected = period === key;
          return (
            <PressableScale
              key={key}
              style={[styles.segmentItem, selected && { backgroundColor: colors.surface }]}
              onPress={() => setPeriod(key)}
              borderRadius={8}
              pressedScale={0.97}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.segmentText, { color: selected ? colors.text : colors.textMuted }, selected && styles.bold]}>
                {label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      {period === 'month' && (
        <View style={styles.monthRow}>
          <PressableScale
            style={[styles.monthArrow, { backgroundColor: colors.surface }]}
            onPress={() => shiftMonth(-1)}
            borderRadius={10}
            accessibilityLabel="Önceki ay"
          >
            <Text style={[styles.monthArrowText, { color: colors.text }]}>‹</Text>
          </PressableScale>
          <Text style={[styles.monthText, { color: colors.text }]}>{range.label}</Text>
          <PressableScale
            style={[styles.monthArrow, { backgroundColor: colors.surface }]}
            onPress={() => shiftMonth(1)}
            borderRadius={10}
            accessibilityLabel="Sonraki ay"
          >
            <Text style={[styles.monthArrowText, { color: colors.text }]}>›</Text>
          </PressableScale>
        </View>
      )}

      {/* Sonuç */}
      {result && (
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.summaryMain, { color: colors.text }]}>
            {positionName}: {result.dayCount} gün
          </Text>
          <Text style={[styles.summarySub, { color: colors.textMuted }]}>
            {result.exceptionCount > 0 ? `${result.exceptionCount} gün elle işaretli · ` : ''}
            {result.overtimeMinutes > 0
              ? `fazla mesai ${formatDurationTR(result.overtimeMinutes)}`
              : 'fazla mesai yok'}
          </Text>

          {result.rows.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textMuted }]}>Bu dönemde kayıt yok.</Text>
          ) : (
            <View style={[styles.list, { borderTopColor: colors.border }]}>
              {result.rows.map((r) => {
                const isException = r.source === 'exception';
                return (
                  <View key={r.date} style={styles.listRow}>
                    <View style={styles.flex}>
                      <Text
                        style={[
                          styles.listDate,
                          { color: isException ? colors.text : colors.textMuted },
                          isException && styles.bold,
                        ]}
                      >
                        {formatDateTR(parseISODate(r.date))}
                      </Text>
                      <Text style={[styles.listSub, { color: colors.textMuted }]}>
                        {shiftName(r.shiftCode)}
                        {r.overtimeMinutes > 0 ? ` · +${formatDurationTR(r.overtimeMinutes)}` : ''}
                      </Text>
                    </View>
                    <Text style={[styles.badge, { color: isException ? colors.primary : colors.textMuted }]}>
                      {isException ? 'elle' : 'varsayılan'}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          {result.rows.length > 0 && (
            <PressableScale
              style={styles.shareButton}
              onPress={handleShare}
              borderRadius={12}
              pressedScale={0.98}
              rippleColor="rgba(255,255,255,0.22)"
            >
              <Text style={styles.shareText}>📤 Paylaş</Text>
            </PressableScale>
          )}
        </View>
      )}

      <Text style={[styles.footnote, { color: colors.textMuted }]}>
        "Varsayılan" günler, o tarihte geçerli olan varsayılan görevinizden
        gelir; "elle" günleri gün detayından siz işaretlediniz.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1 },
  center: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  content: { padding: 16 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginLeft: 4,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 20,
  },
  chip: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 15,
    fontWeight: '600',
  },
  segment: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    marginBottom: 12,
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
  bold: { fontWeight: '700' },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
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
  card: {
    borderRadius: 16,
    padding: 16,
    marginTop: 4,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  summaryMain: {
    fontSize: 18,
    fontWeight: '700',
  },
  summarySub: {
    fontSize: 13,
    marginTop: 4,
  },
  empty: {
    fontSize: 14,
    marginTop: 12,
    textAlign: 'center',
  },
  list: {
    marginTop: 12,
    borderTopWidth: 1,
    paddingTop: 4,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 8,
  },
  listDate: {
    fontSize: 14,
  },
  listSub: {
    fontSize: 12,
    marginTop: 2,
  },
  badge: {
    fontSize: 12,
    fontWeight: '600',
  },
  shareButton: {
    marginTop: 14,
    backgroundColor: '#3B82F6',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  shareText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  footnote: {
    fontSize: 12,
    lineHeight: 17,
    marginHorizontal: 4,
  },
});
