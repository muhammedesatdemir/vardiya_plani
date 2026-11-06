/**
 * Türkiye Resmi Tatilleri (frontend gösterimi için)
 *
 * Yalnızca takvimde küçük bir marker ve gün detayında bir etiket göstermek
 * üzere tutulan sabit liste. Bu veri arka uç / iş mantığı için kaynak
 * değildir — vardiya planlamasına etki etmez.
 *
 * İslami bayram tarihleri (Ramazan / Kurban) her yıl değişir. 2026-2031
 * tarihleri static olarak tutulur; yeni yıllar resmi takvim doğrulamasıyla
 * aynı yapıya eklenebilir.
 *
 * i18n (v2plan.md Bölüm 9 Faz 3): `name` stays the Turkish label (used as
 * the i18next `defaultValue` fallback and for any non-UI/debug use). Each
 * entry also carries a stable `id`, unrelated to the date, used to look up
 * the localized display name at `calendar.holidays.<id>` in the active UI
 * language — see `getHolidayDisplayName` below. Country selection is
 * independent from UI language; this module resolves the selected static
 * country calendar for display only.
 */

import i18n from '../i18n';
import {
  DEFAULT_HOLIDAY_COUNTRY,
  HOLIDAY_COUNTRY_LABELS,
  HOLIDAY_COUNTRY_METADATA,
  SUPPORTED_HOLIDAY_COUNTRIES,
  resolveHolidayCountry,
} from './holidayCatalog';
import type { HolidayCountryCode, HolidayRecord } from './holidayCatalog';
import {
  ANGOLA_HOLIDAYS_2026_2027,
  AUSTRALIA_CORE_HOLIDAYS_2026_2027,
  BRAZIL_HOLIDAYS_2026_2027,
  CANADA_FEDERAL_HOLIDAYS_2026_2027,
  IRELAND_HOLIDAYS_2026_2027,
  MOZAMBIQUE_HOLIDAYS_2026_2027,
  NEW_ZEALAND_HOLIDAYS_2026_2027,
} from './holidayData/part1';
import {
  ARGENTINA_HOLIDAYS_2026_2027,
  BELGIUM_HOLIDAYS_2026_2027,
  CHILE_HOLIDAYS_2026_2027,
  COLOMBIA_HOLIDAYS_2026_2027,
  MEXICO_HOLIDAYS_2026_2027,
  PERU_HOLIDAYS_2026_2027,
  SWITZERLAND_HOLIDAYS_2026_2027,
} from './holidayData/part2';
import {
  AUSTRIA_HOLIDAYS_2026_2027,
  INDONESIA_HOLIDAYS_2026_2027,
  IRAN_HOLIDAYS_2026,
  PHILIPPINES_HOLIDAYS_2026_2027,
  SAN_MARINO_HOLIDAYS_2026_2027,
  SINGAPORE_HOLIDAYS_2026_2027,
  THAILAND_HOLIDAYS_2026_2027,
} from './holidayData/part3';
import {
  AFGHANISTAN_HOLIDAYS_2026_2027,
  EGYPT_HOLIDAYS_2026_2027,
  JORDAN_HOLIDAYS_2026_2027,
  MOROCCO_HOLIDAYS_2026_2027,
  OMAN_HOLIDAYS_2026_2027,
  UAE_HOLIDAYS_2026_2027,
  QATAR_HOLIDAYS_2026_2027,
} from './holidayData/part4';
import {
  BAHRAIN_HOLIDAYS_2026_2027,
  BELARUS_HOLIDAYS_2026_2027,
  KAZAKHSTAN_HOLIDAYS_2026_2027,
  KUWAIT_HOLIDAYS_2026_2027,
  TUNISIA_HOLIDAYS_2026_2027,
} from './holidayData/part5';
import {
  ENGLAND_WALES_BANK_HOLIDAYS_2026_2031,
  FRANCE_HOLIDAYS_2026_2031,
  GERMANY_HOLIDAYS_2026_2027,
  INDIA_CENTRAL_HOLIDAYS_2026,
  ITALY_HOLIDAYS_2026_2027,
  JAPAN_HOLIDAYS_2026_2027,
  MALAYSIA_HOLIDAYS_2026_2027,
  POLAND_HOLIDAYS_2026_2027,
  PORTUGAL_HOLIDAYS_2026_2027,
  RUSSIA_HOLIDAYS_2026_2027,
  SAUDI_ARABIA_HOLIDAYS_2026_2027,
  SOUTH_KOREA_HOLIDAYS_2026_2027,
  SPAIN_HOLIDAYS_2026_2027,
  TURKEY_HOLIDAYS_2026_2031,
  UKRAINE_HOLIDAYS_2026_2027,
  US_FEDERAL_HOLIDAYS_2026_2031,
  VIETNAM_HOLIDAYS_2026_2027,
} from './holidayData/legacy/index';

