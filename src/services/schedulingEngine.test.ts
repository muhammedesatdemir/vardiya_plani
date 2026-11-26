/**
 * Scheduling Engine Tests
 *
 * CRITICAL: These tests must pass before ANY UI work begins.
 * The scheduling engine is the core of the application.
 */

import { describe, test, expect } from 'vitest';
import {
  generateDays,
  calculatePhaseForNewMonth,
  calculatePhaseForAlignment,
  reviseRange,
  previewGeneration,
  previewRevision,
  isOvernightShiftByTime,
  carryPersonalRecords,
  getFirstMondayOfMonth,
  planMonthSegments,
} from './schedulingEngine';
import type { PlannedDay, ProgramTemplate, ShiftType } from '../types';

// ============================================
// TEST DATA
// ============================================

const mockShiftTypes: ShiftType[] = [
  {
    id: 'shift_0715',
    code: '0715',
    name: 'Sabah',
    shortName: 'S',
    color: '#22C55E',
    startTime: '07:00',
    endTime: '15:00',
    isWorking: true,
    isOvernight: false,
    isEditable: true,
  },
  {
    id: 'shift_1523',
    code: '1523',
    name: 'Akşam',
    shortName: 'A',
    color: '#F97316',
    startTime: '15:00',
    endTime: '23:00',
    isWorking: true,
    isOvernight: false,
    isEditable: true,
  },
  {
    id: 'shift_2307',
    code: '2307',
    name: 'Gece',
    shortName: 'G',
    color: '#3B82F6',
    startTime: '23:00',
    endTime: '07:00',
    isWorking: true,
    isOvernight: true,
    isEditable: true,
  },
  {
    id: 'shift_off1',
    code: 'OFF1',
    name: 'İzin 1',
    shortName: 'İ1',
    color: '#9CA3AF',
    startTime: null,
    endTime: null,
    isWorking: false,
    isOvernight: false,
    isEditable: true,
  },
  {
    id: 'shift_off2',
    code: 'OFF2',
    name: 'İzin 2',
    shortName: 'İ2',
    color: '#6B7280',
    startTime: null,
    endTime: null,
    isWorking: false,
    isOvernight: false,
    isEditable: true,
  },
];

const mockTemplate: ProgramTemplate = {
  id: 'template_test',
  name: 'Test Template',
  cycleLength: 8,
  steps: ['OFF1', 'OFF2', '0715', '0715', '1523', '1523', '2307', '2307'],
  isActive: true,
  isDefault: false,
};

// ============================================
// GENERATE DAYS TESTS
// ============================================

