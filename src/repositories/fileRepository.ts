/**
 * File-Based Persistent Repository
 *
 * Uses expo-file-system v55 new API (File, Paths) for persistent local storage.
 * Fully synchronous — no async hydration needed.
 *
 * Strategy:
 * - On first access: sync read from file → populate in-memory cache
 * - On read: from in-memory cache (fast)
 * - On write: update cache + sync write to file
 * - External interface: IScheduleRepository (synchronous)
 *
 * Storage: Single JSON file at Paths.document/vardiya-plani-data.json
 */

import { File as ExpoFile, Paths } from 'expo-file-system';
import type {
  ShiftType,
  ProgramTemplate,
  PlannedDay,
  AppSettings,
  Position,
} from '../types';
import type { IScheduleRepository, StorageData } from './types';
import {
  DEFAULT_SHIFT_TYPES,
  DEFAULT_TEMPLATES,
  DEFAULT_SETTINGS,
} from '../constants/shifts';
import { migrateStorageData, CURRENT_DATA_VERSION } from './migrations';
import { getDaysInRange, getDaysInMonthRange } from '../utils/date';

// ============================================
// CONSTANTS
// ============================================

const STORAGE_FILE = 'vardiya-plani-data.json';
/** Yazım sırasında kullanılan geçici dosya. */
const TEMP_FILE = `${STORAGE_FILE}.tmp`;
/** Bir önceki başarılı kayıt. */
const BACKUP_FILE = `${STORAGE_FILE}.bak`;

// File.move nesnenin yolunu değiştirdiği için her kullanımda yeni nesne alınır.
function storageFile(name: string = STORAGE_FILE): ExpoFile {
  return new ExpoFile(Paths.document, name);
}

function deleteIfExists(name: string): void {
  const file = storageFile(name);
  if (file.exists) file.delete();
}

/** Açılışta veri dosyasıyla ilgili kullanıcıya bildirilmesi gereken durum. */
export type LoadIssue = 'restored-from-backup' | 'unreadable';