export {
  ANGOLA_HOLIDAYS_2026_2027,
  AUSTRALIA_CORE_HOLIDAYS_2026_2027,
  BRAZIL_HOLIDAYS_2026_2027,
  CANADA_FEDERAL_HOLIDAYS_2026_2027,
  IRELAND_HOLIDAYS_2026_2027,
  MOZAMBIQUE_HOLIDAYS_2026_2027,
  NEW_ZEALAND_HOLIDAYS_2026_2027,
} from './holidayData/part1';
export {
  ARGENTINA_HOLIDAYS_2026_2027,
  BELGIUM_HOLIDAYS_2026_2027,
  CHILE_HOLIDAYS_2026_2027,
  COLOMBIA_HOLIDAYS_2026_2027,
  MEXICO_HOLIDAYS_2026_2027,
  PERU_HOLIDAYS_2026_2027,
  SWITZERLAND_HOLIDAYS_2026_2027,
} from './holidayData/part2';
export {
  AUSTRIA_HOLIDAYS_2026_2027,
  INDONESIA_HOLIDAYS_2026_2027,
  IRAN_HOLIDAYS_2026,
  PHILIPPINES_HOLIDAYS_2026_2027,
  SAN_MARINO_HOLIDAYS_2026_2027,
  SINGAPORE_HOLIDAYS_2026_2027,
  THAILAND_HOLIDAYS_2026_2027,
} from './holidayData/part3';
export {
  AFGHANISTAN_HOLIDAYS_2026_2027,
  EGYPT_HOLIDAYS_2026_2027,
  JORDAN_HOLIDAYS_2026_2027,
  MOROCCO_HOLIDAYS_2026_2027,
  OMAN_HOLIDAYS_2026_2027,
  UAE_HOLIDAYS_2026_2027,
  QATAR_HOLIDAYS_2026_2027,
} from './holidayData/part4';
export {
  BAHRAIN_HOLIDAYS_2026_2027,
  BELARUS_HOLIDAYS_2026_2027,
  KAZAKHSTAN_HOLIDAYS_2026_2027,
  KUWAIT_HOLIDAYS_2026_2027,
  TUNISIA_HOLIDAYS_2026_2027,
} from './holidayData/part5';
export {
  ENGLAND_WALES_BANK_HOLIDAYS_2026_2031,
  FRANCE_HOLIDAYS_2026_2031,
  GERMANY_HOLIDAYS_2026_2027,
  INDIA_CENTRAL_HOLIDAYS_2026,
  ITALY_HOLIDAYS_2026_2027,
  JAPAN_HOLIDAYS_2026_2027,
  MALAYSIA_HOLIDAYS_2026_2027,
  POLAND_HOLIDAYS_2026_2027,
  PORTUGAL_HOLIDAYS_2026_2027,
  RUSSIA_HOLIDAYS_2026_2027,
  SAUDI_ARABIA_HOLIDAYS_2026_2027,
  SOUTH_KOREA_HOLIDAYS_2026_2027,
  SPAIN_HOLIDAYS_2026_2027,
  TURKEY_HOLIDAYS_2026_2031,
  UKRAINE_HOLIDAYS_2026_2027,
  US_FEDERAL_HOLIDAYS_2026_2031,
  VIETNAM_HOLIDAYS_2026_2027,
} from './holidayData/legacy/index';

