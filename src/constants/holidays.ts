/**
 * Türkiye Resmi Tatilleri (frontend gösterimi ve mesai özeti sayımı için)
 *
 * Takvimde küçük bir marker, gün detayında bir etiket ve Mesai Özeti'ndeki
 * "resmî tatilde çalışılan gün" sayımı için tutulan sabit liste. Vardiya
 * planlamasına etki etmez.
 *
 * İslami bayram tarihleri (Ramazan / Kurban) her yıl değişir. Kaynak:
 * Diyanet İşleri Başkanlığı dini günler takvimi (2026 ve 2027), basında yer
 * alan takvimlerle 26 Kasım 2026'da çapraz kontrol edildi.
 *
 * Yeni yıl eklemek: HOLIDAYS_BY_YEAR'a bir satır (dizi) eklemek yeterlidir.
 * Aynı güne birden fazla tatil düşebilir (ör. 19 Mayıs 2027 = Kurban
 * Bayramı 4. Gün + Gençlik ve Spor Bayramı); bu durumda adlar birleştirilir.
 */

export interface TurkeyHoliday {
  date: string; // YYYY-MM-DD
  name: string;
  /** Arife günleri: öğleden sonra başlayan yarım gün tatil. */
  halfDay?: boolean;
}

const HOLIDAYS_2026: TurkeyHoliday[] = [
  { date: '2026-01-01', name: 'Yılbaşı' },
  { date: '2026-03-19', name: 'Ramazan Bayramı Arifesi', halfDay: true },
  { date: '2026-03-20', name: 'Ramazan Bayramı 1. Gün' },
  { date: '2026-03-21', name: 'Ramazan Bayramı 2. Gün' },
  { date: '2026-03-22', name: 'Ramazan Bayramı 3. Gün' },
  { date: '2026-04-23', name: 'Ulusal Egemenlik ve Çocuk Bayramı' },
  { date: '2026-05-01', name: 'Emek ve Dayanışma Günü' },
  { date: '2026-05-19', name: 'Atatürk’ü Anma, Gençlik ve Spor Bayramı' },
  { date: '2026-05-26', name: 'Kurban Bayramı Arifesi', halfDay: true },
  { date: '2026-05-27', name: 'Kurban Bayramı 1. Gün' },
  { date: '2026-05-28', name: 'Kurban Bayramı 2. Gün' },
  { date: '2026-05-29', name: 'Kurban Bayramı 3. Gün' },
  { date: '2026-05-30', name: 'Kurban Bayramı 4. Gün' },
  { date: '2026-07-15', name: 'Demokrasi ve Millî Birlik Günü' },
  { date: '2026-08-30', name: 'Zafer Bayramı' },
  { date: '2026-10-28', name: 'Cumhuriyet Bayramı Arifesi', halfDay: true },
  { date: '2026-10-29', name: 'Cumhuriyet Bayramı' },
];

const HOLIDAYS_2027: TurkeyHoliday[] = [
  { date: '2027-01-01', name: 'Yılbaşı' },
  { date: '2027-03-08', name: 'Ramazan Bayramı Arifesi', halfDay: true },
  { date: '2027-03-09', name: 'Ramazan Bayramı 1. Gün' },
  { date: '2027-03-10', name: 'Ramazan Bayramı 2. Gün' },
  { date: '2027-03-11', name: 'Ramazan Bayramı 3. Gün' },
  { date: '2027-04-23', name: 'Ulusal Egemenlik ve Çocuk Bayramı' },
  { date: '2027-05-01', name: 'Emek ve Dayanışma Günü' },
  { date: '2027-05-15', name: 'Kurban Bayramı Arifesi', halfDay: true },
  { date: '2027-05-16', name: 'Kurban Bayramı 1. Gün' },
  { date: '2027-05-17', name: 'Kurban Bayramı 2. Gün' },
  { date: '2027-05-18', name: 'Kurban Bayramı 3. Gün' },
  { date: '2027-05-19', name: 'Kurban Bayramı 4. Gün' },
  { date: '2027-05-19', name: 'Atatürk’ü Anma, Gençlik ve Spor Bayramı' },
  { date: '2027-07-15', name: 'Demokrasi ve Millî Birlik Günü' },
  { date: '2027-08-30', name: 'Zafer Bayramı' },
  { date: '2027-10-28', name: 'Cumhuriyet Bayramı Arifesi', halfDay: true },
  { date: '2027-10-29', name: 'Cumhuriyet Bayramı' },
];

export const HOLIDAYS_BY_YEAR: Record<number, TurkeyHoliday[]> = {
  2026: HOLIDAYS_2026,
  2027: HOLIDAYS_2027,
};

interface HolidayEntry {
  names: string[];
  /** Günün tamamı tatil mi? Aynı güne tam gün bir tatil düşüyorsa true. */
  fullDay: boolean;
}

const HOLIDAY_INDEX: Record<string, HolidayEntry> = (() => {
  const index: Record<string, HolidayEntry> = {};
  for (const list of Object.values(HOLIDAYS_BY_YEAR)) {
    for (const h of list) {
      const entry = index[h.date] ?? { names: [], fullDay: false };
      entry.names.push(h.name);
      if (!h.halfDay) entry.fullDay = true;
      index[h.date] = entry;
    }
  }
  return index;
})();

/**
 * ISO tarihten (YYYY-MM-DD) resmi tatil adını döner; tatil değilse null.
 * Aynı güne iki tatil düşerse adlar " · " ile birleştirilir.
 */
export function getHolidayName(dateISO: string): string | null {
  const entry = HOLIDAY_INDEX[dateISO];
  return entry ? entry.names.join(' · ') : null;
}

/**
 * Verilen ISO tarihin resmi tatil (arife dahil) olup olmadığını döner.
 */
export function isHoliday(dateISO: string): boolean {
  return dateISO in HOLIDAY_INDEX;
}

/**
 * Günün tamamı resmi tatil mi? Arifeler (yarım gün) hariçtir. Mesai
 * Özeti'ndeki "resmî tatilde çalışılan gün" sayımı bunu kullanır.
 */
export function isFullDayHoliday(dateISO: string): boolean {
  return HOLIDAY_INDEX[dateISO]?.fullDay ?? false;
}
