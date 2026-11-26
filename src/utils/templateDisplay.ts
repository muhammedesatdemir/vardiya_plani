/**
 * Şablonların kullanıcıya gösterimi — tek kaynak.
 *
 * Ayarlar, Şablonlar, Ay Oluştur ve Toplu Değiştir ekranları şablon adını
 * buradan alır; ham iç kodlar ("BYG-A1") hiçbir ekranda görünmez. Kayıtlı
 * veri (ProgramTemplate.name) değiştirilmez — yalnızca gösterim.
 */

import type { ProgramTemplate, ShiftType } from '../types';
import { isOffCode } from '../constants/shifts';

/**
 * İlk sürümden gelen dört hazır şablon aynı 8 günlük döngünün (2 izin,
 * 2 sabah, 2 öğle, 2 gece) farklı günden başlayan hâlleridir: fabrikalardaki
 * 4 ekipli (A/B/C/D) vardiya düzeni. Kimliğe göre ekip adı verilir.
 */
const CREW_BY_TEMPLATE_ID: Record<string, string> = {
  template_byg_a1: 'A',
  template_byg_b1: 'B',
  template_byg_c1: 'C',
  template_byg_d1: 'D',
};

type TemplateLike = Pick<ProgramTemplate, 'name' | 'steps' | 'cycleLength'> &
  Partial<Pick<ProgramTemplate, 'id' | 'isDefault'>>;

/** Kullanıcıya gösterilecek şablon adı. */
export function getTemplateDisplayName(template: TemplateLike): string {
  const crew = template.id ? CREW_BY_TEMPLATE_ID[template.id] : undefined;
  if (crew) return `${template.cycleLength} Gün Döngü · ${crew} Ekibi`;

  const trimmed = template.name.trim();
  // Bilinmeyen eski iç kod biçimleri ("XYZ-A1") — okunur genel ad.
  if (trimmed.startsWith('BYG-') || /^[A-Z]+-[A-Z0-9]+$/.test(trimmed)) {
    return `${template.cycleLength} Gün Döngü`;
  }
  // Kullanıcı şablonu tek harf / boş adla kalmışsa okunur bir ad göster.
  if (!template.isDefault && trimmed.length < 2) {
    return trimmed.length === 0 ? 'Özel Düzen' : `${trimmed} (Özel Düzen)`;
  }
  return trimmed;
}

/** Adım dizisinin okunur özeti: "2 izin → 2 sabah → 2 öğle → 2 gece". */
export function getTemplatePattern(steps: string[], shiftTypes: ShiftType[]): string {
  const nameOf = (code: string): string => {
    if (isOffCode(code)) return 'İzin';
    return shiftTypes.find((s) => s.code === code)?.name || code;
  };

  const groups: { name: string; count: number }[] = [];
  for (const code of steps) {
    const name = nameOf(code);
    const last = groups[groups.length - 1];
    if (last && last.name === name) last.count++;
    else groups.push({ name, count: 1 });
  }
  return groups.map((g) => `${g.count} ${g.name.toLocaleLowerCase('tr-TR')}`).join(' → ');
}

export interface TemplateDisplayInfo {
  title: string;
  subtitle: string;
  pattern: string;
}

export function getTemplateDisplayInfo(
  template: TemplateLike,
  shiftTypes: ShiftType[]
): TemplateDisplayInfo {
  const offDays = template.steps.filter((code) => isOffCode(code)).length;
  const workDays = template.cycleLength - offDays;
  return {
    title: getTemplateDisplayName(template),
    subtitle: `${template.cycleLength} günlük döngü • ${workDays} iş, ${offDays} izin`,
    pattern: getTemplatePattern(template.steps, shiftTypes),
  };
}

/**
 * Listeleme sırası: önce `firstId` (ekran açıldığındaki aktif şablon), sonra
 * kullanıcının kendi şablonları, en sonda hazır şablonlar. Grup içi sıra
 * korunur. `firstId` ekran açılışında sabitlenmeli; aksi hâlde karta
 * dokunup aktif şablonu değiştirmek listeyi zıplatır.
 */
export function sortTemplatesForDisplay<T extends Pick<ProgramTemplate, 'id' | 'isDefault'>>(
  templates: T[],
  firstId: string | null | undefined
): T[] {
  const rank = (t: T) => (t.id === firstId ? 0 : t.isDefault ? 2 : 1);
  return templates
    .map((t, index) => ({ t, index }))
    .sort((a, b) => rank(a.t) - rank(b.t) || a.index - b.index)
    .map(({ t }) => t);
}