export type TurkeyHoliday = HolidayRecord;
export type { HolidayCountryCode, HolidayCountryMetadata } from './holidayCatalog';
export {
  DEFAULT_HOLIDAY_COUNTRY,
  HOLIDAY_COUNTRY_LABELS,
  HOLIDAY_COUNTRY_METADATA,
  SUPPORTED_HOLIDAY_COUNTRIES,
  resolveHolidayCountry,
};



/**
 * U.S. federal holidays using the official observed weekday when a holiday
 * falls on a weekend. State holidays and private-employer policies are out
 * of scope for this calendar.
 */


/**
 * GOV.UK England and Wales bank holidays. 2026-2028 are published entries;
 * 2029-2031 are recurring-calendar estimates until GOV.UK publishes them.
 */














/** Central-government gazetted holidays; state/UT and restricted holidays excluded. */






/** Islamic dates are subject to official moon-sighting and sector rules. */










const TURKEY_HOLIDAY_INDEX: Record<string, TurkeyHoliday[]> = TURKEY_HOLIDAYS_2026_2031.reduce(
  (acc, h) => {
    (acc[h.date] ??= []).push(h);
    return acc;
  },
  {} as Record<string, TurkeyHoliday[]>,
);

const US_FEDERAL_HOLIDAY_INDEX: Record<string, HolidayRecord[]> = US_FEDERAL_HOLIDAYS_2026_2031.reduce(
  (acc, h) => {
    (acc[h.date] ??= []).push(h);
    return acc;
  },
  {} as Record<string, HolidayRecord[]>,
);

const ENGLAND_WALES_HOLIDAY_INDEX: Record<string, HolidayRecord[]> = ENGLAND_WALES_BANK_HOLIDAYS_2026_2031.reduce(
  (acc, h) => {
    (acc[h.date] ??= []).push(h);
    return acc;
  },
  {} as Record<string, HolidayRecord[]>,
);

function createHolidayIndex(records: readonly HolidayRecord[]): Record<string, HolidayRecord[]> {
  return records.reduce((acc, holiday) => {
    (acc[holiday.date] ??= []).push(holiday);
    return acc;
  }, {} as Record<string, HolidayRecord[]>);
}

