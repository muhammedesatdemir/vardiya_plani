import { describe, test, expect } from 'vitest';
import {
  migrateStorageData,
  addV2Defaults,
  stripLegacySettings,
  CURRENT_DATA_VERSION,
} from './migrations';
import {
  DEFAULT_SHIFT_TYPES,
  DEFAULT_TEMPLATES,
  DEFAULT_SETTINGS,
  V2_SHIFT_TYPE_IDS,
  V2_TEMPLATE_IDS,
} from '../constants/shifts';
import type { ProgramTemplate, ShiftType, PlannedDay } from '../types';

// v1.0'daki varsayılanlar (v2 eklemeleri hariç)
const V1_SHIFTS: ShiftType[] = DEFAULT_SHIFT_TYPES.filter((st) => !V2_SHIFT_TYPE_IDS.includes(st.id));
const V1_TEMPLATES: ProgramTemplate[] = DEFAULT_TEMPLATES.filter((t) => !V2_TEMPLATE_IDS.includes(t.id));

const userTemplate: ProgramTemplate = {
  id: 'template_1700000000000', name: 'Benim düzenim', cycleLength: 4,
  steps: ['0715', '0715', 'OFF1', 'OFF2'], isActive: true, isDefault: false,
};

const plannedDay: PlannedDay = {
  date: '2026-11-20', shiftCode: '0715', isLocked: true, source: 'manual',
  templateId: null, note: 'not', overtimeMinutes: 60,
};

function v1File() {
  return {
    shiftTypes: V1_SHIFTS.map((st) => (st.code === '0715' ? { ...st, startTime: '06:00' } : st)),
    templates: [...V1_TEMPLATES, userTemplate],
    plannedDays: { '2026-11-20': plannedDay },
    settings: {
      activeTemplateId: userTemplate.id,
      theme: 'dark',
      weekStartsOnMonday: true,
      showOffVariants: false,
      onboardingDone: false,
    },
    version: 1,
  };
}

describe('migrateStorageData: sürüm 1 → 3', () => {
  test('yeni vardiya tipleri, şablonlar ve hatırlatıcı varsayılanları eklenir', () => {
    const { data, changed } = migrateStorageData(v1File());
    expect(changed).toBe(true);
    expect(data.version).toBe(CURRENT_DATA_VERSION);
    expect(data.version).toBe(3);
    for (const id of V2_SHIFT_TYPE_IDS) expect(data.shiftTypes.some((st) => st.id === id)).toBe(true);
    for (const id of V2_TEMPLATE_IDS) expect(data.templates.some((t) => t.id === id)).toBe(true);
    expect(data.settings.reminderSettings).toEqual(DEFAULT_SETTINGS.reminderSettings);
  });

  test('kullanıcı verisi korunur: şablon, aktif şablon, düzenlenmiş saat, planlı gün', () => {
    const { data } = migrateStorageData(v1File());
    expect(data.templates.find((t) => t.id === userTemplate.id)).toEqual(userTemplate);
    expect(data.settings.activeTemplateId).toBe(userTemplate.id);
    expect(data.settings.theme).toBe('dark');
    expect(data.shiftTypes.find((st) => st.code === '0715')?.startTime).toBe('06:00');
    expect(data.plannedDays['2026-11-20']).toEqual(plannedDay);
  });

  test('eklenen şablonlar aktif değildir; aktif şablon tek kalır', () => {
    const { data } = migrateStorageData(v1File());
    for (const id of V2_TEMPLATE_IDS) {
      expect(data.templates.find((t) => t.id === id)?.isActive).toBe(false);
    }
  });

  test('eski ayar alanları atılır', () => {
    const { data } = migrateStorageData(v1File());
    const keys = Object.keys(data.settings);
    expect(keys).not.toContain('weekStartsOnMonday');
    expect(keys).not.toContain('showOffVariants');
    expect(keys).not.toContain('onboardingDone');
  });

  test('version alanı olmayan (çok eski) dosya da sürüm 1 sayılır', () => {
    const file = v1File() as Record<string, unknown>;
    delete file.version;
    const { data } = migrateStorageData(file);
    expect(data.templates.some((t) => t.id === 'template_2448')).toBe(true);
  });

  test('şablonların tüm adımları mevcut vardiya kodlarına karşılık gelir', () => {
    const { data } = migrateStorageData(v1File());
    const codes = new Set(data.shiftTypes.map((st) => st.code));
    for (const t of data.templates) {
      for (const step of t.steps) expect(codes.has(step)).toBe(true);
      expect(t.steps).toHaveLength(t.cycleLength);
    }
  });
});

