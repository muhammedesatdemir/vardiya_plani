/**
 * Default Shift Types
 *
 * These are the system defaults based on real-world Excel data.
 * Users can customize these in settings.
 */

import type { ShiftType, ProgramTemplate, AppSettings } from '../types';

// ============================================
// DEFAULT SHIFT TYPES
// ============================================

/** Veri sürümü 2 (v1.1) ile eklenen varsayılanların kimlikleri. */
export const V2_SHIFT_TYPE_IDS = ['shift_2424', 'shift_0820', 'shift_2008', 'shift_0830'];
export const V2_TEMPLATE_IDS = ['template_2448', 'template_1224', 'template_5_2', 'template_6_1'];

// Legacy color values — used by the migration in fileRepository to upgrade
// users who installed before the palette was tightened (sabah was too light
// against off/izin gray).
export const LEGACY_SABAH_COLOR = '#22C55E';
export const LEGACY_OFF_COLOR = '#9CA3AF';

export const DEFAULT_SHIFT_TYPES: ShiftType[] = [
  {
    id: 'shift_0715',
    code: '0715',
    name: 'Sabah',
    shortName: 'S',
    color: '#16A34A', // emerald-600 — deeper green so it doesn't blend with off/izin
    startTime: '07:00',
    endTime: '15:00',
    isWorking: true,
    isOvernight: false,
    isEditable: true,
  },
  {
    id: 'shift_1523',
    code: '1523',
    name: 'Öğle',
    shortName: 'Ö',
    color: '#F97316', // orange
    startTime: '15:00',
    endTime: '23:00',
    isWorking: true,
    isOvernight: false,
    isEditable: true,
  },
  {
    id: 'shift_2307',
    code: '2307',
    name: 'Gece',
    shortName: 'G',
    color: '#3B82F6', // blue
    startTime: '23:00',
    endTime: '07:00',
    isWorking: true,
    isOvernight: true,
    isEditable: true,
  },
  {
    id: 'shift_off',
    code: 'OFF',
    name: 'Off',
    shortName: 'Off',
    color: '#94A3B8', // slate-400 — clearly different family from sabah's green
    startTime: null,
    endTime: null,
    isWorking: false,
    isOvernight: false,
    isEditable: true,
  },
  // v1.1 (veri sürümü 2) ile eklenen vardiya tipleri. Mevcut kullanıcılara
  // fileRepository yüklenirken migrations.ts aracılığıyla bir kez eklenir.
  {
    id: 'shift_2424',
    code: '2424',
    name: 'Nöbet',
    shortName: 'N',
    color: '#7C3AED', // violet-600
    startTime: '08:00',
    endTime: '08:00', // başlangıç = bitiş → 24 saatlik nöbet, ertesi gün biter
    isWorking: true,
    isOvernight: true,
    isEditable: true,
  },
  {
    id: 'shift_0820',
    code: '0820',
    name: 'Gündüz 12s',
    shortName: 'Gü',
    color: '#0D9488', // teal-600
    startTime: '08:00',
    endTime: '20:00',
    isWorking: true,
    isOvernight: false,
    isEditable: true,
  },
  {
    id: 'shift_2008',
    code: '2008',
    name: 'Gece 12s',
    shortName: 'Ge',
    color: '#4338CA', // indigo-700
    startTime: '20:00',
    endTime: '08:00',
    isWorking: true,
    isOvernight: true,
    isEditable: true,
  },
  {
    id: 'shift_0830',
    code: '0830',
    name: 'Mesai',
    shortName: 'M',
    color: '#0284C7', // sky-600
    startTime: '08:30',
    endTime: '17:30',
    isWorking: true,
    isOvernight: false,
    isEditable: true,
  },
  // Internal OFF variants - used for cycle differentiation, displayed as "Off" in UI
  {
    id: 'shift_off1',
    code: 'OFF1',
    name: 'Off',
    shortName: 'Off',
    color: '#94A3B8', // slate-400 — same as OFF for visual consistency
    startTime: null,
    endTime: null,
    isWorking: false,
    isOvernight: false,
    isEditable: true,
  },
  {
    id: 'shift_off2',
    code: 'OFF2',
    name: 'Off',
    shortName: 'Off',
    color: '#94A3B8', // slate-400 — same as OFF for visual consistency
    startTime: null,
    endTime: null,
    isWorking: false,
    isOvernight: false,
    isEditable: true,
  },
];

