/**
 * Schedule Store
 *
 * Main state management for the app.
 * Uses Zustand for simplicity and performance.
 */

import { create } from 'zustand';
import type {
  ShiftType,
  ProgramTemplate,
  PlannedDay,
  AppSettings,
  RevisionOptions,
  Position,
} from '../types';
import { getRepository } from '../repositories';
import type { StorageData } from '../repositories/types';
import {
  generateDays,
  planMonthSegments,
  reviseRange,
  previewRevision,
  type StartPoint,
} from '../services/schedulingEngine';
import {
  getTodayISO,
  getCurrentYearMonth,
  getPreviousMonthLastDay,
  getDaysInRange,
} from '../utils/date';
import { mark as startupMark } from '../utils/startupTimer';
import { isPositionUsed, setDefaultPositionFrom } from '../utils/positions';

// ============================================
// STATE TYPES
// ============================================

interface ScheduleState {
  // Data
  shiftTypes: ShiftType[];
  templates: ProgramTemplate[];
  plannedDays: Record<string, PlannedDay>;
  settings: AppSettings;
  positions: Position[];

  // UI State
  selectedDate: string;
  viewYear: number;
  viewMonth: number;
  // Mesai Özeti (ve ileride Aylık Notlar) için ayrı bir "seçili ay" tutuyoruz.
  // Takvim ekranındaki viewYear/viewMonth'tan bağımsız, çünkü kullanıcı takvimde
  // farklı bir aya bakarken özeti başka bir ay için açmak isteyebilir.
  summaryYear: number;
  summaryMonth: number;
  isLoading: boolean;
  isHydrated: boolean;

  // Actions - Data Loading
  loadAllData: () => void;

  // Actions - Planned Days
  getPlannedDay: (date: string) => PlannedDay | null;
  setPlannedDay: (day: PlannedDay) => void;
  lockDay: (date: string) => void;
  unlockDay: (date: string) => void;
  deleteDay: (date: string) => void;

  // Actions - Generation
  generateMonth: (
    year: number,
    month: number,
    options?: {
      preserveLocked?: boolean;
      preserveManual?: boolean;
      /** Bu ayın başlangıç noktası (yalnızca dönemin ilk ayı için anlamlı). */
      startPoint?: StartPoint;
      /** Bugünün gün numarası (startPoint = 'today'). */
      todayDay?: number;
      /** Başlangıç gününün döngüdeki yeri (0 tabanlı). */
      startCycleIndex?: number;
    }
  ) => { generated: number; skipped: number };

  // Actions - Revision
  reviseRange: (options: RevisionOptions) => { revised: number; skipped: number };

  // Actions - Templates
  setActiveTemplate: (templateId: string) => void;
  addTemplate: (template: Omit<ProgramTemplate, 'id'>) => string;
  updateTemplate: (templateId: string, updates: Partial<ProgramTemplate>) => void;
  saveTemplate: (template: ProgramTemplate) => void;
  deleteTemplate: (templateId: string) => void;

  // Actions - Shift Types
  saveShiftType: (shiftType: ShiftType) => void;
  deleteShiftType: (id: string) => void;

  // Actions - Settings
  updateSettings: (partial: Partial<AppSettings>) => void;

  // Actions - Positions (Görev / Bölüm)
  savePosition: (position: Position) => void;
  /** Hiç kullanılmamışsa siler, kullanılmışsa arşivler. 'deleted' | 'archived' döner. */
  removePosition: (id: string) => 'deleted' | 'archived';
  /** Varsayılan görevi bir tarihten itibaren değiştirir (geçmiş değişmez). */
  setDefaultPosition: (positionId: string | null, fromDate: string) => void;

  // Actions - UI
  setSelectedDate: (date: string) => void;
  setViewMonth: (year: number, month: number) => void;
  goToPreviousMonth: () => void;
  goToNextMonth: () => void;
  goToToday: () => void;

  // Actions - Summary month picker (also reused by future "Aylık Notlar")
  setSummaryMonth: (year: number, month: number) => void;
  goToPreviousSummaryMonth: () => void;
  goToNextSummaryMonth: () => void;
  resetSummaryToCurrentMonth: () => void;

  // Actions - Data Management
  exportData: () => string;
  /** Tüm veriyi doğrulanmış bir yedekle değiştirir. */
  restoreBackup: (data: StorageData) => void;
  clearAllData: () => void;
}