describe('migrateStorageData: sürüm 2 → 3', () => {
  test('mevcut v2 plan ve kullanıcı ayarları korunarak hatırlatıcılar kapalı başlar', () => {
    const previous = migrateStorageData(v1File()).data;
    const v2 = {
      ...previous,
      version: 2,
      plannedDays: { ...previous.plannedDays, '2026-11-21': { ...plannedDay, date: '2026-11-21' } },
      settings: { ...previous.settings, theme: 'dark' as const },
    };
    delete (v2.settings as Partial<typeof v2.settings>).reminderSettings;

    const { data, changed } = migrateStorageData(v2);
    expect(changed).toBe(true);
    expect(data.version).toBe(3);
    expect(data.settings.theme).toBe('dark');
    expect(data.settings.reminderSettings).toEqual(DEFAULT_SETTINGS.reminderSettings);
    expect(data.plannedDays).toEqual(v2.plannedDays);
  });

  test('stored reminder preferences are preserved and invalid rules are discarded', () => {
    const previous = migrateStorageData(v1File()).data;
    const v2 = {
      ...previous,
      version: 2,
      settings: {
        ...previous.settings,
        reminderSettings: {
          enabled: true,
          preShiftEnabled: true,
          preShiftMinutes: 45,
          perShiftPreMinutes: { '0715': 90, invalid: -3 },
          inShiftReminders: [
            { id: 'hourly', mode: 'interval', intervalMinutes: 120 },
            { id: 'bad', mode: 'fixed', time: '25:80' },
          ],
          soundMode: 'prominent',
        },
      },
    };
    const { data } = migrateStorageData(v2);
    expect(data.settings.reminderSettings).toEqual({
      enabled: true,
      preShiftEnabled: true,
      preShiftMinutes: 45,
      perShiftPreMinutes: { '0715': 90 },
      inShiftReminders: [{ id: 'hourly', mode: 'interval', intervalMinutes: 120 }],
      soundMode: 'prominent',
    });
  });

  test('kullanıcının sildiği yeni şablon geri gelmez', () => {
    const first = migrateStorageData(v1File()).data;
    const withoutOne = { ...first, templates: first.templates.filter((t) => t.id !== 'template_6_1') };
    const { data, changed } = migrateStorageData(JSON.parse(JSON.stringify(withoutOne)));
    expect(data.templates.some((t) => t.id === 'template_6_1')).toBe(false);
    expect(changed).toBe(false);
  });

  test('migrasyon idempotenttir', () => {
    const once = migrateStorageData(v1File()).data;
    const twice = migrateStorageData(JSON.parse(JSON.stringify(once))).data;
    expect(twice).toEqual(once);
  });

  test('görev listesi korunur, yoksa boş liste', () => {
    const once = migrateStorageData(v1File()).data;
    expect(once.positions).toEqual([]);
    const withPos = { ...once, positions: [{ id: 'p1', name: 'Dikim' }] };
    expect(migrateStorageData(withPos).data.positions).toEqual([{ id: 'p1', name: 'Dikim' }]);
  });
});

describe('migrateStorageData: bozuk / boş veri', () => {
  test('null → varsayılanlar', () => {
    const { data } = migrateStorageData(null);
    expect(data.shiftTypes).toHaveLength(DEFAULT_SHIFT_TYPES.length);
    expect(data.templates).toHaveLength(DEFAULT_TEMPLATES.length);
    expect(data.settings).toEqual(DEFAULT_SETTINGS);
  });

  test('eski Sabah rengi güncellenir, özel renk korunur', () => {
    const file = v1File();
    file.shiftTypes = file.shiftTypes.map((st) =>
      st.code === '0715' ? { ...st, color: '#22c55e' } : st.code === '2307' ? { ...st, color: '#123456' } : st,
    );
    const { data } = migrateStorageData(file);
    expect(data.shiftTypes.find((st) => st.code === '0715')?.color).toBe('#16A34A');
    expect(data.shiftTypes.find((st) => st.code === '2307')?.color).toBe('#123456');
  });
});

describe('addV2Defaults', () => {
  test('aynı kodlu vardiya varsa eklenmez', () => {
    const custom: ShiftType = { ...V1_SHIFTS[0]!, id: 'custom', code: '2424' };
    const { shiftTypes } = addV2Defaults([...V1_SHIFTS, custom], V1_TEMPLATES);
    expect(shiftTypes.filter((st) => st.code === '2424')).toHaveLength(1);
    expect(shiftTypes.find((st) => st.code === '2424')?.id).toBe('custom');
  });
});

test('stripLegacySettings diğer alanlara dokunmaz', () => {
  const s = stripLegacySettings({
    activeTemplateId: 'x', theme: 'light', defaultOvertimeRate: 200,
    ...( { onboardingDone: true } as object),
  } as never);
  expect(s).toEqual({ activeTemplateId: 'x', theme: 'light', defaultOvertimeRate: 200 });
});