const FRANCE_HOLIDAY_INDEX = createHolidayIndex(FRANCE_HOLIDAYS_2026_2031);
const ITALY_HOLIDAY_INDEX = createHolidayIndex(ITALY_HOLIDAYS_2026_2027);
const PORTUGAL_HOLIDAY_INDEX = createHolidayIndex(PORTUGAL_HOLIDAYS_2026_2027);
const GERMANY_HOLIDAY_INDEX = createHolidayIndex(GERMANY_HOLIDAYS_2026_2027);
const SPAIN_HOLIDAY_INDEX = createHolidayIndex(SPAIN_HOLIDAYS_2026_2027);
const JAPAN_HOLIDAY_INDEX = createHolidayIndex(JAPAN_HOLIDAYS_2026_2027);
const INDIA_CENTRAL_HOLIDAY_INDEX = createHolidayIndex(INDIA_CENTRAL_HOLIDAYS_2026);
const SOUTH_KOREA_HOLIDAY_INDEX = createHolidayIndex(SOUTH_KOREA_HOLIDAYS_2026_2027);
const POLAND_HOLIDAY_INDEX = createHolidayIndex(POLAND_HOLIDAYS_2026_2027);
const SAUDI_ARABIA_HOLIDAY_INDEX = createHolidayIndex(SAUDI_ARABIA_HOLIDAYS_2026_2027);
const RUSSIA_HOLIDAY_INDEX = createHolidayIndex(RUSSIA_HOLIDAYS_2026_2027);
const VIETNAM_HOLIDAY_INDEX = createHolidayIndex(VIETNAM_HOLIDAYS_2026_2027);
const MALAYSIA_HOLIDAY_INDEX = createHolidayIndex(MALAYSIA_HOLIDAYS_2026_2027);
const UKRAINE_HOLIDAY_INDEX = createHolidayIndex(UKRAINE_HOLIDAYS_2026_2027);
const IRELAND_HOLIDAY_INDEX = createHolidayIndex(IRELAND_HOLIDAYS_2026_2027);
const CANADA_FEDERAL_HOLIDAY_INDEX = createHolidayIndex(CANADA_FEDERAL_HOLIDAYS_2026_2027);
const AUSTRALIA_CORE_HOLIDAY_INDEX = createHolidayIndex(AUSTRALIA_CORE_HOLIDAYS_2026_2027);
const NEW_ZEALAND_HOLIDAY_INDEX = createHolidayIndex(NEW_ZEALAND_HOLIDAYS_2026_2027);
const BRAZIL_HOLIDAY_INDEX = createHolidayIndex(BRAZIL_HOLIDAYS_2026_2027);
const ANGOLA_HOLIDAY_INDEX = createHolidayIndex(ANGOLA_HOLIDAYS_2026_2027);
const MOZAMBIQUE_HOLIDAY_INDEX = createHolidayIndex(MOZAMBIQUE_HOLIDAYS_2026_2027);
const MEXICO_HOLIDAY_INDEX = createHolidayIndex(MEXICO_HOLIDAYS_2026_2027);
const ARGENTINA_HOLIDAY_INDEX = createHolidayIndex(ARGENTINA_HOLIDAYS_2026_2027);
const COLOMBIA_HOLIDAY_INDEX = createHolidayIndex(COLOMBIA_HOLIDAYS_2026_2027);
const CHILE_HOLIDAY_INDEX = createHolidayIndex(CHILE_HOLIDAYS_2026_2027);
const PERU_HOLIDAY_INDEX = createHolidayIndex(PERU_HOLIDAYS_2026_2027);
const BELGIUM_HOLIDAY_INDEX = createHolidayIndex(BELGIUM_HOLIDAYS_2026_2027);
const SWITZERLAND_HOLIDAY_INDEX = createHolidayIndex(SWITZERLAND_HOLIDAYS_2026_2027);
const AUSTRIA_HOLIDAY_INDEX = createHolidayIndex(AUSTRIA_HOLIDAYS_2026_2027);
const SAN_MARINO_HOLIDAY_INDEX = createHolidayIndex(SAN_MARINO_HOLIDAYS_2026_2027);
const INDONESIA_HOLIDAY_INDEX = createHolidayIndex(INDONESIA_HOLIDAYS_2026_2027);
const SINGAPORE_HOLIDAY_INDEX = createHolidayIndex(SINGAPORE_HOLIDAYS_2026_2027);
const PHILIPPINES_HOLIDAY_INDEX = createHolidayIndex(PHILIPPINES_HOLIDAYS_2026_2027);
const THAILAND_HOLIDAY_INDEX = createHolidayIndex(THAILAND_HOLIDAYS_2026_2027);
const IRAN_HOLIDAY_INDEX = createHolidayIndex(IRAN_HOLIDAYS_2026);
const AFGHANISTAN_HOLIDAY_INDEX = createHolidayIndex(AFGHANISTAN_HOLIDAYS_2026_2027);
const UAE_HOLIDAY_INDEX = createHolidayIndex(UAE_HOLIDAYS_2026_2027);
const EGYPT_HOLIDAY_INDEX = createHolidayIndex(EGYPT_HOLIDAYS_2026_2027);
const MOROCCO_HOLIDAY_INDEX = createHolidayIndex(MOROCCO_HOLIDAYS_2026_2027);
const JORDAN_HOLIDAY_INDEX = createHolidayIndex(JORDAN_HOLIDAYS_2026_2027);
const QATAR_HOLIDAY_INDEX = createHolidayIndex(QATAR_HOLIDAYS_2026_2027);
const OMAN_HOLIDAY_INDEX = createHolidayIndex(OMAN_HOLIDAYS_2026_2027);
const KUWAIT_HOLIDAY_INDEX = createHolidayIndex(KUWAIT_HOLIDAYS_2026_2027);
const BAHRAIN_HOLIDAY_INDEX = createHolidayIndex(BAHRAIN_HOLIDAYS_2026_2027);
const TUNISIA_HOLIDAY_INDEX = createHolidayIndex(TUNISIA_HOLIDAYS_2026_2027);
const KAZAKHSTAN_HOLIDAY_INDEX = createHolidayIndex(KAZAKHSTAN_HOLIDAYS_2026_2027);
const BELARUS_HOLIDAY_INDEX = createHolidayIndex(BELARUS_HOLIDAYS_2026_2027);