function parseStored(name: string): unknown | null {
  try {
    const value: unknown = JSON.parse(storageFile(name).textSync());
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

// ============================================
// FILE REPOSITORY
// ============================================

export class FileRepository implements IScheduleRepository {
  // In-memory cache
  private shiftTypes: ShiftType[] = [...DEFAULT_SHIFT_TYPES];
  private templates: ProgramTemplate[] = [...DEFAULT_TEMPLATES];
  private plannedDays: Record<string, PlannedDay> = {};
  private settings: AppSettings = { ...DEFAULT_SETTINGS };
  private positions: Position[] = [];
  private isLoaded = false;
  private loadIssue: LoadIssue | null = null;

  // ============================================
  // LOAD — sync read from file on first access
  // ============================================

  /**
   * Load data from file into memory cache.
   * Called automatically on first repository access.
   * Uses synchronous file read (textSync) so no async needed.
   */
  load(): void {
    if (this.isLoaded) return;
    this.isLoaded = true;

    try {
      // Sıra önemli: asıl dosya, yarıda kalmış yazımın yeni kopyası, eski kayıt.
      const names = [STORAGE_FILE, TEMP_FILE, BACKUP_FILE];
      const existing = names.filter((name) => storageFile(name).exists);
      if (existing.length === 0) return;

      for (const name of existing) {
        const raw = parseStored(name);
        if (!raw) continue;

        // Şema geçişleri (sürüm 1 → 3, eski renkler, eski ayar alanları)
        // saf fonksiyonda yapılır — bkz. migrations.ts ve testleri.
        const { data, changed } = migrateStorageData(raw);
        this.shiftTypes = data.shiftTypes;
        this.templates = data.templates;
        this.plannedDays = data.plannedDays;
        this.settings = data.settings;
        this.positions = data.positions ?? [];
        if (name !== STORAGE_FILE) {
          if (name === BACKUP_FILE) this.loadIssue = 'restored-from-backup';
          this.quarantine();
          this.save();
        } else if (changed) {
          this.save();
        }
        return;
      }

      this.loadIssue = 'unreadable';
      this.quarantine();
    } catch (error) {
      if (__DEV__) {
        console.error('[Persist] Load failed, using defaults:', error);
      }
    }
  }

  /** Okunamayan asıl dosyayı silmek yerine ayrı adla saklar. */
  private quarantine(): void {
    const file = storageFile();
    if (!file.exists || parseStored(STORAGE_FILE)) return;
    file.move(storageFile(`${STORAGE_FILE}.corrupt-${Date.now()}`));
  }

  /** Açılış sorununu bir kez döndürür. */
  consumeLoadIssue(): LoadIssue | null {
    const issue = this.loadIssue;
    this.loadIssue = null;
    return issue;
  }

  // ============================================
  // SAVE — sync write to file
  // ============================================

  private save(): void {
    try {
      const data: StorageData = {
        shiftTypes: this.shiftTypes,
        templates: this.templates,
        plannedDays: this.plannedDays,
        settings: this.settings,
        positions: this.positions,
        version: CURRENT_DATA_VERSION,
      };

      const json = JSON.stringify(data);
      storageFile(TEMP_FILE).write(json);
      // Yalnızca sağlam bir asıl dosya yedeğin yerine geçer.
      if (parseStored(STORAGE_FILE)) {
        deleteIfExists(BACKUP_FILE);
        storageFile().move(storageFile(BACKUP_FILE));
      } else {
        deleteIfExists(STORAGE_FILE);
      }
      storageFile(TEMP_FILE).move(storageFile());
    } catch (error) {
      if (__DEV__) {
        console.error('[Persist] Save failed:', error);
      }
    }
  }

  // ============================================
  // PLANNED DAYS
  // ============================================

  getPlannedDay(date: string): PlannedDay | null {
    return this.plannedDays[date] ?? null;
  }

  getAllPlannedDays(): Record<string, PlannedDay> {
    return { ...this.plannedDays };
  }

  getPlannedDaysInRange(startDate: string, endDate: string): PlannedDay[] {
    const dateRange = getDaysInRange(startDate, endDate);
    return dateRange
      .map((date) => this.plannedDays[date])
      .filter((day): day is PlannedDay => day !== undefined);
  }

  getPlannedDaysByMonth(year: number, month: number): PlannedDay[] {
    const dateRange = getDaysInMonthRange(year, month);
    return dateRange
      .map((date) => this.plannedDays[date])
      .filter((day): day is PlannedDay => day !== undefined);
  }

  setPlannedDay(day: PlannedDay): void {
    this.plannedDays[day.date] = { ...day };
    this.save();
  }

  setPlannedDays(newDays: PlannedDay[]): void {
    for (const day of newDays) {
      this.plannedDays[day.date] = { ...day };
    }
    this.save();
  }

  deletePlannedDay(date: string): void {
    delete this.plannedDays[date];
    this.save();
  }

  lockPlannedDay(date: string): void {
    const day = this.plannedDays[date];
    if (day) {
      day.isLocked = true;
      this.save();
    }
  }

  unlockPlannedDay(date: string): void {
    const day = this.plannedDays[date];
    if (day) {
      day.isLocked = false;
      this.save();
    }
  }

  // ============================================
  // SHIFT TYPES
  // ============================================

  getShiftTypes(): ShiftType[] {
    return [...this.shiftTypes];
  }

  getShiftTypeByCode(code: string): ShiftType | null {
    return this.shiftTypes.find((st) => st.code === code) ?? null;
  }

  setShiftType(shiftType: ShiftType): void {
    const index = this.shiftTypes.findIndex((st) => st.id === shiftType.id);
    if (index >= 0) {
      this.shiftTypes[index] = { ...shiftType };
    } else {
      this.shiftTypes.push({ ...shiftType });
    }
    this.save();
  }

  deleteShiftType(id: string): void {
    this.shiftTypes = this.shiftTypes.filter((st) => st.id !== id);
    this.save();
  }

  // ============================================
  // TEMPLATES
  // ============================================

  getTemplates(): ProgramTemplate[] {
    return [...this.templates];
  }

  getActiveTemplate(): ProgramTemplate | null {
    if (!this.settings.activeTemplateId) return null;
    return this.getTemplateById(this.settings.activeTemplateId);
  }

  getTemplateById(id: string): ProgramTemplate | null {
    return this.templates.find((t) => t.id === id) ?? null;
  }

  setTemplate(template: ProgramTemplate): void {
    const index = this.templates.findIndex((t) => t.id === template.id);
    if (index >= 0) {
      this.templates[index] = { ...template };
    } else {
      this.templates.push({ ...template });
    }
    this.save();
  }

  deleteTemplate(id: string): void {
    this.templates = this.templates.filter((t) => t.id !== id);
    if (this.settings.activeTemplateId === id) {
      this.settings.activeTemplateId = null;
    }
    this.save();
  }

  setActiveTemplate(templateId: string): void {
    for (const template of this.templates) {
      template.isActive = template.id === templateId;
    }
    this.settings.activeTemplateId = templateId;
    this.save();
  }

  // ============================================
  // SETTINGS
  // ============================================

  getSettings(): AppSettings {
    return { ...this.settings };
  }

  setSettings(partial: Partial<AppSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.save();
  }

  // ============================================
  // POSITIONS (Görev / Bölüm)
  // ============================================

  getPositions(): Position[] {
    return this.positions.map((p) => ({ ...p }));
  }

  setPosition(position: Position): void {
    const index = this.positions.findIndex((p) => p.id === position.id);
    if (index >= 0) {
      this.positions[index] = { ...position };
    } else {
      this.positions.push({ ...position });
    }
    this.save();
  }

  deletePosition(id: string): void {
    this.positions = this.positions.filter((p) => p.id !== id);
    this.save();
  }

  // ============================================
  // DATA MANAGEMENT
  // ============================================

  exportAllData(): string {
    const data: StorageData = {
      shiftTypes: this.shiftTypes,
      templates: this.templates,
      plannedDays: this.plannedDays,
      settings: this.settings,
      positions: this.positions,
      version: CURRENT_DATA_VERSION,
    };
    return JSON.stringify(data, null, 2);
  }

  importData(data: StorageData): void {
    this.shiftTypes = data.shiftTypes;
    this.templates = data.templates;
    this.plannedDays = { ...data.plannedDays };
    this.settings = { ...data.settings };
    this.positions = data.positions ?? [];
    this.save();
  }

  clearAllData(): void {
    this.shiftTypes = [];
    this.templates = [];
    this.plannedDays = {};
    this.settings = { ...DEFAULT_SETTINGS };
    this.positions = [];
    this.save();
    // "Tüm verileri sil" sonrası eski verinin kopyası kalmamalı.
    try {
      deleteIfExists(BACKUP_FILE);
      for (const entry of Paths.document.list()) {
        if (entry.name.startsWith(`${STORAGE_FILE}.corrupt-`)) entry.delete();
      }
    } catch (error) {
      if (__DEV__) {
        console.error('[Persist] Backup cleanup failed:', error);
      }
    }
  }

  initializeDefaults(): void {
    let changed = false;

    if (this.shiftTypes.length === 0) {
      this.shiftTypes = [...DEFAULT_SHIFT_TYPES];
      changed = true;
    }
    if (this.templates.length === 0) {
      this.templates = [...DEFAULT_TEMPLATES];
      changed = true;
    }

    if (changed && !this.settings.activeTemplateId && this.templates.length > 0) {
      const defaultActive = this.templates.find((t) => t.isActive);
      if (defaultActive) {
        this.settings.activeTemplateId = defaultActive.id;
      }
    }

    if (changed) {
      this.save();
    }
  }
}

// ============================================
// SINGLETON — survives Metro hot reload
// ============================================

const GLOBAL_KEY = '__vardiya_plani_repo__';

function getGlobal(): Record<string, unknown> {
  return (typeof globalThis !== 'undefined' ? globalThis : global) as unknown as Record<string, unknown>;
}

export function getFileRepository(): FileRepository {
  const g = getGlobal();
  if (!g[GLOBAL_KEY]) {
    const repo = new FileRepository();
    repo.load(); // Sync load from disk — instant
    repo.initializeDefaults();
    g[GLOBAL_KEY] = repo;
  }
  return g[GLOBAL_KEY] as FileRepository;
}
