import { describe, test, expect } from 'vitest';
import {
  resolveOvertimeRate,
  getDefaultOvertimeRate,
  getSalaryForMonth,
  upsertSalaryEntry,
  removeSalaryEntry,
  hourlyWage,
  dailyWage,
  summarizeMonthPay,
  roundApproxTL,
  formatApproxTL,
  formatThousands,
  formatEquivalentHours,
  parseAmountInput,
  isValidRate,
  buildSummaryShareText,
} from './overtimePay';
import { DEFAULT_SHIFT_TYPES } from '../constants/shifts';
import type { PlannedDay, SalaryEntry } from '../types';

function day(date: string, partial: Partial<PlannedDay> = {}): PlannedDay {
  return { date, shiftCode: '0715', isLocked: false, source: 'manual', templateId: null, note: null, ...partial };
}

describe('oran çözümleme', () => {
  test('günde kayıtlı oran öncelikli', () => {
    expect(resolveOvertimeRate({ overtimeRate: 200 }, { defaultOvertimeRate: 150 })).toBe(200);
  });
  test('günde oran yoksa ayardaki varsayılan', () => {
    expect(resolveOvertimeRate({}, { defaultOvertimeRate: 125 })).toBe(125);
  });
  test('ayar da yoksa %150', () => {
    expect(resolveOvertimeRate({}, {})).toBe(150);
    expect(getDefaultOvertimeRate({})).toBe(150);
  });
  test('geçersiz oranlar yok sayılır', () => {
    expect(resolveOvertimeRate({ overtimeRate: 50 }, {})).toBe(150);
    expect(resolveOvertimeRate({ overtimeRate: 150.5 }, {})).toBe(150);
    expect(isValidRate(100)).toBe(true);
    expect(isValidRate(1001)).toBe(false);
  });
});

describe('maaş geçmişi', () => {
  const history: SalaryEntry[] = [
    { amount: 22000, kind: 'monthly_net', from: '2026-01' },
    { amount: 28000, kind: 'monthly_net', from: '2026-07' },
  ];

  test('ay için geçerli maaş: zamdan önce eski, sonra yeni', () => {
    expect(getSalaryForMonth(history, 2026, 3)?.amount).toBe(22000);
    expect(getSalaryForMonth(history, 2026, 7)?.amount).toBe(28000);
    expect(getSalaryForMonth(history, 2027, 1)?.amount).toBe(28000);
  });
  test('ilk kayıttan önceki ay için maaş yok', () => {
    expect(getSalaryForMonth(history, 2025, 12)).toBeNull();
    expect(getSalaryForMonth(undefined, 2026, 1)).toBeNull();
  });
  test('upsert aynı ayı değiştirir ve sıralar', () => {
    const h = upsertSalaryEntry(history, { amount: 30000, kind: 'monthly_net', from: '2026-07' });
    expect(h).toHaveLength(2);
    expect(h[1]?.amount).toBe(30000);
    const h2 = upsertSalaryEntry(h, { amount: 20000, kind: 'monthly_net', from: '2025-06' });
    expect(h2.map((e) => e.from)).toEqual(['2025-06', '2026-01', '2026-07']);
  });
  test('kayıt silinir', () => {
    expect(removeSalaryEntry(history, '2026-01')).toEqual([history[1]]);
  });
  test('saat ve günlük ücret', () => {
    expect(hourlyWage({ amount: 30000, kind: 'monthly_net', from: '2026-01' })).toBeCloseTo(133.333, 2);
    expect(dailyWage({ amount: 30000, kind: 'monthly_net', from: '2026-01' })).toBe(1000);
    expect(hourlyWage({ amount: 150, kind: 'hourly', from: '2026-01' })).toBe(150);
    expect(dailyWage({ amount: 150, kind: 'hourly', from: '2026-01' })).toBe(1125);
  });
});

