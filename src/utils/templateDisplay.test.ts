import { describe, test, expect } from 'vitest';
import {
  getTemplateDisplayName,
  getTemplatePattern,
  getTemplateDisplayInfo,
  sortTemplatesForDisplay,
} from './templateDisplay';
import { DEFAULT_SHIFT_TYPES, DEFAULT_TEMPLATES } from '../constants/shifts';
import type { ProgramTemplate } from '../types';

const byId = (id: string) => DEFAULT_TEMPLATES.find((t) => t.id === id)!;

describe('getTemplateDisplayName', () => {
  test('dört eski hazır şablon ekip adıyla ayrışır, ham kod görünmez', () => {
    const names = ['template_byg_a1', 'template_byg_b1', 'template_byg_c1', 'template_byg_d1'].map((id) =>
      getTemplateDisplayName(byId(id)),
    );
    expect(names).toEqual([
      '8 Gün Döngü · A Ekibi',
      '8 Gün Döngü · B Ekibi',
      '8 Gün Döngü · C Ekibi',
      '8 Gün Döngü · D Ekibi',
    ]);
    for (const n of names) expect(n).not.toContain('BYG');
  });

  test('tüm hazır şablon adları benzersiz', () => {
    const names = DEFAULT_TEMPLATES.map(getTemplateDisplayName);
    expect(new Set(names).size).toBe(names.length);
  });

  test('v1.1 şablonları kendi adıyla görünür', () => {
    expect(getTemplateDisplayName(byId('template_2448'))).toBe('24/48 Nöbet');
    expect(getTemplateDisplayName(byId('template_5_2'))).toBe('5+2 Ofis');
  });

  test('kimliği bilinmeyen eski kod biçimi genel ada döner', () => {
    expect(getTemplateDisplayName({ name: 'BYG-X9', steps: [], cycleLength: 6 })).toBe('6 Gün Döngü');
  });

  test('kullanıcı şablonu adı korunur; boş/tek harf okunur hâle gelir', () => {
    expect(getTemplateDisplayName({ name: ' Benim düzenim ', steps: [], cycleLength: 4, isDefault: false })).toBe('Benim düzenim');
    expect(getTemplateDisplayName({ name: '', steps: [], cycleLength: 4, isDefault: false })).toBe('Özel Düzen');
    expect(getTemplateDisplayName({ name: 'X', steps: [], cycleLength: 4, isDefault: false })).toBe('X (Özel Düzen)');
  });
});

describe('getTemplatePattern / getTemplateDisplayInfo', () => {
  test('ardışık aynı vardiyalar gruplanır, OFF1/OFF2 tek "izin"', () => {
    expect(getTemplatePattern(byId('template_byg_a1').steps, DEFAULT_SHIFT_TYPES))
      .toBe('2 izin → 2 sabah → 2 öğle → 2 gece');
    expect(getTemplatePattern(byId('template_1224').steps, DEFAULT_SHIFT_TYPES))
      .toBe('1 gündüz 12s → 1 gece 12s → 1 izin');
  });

  test('alt başlık iş/izin sayısını verir', () => {
    expect(getTemplateDisplayInfo(byId('template_6_1'), DEFAULT_SHIFT_TYPES).subtitle)
      .toBe('7 günlük döngü • 6 iş, 1 izin');
  });
});

describe('sortTemplatesForDisplay', () => {
  const mine: ProgramTemplate = {
    id: 'template_123', name: 'Benim', cycleLength: 2, steps: ['0715', 'OFF'], isActive: false, isDefault: false,
  };
  const list = [...DEFAULT_TEMPLATES, mine];

  test('önce aktif, sonra kullanıcı şablonları, sonra hazırlar (sıra korunur)', () => {
    const sorted = sortTemplatesForDisplay(list, 'template_5_2').map((t) => t.id);
    expect(sorted[0]).toBe('template_5_2');
    expect(sorted[1]).toBe('template_123');
    expect(sorted.slice(2)).toEqual(DEFAULT_TEMPLATES.map((t) => t.id).filter((id) => id !== 'template_5_2'));
  });

  test('aktif yoksa kullanıcı şablonları başa gelir; girdi değişmez', () => {
    const copy = [...list];
    const sorted = sortTemplatesForDisplay(list, null);
    expect(sorted[0]?.id).toBe('template_123');
    expect(list).toEqual(copy);
  });
});