const HOLIDAY_INDEX_BY_COUNTRY: Record<HolidayCountryCode, Record<string, HolidayRecord[]>> = {
  TR: TURKEY_HOLIDAY_INDEX,
  US: US_FEDERAL_HOLIDAY_INDEX,
  'GB-EW': ENGLAND_WALES_HOLIDAY_INDEX,
  FR: FRANCE_HOLIDAY_INDEX,
  IT: ITALY_HOLIDAY_INDEX,
  PT: PORTUGAL_HOLIDAY_INDEX,
  DE: GERMANY_HOLIDAY_INDEX,
  ES: SPAIN_HOLIDAY_INDEX,
  JP: JAPAN_HOLIDAY_INDEX,
  'IN-CENTRAL': INDIA_CENTRAL_HOLIDAY_INDEX,
  KR: SOUTH_KOREA_HOLIDAY_INDEX,
  PL: POLAND_HOLIDAY_INDEX,
  SA: SAUDI_ARABIA_HOLIDAY_INDEX,
  RU: RUSSIA_HOLIDAY_INDEX,
  VN: VIETNAM_HOLIDAY_INDEX,
  MY: MALAYSIA_HOLIDAY_INDEX,
  UA: UKRAINE_HOLIDAY_INDEX,
  IE: IRELAND_HOLIDAY_INDEX,
  CA: CANADA_FEDERAL_HOLIDAY_INDEX,
  'AU-CORE': AUSTRALIA_CORE_HOLIDAY_INDEX,
  NZ: NEW_ZEALAND_HOLIDAY_INDEX,
  BR: BRAZIL_HOLIDAY_INDEX,
  AO: ANGOLA_HOLIDAY_INDEX,
  MZ: MOZAMBIQUE_HOLIDAY_INDEX,
  MX: MEXICO_HOLIDAY_INDEX,
  AR: ARGENTINA_HOLIDAY_INDEX,
  CO: COLOMBIA_HOLIDAY_INDEX,
  CL: CHILE_HOLIDAY_INDEX,
  PE: PERU_HOLIDAY_INDEX,
  BE: BELGIUM_HOLIDAY_INDEX,
  CH: SWITZERLAND_HOLIDAY_INDEX,
  AT: AUSTRIA_HOLIDAY_INDEX,
  SM: SAN_MARINO_HOLIDAY_INDEX,
  ID: INDONESIA_HOLIDAY_INDEX,
  SG: SINGAPORE_HOLIDAY_INDEX,
  PH: PHILIPPINES_HOLIDAY_INDEX,
  TH: THAILAND_HOLIDAY_INDEX,
  IR: IRAN_HOLIDAY_INDEX,
  AF: AFGHANISTAN_HOLIDAY_INDEX,
  AE: UAE_HOLIDAY_INDEX,
  EG: EGYPT_HOLIDAY_INDEX,
  MA: MOROCCO_HOLIDAY_INDEX,
  JO: JORDAN_HOLIDAY_INDEX,
  QA: QATAR_HOLIDAY_INDEX,
  OM: OMAN_HOLIDAY_INDEX,
  KW: KUWAIT_HOLIDAY_INDEX,
  BH: BAHRAIN_HOLIDAY_INDEX,
  TN: TUNISIA_HOLIDAY_INDEX,
  KZ: KAZAKHSTAN_HOLIDAY_INDEX,
  BY: BELARUS_HOLIDAY_INDEX,
};