describe('summarizeMonthPay', () => {
  const shiftTypes = DEFAULT_SHIFT_TYPES;

  test('örnek: 8 saat %150 + 4 saat %200 = 20 saat; 30.000 TL net → ~2.670 TL', () => {
    const plannedDays = {
      '2026-03-02': day('2026-03-02', { overtimeMinutes: 300, overtimeRate: 150 }),
      '2026-03-03': day('2026-03-03', { overtimeMinutes: 180 }), // varsayılan %150
      '2026-03-04': day('2026-03-04', { overtimeMinutes: 240, overtimeRate: 200 }),
      '2026-04-01': day('2026-04-01', { overtimeMinutes: 600 }), // başka ay
    };
    const s = summarizeMonthPay({
      plannedDays, shiftTypes, year: 2026, month: 3,
      settings: { salaryHistory: [{ amount: 30000, kind: 'monthly_net', from: '2026-01' }] },
    });
    expect(s.overtimeMinutes).toBe(720);
    expect(s.byRate).toEqual([{ rate: 150, minutes: 480 }, { rate: 200, minutes: 240 }]);
    expect(s.equivalentMinutes).toBe(1200);
    expect(formatEquivalentHours(s.equivalentMinutes)).toBe('20 saat');
    expect(s.overtimePay).toBeCloseTo(2666.67, 1);
    expect(formatApproxTL(s.overtimePay!)).toBe('~2.670 TL');
  });

  test('maaş yoksa TL hesaplanmaz', () => {
    const s = summarizeMonthPay({
      plannedDays: { '2026-03-02': day('2026-03-02', { overtimeMinutes: 60 }) },
      shiftTypes, year: 2026, month: 3, settings: {},
    });
    expect(s.salary).toBeNull();
    expect(s.overtimePay).toBeNull();
    expect(s.holidayPay).toBeNull();
    expect(s.equivalentMinutes).toBe(90);
  });

  test('eksik saat ayrı tutulur, mahsup edilmez', () => {
    const s = summarizeMonthPay({
      plannedDays: { '2026-03-02': day('2026-03-02', { overtimeMinutes: 120, shortageMinutes: 60 }) },
      shiftTypes, year: 2026, month: 3, settings: {},
    });
    expect(s.overtimeMinutes).toBe(120);
    expect(s.shortageMinutes).toBe(60);
    expect(s.equivalentMinutes).toBe(180);
  });

  test('izin gününe düşen mesai de sayılır', () => {
    const s = summarizeMonthPay({
      plannedDays: { '2026-03-02': day('2026-03-02', { shiftCode: 'OFF1', overtimeMinutes: 120 }) },
      shiftTypes, year: 2026, month: 3, settings: {},
    });
    expect(s.overtimeMinutes).toBe(120);
  });

  test('resmî tatilde çalışılan gün: arife ve izin günü sayılmaz', () => {
    const plannedDays = {
      '2027-03-08': day('2027-03-08'), // arife — sayılmaz
      '2027-03-09': day('2027-03-09'), // bayram 1. gün çalışma — sayılır
      '2027-03-10': day('2027-03-10', { shiftCode: 'OFF' }), // izin — sayılmaz
      '2027-03-11': day('2027-03-11', { shiftCode: '2307' }), // gece — sayılır
      '2027-03-12': day('2027-03-12'), // normal gün
    };
    const s = summarizeMonthPay({
      plannedDays, shiftTypes, year: 2027, month: 3,
      settings: { salaryHistory: [{ amount: 30000, kind: 'monthly_net', from: '2027-01' }] },
    });
    expect(s.holidayWorkDays).toBe(2);
    expect(s.holidayPay).toBe(2000);
  });

  test('zam sonrası ay yeni maaşla hesaplanır', () => {
    const settings = {
      salaryHistory: [
        { amount: 22500, kind: 'monthly_net' as const, from: '2026-01' },
        { amount: 45000, kind: 'monthly_net' as const, from: '2026-07' },
      ],
    };
    const plannedDays = {
      '2026-06-10': day('2026-06-10', { overtimeMinutes: 60, overtimeRate: 200 }),
      '2026-07-10': day('2026-07-10', { overtimeMinutes: 60, overtimeRate: 200 }),
    };
    const june = summarizeMonthPay({ plannedDays, shiftTypes, settings, year: 2026, month: 6 });
    const july = summarizeMonthPay({ plannedDays, shiftTypes, settings, year: 2026, month: 7 });
    expect(june.overtimePay).toBeCloseTo(200, 5); // 22500/225 = 100 TL × 2 saat
    expect(july.overtimePay).toBeCloseTo(400, 5);
  });
});

describe('biçimlendirme', () => {
  test('yaklaşık tutar 10 TL\'ye yuvarlanır', () => {
    expect(roundApproxTL(2666.67)).toBe(2670);
    expect(roundApproxTL(4)).toBe(0);
    expect(roundApproxTL(-5)).toBe(0);
  });
  test('binlik ayırıcı', () => {
    expect(formatThousands(1234567)).toBe('1.234.567');
    expect(formatThousands(999)).toBe('999');
  });
  test('eşdeğer saat', () => {
    expect(formatEquivalentHours(630)).toBe('10,5 saat');
    expect(formatEquivalentHours(0)).toBe('0 saat');
    expect(formatEquivalentHours(100)).toBe('1,67 saat');
  });
  test('tutar girişi', () => {
    expect(parseAmountInput('30.000')).toBe(30000);
    expect(parseAmountInput('30000,50')).toBe(30000.5);
    expect(parseAmountInput('30 000')).toBe(30000);
    expect(parseAmountInput('')).toBeNull();
    expect(parseAmountInput('abc')).toBeNull();
    expect(parseAmountInput('0')).toBeNull();
    expect(parseAmountInput('133.33')).toBe(133.33);
    expect(parseAmountInput('133,33')).toBe(133.33);
    expect(parseAmountInput('1.234.567')).toBe(1234567);
    expect(parseAmountInput('45.000')).toBe(45000);
  });
});

describe('buildSummaryShareText', () => {
  const base = summarizeMonthPay({
    plannedDays: {
      '2026-03-02': day('2026-03-02', { overtimeMinutes: 480, overtimeRate: 150 }),
      '2026-03-03': day('2026-03-03', { overtimeMinutes: 240, overtimeRate: 200, shortageMinutes: 30 }),
    },
    shiftTypes: DEFAULT_SHIFT_TYPES, year: 2026, month: 3,
    settings: { salaryHistory: [{ amount: 30000, kind: 'monthly_net', from: '2026-01' }] },
  });

  test('tutarsız paylaşım TL içermez', () => {
    const text = buildSummaryShareText('Mart 2026', base, false);
    expect(text).toContain('Toplam fazla mesai: 12 saat');
    expect(text).toContain('%150 ile: 8 saat');
    expect(text).toContain('%200 ile: 4 saat');
    expect(text).toContain('Ücret karşılığı: 20 saat');
    expect(text).toContain('Toplam eksik saat: 30 dakika');
    expect(text).not.toContain('TL');
  });

  test('onaylı paylaşım yaklaşık tutarı içerir', () => {
    const text = buildSummaryShareText('Mart 2026', base, true);
    expect(text).toContain('Tahmini fazla mesai tutarı: ~2.670 TL');
    expect(text).toContain('yaklaşık');
  });

  test('maaş yoksa onay verilse de TL yazılmaz', () => {
    const noSalary = { ...base, salary: null, overtimePay: null, holidayPay: null };
    expect(buildSummaryShareText('Mart 2026', noSalary, true)).not.toContain('TL');
  });
});
