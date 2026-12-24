/**
 * CalendarGrid Component
 *
 * Pixel-perfect 7-column grid with proper alignment.
 * Uses calculated cell sizes based on available width.
 * Weekday headers and day cells share the same width system.
 */

import { useState } from 'react';
import { View, Text, StyleSheet, Platform, ScrollView, useWindowDimensions } from 'react-native';
import { useTheme } from '../../context';
import { DayCell } from './DayCell';
import type { PlannedDay, ShiftType } from '../../types';

import { DENSE_MAX_FONT_SCALE } from '../../constants/typography';
/** Bunun altında hücre içeriği okunmaz; ay sığmazsa ızgara kaydırılır. */
const MIN_CELL_HEIGHT = 38;
/** Bunun altında boşluklar ve yazılar sıkılaştırılır. */
const COMPACT_CELL_HEIGHT = 52;

interface CalendarDayData {
  day: number | null;
  dateStr: string | null;
  plannedDay: PlannedDay | null;
  shiftType: ShiftType | null;
  isToday: boolean;
  isHoliday?: boolean;
}

interface CalendarGridProps {
  days: CalendarDayData[];
  selectedDate: string | null;
  onDayPress: (dateStr: string) => void;
}

// Turkish weekday abbreviations - with proper Turkish characters
const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

export function CalendarGrid({ days, selectedDate, onDayPress }: CalendarGridProps) {
  const { colors } = useTheme();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  // Ölçülen hücre yüksekliğine bağlanırsa ölçüm kendini besleyip titrer;
  // bu yüzden başlık boşluğu yalnızca ekran yüksekliğine göre seçilir.
  const shortScreen = screenHeight < 700;

  // Calculate cell size based on screen width
  // Grid padding: 12px each side = 24px total
  const gridPadding = 24;
  const availableWidth = screenWidth - gridPadding;
  const cellSize = Math.floor(availableWidth / 7);

  // Ayın tüm haftaları ekranda görünsün diye hücre yüksekliği kalan alana göre kısalır.
  const [areaHeight, setAreaHeight] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(0);
  const rows = Math.max(1, Math.ceil(days.length / 7));
  const idealHeight = cellSize * 1.15;
  // ayraç (1) + ızgara üst/alt boşluğu (12)
  const fitHeight = Math.floor((areaHeight - headerHeight - 13) / rows);
  const cellHeight = areaHeight && headerHeight
    ? Math.max(MIN_CELL_HEIGHT, Math.min(idealHeight, fitHeight))
    : idealHeight;
  const compact = cellHeight < COMPACT_CELL_HEIGHT;

  // En küçük hücreyle bile sığmayan ekranlarda ızgara kaydırılır; alttaki
  // "Ay Oluştur" çubuğunun arkasına girmez.
  return (
    <ScrollView
      style={styles.container}
      bounces={false}
      onLayout={(event) => setAreaHeight(event.nativeEvent.layout.height)}
    >
      {/* Weekday Headers - Perfectly aligned with grid */}
      <View
        style={[styles.weekdayRow, { paddingHorizontal: gridPadding / 2 }, shortScreen && styles.weekdayRowCompact]}
        onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
      >
        {WEEKDAYS.map((day, index) => {
          const isWeekend = index >= 5;
          return (
            <View key={day} style={[styles.weekdayCell, { width: cellSize }]}>
              <Text maxFontSizeMultiplier={DENSE_MAX_FONT_SCALE}
                style={[
                  styles.weekdayText,
                  { color: isWeekend ? colors.textMuted : colors.textSecondary },
                ]}
              >
                {day}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Subtle Separator */}
      <View style={[styles.separator, { backgroundColor: colors.border }]} />

      {/* Day Grid - Same padding as header for alignment */}
      {/* CRITICAL: Use unique keys to prevent slot reuse bugs across months */}
      <View style={[styles.grid, { paddingHorizontal: gridPadding / 2 }]}>
        {days.map((item, index) => {
          // Unique key: real dates use dateStr, empty cells use position index
          const cellKey = item.dateStr ?? `empty-${index}`;
          return (
            <DayCell
              key={cellKey}
              day={item.day}
              dateStr={item.dateStr}
              plannedDay={item.plannedDay}
              shiftType={item.shiftType}
              isToday={item.isToday}
              isSelected={item.dateStr === selectedDate}
              isHoliday={item.isHoliday}
              cellSize={cellSize}
              cellHeight={cellHeight}
              compact={compact}
              onPress={() => item.dateStr && onDayPress(item.dateStr)}
            />
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  weekdayRow: {
    flexDirection: 'row',
    paddingVertical: 12,
  },
  weekdayRowCompact: {
    paddingVertical: 6,
  },
  weekdayCell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  separator: {
    height: 1,
    marginHorizontal: 16,
    opacity: 0.4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingTop: 8,
    paddingBottom: 4,
  },
});