// ============================================
// STORE CREATION
// ============================================

// Hydrate synchronously at module load so the first render already has data.
// Repository is a singleton with sync disk read (file.textSync) — safe to run eagerly.
startupMark('store hydrate: begin (repo init + sync file read)');
const initialRepo = getRepository();
const initialShiftTypes = initialRepo.getShiftTypes();
const initialTemplates = initialRepo.getTemplates();
const initialPlannedDays = initialRepo.getAllPlannedDays();
const initialSettings = initialRepo.getSettings();
const initialPositions = initialRepo.getPositions();
startupMark(
  `store hydrate: done (${initialShiftTypes.length} shifts, ` +
    `${initialTemplates.length} templates, ` +
    `${Object.keys(initialPlannedDays).length} planned days)`,
);

export const useScheduleStore = create<ScheduleState>((set, get) => ({
  // Initial state — already hydrated from disk
  shiftTypes: initialShiftTypes,
  templates: initialTemplates,
  plannedDays: initialPlannedDays,
  settings: initialSettings,
  positions: initialPositions,
  selectedDate: getTodayISO(),
  viewYear: getCurrentYearMonth().year,
  viewMonth: getCurrentYearMonth().month,
  summaryYear: getCurrentYearMonth().year,
  summaryMonth: getCurrentYearMonth().month,
  isLoading: false,
  // Repository reads its local file synchronously before this store is created.
  isHydrated: true,

  // ============================================
  // DATA LOADING
  // ============================================

  loadAllData: () => {
    // No-op after module-load hydration; kept for callers that re-sync (e.g. clearAllData).
    const repo = getRepository();
    set({
      shiftTypes: repo.getShiftTypes(),
      templates: repo.getTemplates(),
      plannedDays: repo.getAllPlannedDays(),
      settings: repo.getSettings(),
      positions: repo.getPositions(),
      isLoading: false,
    });
  },

  // ============================================
  // PLANNED DAYS
  // ============================================

  getPlannedDay: (date: string) => {
    return get().plannedDays[date] ?? null;
  },

  setPlannedDay: (day: PlannedDay) => {
    const repo = getRepository();
    repo.setPlannedDay(day);

    set((state) => ({
      plannedDays: {
        ...state.plannedDays,
        [day.date]: day,
      },
    }));
  },

  lockDay: (date: string) => {
    const day = get().plannedDays[date];
    if (day) {
      const updated = { ...day, isLocked: true };
      get().setPlannedDay(updated);
    }
  },

  unlockDay: (date: string) => {
    const day = get().plannedDays[date];
    if (day) {
      const updated = { ...day, isLocked: false };
      get().setPlannedDay(updated);
    }
  },

  deleteDay: (date: string) => {
    const repo = getRepository();
    repo.deletePlannedDay(date);

    set((state) => {
      const newDays = { ...state.plannedDays };
      delete newDays[date];
      return { plannedDays: newDays };
    });
  },

  // ============================================
  // GENERATION
  // ============================================

  generateMonth: (year, month, options = {}) => {
    const {
      preserveLocked = true,
      preserveManual = true,
      startPoint = 'month_start',
      todayDay,
      startCycleIndex,
    } = options;
    const state = get();
    const repo = getRepository();

    const activeTemplate = state.templates.find(
      (t) => t.id === state.settings.activeTemplateId
    );

    if (!activeTemplate) {
      return { generated: 0, skipped: 0 };
    }

    // Önceki ayın son günü — local-date based ISO string (toISOString UTC
    // kullanır ve TR'de tarihi kaydırıp döngü sürekliliğini bozar).
    const prevDay = state.plannedDays[getPreviousMonthLastDay(year, month)] ?? null;

    const segments = planMonthSegments({
      year,
      month,
      template: activeTemplate,
      startPoint,
      todayDay,
      startCycleIndex,
      prevDay,
    });

    const newDays: PlannedDay[] = [];
    let totalDays = 0;
    for (const segment of segments) {
      totalDays += getDaysInRange(segment.startDate, segment.endDate).length;
      newDays.push(
        ...generateDays(
          activeTemplate,
          {
            templateId: activeTemplate.id,
            startDate: segment.startDate,
            endDate: segment.endDate,
            phaseOffset: segment.phaseOffset,
            preserveLocked,
            preserveManual,
          },
          state.plannedDays,
          state.shiftTypes
        )
      );
    }

    repo.setPlannedDays(newDays);

    const updatedDays = { ...state.plannedDays };
    for (const day of newDays) {
      updatedDays[day.date] = day;
    }
    set({ plannedDays: updatedDays });

    return {
      generated: newDays.length,
      skipped: totalDays - newDays.length,
    };
  },

  // ============================================
  // REVISION
  // ============================================

  reviseRange: (options: RevisionOptions) => {
    const state = get();
    const repo = getRepository();

    const revisedDays = reviseRange(
      options,
      state.plannedDays,
      state.templates,
      state.shiftTypes
    );

    // Save to repository
    repo.setPlannedDays(revisedDays);

    // Update state
    const updatedDays = { ...state.plannedDays };
    for (const day of revisedDays) {
      updatedDays[day.date] = day;
    }
    set({ plannedDays: updatedDays });

    const preview = previewRevision(options, state.plannedDays);

    return {
      revised: revisedDays.length,
      skipped: preview.totalDays - revisedDays.length,
    };
  },

  // ============================================
  // TEMPLATES
  // ============================================

  setActiveTemplate: (templateId: string) => {
    const repo = getRepository();
    repo.setActiveTemplate(templateId);

    set((state) => ({
      templates: state.templates.map((t) => ({
        ...t,
        isActive: t.id === templateId,
      })),
      settings: {
        ...state.settings,
        activeTemplateId: templateId,
      },
    }));
  },

  addTemplate: (templateData: Omit<ProgramTemplate, 'id'>) => {
    const template: ProgramTemplate = {
      ...templateData,
      id: `template_${Date.now()}`,
    };
    get().saveTemplate(template);
    return template.id;
  },

  updateTemplate: (templateId: string, updates: Partial<ProgramTemplate>) => {
    const state = get();
    const existing = state.templates.find((t) => t.id === templateId);
    if (existing) {
      get().saveTemplate({ ...existing, ...updates });
    }
  },

  saveTemplate: (template: ProgramTemplate) => {
    const repo = getRepository();
    repo.setTemplate(template);

    set((state) => {
      const index = state.templates.findIndex((t) => t.id === template.id);
      const newTemplates = [...state.templates];

      if (index >= 0) {
        newTemplates[index] = template;
      } else {
        newTemplates.push(template);
      }

      return { templates: newTemplates };
    });
  },

  deleteTemplate: (templateId: string) => {
    const repo = getRepository();
    repo.deleteTemplate(templateId);

    set((state) => ({
      templates: state.templates.filter((t) => t.id !== templateId),
      settings:
        state.settings.activeTemplateId === templateId
          ? { ...state.settings, activeTemplateId: null }
          : state.settings,
    }));
  },

  // ============================================
  // SHIFT TYPES
  // ============================================

  saveShiftType: (shiftType: ShiftType) => {
    const repo = getRepository();
    repo.setShiftType(shiftType);

    set((state) => {
      const index = state.shiftTypes.findIndex((st) => st.id === shiftType.id);
      const newShiftTypes = [...state.shiftTypes];

      if (index >= 0) {
        newShiftTypes[index] = shiftType;
      } else {
        newShiftTypes.push(shiftType);
      }

      return { shiftTypes: newShiftTypes };
    });
  },

  deleteShiftType: (id: string) => {
    const repo = getRepository();
    repo.deleteShiftType(id);

    set((state) => ({
      shiftTypes: state.shiftTypes.filter((st) => st.id !== id),
    }));
  },

  // ============================================
  // SETTINGS
  // ============================================

  updateSettings: (partial: Partial<AppSettings>) => {
    const repo = getRepository();
    repo.setSettings(partial);

    set((state) => ({
      settings: { ...state.settings, ...partial },
    }));
  },

  // ============================================
  // POSITIONS (Görev / Bölüm)
  // ============================================

  savePosition: (position: Position) => {
    const repo = getRepository();
    repo.setPosition(position);
    set({ positions: repo.getPositions() });
  },

  removePosition: (id: string) => {
    const state = get();
    const repo = getRepository();
    // Kullanılmış görev geçmiş kayıtlarda görünmeye devam etsin diye silinmez.
    if (isPositionUsed(id, state.plannedDays, state.settings.defaultPositionHistory)) {
      const existing = state.positions.find((p) => p.id === id);
      if (existing) repo.setPosition({ ...existing, archived: true });
      set({ positions: repo.getPositions() });
      return 'archived';
    }
    repo.deletePosition(id);
    set({ positions: repo.getPositions() });
    return 'deleted';
  },

  setDefaultPosition: (positionId: string | null, fromDate: string) => {
    const history = setDefaultPositionFrom(
      get().settings.defaultPositionHistory,
      positionId,
      fromDate
    );
    get().updateSettings({ defaultPositionHistory: history });
  },

  // ============================================
  // UI NAVIGATION
  // ============================================

  setSelectedDate: (date: string) => {
    set({ selectedDate: date });
  },

  setViewMonth: (year: number, month: number) => {
    set({ viewYear: year, viewMonth: month });
  },

  goToPreviousMonth: () => {
    set((state) => {
      let newMonth = state.viewMonth - 1;
      let newYear = state.viewYear;

      if (newMonth < 1) {
        newMonth = 12;
        newYear -= 1;
      }

      return { viewMonth: newMonth, viewYear: newYear };
    });
  },

  goToNextMonth: () => {
    set((state) => {
      let newMonth = state.viewMonth + 1;
      let newYear = state.viewYear;

      if (newMonth > 12) {
        newMonth = 1;
        newYear += 1;
      }

      return { viewMonth: newMonth, viewYear: newYear };
    });
  },

  goToToday: () => {
    const { year, month } = getCurrentYearMonth();
    set({
      selectedDate: getTodayISO(),
      viewYear: year,
      viewMonth: month,
    });
  },

  // ============================================
  // SUMMARY MONTH (mesai özeti + ileride aylık notlar)
  // ============================================

  setSummaryMonth: (year: number, month: number) => {
    set({ summaryYear: year, summaryMonth: month });
  },

  goToPreviousSummaryMonth: () => {
    set((state) => {
      let m = state.summaryMonth - 1;
      let y = state.summaryYear;
      if (m < 1) {
        m = 12;
        y -= 1;
      }
      return { summaryMonth: m, summaryYear: y };
    });
  },

  goToNextSummaryMonth: () => {
    set((state) => {
      let m = state.summaryMonth + 1;
      let y = state.summaryYear;
      if (m > 12) {
        m = 1;
        y += 1;
      }
      return { summaryMonth: m, summaryYear: y };
    });
  },

  resetSummaryToCurrentMonth: () => {
    const { year, month } = getCurrentYearMonth();
    set({ summaryYear: year, summaryMonth: month });
  },

  // ============================================
  // DATA MANAGEMENT
  // ============================================

  exportData: () => {
    const repo = getRepository();
    return repo.exportAllData();
  },

  restoreBackup: (data: StorageData) => {
    const repo = getRepository();
    repo.importData(data);
    repo.initializeDefaults();
    get().loadAllData();
  },

  clearAllData: () => {
    const repo = getRepository();
    repo.clearAllData();
    repo.initializeDefaults();

    // Reload state
    get().loadAllData();
  },
}));

// ============================================
// SELECTORS
// ============================================

/**
 * Get today's planned shift
 */
export const selectTodayShift = (state: ScheduleState): PlannedDay | null => {
  const today = getTodayISO();
  return state.plannedDays[today] ?? null;
};

/**
 * Get active template
 */
export const selectActiveTemplate = (
  state: ScheduleState
): ProgramTemplate | null => {
  return (
    state.templates.find((t) => t.id === state.settings.activeTemplateId) ??
    null
  );
};

/**
 * Get shift type by code
 */
export const selectShiftType = (
  state: ScheduleState,
  code: string
): ShiftType | null => {
  return state.shiftTypes.find((st) => st.code === code) ?? null;
};

/**
 * Get days for current view month
 */
export const selectViewMonthDays = (state: ScheduleState): PlannedDay[] => {
  const { viewYear, viewMonth, plannedDays } = state;
  const days: PlannedDay[] = [];

  const lastDay = new Date(viewYear, viewMonth, 0).getDate();

  for (let d = 1; d <= lastDay; d++) {
    const dateStr = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const day = plannedDays[dateStr];
    if (day) {
      days.push(day);
    }
  }

  return days;
};
