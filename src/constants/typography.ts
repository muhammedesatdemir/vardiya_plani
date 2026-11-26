/**
 * Yazı ölçeği sınırları (Android "Yazı tipi boyutu" / iOS Dynamic Type).
 *
 * Büyük yazı ayarı kapatılmaz (görme zorluğu olan kullanıcılar için gerekli);
 * yalnızca sabit ölçülü, sıkışık alanlarda büyüme sınırlanır ki metin kartın
 * dışına taşmasın veya düzen bozulmasın. Kaydırılabilen serbest metinlerde
 * (notlar, açıklamalar, ayarlar listesi) sınır uygulanmaz.
 */

/** Kart başlıkları, butonlar, ana ekran blokları. */
export const MAX_FONT_SCALE = 1.3;

/** Çok sıkışık, sabit boyutlu hücreler: takvim günleri, 7 gün şeridi, rozetler. */
export const DENSE_MAX_FONT_SCALE = 1.15;
