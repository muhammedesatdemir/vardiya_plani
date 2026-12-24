/**
 * Yedek dosyası: tüm verinin JSON kopyası.
 *
 * Saf fonksiyonlar: dosya sistemi bilmez, test edilebilir. İçe aktarılan
 * dosya kullanıcıdan geldiği için veriye dokunmadan önce doğrulanır.
 */

import type { StorageData } from '../repositories/types';
import { CURRENT_DATA_VERSION, migrateStorageData } from '../repositories/migrations';
import { EXPORT_FILE_PREFIX } from './csvExport';

export function buildBackupFileName(now: Date): string {
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `${EXPORT_FILE_PREFIX}yedek-${date}.json`;
}

export type BackupParseResult =
  | { ok: true; data: StorageData }
  | { ok: false; error: string };

const NOT_A_BACKUP = 'Bu dosya bir Vardiya Planı yedeği değil ya da bozuk.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isListOf(value: unknown, isItem: (item: Record<string, unknown>) => boolean): boolean {
  return Array.isArray(value) && value.every((item) => isRecord(item) && isItem(item));
}

export function parseBackup(text: string): BackupParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, error: NOT_A_BACKUP };
  }
  if (!isRecord(raw) || typeof raw.version !== 'number') {
    return { ok: false, error: NOT_A_BACKUP };
  }
  if (raw.version > CURRENT_DATA_VERSION) {
    return { ok: false, error: 'Bu yedek uygulamanın daha yeni bir sürümünden. Önce uygulamayı güncelleyin.' };
  }

  const valid =
    isRecord(raw.settings)
    && isListOf(raw.shiftTypes, (s) => typeof s.id === 'string' && typeof s.code === 'string' && typeof s.name === 'string')
    && isListOf(raw.templates, (t) => typeof t.id === 'string' && Array.isArray(t.steps))
    && isRecord(raw.plannedDays)
    && Object.entries(raw.plannedDays).every(
      ([date, day]) => isRecord(day) && day.date === date && typeof day.shiftCode === 'string',
    )
    && (raw.positions === undefined
      || isListOf(raw.positions, (p) => typeof p.id === 'string' && typeof p.name === 'string'));

  if (!valid) return { ok: false, error: NOT_A_BACKUP };
  return { ok: true, data: migrateStorageData(raw).data };
}
