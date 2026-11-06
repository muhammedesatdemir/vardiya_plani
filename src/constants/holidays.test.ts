import { describe, expect, test } from 'vitest';
import {
  getHolidayDisplayName,
  getHolidayId,
  getHolidayIds,
  getHolidayName,
  isHoliday,
  resolveHolidayCountry,
  SUPPORTED_HOLIDAY_COUNTRIES,
  ENGLAND_WALES_BANK_HOLIDAYS_2026_2031,
  FRANCE_HOLIDAYS_2026_2031,
  ITALY_HOLIDAYS_2026_2027,
  PORTUGAL_HOLIDAYS_2026_2027,
  GERMANY_HOLIDAYS_2026_2027,
  SPAIN_HOLIDAYS_2026_2027,
  JAPAN_HOLIDAYS_2026_2027,
  INDIA_CENTRAL_HOLIDAYS_2026,
  SOUTH_KOREA_HOLIDAYS_2026_2027,
  POLAND_HOLIDAYS_2026_2027,
  SAUDI_ARABIA_HOLIDAYS_2026_2027,
  RUSSIA_HOLIDAYS_2026_2027,
  VIETNAM_HOLIDAYS_2026_2027,
  MALAYSIA_HOLIDAYS_2026_2027,
  UKRAINE_HOLIDAYS_2026_2027,
  HOLIDAY_COUNTRY_METADATA,
  HOLIDAY_RECORDS_BY_COUNTRY,
  IRELAND_HOLIDAYS_2026_2027,
  CANADA_FEDERAL_HOLIDAYS_2026_2027,
  AUSTRALIA_CORE_HOLIDAYS_2026_2027,
  NEW_ZEALAND_HOLIDAYS_2026_2027,
  BRAZIL_HOLIDAYS_2026_2027,
  ANGOLA_HOLIDAYS_2026_2027,
  MOZAMBIQUE_HOLIDAYS_2026_2027,
  MEXICO_HOLIDAYS_2026_2027,
  ARGENTINA_HOLIDAYS_2026_2027,
  COLOMBIA_HOLIDAYS_2026_2027,
  CHILE_HOLIDAYS_2026_2027,
  PERU_HOLIDAYS_2026_2027,
  BELGIUM_HOLIDAYS_2026_2027,
  SWITZERLAND_HOLIDAYS_2026_2027,
  AUSTRIA_HOLIDAYS_2026_2027,
  SAN_MARINO_HOLIDAYS_2026_2027,
  INDONESIA_HOLIDAYS_2026_2027,
  SINGAPORE_HOLIDAYS_2026_2027,
  PHILIPPINES_HOLIDAYS_2026_2027,
  THAILAND_HOLIDAYS_2026_2027,
  IRAN_HOLIDAYS_2026,
  AFGHANISTAN_HOLIDAYS_2026_2027,
  UAE_HOLIDAYS_2026_2027,
  EGYPT_HOLIDAYS_2026_2027,
  MOROCCO_HOLIDAYS_2026_2027,
  JORDAN_HOLIDAYS_2026_2027,
  QATAR_HOLIDAYS_2026_2027,
  OMAN_HOLIDAYS_2026_2027,
  KUWAIT_HOLIDAYS_2026_2027,
  BAHRAIN_HOLIDAYS_2026_2027,
  TUNISIA_HOLIDAYS_2026_2027,
  KAZAKHSTAN_HOLIDAYS_2026_2027,
  BELARUS_HOLIDAYS_2026_2027,
  US_FEDERAL_HOLIDAYS_2026_2031,
  TURKEY_HOLIDAYS_2026_2031,
} from './holidays';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('Turkey holidays', () => {
  const expectedYears = [2026, 2027, 2028, 2029, 2030, 2031];
  const expectedFixedHolidayIds = [
    'newYear',
    'nationalSovereigntyChildrensDay',
    'labourDay',
    'commemorationYouthSportsDay',
    'democracyNationalUnityDay',
    'victoryDay',
    'republicDayEve',
    'republicDay',
  ];

  test('contains 17 records for every year from 2026 through 2031', () => {
    for (const year of expectedYears) {
      expect(TURKEY_HOLIDAYS_2026_2031.filter((holiday) => holiday.date.startsWith(`${year}-`))).toHaveLength(17);
    }
  });

  test('contains every fixed Turkish holiday for every year', () => {
    for (const year of expectedYears) {
      const holidays = TURKEY_HOLIDAYS_2026_2031.filter((holiday) => holiday.date.startsWith(`${year}-`));
      expect(holidays.filter((holiday) => expectedFixedHolidayIds.includes(holiday.id))).toHaveLength(8);
    }
  });

  test('contains valid ISO dates and no duplicate holiday records', () => {
    const recordKeys = TURKEY_HOLIDAYS_2026_2031.map((holiday) => `${holiday.date}:${holiday.id}`);
    expect(new Set(recordKeys).size).toBe(recordKeys.length);
    for (const holiday of TURKEY_HOLIDAYS_2026_2031) {
      expect(holiday.date).toMatch(/^20(26|27|28|29|30|31)-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(`${holiday.date}T00:00:00Z`))).toBe(false);
    }
  });

  test('allows only the two known calendar-date overlaps', () => {
    const dates = new Map<string, number>();
    for (const holiday of TURKEY_HOLIDAYS_2026_2031) {
      dates.set(holiday.date, (dates.get(holiday.date) ?? 0) + 1);
    }
    expect([...dates.entries()].filter(([, count]) => count > 1)).toEqual([
      ['2027-05-19', 2],
      ['2029-04-23', 2],
    ]);
  });

  test('has all calendar holiday translation keys in every locale', () => {
    const localesRoot = join(__dirname, '..', 'i18n', 'locales');
    const turkishCalendar = JSON.parse(readFileSync(join(localesRoot, 'tr', 'calendar.json'), 'utf8'));
    const expectedKeys = Object.keys(turkishCalendar.holidays).sort();

    for (const locale of readdirSync(localesRoot)) {
      const calendarPath = join(localesRoot, locale, 'calendar.json');
      const calendar = JSON.parse(readFileSync(calendarPath, 'utf8'));
      expect(Object.keys(calendar.holidays).sort(), locale).toEqual(expectedKeys);
    }
  });

  test('contains every holiday ID in every locale calendar', () => {
    const localesRoot = join(__dirname, '..', 'i18n', 'locales');
    const holidayIds = new Set(
      Object.values(HOLIDAY_RECORDS_BY_COUNTRY)
        .flatMap((records) => records.map((record) => record.id)),
    );

    for (const locale of readdirSync(localesRoot)) {
      const calendar = JSON.parse(
        readFileSync(join(localesRoot, locale, 'calendar.json'), 'utf8'),
      ) as { holidays: Record<string, string> };
      for (const holidayId of holidayIds) {
        expect(calendar.holidays[holidayId], `${locale}/calendar.json:${holidayId}`).toBeTypeOf('string');
      }
    }
  });

  test('marks future lunar and movable dates as estimated where required', () => {
    const lunarPattern = /eid|ramadan|arafah|islamic|mawlid|ashura|muharram|hari raya|nyepi|tet|vesak|diwali|chinese new year|radunitsa|bucha|chuseok|seollal/i;
    for (const [country, records] of Object.entries(HOLIDAY_RECORDS_BY_COUNTRY)) {
      const metadata = HOLIDAY_COUNTRY_METADATA[country as keyof typeof HOLIDAY_COUNTRY_METADATA];
      if (!metadata.lunarDatesRequireEstimate) continue;
      for (const record of records) {
        if (record.date.slice(0, 4) >= '2027' && lunarPattern.test(`${record.id} ${record.name}`)) {
          expect(record.isEstimated, `${country}:${record.id}:${record.date}`).toBe(true);
        }
      }
    }
  });

  test.each([
    ['2026', '2026-03-19', '2026-03-20', '2026-03-21', '2026-03-22'],
    ['2027', '2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11'],
    ['2028', '2028-02-25', '2028-02-26', '2028-02-27', '2028-02-28'],
    ['2029', '2029-02-13', '2029-02-14', '2029-02-15', '2029-02-16'],
    ['2030', '2030-02-04', '2030-02-05', '2030-02-06', '2030-02-07'],
    ['2031', '2031-01-24', '2031-01-25', '2031-01-26', '2031-01-27'],
  ])('%s Ramadan dates are indexed', (_year, eve, day1, day2, day3) => {
    expect(getHolidayId(eve)).toBe('ramadanEve');
    expect(getHolidayId(day1)).toBe('ramadanDay1');
    expect(getHolidayId(day2)).toBe('ramadanDay2');
    expect(getHolidayId(day3)).toBe('ramadanDay3');
  });

  test.each([
    ['2026-01-01', 'newYear'],
    ['2027-04-23', 'nationalSovereigntyChildrensDay'],
    ['2028-08-30', 'victoryDay'],
    ['2029-10-29', 'republicDay'],
    ['2030-07-15', 'democracyNationalUnityDay'],
    ['2031-05-01', 'labourDay'],
  ])('indexes %s', (date, id) => {
    expect(isHoliday(date)).toBe(true);
    expect(getHolidayId(date)).toBe(id);
    expect(getHolidayName(date)).not.toBeNull();
    expect(getHolidayDisplayName(date)).not.toBeNull();
  });

  test('returns null for a non-holiday date', () => {
    expect(isHoliday('2031-06-01')).toBe(false);
    expect(getHolidayId('2031-06-01')).toBeNull();
    expect(getHolidayName('2031-06-01')).toBeNull();
    expect(getHolidayDisplayName('2031-06-01')).toBeNull();
  });

  test('uses Turkey as the default and validates supported holiday countries', () => {
    expect(resolveHolidayCountry('TR')).toBe('TR');
    expect(resolveHolidayCountry('US')).toBe('US');
    expect(resolveHolidayCountry(undefined)).toBe('TR');
    expect(isHoliday('2026-01-01', 'TR')).toBe(true);
    expect(SUPPORTED_HOLIDAY_COUNTRIES).toEqual([
      'TR', 'US', 'GB-EW', 'FR', 'IT', 'PT', 'DE', 'ES', 'JP', 'IN-CENTRAL', 'KR', 'PL', 'SA', 'RU', 'VN', 'MY', 'UA', 'IE', 'CA', 'AU-CORE', 'NZ', 'BR', 'AO', 'MZ', 'MX', 'AR', 'CO', 'CL', 'PE', 'BE', 'CH', 'AT', 'SM', 'ID', 'SG', 'PH', 'TH', 'IR', 'AF', 'AE', 'EG', 'MA', 'JO', 'QA', 'OM', 'KW', 'BH', 'TN', 'KZ', 'BY',
    ]);
  });

  test('indexes the verified US federal observed calendar', () => {
    expect(US_FEDERAL_HOLIDAYS_2026_2031).toHaveLength(66);
    expect(getHolidayId('2026-07-03', 'US')).toBe('usIndependenceDay');
    expect(getHolidayId('2027-06-18', 'US')).toBe('usJuneteenth');
    expect(getHolidayId('2027-12-24', 'US')).toBe('usChristmasDay');
    expect(getHolidayId('2027-12-31', 'US')).toBe('usNewYear');
    expect(getHolidayId('2031-11-27', 'US')).toBe('usThanksgivingDay');
    expect(isHoliday('2026-07-04', 'US')).toBe(false);
  });

  test('does not duplicate the observed suffix', () => {
    const displayName = getHolidayDisplayName('2026-07-03', 'US');
    expect(displayName).toContain('Observed');
    expect(displayName).not.toContain('Observed) (Observed)');
  });

  test('indexes England and Wales published and estimated dates', () => {
    expect(ENGLAND_WALES_BANK_HOLIDAYS_2026_2031).toHaveLength(48);
    expect(getHolidayId('2026-12-28', 'GB-EW')).toBe('ewBoxingDay');
    expect(getHolidayId('2029-04-20', 'GB-EW')).toBe('ewGoodFriday');
    expect(getHolidayDisplayName('2029-04-20', 'GB-EW')).toContain('Estimated');
  });

  test('indexes France, Italy, and Portugal national calendars', () => {
    expect(FRANCE_HOLIDAYS_2026_2031).toHaveLength(66);
    expect(ITALY_HOLIDAYS_2026_2027).toHaveLength(24);
    expect(PORTUGAL_HOLIDAYS_2026_2027).toHaveLength(26);
    expect(getHolidayId('2026-05-14', 'FR')).toBe('frAscensionDay');
    expect(getHolidayId('2027-03-29', 'IT')).toBe('itEasterMonday');
    expect(getHolidayId('2026-06-04', 'PT')).toBe('ptCorpusChristi');
  });

  test('indexes Germany, Spain, and Japan national calendars', () => {
    expect(GERMANY_HOLIDAYS_2026_2027).toHaveLength(18);
    expect(SPAIN_HOLIDAYS_2026_2027).toHaveLength(20);
    expect(JAPAN_HOLIDAYS_2026_2027).toHaveLength(35);
    expect(getHolidayId('2026-05-14', 'DE')).toBe('deAscensionDay');
    expect(getHolidayId('2026-10-12', 'ES')).toBe('esNationalDay');
    expect(getHolidayId('2026-05-06', 'JP')).toBe('jpHoliday');
  });

  test('indexes India Central Government, South Korea, and Poland calendars', () => {
    expect(INDIA_CENTRAL_HOLIDAYS_2026).toHaveLength(16);
    expect(SOUTH_KOREA_HOLIDAYS_2026_2027).toHaveLength(43);
    expect(POLAND_HOLIDAYS_2026_2027).toHaveLength(28);
    expect(getHolidayId('2026-10-20', 'IN-CENTRAL')).toBe('inDussehra');
    expect(getHolidayId('2027-02-09', 'KR')).toBe('krSeollalObserved');
    expect(getHolidayId('2026-12-24', 'PL')).toBe('plChristmasEve');
  });

  test('indexes Saudi Arabia, Russia, Vietnam, Malaysia, and Ukraine calendars', () => {
    expect(SAUDI_ARABIA_HOLIDAYS_2026_2027).toHaveLength(22);
    expect(RUSSIA_HOLIDAYS_2026_2027).toHaveLength(28);
    expect(VIETNAM_HOLIDAYS_2026_2027).toHaveLength(17);
    expect(MALAYSIA_HOLIDAYS_2026_2027).toHaveLength(28);
    expect(UKRAINE_HOLIDAYS_2026_2027).toHaveLength(22);
    expect(getHolidayId('2027-05-16', 'SA')).toBe('saEidAlAdha');
    expect(getHolidayId('2026-05-09', 'RU')).toBe('ruVictoryDay');
    expect(getHolidayId('2026-09-02', 'VN')).toBe('vnNationalDay2');
    expect(getHolidayId('2027-10-29', 'MY')).toBe('myDeepavali');
    expect(getHolidayId('2027-08-24', 'UA')).toBe('uaIndependenceDay');
  });

  test('indexes Part 1 country calendars and metadata', () => {
    expect(IRELAND_HOLIDAYS_2026_2027).toHaveLength(18);
    expect(CANADA_FEDERAL_HOLIDAYS_2026_2027).toHaveLength(22);
    expect(AUSTRALIA_CORE_HOLIDAYS_2026_2027).toHaveLength(16);
    expect(NEW_ZEALAND_HOLIDAYS_2026_2027).toHaveLength(22);
    expect(BRAZIL_HOLIDAYS_2026_2027).toHaveLength(20);
    expect(ANGOLA_HOLIDAYS_2026_2027).toHaveLength(18);
    expect(MOZAMBIQUE_HOLIDAYS_2026_2027).toHaveLength(18);
    expect(getHolidayId('2026-03-17', 'IE')).toBe('ieStPatricksDay');
    expect(getHolidayId('2026-07-01', 'CA')).toBe('caCanadaDay');
    expect(getHolidayId('2026-01-26', 'AU-CORE')).toBe('auAustraliaDay');
    expect(getHolidayId('2026-02-06', 'NZ')).toBe('nzWaitangiDay');
    expect(getHolidayId('2026-09-07', 'BR')).toBe('brIndependenceDay');
    expect(getHolidayId('2026-09-17', 'AO')).toBe('aoNationalHeroesDay');
    expect(getHolidayId('2026-06-25', 'MZ')).toBe('mzIndependenceDay');
    for (const metadata of Object.values(HOLIDAY_COUNTRY_METADATA)) {
      expect(metadata.sourceUrl).toMatch(/^https?:\/\//);
      expect(metadata.label.length).toBeGreaterThan(0);
    }
  });

  test('indexes Part 2 country calendars', () => {
    expect(MEXICO_HOLIDAYS_2026_2027).toHaveLength(12);
    expect(ARGENTINA_HOLIDAYS_2026_2027).toHaveLength(32);
    expect(COLOMBIA_HOLIDAYS_2026_2027).toHaveLength(34);
    expect(CHILE_HOLIDAYS_2026_2027).toHaveLength(33);
    expect(PERU_HOLIDAYS_2026_2027).toHaveLength(32);
    expect(BELGIUM_HOLIDAYS_2026_2027).toHaveLength(20);
    expect(SWITZERLAND_HOLIDAYS_2026_2027).toHaveLength(2);
    expect(getHolidayId('2026-03-16', 'MX')).toBe('mxBenitoJuarezBirthday');
    expect(getHolidayId('2027-07-09', 'AR')).toBe('arIndependenceDay');
    expect(getHolidayId('2026-08-07', 'CO')).toBe('coBattleOfBoyaca');
    expect(getHolidayId('2027-09-17', 'CL')).toBe('clAdditionalIndependence');
    expect(getHolidayId('2026-12-09', 'PE')).toBe('peBattleOfAyacucho');
    expect(getHolidayId('2027-07-21', 'BE')).toBe('beNationalDay');
    expect(getHolidayId('2026-08-01', 'CH')).toBe('chNationalDay');
  });

  test('indexes Part 3 country calendars', () => {
    expect(AUSTRIA_HOLIDAYS_2026_2027).toHaveLength(26);
    expect(SAN_MARINO_HOLIDAYS_2026_2027).toHaveLength(30);
    expect(INDONESIA_HOLIDAYS_2026_2027).toHaveLength(34);
    expect(SINGAPORE_HOLIDAYS_2026_2027).toHaveLength(21);
    expect(PHILIPPINES_HOLIDAYS_2026_2027).toHaveLength(27);
    expect(THAILAND_HOLIDAYS_2026_2027).toHaveLength(34);
    expect(IRAN_HOLIDAYS_2026).toHaveLength(13);
    expect(getHolidayId('2026-10-26', 'AT')).toBe('atNationalDay');
    expect(getHolidayId('2027-09-03', 'SM')).toBe('smFoundationOfRepublic');
    expect(getHolidayId('2026-08-17', 'ID')).toBe('idIndependenceDay');
    expect(getHolidayId('2027-10-29', 'SG')).toBe('sgDeepavali');
    expect(getHolidayId('2026-12-30', 'PH')).toBe('phRizalDay');
    expect(getHolidayId('2026-04-13', 'TH')).toBe('thSongkran1');
    expect(getHolidayId('2026-03-21', 'IR')).toBe('irNowruz1');
  });

  test('indexes Part 4 country calendars', () => {
    expect(AFGHANISTAN_HOLIDAYS_2026_2027).toHaveLength(20);
    expect(UAE_HOLIDAYS_2026_2027).toHaveLength(16);
    expect(EGYPT_HOLIDAYS_2026_2027).toHaveLength(22);
    expect(MOROCCO_HOLIDAYS_2026_2027).toHaveLength(26);
    expect(JORDAN_HOLIDAYS_2026_2027).toHaveLength(16);
    expect(QATAR_HOLIDAYS_2026_2027).toHaveLength(12);
    expect(OMAN_HOLIDAYS_2026_2027).toHaveLength(18);
    expect(getHolidayId('2026-08-19', 'AF')).toBe('afIndependenceDay');
    expect(getHolidayId('2026-12-02', 'AE')).toBe('aeNationalDay');
    expect(getHolidayId('2026-10-06', 'EG')).toBe('egArmedForcesDay');
    expect(getHolidayId('2027-11-18', 'MA')).toBe('maIndependenceDay');
    expect(getHolidayId('2026-05-25', 'JO')).toBe('joIndependenceDay');
    expect(getHolidayId('2026-12-18', 'QA')).toBe('qaNationalDay');
    expect(getHolidayId('2027-11-20', 'OM')).toBe('omNationalDay');
  });

  test('indexes Part 5 country calendars', () => {
    expect(KUWAIT_HOLIDAYS_2026_2027).toHaveLength(26);
    expect(BAHRAIN_HOLIDAYS_2026_2027).toHaveLength(28);
    expect(TUNISIA_HOLIDAYS_2026_2027).toHaveLength(30);
    expect(KAZAKHSTAN_HOLIDAYS_2026_2027).toHaveLength(25);
    expect(BELARUS_HOLIDAYS_2026_2027).toHaveLength(18);
    expect(getHolidayId('2026-02-25', 'KW')).toBe('kwNationalDay');
    expect(getHolidayId('2026-12-16', 'BH')).toBe('bhNationalDay');
    expect(getHolidayId('2026-03-20', 'TN')).toBe('tnIndependenceDay');
    expect(getHolidayId('2026-10-25', 'KZ')).toBe('kzRepublicDay');
    expect(getHolidayId('2027-05-11', 'BY')).toBe('byRadunitsa');
  });

  test('preserves holidays that share a date', () => {
    expect(getHolidayIds('2027-05-19')).toEqual([
      'commemorationYouthSportsDay',
      'sacrificeDay4',
    ]);
    expect(getHolidayIds('2029-04-23')).toEqual([
      'nationalSovereigntyChildrensDay',
      'sacrificeEve',
    ]);
    expect(getHolidayDisplayName('2027-05-19')).toContain('Atatürk’ü Anma');
    expect(getHolidayDisplayName('2027-05-19')).toContain('Kurban Bayramı 4. Gün');
  });
});