describe('generateDays', () => {
  test('generates correct number of days', () => {
    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-08',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    expect(result).toHaveLength(8);
  });

  test('8-day cycle repeats correctly', () => {
    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-16',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    // First cycle
    expect(result[0]?.shiftCode).toBe('OFF1');
    expect(result[1]?.shiftCode).toBe('OFF2');
    expect(result[2]?.shiftCode).toBe('0715');
    expect(result[3]?.shiftCode).toBe('0715');
    expect(result[4]?.shiftCode).toBe('1523');
    expect(result[5]?.shiftCode).toBe('1523');
    expect(result[6]?.shiftCode).toBe('2307');
    expect(result[7]?.shiftCode).toBe('2307');

    // Second cycle starts
    expect(result[8]?.shiftCode).toBe('OFF1');
    expect(result[9]?.shiftCode).toBe('OFF2');
  });

  test('phase offset works correctly', () => {
    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-04',
        phaseOffset: 2, // Start from '0715'
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    expect(result[0]?.shiftCode).toBe('0715');
    expect(result[1]?.shiftCode).toBe('0715');
    expect(result[2]?.shiftCode).toBe('1523');
    expect(result[3]?.shiftCode).toBe('1523');
  });

  test('skips locked days', () => {
    const existingDays: Record<string, PlannedDay> = {
      '2026-03-02': {
        date: '2026-03-02',
        shiftCode: 'OFF1',
        isLocked: true,
        source: 'manual',
        templateId: null,
        note: null,
      },
    };

    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-03',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      existingDays,
      mockShiftTypes
    );

    // Should generate 2 days, skipping March 2
    expect(result).toHaveLength(2);
    expect(result.find((d) => d.date === '2026-03-02')).toBeUndefined();
  });

  test('skips manual days when preserveManual is true', () => {
    const existingDays: Record<string, PlannedDay> = {
      '2026-03-02': {
        date: '2026-03-02',
        shiftCode: 'OFF1',
        isLocked: false,
        source: 'manual',
        templateId: null,
        note: null,
      },
    };

    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-03',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      existingDays,
      mockShiftTypes
    );

    expect(result).toHaveLength(2);
    expect(result.find((d) => d.date === '2026-03-02')).toBeUndefined();
  });

  test('overwrites manual days when preserveManual is false', () => {
    const existingDays: Record<string, PlannedDay> = {
      '2026-03-02': {
        date: '2026-03-02',
        shiftCode: 'OFF1',
        isLocked: false,
        source: 'manual',
        templateId: null,
        note: null,
      },
    };

    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-03',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: false,
      },
      existingDays,
      mockShiftTypes
    );

    expect(result).toHaveLength(3);
    expect(result.find((d) => d.date === '2026-03-02')).toBeDefined();
  });

  test('sets correct source as generated', () => {
    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-01',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    expect(result[0]?.source).toBe('generated');
    expect(result[0]?.templateId).toBe(mockTemplate.id);
  });

  test('handles month end correctly (28, 30, 31 days)', () => {
    // March has 31 days
    const marchResult = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-31',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );
    expect(marchResult).toHaveLength(31);

    // April has 30 days
    const aprilResult = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-04-01',
        endDate: '2026-04-30',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );
    expect(aprilResult).toHaveLength(30);

    // February 2026 has 28 days (not a leap year)
    const febResult = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-02-01',
        endDate: '2026-02-28',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );
    expect(febResult).toHaveLength(28);
  });

  test('handles leap year February correctly (2028)', () => {
    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2028-02-01',
        endDate: '2028-02-29',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );
    expect(result).toHaveLength(29);
    expect(result[28]?.date).toBe('2028-02-29');
  });
});

// ============================================
// PHASE CALCULATION TESTS
// ============================================

describe('calculatePhaseForNewMonth', () => {
  test('returns 0 when no previous data', () => {
    const result = calculatePhaseForNewMonth(mockTemplate, null);
    expect(result).toBe(0);
  });

  test('calculates correct phase from OFF1 (index 0)', () => {
    const result = calculatePhaseForNewMonth(mockTemplate, 'OFF1');
    expect(result).toBe(1); // Next is OFF2 at index 1
  });

  test('calculates correct phase from OFF2 (index 1)', () => {
    const result = calculatePhaseForNewMonth(mockTemplate, 'OFF2');
    expect(result).toBe(2); // Next is 0715 at index 2
  });

  test('calculates correct phase from 2307 (last occurrence at index 7)', () => {
    // lastIndexOf finds last occurrence of '2307' which is at index 7
    // So next is index 0 (OFF1)
    const result = calculatePhaseForNewMonth(mockTemplate, '2307');
    expect(result).toBe(0); // Wraps to OFF1 at index 0
  });

  test('returns 0 when shift code not in template', () => {
    const result = calculatePhaseForNewMonth(mockTemplate, 'INVALID');
    expect(result).toBe(0);
  });

  test('November to December transition', () => {
    // If November ends with 2307, December should start with OFF1
    const novemberLastShift = '2307';
    const phase = calculatePhaseForNewMonth(mockTemplate, novemberLastShift);

    const decemberDays = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-12-01',
        endDate: '2026-12-01',
        phaseOffset: phase,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    expect(decemberDays[0]?.shiftCode).toBe('OFF1');
  });

  test('December to January transition (year change)', () => {
    // Year change should not affect cycle
    const decemberLastShift = '1523';
    const phase = calculatePhaseForNewMonth(mockTemplate, decemberLastShift);

    const januaryDays = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2027-01-01',
        endDate: '2027-01-01',
        phaseOffset: phase,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    // 1523 is at index 4 or 5, next should be 1523 (if at 4) or 2307 (if at 5)
    // Since we're using index 5 (second 1523), next is 2307
    expect(['1523', '2307']).toContain(januaryDays[0]?.shiftCode);
  });
});

