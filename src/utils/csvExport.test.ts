import { describe, test, expect } from 'vitest';
import { buildScheduleCsv, escapeCsvCell, buildExportFileName } from './csvExport';
import type { PlannedDay, ShiftType } from '../types';

const shifts: ShiftType[] = [
  {
    id: 's', code: '0715', name: 'Sabah', shortName: 'S', color: '#000',
    startTime: '07:00', endTime: '15:00', isWorking: true, isOvernight: false, isEditable: true,
  },
  {
    id: 'o', code: 'OFF', name: 'Off', shortName: 'Off', color: '#000',
    startTime: null, endTime: null, isWorking: false, isOvernight: false, isEditable: true,
  },
];

function day(partial: Partial<PlannedDay> & { date: string }): PlannedDay {
  return {
    shiftCode: '0715', isLocked: false, source: 'generated', templateId: null, note: null,
    ...partial,
  };
}

function rows(csv: string): string[] {
  return csv.replace(/^﻿/, '').trimEnd().split('\r\n');
}

describe('escapeCsvCell', () => {
  test('düz metin olduğu gibi kalır', () => {
    expect(escapeCsvCell('Sabah')).toBe('Sabah');
    expect(escapeCsvCell(90)).toBe('90');
    expect(escapeCsvCell(null)).toBe('');
  });
  test('ayırıcı, virgül, tırnak ve satır sonu kaçırılır', () => {
    expect(escapeCsvCell('a;b')).toBe('"a;b"');
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('dedi ki "x"')).toBe('"dedi ki ""x"""');
    expect(escapeCsvCell('1\n2')).toBe('"1\n2"');
  });
});

describe('buildScheduleCsv', () => {
  test('BOM ile başlar, noktalı virgül ayırıcı ve başlık satırı doğru', () => {
    const csv = buildScheduleCsv({ plannedDays: {}, shiftTypes: shifts });
    expect(csv.startsWith('﻿')).toBe(true);
    expect(rows(csv)[0]).toBe(
      'Tarih;Gün;Vardiya;Saat Başlangıç;Saat Bitiş;Fazla Mesai (dk);Mesai Oranı (%);Eksik Saat (dk);Görev;Not;Korumalı',
    );
  });

  test('güne özel saat varsayılan saatin yerine yazılır', () => {
    const csv = buildScheduleCsv({
      plannedDays: { '2026-03-02': day({ date: '2026-03-02', customStartTime: '08:00', customEndTime: '16:30' }) },
      shiftTypes: shifts,
    });
    expect(rows(csv)[1]).toBe('2026-03-02;Pazartesi;Sabah;08:00;16:30;;;;;;Hayır');
  });

  test('fazla mesai, oran, eksik saat, görev ve not yazılır; tarihler sıralı', () => {
    const csv = buildScheduleCsv({
      plannedDays: {
        '2026-03-03': day({ date: '2026-03-03', overtimeMinutes: 150, shortageMinutes: 30, note: 'x; "y"', isLocked: true }),
        '2026-03-01': day({ date: '2026-03-01', shiftCode: 'OFF' }),
      },
      shiftTypes: shifts,
      resolveOvertimeRate: () => 150,
      resolvePositionName: (d) => (d.date === '2026-03-03' ? 'Ütü Paket' : null),
    });
    const r = rows(csv);
    expect(r[1]).toBe('2026-03-01;Pazar;Off;;;;;;;;Hayır');
    expect(r[2]).toBe('2026-03-03;Salı;Sabah;07:00;15:00;150;150;30;Ütü Paket;"x; ""y""";Evet');
  });

  test('fazla mesai yoksa oran yazılmaz', () => {
    const csv = buildScheduleCsv({
      plannedDays: { '2026-03-02': day({ date: '2026-03-02' }) },
      shiftTypes: shifts,
      resolveOvertimeRate: () => 200,
    });
    expect(rows(csv)[1]?.split(';')[6]).toBe('');
  });

  test('tanımsız vardiya kodu ham kodla yazılır', () => {
    const csv = buildScheduleCsv({
      plannedDays: { '2026-03-02': day({ date: '2026-03-02', shiftCode: 'XYZ' }) },
      shiftTypes: shifts,
    });
    expect(rows(csv)[1]?.split(';')[2]).toBe('XYZ');
  });
});

test('buildExportFileName yerel tarihi kullanır', () => {
  expect(buildExportFileName(new Date(2026, 0, 5, 23, 59))).toBe('vardiya-plani-2026-01-05.csv');
});
