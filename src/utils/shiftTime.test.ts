import { describe, test, expect } from 'vitest';
import {
  isOvernightFromHM,
  isFullDayShift,
  getShiftDurationMinutes,
  getEffectiveShiftTime,
} from './shiftTime';
import { DEFAULT_SHIFT_TYPES } from '../constants/shifts';

describe('24 saatlik vardiya (başlangıç = bitiş)', () => {
  test('08:00–08:00 tam gün ve gece geçen sayılır', () => {
    expect(isFullDayShift('08:00', '08:00')).toBe(true);
    expect(isOvernightFromHM('08:00', '08:00')).toBe(true);
    expect(getShiftDurationMinutes('08:00', '08:00')).toBe(1440);
  });

  test('farklı saatler tam gün değildir', () => {
    expect(isFullDayShift('08:00', '20:00')).toBe(false);
    expect(isFullDayShift('8:00', '08:01')).toBe(false);
    expect(isFullDayShift(null, '08:00')).toBe(false);
  });

  test('format farkı olsa da aynı saat tam gün sayılır', () => {
    expect(isFullDayShift('8:00', '08:00')).toBe(true);
  });
});

describe('getShiftDurationMinutes', () => {
  test('gündüz vardiyası', () => {
    expect(getShiftDurationMinutes('07:00', '15:00')).toBe(480);
    expect(getShiftDurationMinutes('08:30', '17:30')).toBe(540);
  });
  test('gece geçen vardiya', () => {
    expect(getShiftDurationMinutes('23:00', '07:00')).toBe(480);
    expect(getShiftDurationMinutes('20:00', '08:00')).toBe(720);
  });
  test('geçersiz giriş 0', () => {
    expect(getShiftDurationMinutes('25:00', '07:00')).toBe(0);
    expect(getShiftDurationMinutes(null, null)).toBe(0);
  });
});

describe('Nöbet vardiya tipi', () => {
  const nobet = DEFAULT_SHIFT_TYPES.find((st) => st.code === '2424')!;
  test('varsayılan nöbet 24 saattir ve gece geçer', () => {
    expect(isFullDayShift(nobet.startTime, nobet.endTime)).toBe(true);
    expect(nobet.isOvernight).toBe(true);
  });
  test('güne özel 24 saatlik saat girilebilir', () => {
    const t = getEffectiveShiftTime(
      { date: '2026-12-01', shiftCode: '2424', isLocked: false, source: 'manual', templateId: null, note: null, customStartTime: '07:30', customEndTime: '07:30' },
      nobet,
    );
    expect(isFullDayShift(t.startTime, t.endTime)).toBe(true);
    expect(t.isCustom).toBe(true);
  });
});

test('tüm varsayılan vardiya tiplerinde isOvernight saatlerle tutarlı', () => {
  for (const st of DEFAULT_SHIFT_TYPES) {
    if (!st.startTime || !st.endTime) continue;
    expect(st.isOvernight).toBe(isOvernightFromHM(st.startTime, st.endTime));
  }
});