export const HOLIDAY_RECORDS_BY_COUNTRY: Record<HolidayCountryCode, readonly HolidayRecord[]> = {
  TR: TURKEY_HOLIDAYS_2026_2031,
  US: US_FEDERAL_HOLIDAYS_2026_2031,
  'GB-EW': ENGLAND_WALES_BANK_HOLIDAYS_2026_2031,
  FR: FRANCE_HOLIDAYS_2026_2031,
  IT: ITALY_HOLIDAYS_2026_2027,
  PT: PORTUGAL_HOLIDAYS_2026_2027,
  DE: GERMANY_HOLIDAYS_2026_2027,
  ES: SPAIN_HOLIDAYS_2026_2027,
  JP: JAPAN_HOLIDAYS_2026_2027,
  'IN-CENTRAL': INDIA_CENTRAL_HOLIDAYS_2026,
  KR: SOUTH_KOREA_HOLIDAYS_2026_2027,
  PL: POLAND_HOLIDAYS_2026_2027,
  SA: SAUDI_ARABIA_HOLIDAYS_2026_2027,
  RU: RUSSIA_HOLIDAYS_2026_2027,
  VN: VIETNAM_HOLIDAYS_2026_2027,
  MY: MALAYSIA_HOLIDAYS_2026_2027,
  UA: UKRAINE_HOLIDAYS_2026_2027,
  IE: IRELAND_HOLIDAYS_2026_2027,
  CA: CANADA_FEDERAL_HOLIDAYS_2026_2027,
  'AU-CORE': AUSTRALIA_CORE_HOLIDAYS_2026_2027,
  NZ: NEW_ZEALAND_HOLIDAYS_2026_2027,
  BR: BRAZIL_HOLIDAYS_2026_2027,
  AO: ANGOLA_HOLIDAYS_2026_2027,
  MZ: MOZAMBIQUE_HOLIDAYS_2026_2027,
  MX: MEXICO_HOLIDAYS_2026_2027,
  AR: ARGENTINA_HOLIDAYS_2026_2027,
  CO: COLOMBIA_HOLIDAYS_2026_2027,
  CL: CHILE_HOLIDAYS_2026_2027,
  PE: PERU_HOLIDAYS_2026_2027,
  BE: BELGIUM_HOLIDAYS_2026_2027,
  CH: SWITZERLAND_HOLIDAYS_2026_2027,
  AT: AUSTRIA_HOLIDAYS_2026_2027,
  SM: SAN_MARINO_HOLIDAYS_2026_2027,
  ID: INDONESIA_HOLIDAYS_2026_2027,
  SG: SINGAPORE_HOLIDAYS_2026_2027,
  PH: PHILIPPINES_HOLIDAYS_2026_2027,
  TH: THAILAND_HOLIDAYS_2026_2027,
  IR: IRAN_HOLIDAYS_2026,
  AF: AFGHANISTAN_HOLIDAYS_2026_2027,
  AE: UAE_HOLIDAYS_2026_2027,
  EG: EGYPT_HOLIDAYS_2026_2027,
  MA: MOROCCO_HOLIDAYS_2026_2027,
  JO: JORDAN_HOLIDAYS_2026_2027,
  QA: QATAR_HOLIDAYS_2026_2027,
  OM: OMAN_HOLIDAYS_2026_2027,
  KW: KUWAIT_HOLIDAYS_2026_2027,
  BH: BAHRAIN_HOLIDAYS_2026_2027,
  TN: TUNISIA_HOLIDAYS_2026_2027,
  KZ: KAZAKHSTAN_HOLIDAYS_2026_2027,
  BY: BELARUS_HOLIDAYS_2026_2027,
};

