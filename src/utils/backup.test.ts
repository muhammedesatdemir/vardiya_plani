import { describe, expect, test } from 'vitest';
import { MemoryRepository } from '../repositories/memoryRepository';
import { buildBackupFileName, parseBackup } from './backup';

function sample(): MemoryRepository {
  const repo = new MemoryRepository();
  repo.initializeDefaults();
  repo.setPlannedDay({
    date: '2026-04-08', shiftCode: '0715', isLocked: true, source: 'manual',
    templateId: null, note: 'Türkçe not: çğıöşü', overtimeMinutes: 90,
  });
  return repo;
}

describe('yedek', () => {
  test('dışa aktarılan veri aynen geri yüklenir', () => {
    const source = sample();
    const result = parseBackup(source.exportAllData());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const target = new MemoryRepository();
    target.initializeDefaults();
    target.importData(result.data);
    expect(target.getAllPlannedDays()).toEqual(source.getAllPlannedDays());
    expect(target.getTemplates()).toEqual(source.getTemplates());
    expect(target.getShiftTypes()).toEqual(source.getShiftTypes());
  });

  test.each([
    ['JSON olmayan metin', 'merhaba'],
    ['başka bir JSON', '{"a":1}'],
    ['yarım dosya', sample().exportAllData().slice(0, 200)],
    ['hatalı gün kaydı', JSON.stringify({ version: 3, settings: {}, shiftTypes: [], templates: [], plannedDays: { '2026-01-01': null } })],
    ['yeni sürüm', JSON.stringify({ version: 99 })],
  ])('%s reddedilir', (_name, text) => {
    expect(parseBackup(text).ok).toBe(false);
  });

  test('dosya adı tarihi içerir', () => {
    expect(buildBackupFileName(new Date(2026, 3, 8))).toBe('vardiya-plani-yedek-2026-04-08.json');
  });
});