describe('calculatePhaseForAlignment', () => {
  test('aligns first day to specified shift', () => {
    // We want March 1 to be Sabah (0715)
    const phase = calculatePhaseForAlignment(mockTemplate, '0715', 0);

    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-01',
        phaseOffset: phase,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    expect(result[0]?.shiftCode).toBe('0715');
  });

  test('aligns with offset from start', () => {
    // We want March 5 to be Gece (2307), March 1 is day 0, March 5 is day 4
    const phase = calculatePhaseForAlignment(mockTemplate, '2307', 4);

    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-05',
        phaseOffset: phase,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    expect(result[4]?.shiftCode).toBe('2307');
  });
});

// ============================================
// RANGE REVISION TESTS
// ============================================

describe('reviseRange', () => {
  test('fills range with single shift', () => {
    const result = reviseRange(
      {
        startDate: '2026-03-01',
        endDate: '2026-03-05',
        mode: 'single_shift',
        shiftCode: 'OFF1',
        overrideLocked: false,
        overrideManual: false,
      },
      {},
      [mockTemplate],
      mockShiftTypes
    );

    expect(result).toHaveLength(5);
    expect(result.every((d) => d.shiftCode === 'OFF1')).toBe(true);
    expect(result.every((d) => d.source === 'revised')).toBe(true);
  });

  test('regenerates from template', () => {
    const result = reviseRange(
      {
        startDate: '2026-03-01',
        endDate: '2026-03-08',
        mode: 'from_template',
        templateId: mockTemplate.id,
        phaseOffset: 0,
        overrideLocked: false,
        overrideManual: false,
      },
      {},
      [mockTemplate],
      mockShiftTypes
    );

    expect(result).toHaveLength(8);
    expect(result[0]?.shiftCode).toBe('OFF1');
    expect(result[1]?.shiftCode).toBe('OFF2');
  });

  test('skips locked days by default', () => {
    const existingDays: Record<string, PlannedDay> = {
      '2026-03-02': {
        date: '2026-03-02',
        shiftCode: '0715',
        isLocked: true,
        source: 'manual',
        templateId: null,
        note: null,
      },
    };

    const result = reviseRange(
      {
        startDate: '2026-03-01',
        endDate: '2026-03-03',
        mode: 'single_shift',
        shiftCode: 'OFF1',
        overrideLocked: false,
        overrideManual: false,
      },
      existingDays,
      [mockTemplate],
      mockShiftTypes
    );

    expect(result).toHaveLength(2);
    expect(result.find((d) => d.date === '2026-03-02')).toBeUndefined();
  });

  test('overrides locked days when overrideLocked is true', () => {
    const existingDays: Record<string, PlannedDay> = {
      '2026-03-02': {
        date: '2026-03-02',
        shiftCode: '0715',
        isLocked: true,
        source: 'generated', // Not manual, so overrideManual doesn't block it
        templateId: null,
        note: null,
      },
    };

    const result = reviseRange(
      {
        startDate: '2026-03-01',
        endDate: '2026-03-03',
        mode: 'single_shift',
        shiftCode: 'OFF1',
        overrideLocked: true,
        overrideManual: false,
      },
      existingDays,
      [mockTemplate],
      mockShiftTypes
    );

    expect(result).toHaveLength(3);
    expect(result.find((d) => d.date === '2026-03-02')).toBeDefined();
  });

  test('preserves existing notes', () => {
    const existingDays: Record<string, PlannedDay> = {
      '2026-03-01': {
        date: '2026-03-01',
        shiftCode: '0715',
        isLocked: false,
        source: 'generated',
        templateId: null,
        note: 'Important note',
      },
    };

    const result = reviseRange(
      {
        startDate: '2026-03-01',
        endDate: '2026-03-01',
        mode: 'single_shift',
        shiftCode: 'OFF1',
        overrideLocked: false,
        overrideManual: false,
      },
      existingDays,
      [mockTemplate],
      mockShiftTypes
    );

    expect(result[0]?.note).toBe('Important note');
  });

  test('preserves overtimeMinutes/shortageMinutes when overriding locked day (single_shift)', () => {
    const existingDays: Record<string, PlannedDay> = {
      '2026-03-02': {
        date: '2026-03-02',
        shiftCode: '0715',
        isLocked: true,
        source: 'manual',
        templateId: null,
        note: 'Kilitli gün',
        overtimeMinutes: 120,
        shortageMinutes: 30,
      },
    };

    const result = reviseRange(
      {
        startDate: '2026-03-01',
        endDate: '2026-03-03',
        mode: 'single_shift',
        shiftCode: 'OFF1',
        overrideLocked: true,
        overrideManual: true,
      },
      existingDays,
      [mockTemplate],
      mockShiftTypes
    );

    const revised = result.find((d) => d.date === '2026-03-02');
    expect(revised).toBeDefined();
    expect(revised?.overtimeMinutes).toBe(120);
    expect(revised?.shortageMinutes).toBe(30);
    // Diğer veriler de koruma altında olmalı (mevcut note davranışına paralel)
    expect(revised?.note).toBe('Kilitli gün');
  });

  test('preserves overtimeMinutes/shortageMinutes when overriding locked day (from_template)', () => {
    const existingDays: Record<string, PlannedDay> = {
      '2026-03-02': {
        date: '2026-03-02',
        shiftCode: '0715',
        isLocked: true,
        source: 'manual',
        templateId: null,
        note: null,
        overtimeMinutes: 90,
        shortageMinutes: 15,
      },
    };

    const result = reviseRange(
      {
        startDate: '2026-03-01',
        endDate: '2026-03-03',
        mode: 'from_template',
        templateId: mockTemplate.id,
        phaseOffset: 0,
        overrideLocked: true,
        overrideManual: true,
      },
      existingDays,
      [mockTemplate],
      mockShiftTypes
    );

    const revised = result.find((d) => d.date === '2026-03-02');
    expect(revised).toBeDefined();
    expect(revised?.overtimeMinutes).toBe(90);
    expect(revised?.shortageMinutes).toBe(15);
  });

  test('does not introduce overtimeMinutes/shortageMinutes when existing day has none', () => {
    const existingDays: Record<string, PlannedDay> = {
      '2026-03-01': {
        date: '2026-03-01',
        shiftCode: '0715',
        isLocked: false,
        source: 'generated',
        templateId: null,
        note: null,
        // overtimeMinutes ve shortageMinutes yok
      },
    };

    const result = reviseRange(
      {
        startDate: '2026-03-01',
        endDate: '2026-03-01',
        mode: 'single_shift',
        shiftCode: 'OFF1',
        overrideLocked: false,
        overrideManual: false,
      },
      existingDays,
      [mockTemplate],
      mockShiftTypes
    );

    expect(result[0]?.overtimeMinutes).toBeUndefined();
    expect(result[0]?.shortageMinutes).toBeUndefined();
  });
});

