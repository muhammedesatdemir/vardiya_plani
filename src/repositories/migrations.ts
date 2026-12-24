/**
 * Veri dosyası migrasyonları (saf fonksiyonlar — test edilebilir).
 *
 * FileRepository diskten okuduğu ham JSON'u buradan geçirir. Kurallar:
 * - Kullanıcı verisi (planlı günler, kullanıcı şablonları, düzenlenmiş
 *   saatler) asla ezilmez.
 * - Sürüm 1 → 2 (v1.1): yeni hazır vardiya tipleri ve şablonlar yalnızca
 *   eksikse eklenir; sürüm 2 → 3 vardiya hatırlatıcı ayarlarını ekler.
 *   Kullanıcı sonradan silerse varsayılan şablonlar geri gelmez.
 * - Arayüzü kaldırılan eski ayar alanları atılır.
 */

import type {
  AppSettings,
  InShiftReminder,
  Position,
  ProgramTemplate,
  ReminderSettings,
  ShiftType,
} from '../types';
import type { StorageData } from './types';
import {
  DEFAULT_SHIFT_TYPES,
  DEFAULT_TEMPLATES,
  DEFAULT_SETTINGS,
  LEGACY_SABAH_COLOR,
  LEGACY_OFF_COLOR,
  V2_SHIFT_TYPE_IDS,
  V2_TEMPLATE_IDS,
} from '../constants/shifts';

export const CURRENT_DATA_VERSION = 3;

const LEGACY_SETTING_KEYS = ['weekStartsOnMonday', 'showOffVariants', 'onboardingDone'];

export function stripLegacySettings(settings: AppSettings): AppSettings {
  const copy = { ...settings } as AppSettings & Record<string, unknown>;
  for (const key of LEGACY_SETTING_KEYS) delete copy[key];
  return copy;
}

function validMinutes(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 1440;
}

export function normalizeReminderSettings(value: unknown): ReminderSettings {
  const input = value && typeof value === 'object'
    ? value as Partial<ReminderSettings>
    : {};

  const perShiftPreMinutes: Record<string, number> = {};
  if (input.perShiftPreMinutes && typeof input.perShiftPreMinutes === 'object') {
    for (const [code, minutes] of Object.entries(input.perShiftPreMinutes)) {
      if (code && validMinutes(minutes)) perShiftPreMinutes[code] = minutes;
    }
  }

  const inShiftReminders: InShiftReminder[] = [];
  if (Array.isArray(input.inShiftReminders)) {
    const usedIds = new Set<string>();
    for (const [index, raw] of input.inShiftReminders.entries()) {
      if (!raw || typeof raw !== 'object') continue;
      const rule = raw as Record<string, unknown>;
      const baseId = typeof rule.id === 'string' && rule.id.length > 0
        ? rule.id
        : `migrated-${index + 1}`;
      let id = baseId;
      let suffix = 1;
      while (usedIds.has(id)) id = `${baseId}-${suffix++}`;
      if (rule.mode === 'interval' && validMinutes(rule.intervalMinutes)) {
        inShiftReminders.push({ id, mode: 'interval', intervalMinutes: rule.intervalMinutes });
        usedIds.add(id);
      } else if (rule.mode === 'offset' && validMinutes(rule.offsetMinutes)) {
        inShiftReminders.push({ id, mode: 'offset', offsetMinutes: rule.offsetMinutes });
        usedIds.add(id);
      } else if (
        rule.mode === 'fixed' &&
        typeof rule.time === 'string' &&
        /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(rule.time)
      ) {
        inShiftReminders.push({ id, mode: 'fixed', time: rule.time });
        usedIds.add(id);
      }
    }
  }

  return {
    enabled: input.enabled === true,
    preShiftEnabled: input.preShiftEnabled !== false,
    preShiftMinutes: validMinutes(input.preShiftMinutes) ? input.preShiftMinutes : 60,
    perShiftPreMinutes,
    inShiftReminders,
    soundMode: input.soundMode === 'prominent'
      ? 'prominent'
      : input.soundMode === 'default'
        ? 'default'
        : DEFAULT_SETTINGS.reminderSettings.soundMode,
  };
}

/**
 * Eski paletteki, kullanıcının dokunmadığı Sabah/Off renklerini günceller.
 * Özelleştirilmiş renkler korunur.
 */
