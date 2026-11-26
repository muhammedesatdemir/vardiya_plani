import { describe, test, expect } from 'vitest';
import {
  getDefaultPositionAt,
  setDefaultPositionFrom,
  resolveDayPosition,
  getPositionHistory,
  isPositionUsed,
  validatePositionName,
  getPositionName,
} from './positions';
import { DEFAULT_SHIFT_TYPES } from '../constants/shifts';
import type { DefaultPositionEntry, PlannedDay, Position } from '../types';

const shifts = DEFAULT_SHIFT_TYPES;

function day(date: string, partial: Partial<PlannedDay> = {}): PlannedDay {
  return { date, shiftCode: '0715', isLocked: false, source: 'generated', templateId: null, note: null, ...partial };
}

const history: DefaultPositionEntry[] = [
  { positionId: 'singer', from: '2026-01-01' },
  { positionId: 'recme', from: '2026-03-10' },
];

describe('varsayılan görev geçmişi', () => {
  test('tarihe göre geçerli varsayılan', () => {
    expect(getDefaultPositionAt(history, '2025-12-31')).toBeNull();
    expect(getDefaultPositionAt(history, '2026-01-15')).toBe('singer');
    expect(getDefaultPositionAt(history, '2026-03-09')).toBe('singer');
    expect(getDefaultPositionAt(history, '2026-03-10')).toBe('recme');
    expect(getDefaultPositionAt(undefined, '2026-03-10')).toBeNull();
  });

  test('varsayılan değişince geçmiş günler değişmez', () => {
    const h = setDefaultPositionFrom(history, 'orta', '2026-06-01');
    expect(getDefaultPositionAt(h, '2026-02-01')).toBe('singer');
    expect(getDefaultPositionAt(h, '2026-04-01')).toBe('recme');
    expect(getDefaultPositionAt(h, '2026-06-01')).toBe('orta');
  });

  test('ilk varsayılan eklenir', () => {
    expect(setDefaultPositionFrom(undefined, 'singer', '2026-01-01')).toEqual([
      { positionId: 'singer', from: '2026-01-01' },
    ]);
  });

  test('aynı tarihli kayıt yerine geçer', () => {
    const h = setDefaultPositionFrom(history, 'orta', '2026-03-10');
    expect(h).toHaveLength(2);
    expect(getDefaultPositionAt(h, '2026-03-10')).toBe('orta');
  });

  test('önceki varsayılanla aynıysa gereksiz kayıt eklenmez', () => {
    expect(setDefaultPositionFrom(history, 'recme', '2026-05-01')).toEqual(history);
    expect(setDefaultPositionFrom(undefined, null, '2026-05-01')).toEqual([]);
  });

  test('varsayılan kaldırma (null) bir tarihten itibaren uygulanır', () => {
    const h = setDefaultPositionFrom(history, null, '2026-07-01');
    expect(getDefaultPositionAt(h, '2026-06-30')).toBe('recme');
    expect(getDefaultPositionAt(h, '2026-07-01')).toBeNull();
  });
});

describe('resolveDayPosition', () => {
  test('istisna varsayılandan önceliklidir', () => {
    expect(resolveDayPosition(day('2026-02-01', { positionId: 'recme' }), shifts, history))
      .toEqual({ positionId: 'recme', source: 'exception' });
  });
  test('istisna yoksa o tarihteki varsayılan', () => {
    expect(resolveDayPosition(day('2026-02-01'), shifts, history))
      .toEqual({ positionId: 'singer', source: 'default' });
  });
  test('izin günü görevsizdir (istisna kaydı olsa bile)', () => {
    expect(resolveDayPosition(day('2026-02-01', { shiftCode: 'OFF1', positionId: 'recme' }), shifts, history)).toBeNull();
  });
  test('varsayılan yoksa görev yok', () => {
    expect(resolveDayPosition(day('2025-06-01'), shifts, history)).toBeNull();
    expect(resolveDayPosition(day('2026-02-01'), shifts, undefined)).toBeNull();
  });
});

describe('getPositionHistory', () => {
  const plannedDays: Record<string, PlannedDay> = {
    '2026-02-02': day('2026-02-02'),                                   // singer (varsayılan)
    '2026-02-03': day('2026-02-03', { positionId: 'recme', overtimeMinutes: 60 }), // recme (istisna)
    '2026-02-04': day('2026-02-04', { shiftCode: 'OFF1' }),            // izin
    '2026-02-05': day('2026-02-05', { overtimeMinutes: 30 }),          // singer
    '2026-03-11': day('2026-03-11'),                                   // recme (yeni varsayılan)
    '2026-03-12': day('2026-03-12', { positionId: 'singer' }),         // singer (istisna)
  };

  test('Singer: varsayılan ve istisna günleri, mesai toplamı', () => {
    const r = getPositionHistory({
      plannedDays, shiftTypes: shifts, history, positionId: 'singer',
      startDate: '2026-02-01', endDate: '2026-03-31',
    });
    expect(r.rows.map((x) => x.date)).toEqual(['2026-02-02', '2026-02-05', '2026-03-12']);
    expect(r.dayCount).toBe(3);
    expect(r.exceptionCount).toBe(1);
    expect(r.overtimeMinutes).toBe(30);
    expect(r.rows[2]?.source).toBe('exception');
  });

  test('Reçme: dönem filtresi uygulanır', () => {
    const r = getPositionHistory({
      plannedDays, shiftTypes: shifts, history, positionId: 'recme',
      startDate: '2026-02-01', endDate: '2026-02-28',
    });
    expect(r.rows.map((x) => x.date)).toEqual(['2026-02-03']);
    expect(r.overtimeMinutes).toBe(60);
  });
});

describe('görev yönetimi', () => {
  const positions: Position[] = [
    { id: 'singer', name: 'Singer' },
    { id: 'eski', name: 'Ütü', archived: true },
  ];

  test('kullanılmış görev tespiti (gün veya varsayılan geçmişi)', () => {
    expect(isPositionUsed('singer', {}, history)).toBe(true);
    expect(isPositionUsed('x', { '2026-01-01': day('2026-01-01', { positionId: 'x' }) }, [])).toBe(true);
    expect(isPositionUsed('y', {}, [])).toBe(false);
  });

  test('ad doğrulama: boş, uzun, çakışan (Türkçe büyük/küçük harf)', () => {
    expect(validatePositionName('  ', positions)).not.toBeNull();
    expect(validatePositionName('x'.repeat(31), positions)).not.toBeNull();
    expect(validatePositionName('singer', positions)).not.toBeNull();
    expect(validatePositionName('Singer', positions, 'singer')).toBeNull(); // kendisi
    expect(validatePositionName('ütü', positions)).toBeNull(); // arşivlenmiş adla çakışma sayılmaz
    expect(validatePositionName('Reçme', positions)).toBeNull();
  });

  test('görev adı', () => {
    expect(getPositionName(positions, 'eski')).toBe('Ütü');
    expect(getPositionName(positions, null)).toBeNull();
    expect(getPositionName(positions, 'yok')).toBeNull();
  });
});