// ============================================
// PREVIEW TESTS
// ============================================

describe('previewGeneration', () => {
  test('counts locked and manual days correctly', () => {
    const existingDays: Record<string, PlannedDay> = {
      '2026-03-01': {
        date: '2026-03-01',
        shiftCode: 'OFF1',
        isLocked: true,
        source: 'manual',
        templateId: null,
        note: null,
      },
      '2026-03-02': {
        date: '2026-03-02',
        shiftCode: 'OFF1',
        isLocked: false,
        source: 'manual',
        templateId: null,
        note: null,
      },
      '2026-03-03': {
        date: '2026-03-03',
        shiftCode: 'OFF1',
        isLocked: false,
        source: 'generated',
        templateId: null,
        note: null,
      },
    };

    const preview = previewGeneration(
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-05',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      existingDays
    );

    expect(preview.totalDays).toBe(5);
    expect(preview.lockedDays).toBe(1);
    expect(preview.manualDays).toBe(1);
    expect(preview.daysToGenerate).toBe(3); // 5 - 1 locked - 1 manual
  });
});

// ============================================
// OVERNIGHT SHIFT TESTS
// ============================================

describe('isOvernightShiftByTime', () => {
  test('23:00-07:00 is overnight', () => {
    expect(isOvernightShiftByTime('23:00', '07:00')).toBe(true);
  });

  test('21:00-05:00 is overnight', () => {
    expect(isOvernightShiftByTime('21:00', '05:00')).toBe(true);
  });

  test('07:00-15:00 is not overnight', () => {
    expect(isOvernightShiftByTime('07:00', '15:00')).toBe(false);
  });

  test('15:00-23:00 is not overnight', () => {
    expect(isOvernightShiftByTime('15:00', '23:00')).toBe(false);
  });

  test('null times return false', () => {
    expect(isOvernightShiftByTime(null, null)).toBe(false);
    expect(isOvernightShiftByTime('23:00', null)).toBe(false);
    expect(isOvernightShiftByTime(null, '07:00')).toBe(false);
  });
});