// ============================================
// DEFAULT TEMPLATES
// ============================================

export const DEFAULT_TEMPLATES: ProgramTemplate[] = [
  {
    id: 'template_byg_a1',
    name: 'BYG-A1',
    cycleLength: 8,
    steps: ['OFF1', 'OFF2', '0715', '0715', '1523', '1523', '2307', '2307'],
    isActive: true,
    isDefault: true,
  },
  {
    id: 'template_byg_b1',
    name: 'BYG-B1',
    cycleLength: 8,
    steps: ['2307', 'OFF1', 'OFF2', '0715', '0715', '1523', '1523', '2307'],
    isActive: false,
    isDefault: true,
  },
  {
    id: 'template_byg_c1',
    name: 'BYG-C1',
    cycleLength: 8,
    steps: ['OFF2', '0715', '0715', '1523', '1523', '2307', '2307', 'OFF1'],
    isActive: false,
    isDefault: true,
  },
  {
    id: 'template_byg_d1',
    name: 'BYG-D1',
    cycleLength: 8,
    steps: ['0715', '1523', '1523', '2307', '2307', 'OFF1', 'OFF2', '0715'],
    isActive: false,
    isDefault: true,
  },
  // v1.1 (veri sürümü 2) hazır şablonları
  {
    id: 'template_2448',
    name: '24/48 Nöbet',
    cycleLength: 3,
    steps: ['2424', 'OFF1', 'OFF2'],
    isActive: false,
    isDefault: true,
  },
  {
    id: 'template_1224',
    name: '12/24 Gündüz-Gece',
    cycleLength: 3,
    steps: ['0820', '2008', 'OFF'],
    isActive: false,
    isDefault: true,
  },
  {
    id: 'template_5_2',
    name: '5+2 Ofis',
    cycleLength: 7,
    steps: ['0830', '0830', '0830', '0830', '0830', 'OFF1', 'OFF2'],
    isActive: false,
    isDefault: true,
  },
  {
    id: 'template_6_1',
    name: '6+1 Sanayi',
    cycleLength: 7,
    steps: ['0830', '0830', '0830', '0830', '0830', '0830', 'OFF'],
    isActive: false,
    isDefault: true,
  },
];

// ============================================
// DEFAULT SETTINGS
// ============================================

export const DEFAULT_SETTINGS: AppSettings = {
  activeTemplateId: 'template_byg_a1',
  theme: 'light',
  reminderSettings: {
    enabled: false,
    preShiftEnabled: true,
    preShiftMinutes: 60,
    perShiftPreMinutes: {},
    inShiftReminders: [],
    soundMode: 'prominent',
  },
};

// ============================================
// HELPERS
// ============================================

/**
 * Get shift type by code
 */
export function getShiftByCode(
  shiftTypes: ShiftType[],
  code: string
): ShiftType | undefined {
  return shiftTypes.find((st) => st.code === code);
}

/**
 * Check if a shift code represents an overnight shift
 */
export function isOvernightShift(shiftType: ShiftType): boolean {
  return shiftType.isOvernight;
}

/**
 * Check if a shift code represents a working day
 */
export function isWorkingShift(shiftType: ShiftType): boolean {
  return shiftType.isWorking;
}

/**
 * Is this one of the OFF codes? (OFF1/OFF2 are shown as a single "Off" in UI)
 */
export function isOffCode(code: string): boolean {
  return code === 'OFF' || code === 'OFF1' || code === 'OFF2';
}
