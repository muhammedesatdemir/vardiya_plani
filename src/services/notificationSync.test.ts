import { describe, expect, test } from 'vitest';
import type { NotificationRequestInput } from 'expo-notifications';
import { DEFAULT_SHIFT_TYPES } from '../constants/shifts';
import type { PlannedDay, ReminderSettings, ShiftType } from '../types';
import {
  buildReminderPlan,
  REMINDER_ID_PREFIX,
  REMINDER_WINDOW_DAYS,
  MAX_SCHEDULED_REMINDERS,
  syncRemindersWithAdapter,
  type ReminderNotificationAdapter,
  type ReminderSnapshot,
} from './notificationSync';

const defaultReminderSettings: ReminderSettings = {
  enabled: true,
  preShiftEnabled: true,
  preShiftMinutes: 60,
  perShiftPreMinutes: {},
  inShiftReminders: [],
  soundMode: 'default',
};

function day(date: string, shiftCode: string, overrides: Partial<PlannedDay> = {}): PlannedDay {
  return {
    date,
    shiftCode,
    isLocked: false,
    source: 'generated',
    templateId: null,
    note: null,
    ...overrides,
  };
}

function snapshot(
  plannedDays: PlannedDay[],
  options: Partial<ReminderSettings> = {},
  shifts: ShiftType[] = DEFAULT_SHIFT_TYPES,
): ReminderSnapshot {
  return {
    plannedDays: Object.fromEntries(plannedDays.map((plannedDay) => [plannedDay.date, plannedDay])),
    shiftTypes: shifts,
    reminderSettings: { ...defaultReminderSettings, ...options },
  };
}

function triggerDate(notification: NotificationRequestInput): Date {
  const trigger = notification.trigger;
  if (!trigger || !('date' in trigger)) throw new Error('Expected a date notification trigger');
  return new Date(trigger.date);
}

function reminderRequests(plan: ReturnType<typeof buildReminderPlan>): NotificationRequestInput[] {
  return plan.requests.filter((notification) => notification.content.data?.kind !== 'refresh');
}