describe('Overnight shift domain rule', () => {
  test('overnight shift is recorded on start date', () => {
    // When we generate March 12 with a night shift (2307),
    // the shift "belongs" to March 12 even though it ends March 13

    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-12',
        endDate: '2026-03-12',
        phaseOffset: 6, // Index 6 is '2307'
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    expect(result[0]?.date).toBe('2026-03-12');
    expect(result[0]?.shiftCode).toBe('2307');
    // The actual 23:00-07:00 shift crosses into March 13,
    // but the PlannedDay.date is March 12
  });

  test('month-end overnight shift stays in current month', () => {
    // March 31 night shift (23:00-07:00) ends April 1
    // But it belongs to March 31

    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-31',
        endDate: '2026-03-31',
        phaseOffset: 6, // Index 6 is '2307'
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    expect(result[0]?.date).toBe('2026-03-31');
    expect(result[0]?.shiftCode).toBe('2307');
  });

  test('year-end overnight shift stays in current year', () => {
    // December 31 night shift ends January 1 next year
    // But it belongs to December 31

    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-12-31',
        endDate: '2026-12-31',
        phaseOffset: 6,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    expect(result[0]?.date).toBe('2026-12-31');
    expect(result[0]?.shiftCode).toBe('2307');
  });
});

// ============================================
// EDGE CASES
// ============================================