function getHolidayRecords(
  dateISO: string,
  countryCode: HolidayCountryCode,
): HolidayRecord[] | undefined {
  return HOLIDAY_INDEX_BY_COUNTRY[countryCode]?.[dateISO];
}

/**
 * ISO tarihten (YYYY-MM-DD) resmi tatilin Türkçe adını döner; tatil değilse
 * null. Not: bu, `name` alanının ham (çevrilmemiş) halidir — ekranda
 * gösterilecek yerelleştirilmiş metin için `getHolidayDisplayName` kullanın.
 */
export function getHolidayName(
  dateISO: string,
  _countryCode: HolidayCountryCode = DEFAULT_HOLIDAY_COUNTRY,
): string | null {
  return getHolidayRecords(dateISO, _countryCode)
    ?.map((holiday) => `${holiday.name}${holiday.isObserved ? ' (Observed)' : ''}${holiday.isEstimated ? ' (Estimated)' : ''}`)
    .join(' / ') ?? null;
}

/**
 * ISO tarihten (YYYY-MM-DD) resmi tatilin stabil id'sini döner (tarihten
 * bağımsız, `calendar.holidays.<id>` çeviri anahtarlarıyla eşleşir); tatil
 * değilse null.
 */
export function getHolidayId(
  dateISO: string,
  _countryCode: HolidayCountryCode = DEFAULT_HOLIDAY_COUNTRY,
): string | null {
  return getHolidayRecords(dateISO, _countryCode)?.[0]?.id ?? null;
}

/**
 * ISO tarihte aynı güne denk gelen tüm resmi tatil stabil id'lerini döner.
 */
export function getHolidayIds(
  dateISO: string,
  _countryCode: HolidayCountryCode = DEFAULT_HOLIDAY_COUNTRY,
): string[] {
  return getHolidayRecords(dateISO, _countryCode)?.map((holiday) => holiday.id) ?? [];
}

/**
 * Verilen ISO tarihin resmi tatil olup olmadığını döner.
 */
export function isHoliday(
  dateISO: string,
  _countryCode: HolidayCountryCode = DEFAULT_HOLIDAY_COUNTRY,
): boolean {
  return getHolidayRecords(dateISO, _countryCode) !== undefined;
}

/**
 * ISO tarihten (YYYY-MM-DD) resmi tatilin, aktif UI dilinde yerelleştirilmiş
 * adını döner; tatil değilse null. Çeviri `calendar.holidays.<id>` anahtarı
 * üzerinden çözülür; eksik bir çeviri varsa Türkçe `name` alanına düşer.
 * Yalnızca görüntüleme metnini etkiler — tarih eşleştirme/iş mantığı
 * (`isHoliday`, `HOLIDAY_INDEX`) değişmez.
 */
export function getHolidayDisplayName(
  dateISO: string,
  _countryCode: HolidayCountryCode = DEFAULT_HOLIDAY_COUNTRY,
): string | null {
  const holidays = getHolidayRecords(dateISO, _countryCode);
  if (!holidays) return null;
  if (!i18n.isInitialized) return getHolidayName(dateISO, _countryCode);
  return holidays
    .map((holiday) => {
      const name = i18n.t(`calendar:holidays.${holiday.id}`, { defaultValue: holiday.name });
      const observedSuffix = holiday.isObserved && !name.toLowerCase().includes('observed')
        ? i18n.t('calendar:holidayObservedSuffix', { defaultValue: ' (Observed)' })
        : '';
      const estimatedSuffix = holiday.isEstimated
        ? i18n.t('calendar:holidayEstimatedSuffix', { defaultValue: ' (Estimated)' })
        : '';
      return `${name}${observedSuffix}${estimatedSuffix}`;
    })
    .join(' / ');
}