describe('buildReminderPlan', () => {
  test('izin günlerini ve takvimde bulunmayan tarihleri atlar', () => {
    const plan = buildReminderPlan(
      snapshot([day('2026-03-22', 'OFF'), day('2026-03-24', '0715')]),
      new Date(2026, 2, 20, 0, 0),
    );

    const reminders = reminderRequests(plan);
    expect(reminders).toHaveLength(1);
    expect(reminders[0]?.identifier).toContain('pre-2026-03-24');
  });

  test('00:00 vardiyasının ön hatırlatıcısını bir önceki güne yerleştirir', () => {
    const midnightShift: ShiftType = {
      ...DEFAULT_SHIFT_TYPES[0]!,
      id: 'midnight',
      code: '0008',
      name: 'Gece yarısı',
      startTime: '00:00',
      endTime: '08:00',
    };
    const plan = buildReminderPlan(
      snapshot([day('2026-03-22', '0008')], {}, [midnightShift]),
      new Date(2026, 2, 20, 0, 0),
    );
    const trigger = triggerDate(reminderRequests(plan)[0]!);

    expect(trigger.getFullYear()).toBe(2026);
    expect(trigger.getMonth()).toBe(2);
    expect(trigger.getDate()).toBe(21);
    expect(trigger.getHours()).toBe(23);
    expect(trigger.getMinutes()).toBe(0);
  });

  test('24 saatlik vardiyada göreli ve sabit kontrol noktalarını vardiya aralığında tutar', () => {
    const fullDayShift: ShiftType = {
      ...DEFAULT_SHIFT_TYPES[0]!,
      id: 'full-day',
      code: '2424',
      name: 'Nöbet',
      startTime: '08:00',
      endTime: '08:00',
      isOvernight: true,
    };
    const plan = buildReminderPlan(
      snapshot(
        [day('2026-03-22', '2424')],
        {
          preShiftEnabled: false,
          inShiftReminders: [
            { id: 'offset', mode: 'offset', offsetMinutes: 120 },
            { id: 'fixed-inside', mode: 'fixed', time: '03:00' },
            { id: 'fixed-end', mode: 'fixed', time: '08:00' },
          ],
        },
        [fullDayShift],
      ),
      new Date(2026, 2, 20, 0, 0),
    );
    const dates = reminderRequests(plan).map(triggerDate);

    expect(dates).toHaveLength(3);
    expect(dates.some((date) => date.getDate() === 22 && date.getHours() === 8)).toBe(true);
    expect(dates.some((date) => date.getDate() === 22 && date.getHours() === 10)).toBe(true);
    expect(dates.some((date) => date.getDate() === 23 && date.getHours() === 3)).toBe(true);
  });

  test('günlük özel vardiya saatleri varsayılan saati geçersiz kılar', () => {
    const plan = buildReminderPlan(
      snapshot([day('2026-03-22', '0715', { customStartTime: '10:00' })]),
      new Date(2026, 2, 20, 0, 0),
    );
    const trigger = triggerDate(reminderRequests(plan)[0]!);
    expect(trigger.getHours()).toBe(9);
    expect(reminderRequests(plan)[0]?.content.body).toContain('10:00');
  });

  test('gece vardiyasında göreli ve sabit kontrolleri yalnızca çalışma aralığında planlar', () => {
    const nightShift = DEFAULT_SHIFT_TYPES.find((shift) => shift.code === '2307')!;
    const plan = buildReminderPlan(
      snapshot(
        [day('2026-03-22', '2307')],
        {
          preShiftEnabled: false,
          inShiftReminders: [
            { id: 'hourly-2', mode: 'interval', intervalMinutes: 120 },
            { id: 'offset', mode: 'offset', offsetMinutes: 60 },
            { id: 'fixed-inside', mode: 'fixed', time: '02:00' },
            { id: 'fixed-outside', mode: 'fixed', time: '08:00' },
          ],
        },
        [nightShift],
      ),
      new Date(2026, 2, 20, 0, 0),
    );
    const dates = reminderRequests(plan).map(triggerDate);

    expect(dates.map((date) => `${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`))
      .toEqual(['23 00:00', '23 01:00', '23 02:00', '23 03:00', '23 05:00']);
  });

  test('geçmiş bildirimleri planlamaz', () => {
    const plan = buildReminderPlan(
      snapshot([day('2026-03-20', '0715')]),
      new Date(2026, 2, 20, 7, 30),
    );

    expect(plan.requests).toEqual([]);
  });

  test('30 günlük pencereyi ve 55 bildirim kotasını uygular, pencere yenilemesini ekler', () => {
    const plannedDays: PlannedDay[] = [];
    for (let dayNumber = 1; dayNumber <= REMINDER_WINDOW_DAYS + 1; dayNumber++) {
      plannedDays.push(day(`2026-01-${String(dayNumber).padStart(2, '0')}`, '0715'));
    }
    const plan = buildReminderPlan(
      snapshot(plannedDays, {
        inShiftReminders: [{ id: 'every-minute', mode: 'interval', intervalMinutes: 1 }],
      }),
      new Date(2026, 0, 1, 0, 0),
    );

    expect(plan.requests.length).toBeLessThanOrEqual(MAX_SCHEDULED_REMINDERS);
    expect(plan.droppedCount).toBeGreaterThan(0);
    expect(plan.hasMoreBeyondWindow).toBe(true);
    expect(plan.requests.some((request) => request.identifier?.includes('refresh-window'))).toBe(true);
    expect(plan.requests.every((request) => request.identifier?.startsWith(REMINDER_ID_PREFIX))).toBe(true);
  });

  test('takvimde pencere ötesi vardiya olmasa da son planlı bildirime yakın yenileme uyarısı ekler', () => {
    const plan = buildReminderPlan(
      snapshot([day('2026-03-22', '0715')]),
      new Date(2026, 2, 20, 0, 0),
    );
    const refresh = plan.requests.find((request) => request.identifier?.includes('refresh-window'));

    expect(refresh).toBeDefined();
    expect(triggerDate(refresh!).getDate()).toBe(21);
  });
});

describe('syncRemindersWithAdapter', () => {
  test('veri sıfırlama sonrası uygulamaya ait bildirimleri iptal eder, diğerlerini bırakır', async () => {
    const cancelled: string[] = [];
    const scheduled: string[] = [];
    const adapter: ReminderNotificationAdapter = {
      hasPermission: async () => true,
      getScheduled: async () => [
        { identifier: `${REMINDER_ID_PREFIX}old-reminder` },
        { identifier: 'other-app-notification' },
      ],
      cancel: async (identifier) => { cancelled.push(identifier); },
      schedule: async (notification) => { scheduled.push(notification.identifier ?? ''); },
    };
    const disabledSnapshot = snapshot([], { enabled: false });

    await syncRemindersWithAdapter(disabledSnapshot, adapter);

    expect(cancelled).toEqual([`${REMINDER_ID_PREFIX}old-reminder`]);
    expect(scheduled).toEqual([]);
  });

  test('izin yoksa eski uygulama bildirimlerini temizler ve yeni bildirim kurmaz', async () => {
    const cancelled: string[] = [];
    const adapter: ReminderNotificationAdapter = {
      hasPermission: async () => false,
      getScheduled: async () => [{ identifier: `${REMINDER_ID_PREFIX}old` }],
      cancel: async (identifier) => { cancelled.push(identifier); },
      schedule: async () => { throw new Error('izin yokken bildirim kurulmamalı'); },
    };

    const result = await syncRemindersWithAdapter(snapshot([day('2026-03-22', '0715')]), adapter);

    expect(cancelled).toEqual([`${REMINDER_ID_PREFIX}old`]);
    expect(result.requests).toEqual([]);
  });
});