describe('Edge Cases', () => {
  test('empty date range returns empty array', () => {
    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-05',
        endDate: '2026-03-01', // End before start
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    expect(result).toHaveLength(0);
  });

  test('single day range works', () => {
    const result = generateDays(
      mockTemplate,
      {
        templateId: mockTemplate.id,
        startDate: '2026-03-15',
        endDate: '2026-03-15',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    expect(result).toHaveLength(1);
    expect(result[0]?.date).toBe('2026-03-15');
  });

  test('invalid shift code in template is skipped', () => {
    const brokenTemplate: ProgramTemplate = {
      ...mockTemplate,
      steps: ['INVALID', '0715'],
      cycleLength: 2,
    };

    const result = generateDays(
      brokenTemplate,
      {
        templateId: brokenTemplate.id,
        startDate: '2026-03-01',
        endDate: '2026-03-02',
        phaseOffset: 0,
        preserveLocked: true,
        preserveManual: true,
      },
      {},
      mockShiftTypes
    );

    // Only the valid shift code is generated
    expect(result).toHaveLength(1);
    expect(result[0]?.shiftCode).toBe('0715');
  });
});

// ============================================
// KİŞİSEL KAYIT KORUMASI (v1.1 Madde 5)
// "Kişisel kayıtlar asla silinmez, vardiya serbestçe değişir."
// ============================================

describe('carryPersonalRecords', () => {
  const base: PlannedDay = {
    date: '2026-03-02',
    shiftCode: '0715',
    isLocked: false,
    source: 'manual',
    templateId: null,
    note: 'Makine bozuldu',
    overtimeMinutes: 90,
    shortageMinutes: 30,
    overtimeRate: 200,
    positionId: 'pos_utu_paket',
    customStartTime: '08:00',
    customEndTime: '16:00',
  };

  test('kayıt yoksa yalnızca note: null döner', () => {
    expect(carryPersonalRecords(undefined, '0715')).toEqual({ note: null });
  });

  test('vardiya aynıysa tüm kişisel kayıtlar ve özel saat korunur', () => {
    expect(carryPersonalRecords(base, '0715')).toEqual({
      note: 'Makine bozuldu',
      overtimeMinutes: 90,
      shortageMinutes: 30,
      overtimeRate: 200,
      positionId: 'pos_utu_paket',
      customStartTime: '08:00',
      customEndTime: '16:00',
    });
  });

  test('vardiya değişirse özel saat düşer, kişisel kayıtlar kalır', () => {
    const r = carryPersonalRecords(base, '1523');
    expect(r.customStartTime).toBeUndefined();
    expect(r.customEndTime).toBeUndefined();
    expect(r.note).toBe('Makine bozuldu');
    expect(r.overtimeMinutes).toBe(90);
    expect(r.positionId).toBe('pos_utu_paket');
  });

  test('olmayan alanları eklemez', () => {
    const r = carryPersonalRecords(
      { ...base, note: null, overtimeMinutes: undefined, shortageMinutes: undefined, overtimeRate: undefined, positionId: undefined, customStartTime: undefined, customEndTime: undefined },
      '0715',
    );
    expect(r).toEqual({ note: null });
  });
});

describe('generateDays: kişisel kayıt koruması', () => {
  const opts = {
    templateId: mockTemplate.id,
    startDate: '2026-03-01',
    endDate: '2026-03-03',
    phaseOffset: 0,
    preserveLocked: false,
    preserveManual: false,
  };

  test('koruma kapalıyken üzerine yazılan günde not ve mesai korunur', () => {
    const existing: Record<string, PlannedDay> = {
      '2026-03-03': {
        date: '2026-03-03',
        shiftCode: '1523',
        isLocked: true,
        source: 'manual',
        templateId: null,
        note: 'Ütü pakette çalıştım',
        overtimeMinutes: 120,
        shortageMinutes: 15,
        overtimeRate: 150,
        positionId: 'pos_1',
      },
    };
    const result = generateDays(mockTemplate, opts, existing, mockShiftTypes);
    const day = result.find((d) => d.date === '2026-03-03');
    expect(day?.shiftCode).toBe('0715'); // vardiya şablona göre değişti
    expect(day?.note).toBe('Ütü pakette çalıştım');
    expect(day?.overtimeMinutes).toBe(120);
    expect(day?.shortageMinutes).toBe(15);
    expect(day?.overtimeRate).toBe(150);
    expect(day?.positionId).toBe('pos_1');
    expect(day?.isLocked).toBe(false); // kilit otomatik konmaz
  });

  test('izin gününe dönen günde mesai kaydı silinmez', () => {
    const existing: Record<string, PlannedDay> = {
      '2026-03-01': {
        date: '2026-03-01',
        shiftCode: '0715',
        isLocked: false,
        source: 'generated',
        templateId: mockTemplate.id,
        note: null,
        overtimeMinutes: 180,
      },
    };
    const result = generateDays(mockTemplate, opts, existing, mockShiftTypes);
    const day = result.find((d) => d.date === '2026-03-01');
    expect(day?.shiftCode).toBe('OFF1');
    expect(day?.overtimeMinutes).toBe(180);
  });

  test('vardiya aynı kalırsa güne özel saat korunur, değişirse düşer', () => {
    const existing: Record<string, PlannedDay> = {
      '2026-03-03': {
        date: '2026-03-03', shiftCode: '0715', isLocked: false, source: 'generated',
        templateId: mockTemplate.id, note: null, customStartTime: '08:00', customEndTime: '16:00',
      },
      '2026-03-02': {
        date: '2026-03-02', shiftCode: '0715', isLocked: false, source: 'generated',
        templateId: mockTemplate.id, note: null, customStartTime: '08:00',
      },
    };
    const result = generateDays(mockTemplate, opts, existing, mockShiftTypes);
    expect(result.find((d) => d.date === '2026-03-03')?.customStartTime).toBe('08:00');
    expect(result.find((d) => d.date === '2026-03-03')?.customEndTime).toBe('16:00');
    // 2 Mart şablonda OFF2 → özel saat düşer
    expect(result.find((d) => d.date === '2026-03-02')?.customStartTime).toBeUndefined();
  });

  test('kaydı olmayan günde yeni alan eklenmez', () => {
    const result = generateDays(mockTemplate, opts, {}, mockShiftTypes);
    for (const d of result) {
      expect(d.note).toBeNull();
      expect(d.overtimeMinutes).toBeUndefined();
      expect(d.positionId).toBeUndefined();
      expect(d.customStartTime).toBeUndefined();
    }
  });
});

describe('reviseRange: kişisel kayıt koruması', () => {
  const existing: Record<string, PlannedDay> = {
    '2026-03-01': {
      date: '2026-03-01', shiftCode: '0715', isLocked: false, source: 'generated',
      templateId: null, note: 'n', overtimeRate: 200, positionId: 'p',
      customStartTime: '08:00', customEndTime: '16:00',
    },
  };

  test('single_shift: oran ve görev korunur; vardiya değişince özel saat düşer', () => {
    const result = reviseRange(
      { startDate: '2026-03-01', endDate: '2026-03-01', mode: 'single_shift', shiftCode: '1523', overrideLocked: false, overrideManual: false },
      existing, [mockTemplate], mockShiftTypes,
    );
    expect(result[0]?.overtimeRate).toBe(200);
    expect(result[0]?.positionId).toBe('p');
    expect(result[0]?.customStartTime).toBeUndefined();
  });

  test('single_shift: aynı vardiyada özel saat korunur', () => {
    const result = reviseRange(
      { startDate: '2026-03-01', endDate: '2026-03-01', mode: 'single_shift', shiftCode: '0715', overrideLocked: false, overrideManual: false },
      existing, [mockTemplate], mockShiftTypes,
    );
    expect(result[0]?.customStartTime).toBe('08:00');
    expect(result[0]?.customEndTime).toBe('16:00');
  });

  test('from_template: oran ve görev korunur', () => {
    const result = reviseRange(
      { startDate: '2026-03-01', endDate: '2026-03-01', mode: 'from_template', templateId: mockTemplate.id, phaseOffset: 0, overrideLocked: false, overrideManual: false },
      existing, [mockTemplate], mockShiftTypes,
    );
    expect(result[0]?.overtimeRate).toBe(200);
    expect(result[0]?.positionId).toBe('p');
  });
});

// ============================================
// BAŞLANGIÇ NOKTASI (v1.1 Madde 3)
// ============================================

describe('getFirstMondayOfMonth', () => {
  test('ayın 1\'i Pazartesi ise 1', () => {
    expect(getFirstMondayOfMonth(2026, 6)).toBe(1); // 1 Haziran 2026 Pazartesi
  });
  test('ayın 1\'i Pazar ise 2', () => {
    expect(getFirstMondayOfMonth(2026, 3)).toBe(2); // 1 Mart 2026 Pazar
  });
  test('ayın 1\'i Salı ise 7', () => {
    expect(getFirstMondayOfMonth(2026, 9)).toBe(7); // 1 Eylül 2026 Salı
  });
  test('her ay için sonuç Pazartesi', () => {
    for (let m = 1; m <= 12; m++) {
      const d = getFirstMondayOfMonth(2027, m);
      expect(new Date(2027, m - 1, d).getDay()).toBe(1);
      expect(d).toBeGreaterThanOrEqual(1);
      expect(d).toBeLessThanOrEqual(7);
    }
  });
});

describe('planMonthSegments', () => {
  const week: ProgramTemplate = {
    id: 'template_5_2', name: '5+2', cycleLength: 7,
    steps: ['0715', '0715', '0715', '0715', '0715', 'OFF1', 'OFF2'],
    isActive: true, isDefault: true,
  };

  test('month_start: tek parça, önceki aydan devam', () => {
    const prev: PlannedDay = {
      date: '2026-02-28', shiftCode: '0715', isLocked: false, source: 'generated',
      templateId: mockTemplate.id, note: null, cycleIndex: 3,
    };
    expect(planMonthSegments({ year: 2026, month: 3, template: mockTemplate, startPoint: 'month_start', prevDay: prev }))
      .toEqual([{ startDate: '2026-03-01', endDate: '2026-03-31', phaseOffset: 4 }]);
  });

  test('today: bugünden, seçilen döngü adımıyla', () => {
    expect(planMonthSegments({ year: 2026, month: 11, template: mockTemplate, startPoint: 'today', todayDay: 26, startCycleIndex: 5 }))
      .toEqual([{ startDate: '2026-11-26', endDate: '2026-11-30', phaseOffset: 5 }]);
  });

  test('today: adım seçilmezse 1. gün (index 0); taşan adım döngüye sarılır', () => {
    expect(planMonthSegments({ year: 2026, month: 11, template: mockTemplate, startPoint: 'today', todayDay: 26 })[0]?.phaseOffset).toBe(0);
    expect(planMonthSegments({ year: 2026, month: 11, template: mockTemplate, startPoint: 'today', todayDay: 26, startCycleIndex: 9 })[0]?.phaseOffset).toBe(1);
  });

  test('week_start: önceki veri yoksa ilk Pazartesi öncesi dokunulmaz', () => {
    // Eylül 2026: 1'i Salı → ilk Pazartesi 7
    expect(planMonthSegments({ year: 2026, month: 9, template: week, startPoint: 'week_start' }))
      .toEqual([{ startDate: '2026-09-07', endDate: '2026-09-30', phaseOffset: 0 }]);
  });

  test('week_start: önceki ay aynı şablonsa Pazartesi öncesi döngüden devam eder', () => {
    const prev: PlannedDay = {
      date: '2026-08-31', shiftCode: '0715', isLocked: false, source: 'generated',
      templateId: week.id, note: null, cycleIndex: 0, // 31 Ağustos Pazartesi
    };
    expect(planMonthSegments({ year: 2026, month: 9, template: week, startPoint: 'week_start', prevDay: prev }))
      .toEqual([
        { startDate: '2026-09-01', endDate: '2026-09-06', phaseOffset: 1 },
        { startDate: '2026-09-07', endDate: '2026-09-30', phaseOffset: 0 },
      ]);
  });

  test('week_start: önceki ay başka şablonsa Pazartesi öncesi dokunulmaz', () => {
    const prev: PlannedDay = {
      date: '2026-08-31', shiftCode: '0715', isLocked: false, source: 'generated',
      templateId: 'baska', note: null, cycleIndex: 4,
    };
    expect(planMonthSegments({ year: 2026, month: 9, template: week, startPoint: 'week_start', prevDay: prev }))
      .toHaveLength(1);
  });

  test('week_start: ayın 1\'i Pazartesi ise tek parça', () => {
    expect(planMonthSegments({ year: 2026, month: 6, template: week, startPoint: 'week_start' }))
      .toEqual([{ startDate: '2026-06-01', endDate: '2026-06-30', phaseOffset: 0 }]);
  });

  test('7 günlük şablon ay geçişinde Pazartesi hizasını korur', () => {
    // Eylül'ü hafta başından oluştur, Ekim'i ay başından devam ettir.
    const sep = planMonthSegments({ year: 2026, month: 9, template: week, startPoint: 'week_start' });
    const sepDays = generateDays(week, {
      templateId: week.id, startDate: sep[0]!.startDate, endDate: sep[0]!.endDate,
      phaseOffset: sep[0]!.phaseOffset, preserveLocked: true, preserveManual: true,
    }, {}, mockShiftTypes);
    const lastSep = sepDays[sepDays.length - 1]!;
    const oct = planMonthSegments({ year: 2026, month: 10, template: week, startPoint: 'month_start', prevDay: lastSep });
    const octDays = generateDays(week, {
      templateId: week.id, startDate: oct[0]!.startDate, endDate: oct[0]!.endDate,
      phaseOffset: oct[0]!.phaseOffset, preserveLocked: true, preserveManual: true,
    }, {}, mockShiftTypes);
    // Ekim'deki her Pazartesi döngünün 1. günü (index 0) olmalı
    for (const d of octDays) {
      const [y, m, dd] = d.date.split('-').map(Number);
      if (new Date(y!, m! - 1, dd!).getDay() === 1) expect(d.cycleIndex).toBe(0);
      if (new Date(y!, m! - 1, dd!).getDay() === 0) expect(d.shiftCode).toBe('OFF2');
    }
  });
});
