export interface HolidayRecord {
  id: string;
  date: string;
  name: string;
  isObserved?: boolean;
  isEstimated?: boolean;
}

export type HolidayCountryCode =
  | 'TR' | 'US' | 'GB-EW' | 'FR' | 'IT' | 'PT' | 'DE' | 'ES' | 'JP'
  | 'IN-CENTRAL' | 'KR' | 'PL' | 'SA' | 'RU' | 'VN' | 'MY' | 'UA'
  | 'IE' | 'CA' | 'AU-CORE' | 'NZ' | 'BR' | 'AO' | 'MZ'
  | 'MX' | 'AR' | 'CO' | 'CL' | 'PE' | 'BE' | 'CH'
  | 'AT' | 'SM' | 'ID' | 'SG' | 'PH' | 'TH' | 'IR'
  | 'AF' | 'AE' | 'EG' | 'MA' | 'JO' | 'QA' | 'OM'
  | 'KW' | 'BH' | 'TN' | 'KZ' | 'BY';

export type HolidayCountryScope = 'national' | 'federal' | 'central-government' | 'core';

export interface HolidayCountryMetadata {
  code: HolidayCountryCode;
  label: string;
  scope: HolidayCountryScope;
  regionNote?: string;
  sourceUrl: string;
  lunarDatesRequireEstimate?: boolean;
}

export const DEFAULT_HOLIDAY_COUNTRY: HolidayCountryCode = 'TR';

