import { describe, test, expect } from 'vitest';
import {
  HOLIDAYS_BY_YEAR,
  getHolidayName,
  isHoliday,
  isFullDayHoliday,
} from './holidays';

const DAY_NAMES = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
function weekday(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return DAY_NAMES[new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay()]!;
}

describe('2026 resmi tatilleri', () => {
  test('Ramazan Bayramı: arife 19 Mart, bayram 20–22 Mart', () => {
    expect(getHolidayName('2026-03-19')).toBe('Ramazan Bayramı Arifesi');
    expect(getHolidayName('2026-03-20')).toBe('Ramazan Bayramı 1. Gün');
    expect(getHolidayName('2026-03-22')).toBe('Ramazan Bayramı 3. Gün');
    expect(isHoliday('2026-03-23')).toBe(false);
  });

  test('Kurban Bayramı: arife 26 Mayıs, bayram 27–30 Mayıs', () => {
    expect(getHolidayName('2026-05-26')).toBe('Kurban Bayramı Arifesi');
    expect(getHolidayName('2026-05-30')).toBe('Kurban Bayramı 4. Gün');
  });

  test('tatil olmayan gün null döner', () => {
    expect(getHolidayName('2026-02-10')).toBeNull();
    expect(isHoliday('2026-02-10')).toBe(false);
  });
});

describe('2027 resmi tatilleri', () => {
  test('yılbaşı ve sabit tatiller', () => {
    expect(getHolidayName('2027-01-01')).toBe('Yılbaşı');
    expect(isHoliday('2027-04-23')).toBe(true);
    expect(isHoliday('2027-05-01')).toBe(true);
    expect(getHolidayName('2027-07-15')).toBe('Demokrasi ve Millî Birlik Günü');
    expect(isHoliday('2027-08-30')).toBe(true);
    expect(getHolidayName('2027-10-29')).toBe('Cumhuriyet Bayramı');
  });

  test('Ramazan Bayramı: arife 8 Mart, bayram 9–11 Mart', () => {
    expect(getHolidayName('2027-03-08')).toBe('Ramazan Bayramı Arifesi');
    expect(getHolidayName('2027-03-09')).toBe('Ramazan Bayramı 1. Gün');
    expect(getHolidayName('2027-03-11')).toBe('Ramazan Bayramı 3. Gün');
    expect(isHoliday('2027-03-12')).toBe(false);
  });

  test('Kurban Bayramı: arife 15 Mayıs, bayram 16–19 Mayıs', () => {
    expect(getHolidayName('2027-05-15')).toBe('Kurban Bayramı Arifesi');
    expect(getHolidayName('2027-05-16')).toBe('Kurban Bayramı 1. Gün');
  });

  test('19 Mayıs 2027: iki tatil aynı gün, adlar birleşir', () => {
    expect(getHolidayName('2027-05-19')).toBe(
      'Kurban Bayramı 4. Gün · Atatürk’ü Anma, Gençlik ve Spor Bayramı',
    );
  });

  test('haftanın günleri ilan edilen takvimle uyumlu', () => {
    expect(weekday('2027-01-01')).toBe('Cum');
    expect(weekday('2027-03-08')).toBe('Pzt');
    expect(weekday('2027-05-15')).toBe('Cmt');
    expect(weekday('2027-07-15')).toBe('Per');
    expect(weekday('2027-08-30')).toBe('Pzt');
    expect(weekday('2027-10-29')).toBe('Cum');
  });
});

describe('arife (yarım gün) ayrımı', () => {
  test('arifeler tatildir ama tam gün değildir', () => {
    for (const d of ['2026-03-19', '2026-05-26', '2026-10-28', '2027-03-08', '2027-05-15', '2027-10-28']) {
      expect(isHoliday(d)).toBe(true);
      expect(isFullDayHoliday(d)).toBe(false);
    }
  });

  test('tam gün tatiller ve çakışan gün tam gün sayılır', () => {
    expect(isFullDayHoliday('2027-03-09')).toBe(true);
    expect(isFullDayHoliday('2027-05-19')).toBe(true);
    expect(isFullDayHoliday('2027-02-10')).toBe(false);
  });
});

describe('veri bütünlüğü', () => {
  test('her kayıt kendi yılının listesinde ve geçerli ISO tarih', () => {
    for (const [year, list] of Object.entries(HOLIDAYS_BY_YEAR)) {
      for (const h of list) {
        expect(h.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(h.date.startsWith(`${year}-`)).toBe(true);
      }
    }
  });
});