export function migrateShiftColors(shiftTypes: ShiftType[]): { shiftTypes: ShiftType[]; changed: boolean } {
  let changed = false;
  const next = shiftTypes.map((st) => {
    if (st.code === '0715' && st.color?.toUpperCase() === LEGACY_SABAH_COLOR) {
      changed = true;
      return { ...st, color: '#16A34A' };
    }
    if (
      (st.code === 'OFF' || st.code === 'OFF1' || st.code === 'OFF2') &&
      st.color?.toUpperCase() === LEGACY_OFF_COLOR
    ) {
      changed = true;
      return { ...st, color: '#94A3B8' };
    }
    return st;
  });
  return { shiftTypes: next, changed };
}

/**
 * Sürüm 1 → 2: v1.1 hazır vardiya tiplerini ve şablonlarını eksikse ekler.
 * Vardiya tipi kimliği veya kodu zaten varsa eklenmez (kullanıcı verisi
 * öncelikli). Şablon kimliği varsa eklenmez.
 */
export function addV2Defaults(
  shiftTypes: ShiftType[],
  templates: ProgramTemplate[]
): { shiftTypes: ShiftType[]; templates: ProgramTemplate[] } {
  const nextShifts = [...shiftTypes];
  for (const id of V2_SHIFT_TYPE_IDS) {
    const def = DEFAULT_SHIFT_TYPES.find((st) => st.id === id);
    if (!def) continue;
    const exists = nextShifts.some((st) => st.id === def.id || st.code === def.code);
    if (!exists) nextShifts.push({ ...def });
  }

  const nextTemplates = [...templates];
  for (const id of V2_TEMPLATE_IDS) {
    const def = DEFAULT_TEMPLATES.find((t) => t.id === id);
    if (!def) continue;
    if (!nextTemplates.some((t) => t.id === def.id)) {
      nextTemplates.push({ ...def, steps: [...def.steps], isActive: false });
    }
  }

  return { shiftTypes: nextShifts, templates: nextTemplates };
}

export interface MigrationResult {
  data: StorageData;
  /** true ise sonuç diske geri yazılmalı. */
  changed: boolean;
}

/**
 * Diskten okunan ham veriyi güncel şemaya taşır. Geçersiz / eksik alanlar
 * varsayılanlarla doldurulur (önceki load() davranışıyla aynı).
 */
export function migrateStorageData(raw: unknown): MigrationResult {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<StorageData>;
  let changed = false;

  let shiftTypes: ShiftType[] =
    Array.isArray(input.shiftTypes) && input.shiftTypes.length > 0
      ? input.shiftTypes
      : DEFAULT_SHIFT_TYPES.map((st) => ({ ...st }));
  let templates: ProgramTemplate[] =
    Array.isArray(input.templates) && input.templates.length > 0
      ? input.templates
      : DEFAULT_TEMPLATES.map((t) => ({ ...t, steps: [...t.steps] }));
  const plannedDays =
    input.plannedDays && typeof input.plannedDays === 'object' ? input.plannedDays : {};
  const positions: Position[] = Array.isArray(input.positions) ? input.positions : [];

  let settings: AppSettings = { ...DEFAULT_SETTINGS };
  if (input.settings && typeof input.settings === 'object') {
    const merged = { ...DEFAULT_SETTINGS, ...input.settings };
    settings = stripLegacySettings(merged);
    if (Object.keys(settings).length !== Object.keys(merged).length) changed = true;
  }
  const previousReminderSettings = JSON.stringify(settings.reminderSettings);
  settings = {
    ...settings,
    reminderSettings: normalizeReminderSettings(settings.reminderSettings),
  };
  if (JSON.stringify(settings.reminderSettings) !== previousReminderSettings) changed = true;

  const colors = migrateShiftColors(shiftTypes);
  shiftTypes = colors.shiftTypes;
  changed = changed || colors.changed;

  const version = typeof input.version === 'number' ? input.version : 1;
  if (version < 2) {
    const added = addV2Defaults(shiftTypes, templates);
    shiftTypes = added.shiftTypes;
    templates = added.templates;
    changed = true;
  }
  if (version < 3) changed = true;

  return {
    data: {
      shiftTypes,
      templates,
      plannedDays,
      settings,
      positions,
      version: CURRENT_DATA_VERSION,
    },
    changed,
  };
}