export const HOLIDAY_COUNTRY_METADATA: Record<HolidayCountryCode, HolidayCountryMetadata> = {
  TR: { code: 'TR', label: 'Turkey', scope: 'national', sourceUrl: 'https://vakithesaplama.diyanet.gov.tr/' },
  US: { code: 'US', label: 'United States (Federal)', scope: 'federal', regionNote: 'State holidays are excluded.', sourceUrl: 'https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/' },
  'GB-EW': { code: 'GB-EW', label: 'England and Wales', scope: 'national', regionNote: 'Scotland and Northern Ireland are separate profiles.', sourceUrl: 'https://www.gov.uk/bank-holidays' },
  FR: { code: 'FR', label: 'France', scope: 'national', regionNote: 'Alsace-Moselle additions are excluded.', sourceUrl: 'https://www.service-public.fr/particuliers/vosdroits/F2405' },
  IT: { code: 'IT', label: 'Italy', scope: 'national', regionNote: 'Municipal patron holidays are excluded.', sourceUrl: 'https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:1949-05-27;260' },
  PT: { code: 'PT', label: 'Portugal', scope: 'national', regionNote: 'Madeira and Azores regional holidays are excluded.', sourceUrl: 'https://diariodarepubblica.pt/' },
  DE: { code: 'DE', label: 'Germany', scope: 'national', regionNote: 'Lander holidays are excluded.', sourceUrl: 'https://www.bundesbank.de/en/tasks/payment-systems/target2-holidays-622450' },
  ES: { code: 'ES', label: 'Spain', scope: 'national', regionNote: 'Autonomous-community and municipal holidays are excluded.', sourceUrl: 'https://www.boe.es/' },
  JP: { code: 'JP', label: 'Japan', scope: 'national', sourceUrl: 'https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html' },
  'IN-CENTRAL': { code: 'IN-CENTRAL', label: 'India (Central Government)', scope: 'central-government', regionNote: 'State, UT and restricted holidays are excluded.', sourceUrl: 'https://www.dopt.gov.in/holiday-list' },
  KR: { code: 'KR', label: 'South Korea', scope: 'national', sourceUrl: 'https://www.law.go.kr/' },
  PL: { code: 'PL', label: 'Poland', scope: 'national', regionNote: 'Employer-specific replacement days are excluded.', sourceUrl: 'https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id=WDU19510040028' },
  SA: { code: 'SA', label: 'Saudi Arabia', scope: 'national', regionNote: 'Islamic dates are subject to official confirmation.', sourceUrl: 'https://www.spa.gov.sa/en', lunarDatesRequireEstimate: true },
  RU: { code: 'RU', label: 'Russia', scope: 'national', regionNote: 'Annual transfer arrangements are excluded.', sourceUrl: 'https://government.ru/' },
  VN: { code: 'VN', label: 'Vietnam', scope: 'national', regionNote: 'Annual government-selected transfer days are excluded.', sourceUrl: 'https://chinhphu.vn/', lunarDatesRequireEstimate: true },
  MY: { code: 'MY', label: 'Malaysia (Federal/Core)', scope: 'core', regionNote: 'State-specific holidays are excluded.', sourceUrl: 'https://www.kabinet.gov.my/', lunarDatesRequireEstimate: true },
  UA: { code: 'UA', label: 'Ukraine', scope: 'national', regionNote: 'Martial-law transfer rules are excluded.', sourceUrl: 'https://zakon.rada.gov.ua/laws/main/index' },
  IE: { code: 'IE', label: 'Ireland', scope: 'national', sourceUrl: 'https://www.workplacerelations.ie/' },
  CA: { code: 'CA', label: 'Canada (Federal)', scope: 'federal', regionNote: 'Province and territory holidays are excluded.', sourceUrl: 'https://www.canada.ca/en/revenue-agency/services/tax/public-holidays.html' },
  'AU-CORE': { code: 'AU-CORE', label: 'Australia (National/Core)', scope: 'core', regionNote: 'State and territory holidays are excluded.', sourceUrl: 'https://www.fairwork.gov.au/employment-conditions/public-holidays' },
  NZ: { code: 'NZ', label: 'New Zealand', scope: 'national', regionNote: 'Regional anniversary days are excluded.', sourceUrl: 'https://www.govt.nz/browse/work/public-holidays-and-work/public-holidays-and-anniversary-dates/' },
  BR: { code: 'BR', label: 'Brazil', scope: 'national', regionNote: 'State and municipal holidays are excluded.', sourceUrl: 'https://www.gov.br/' },
  AO: { code: 'AO', label: 'Angola', scope: 'national', sourceUrl: 'https://www.governo.gov.ao/' },
  MZ: { code: 'MZ', label: 'Mozambique', scope: 'national', sourceUrl: 'https://www.portaldogoverno.gov.mz/' },
  MX: { code: 'MX', label: 'Mexico (Federal)', scope: 'federal', regionNote: 'State and local holidays are excluded.', sourceUrl: 'https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf' },
  AR: { code: 'AR', label: 'Argentina', scope: 'national', regionNote: 'Provincial and ad-hoc tourism days are excluded.', sourceUrl: 'https://www.argentina.gob.ar/normativa/nacional/ley-27399-316004/texto' },
  CO: { code: 'CO', label: 'Colombia', scope: 'national', regionNote: 'Local holidays are excluded.', sourceUrl: 'https://www.funcionpublica.gov.co/eva/gestornormativo/' },
  CL: { code: 'CL', label: 'Chile', scope: 'national', regionNote: 'Regional, election and one-off closures are excluded.', sourceUrl: 'https://www.bcn.cl/leychile/' },
  PE: { code: 'PE', label: 'Peru', scope: 'national', regionNote: 'Regional and executive non-working days are excluded.', sourceUrl: 'https://www.leyes.congreso.gob.pe/' },
  BE: { code: 'BE', label: 'Belgium (Federal)', scope: 'federal', regionNote: 'Community, region and enterprise replacement days are excluded.', sourceUrl: 'https://www.employment.belgium.be/en/themes/holidays/public-holidays' },
  CH: { code: 'CH', label: 'Switzerland (Federal)', scope: 'federal', regionNote: 'Canton holidays are excluded; only Swiss National Day is included.', sourceUrl: 'https://www.fedlex.admin.ch/eli/cc/1999/404/en' },
  AT: { code: 'AT', label: 'Austria', scope: 'national', regionNote: 'State holidays are excluded.', sourceUrl: 'https://www.oesterreich.gv.at/en/themen/feiertage_und_ferien/feiertage/Seite.083000.html' },
  SM: { code: 'SM', label: 'San Marino', scope: 'national', sourceUrl: 'https://www.gov.sm/' },
  ID: { code: 'ID', label: 'Indonesia', scope: 'national', regionNote: 'Collective leave and provincial holidays are excluded.', sourceUrl: 'https://www.kemenkopmk.go.id/', lunarDatesRequireEstimate: true },
  SG: { code: 'SG', label: 'Singapore', scope: 'national', regionNote: 'Replacement and employer-specific days are excluded.', sourceUrl: 'https://www.mom.gov.sg/employment-practices/public-holidays' },
  PH: { code: 'PH', label: 'Philippines', scope: 'national', regionNote: 'Local and one-off proclamation days are excluded.', sourceUrl: 'https://www.officialgazette.gov.ph/' },
  TH: { code: 'TH', label: 'Thailand', scope: 'national', regionNote: 'Regional and unconfirmed government one-offs are excluded.', sourceUrl: 'https://www.bot.or.th/en/financial-institutions-holiday.html', lunarDatesRequireEstimate: true },
  IR: { code: 'IR', label: 'Iran', scope: 'national', regionNote: 'Lunar dates require annual official confirmation.', sourceUrl: 'https://www.time.ir/event-year' },
  AF: { code: 'AF', label: 'Afghanistan', scope: 'national', regionNote: 'Current official observance requires annual confirmation.', sourceUrl: 'https://moj.gov.af/en' },
  AE: { code: 'AE', label: 'United Arab Emirates', scope: 'national', regionNote: 'Public/private closure periods may differ; lunar dates require confirmation.', sourceUrl: 'https://u.ae/en/information-and-services/public-holidays-and-religious-occasions' },
  EG: { code: 'EG', label: 'Egypt', scope: 'national', regionNote: 'Government closure periods and lunar dates require annual confirmation.', sourceUrl: 'https://www.cabinet.gov.eg/' },
  MA: { code: 'MA', label: 'Morocco', scope: 'national', regionNote: 'Lunar dates require official confirmation.', sourceUrl: 'https://adala.justice.gov.ma/' },
  JO: { code: 'JO', label: 'Jordan', scope: 'national', regionNote: 'Lunar dates and government closure periods require confirmation.', sourceUrl: 'https://pm.gov.jo/' },
  QA: { code: 'QA', label: 'Qatar', scope: 'national', regionNote: 'Public/private arrangements may differ; lunar dates require confirmation.', sourceUrl: 'https://www.almeezan.qa/' },
  OM: { code: 'OM', label: 'Oman', scope: 'national', regionNote: 'Final dates and replacement days require annual official announcement.', sourceUrl: 'https://mjla.gov.om/' },
  KW: { code: 'KW', label: 'Kuwait', scope: 'national', regionNote: 'Government, banking and private-sector closures may differ; lunar dates require confirmation.', sourceUrl: 'https://e.gov.kw/sites/kgoenglish/Pages/ApplicationPages/GovernmentHolidays.aspx', lunarDatesRequireEstimate: true },
  BH: { code: 'BH', label: 'Bahrain', scope: 'national', regionNote: '2026 dates use the banking calendar; government/private arrangements may differ.', sourceUrl: 'https://www.cbb.gov.bh/official-bank-holidays/', lunarDatesRequireEstimate: true },
  TN: { code: 'TN', label: 'Tunisia', scope: 'national', regionNote: 'Islamic holiday duration requires the annual government communiqué.', sourceUrl: 'https://www.pm.gov.tn/fr', lunarDatesRequireEstimate: true },
  KZ: { code: 'KZ', label: 'Kazakhstan', scope: 'national', regionNote: 'Weekend transfer days are excluded; Constitution Day changed effective July 1, 2026.', sourceUrl: 'https://adilet.zan.kz/rus/docs/Z010000267_' },
  BY: { code: 'BY', label: 'Belarus', scope: 'national', regionNote: 'Radunitsa and annual transfer days require calendar-year verification.', sourceUrl: 'https://pravo.by/', lunarDatesRequireEstimate: true },
};

export const SUPPORTED_HOLIDAY_COUNTRIES = Object.keys(HOLIDAY_COUNTRY_METADATA) as HolidayCountryCode[];
export const HOLIDAY_COUNTRY_LABELS = Object.fromEntries(
  SUPPORTED_HOLIDAY_COUNTRIES.map((code) => [code, HOLIDAY_COUNTRY_METADATA[code].label]),
) as Record<HolidayCountryCode, string>;

export function resolveHolidayCountry(value: unknown): HolidayCountryCode {
  return typeof value === 'string' && SUPPORTED_HOLIDAY_COUNTRIES.includes(value as HolidayCountryCode)
    ? value as HolidayCountryCode
    : DEFAULT_HOLIDAY_COUNTRY;
}
