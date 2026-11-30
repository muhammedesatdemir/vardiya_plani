import type { NotificationRequestInput } from 'expo-notifications';
import type { DateTriggerInput } from 'expo-notifications';
import type {
  InShiftReminder,
  PlannedDay,
  ReminderSettings,
  ShiftType,
} from '../types';
import { getEffectiveShiftTime, getShiftDurationMinutes, parseHM } from '../utils/shiftTime';

export const REMINDER_CHANNEL_DEFAULT = 'shift-reminders-v1';
export const REMINDER_CHANNEL_PROMINENT = 'shift-reminders-prominent-v1';
export const REMINDER_ID_PREFIX = 'vp-reminder-';
export const REMINDER_WINDOW_DAYS = 30;
export const MAX_SCHEDULED_REMINDERS = 55;

export interface ReminderSnapshot {
  plannedDays: Record<string, PlannedDay>;
  shiftTypes: ShiftType[];
  reminderSettings: ReminderSettings;
}

export interface ReminderPlan {
  requests: NotificationRequestInput[];
  droppedCount: number;
  hasMoreBeyondWindow: boolean;
}

export interface ReminderNotificationAdapter {
  hasPermission(): Promise<boolean>;
  getScheduled(): Promise<Array<{ identifier: string }>>;
  cancel(identifier: string): Promise<void>;
  schedule(request: NotificationRequestInput): Promise<void>;
}

interface Candidate {
  request: NotificationRequestInput;
  timestamp: number;
  priority: 0 | 1 | 2;
}

function localDateTime(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsedTime = parseHM(time);
  if (!parsedTime) return null;
  const [year, month, day] = date.split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) return null;
  const result = new Date(year, month - 1, day, parsedTime.hours, parsedTime.minutes, 0, 0);
  if (
    result.getFullYear() !== year ||
    result.getMonth() !== month - 1 ||
    result.getDate() !== day
  ) {
    return null;
  }
  return result;
}

function safeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function request(
  id: string,
  title: string,
  body: string,
  date: Date,
  prominent: boolean,
  kind: string,
): NotificationRequestInput {
  return {
    identifier: `${REMINDER_ID_PREFIX}${safeId(id)}`,
    content: {
      title,
      body,
      sound: true,
      data: { kind },
    },
    trigger: {
      type: 'date' as DateTriggerInput['type'],
      date,
      channelId: prominent ? REMINDER_CHANNEL_PROMINENT : REMINDER_CHANNEL_DEFAULT,
    },
  };
}

function shiftStartMinute(time: string): number | null {
  const parsed = parseHM(time);
  return parsed ? parsed.hours * 60 + parsed.minutes : null;
}

function addCandidate(
  candidates: Candidate[],
  candidate: Candidate,
  now: number,
  windowEnd: number,
  beyondWindow: { value: boolean },
): void {
  if (candidate.timestamp <= now) return;
  if (candidate.timestamp > windowEnd) {
    beyondWindow.value = true;
    return;
  }
  candidates.push(candidate);
}

function addCheckpointCandidates(
  candidates: Candidate[],
  day: PlannedDay,
  shift: ShiftType,
  start: Date,
  durationMinutes: number,
  rules: InShiftReminder[],
  prominent: boolean,
  now: number,
  windowEnd: number,
  beyondWindow: { value: boolean },
): void {
  if (durationMinutes <= 0) return;
  const startMinute = shiftStartMinute(
    getEffectiveShiftTime(day, shift).startTime ?? '',
  );
  if (startMinute === null) return;

  for (const rule of rules) {
    if (rule.mode === 'interval') {
      for (let offset = rule.intervalMinutes; offset < durationMinutes; offset += rule.intervalMinutes) {
        const trigger = new Date(start.getTime() + offset * 60_000);
        if (trigger.getTime() > windowEnd) {
          beyondWindow.value = true;
          break;
        }
        addCandidate(
          candidates,
          {
            request: request(
              `check-${day.date}-${rule.id}-${offset}`,
              `${shift.name} vardiyası kontrolü`,
              `Vardiya içi kontrol noktanız (${offset}. dakika).`,
              trigger,
              prominent,
              'in-shift',
            ),
            timestamp: trigger.getTime(),
            priority: 1,
          },
          now,
          windowEnd,
          beyondWindow,
        );
      }
    } else if (rule.mode === 'offset' && rule.offsetMinutes < durationMinutes) {
      const trigger = new Date(start.getTime() + rule.offsetMinutes * 60_000);
      addCandidate(
        candidates,
        {
          request: request(
            `check-${day.date}-${rule.id}`,
            `${shift.name} vardiyası kontrolü`,
            `Vardiya başlangıcından ${rule.offsetMinutes} dakika sonraki kontrol noktanız.`,
            trigger,
            prominent,
            'in-shift',
          ),
          timestamp: trigger.getTime(),
          priority: 1,
        },
        now,
        windowEnd,
        beyondWindow,
      );
    } else if (rule.mode === 'fixed') {
      const fixedMinute = shiftStartMinute(rule.time);
      if (fixedMinute === null) continue;
      const offset = (fixedMinute - startMinute + 1440) % 1440;
      if (offset >= durationMinutes) continue;
      const trigger = new Date(start.getTime() + offset * 60_000);
      addCandidate(
        candidates,
        {
          request: request(
            `check-${day.date}-${rule.id}`,
            `${shift.name} vardiyası kontrolü`,
            `Sabit saatli vardiya içi kontrol noktanız (${rule.time}).`,
            trigger,
            prominent,
            'in-shift',
          ),
          timestamp: trigger.getTime(),
          priority: 1,
        },
        now,
        windowEnd,
        beyondWindow,
      );
    }
  }
}

export function buildReminderPlan(snapshot: ReminderSnapshot, now = new Date()): ReminderPlan {
  const settings = snapshot.reminderSettings;
  const nowMs = now.getTime();
  const windowEnd = nowMs + REMINDER_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const candidates: Candidate[] = [];
  const beyondWindow = { value: false };
  const shiftsByCode = new Map(snapshot.shiftTypes.map((shift) => [shift.code, shift]));
  const days = Object.values(snapshot.plannedDays).sort((a, b) => a.date.localeCompare(b.date));

  for (const day of days) {
    const shift = shiftsByCode.get(day.shiftCode);
    if (!shift?.isWorking) continue;
    const effective = getEffectiveShiftTime(day, shift);
    if (!effective.startTime) continue;
    const start = localDateTime(day.date, effective.startTime);
    if (!start) continue;

    if (settings.preShiftEnabled) {
      const minutes = settings.perShiftPreMinutes[shift.code] ?? settings.preShiftMinutes;
      const trigger = new Date(start.getTime() - minutes * 60_000);
      addCandidate(
        candidates,
        {
          request: request(
            `pre-${day.date}-${shift.code}`,
            'Vardiyanız yaklaşıyor',
            `${shift.name} vardiyanız ${effective.startTime} saatinde başlayacak.`,
            trigger,
            settings.soundMode === 'prominent',
            'pre-shift',
          ),
          timestamp: trigger.getTime(),
          priority: 0,
        },
        nowMs,
        windowEnd,
        beyondWindow,
      );
    }

    const duration = getShiftDurationMinutes(effective.startTime, effective.endTime);
    if (settings.inShiftReminders.length > 0) {
      addCheckpointCandidates(
        candidates,
        day,
        shift,
        start,
        duration,
        settings.inShiftReminders,
        settings.soundMode === 'prominent',
        nowMs,
        windowEnd,
        beyondWindow,
      );
    }
  }

  const preShift = candidates.filter((candidate) => candidate.priority === 0)
    .sort((a, b) => a.timestamp - b.timestamp);
  const checkpoints = candidates.filter((candidate) => candidate.priority === 1)
    .sort((a, b) => a.timestamp - b.timestamp);
  const refreshCapacity = candidates.length > 0 || beyondWindow.value ? 1 : 0;
  const availableForReminders = MAX_SCHEDULED_REMINDERS - refreshCapacity;
  const selected = [...preShift, ...checkpoints].slice(0, availableForReminders);
  const droppedCount = candidates.length - selected.length;

  if (refreshCapacity > 0 && selected.length > 0) {
    const lastScheduledAt = Math.max(...selected.map((candidate) => candidate.timestamp));
    const refreshTimestamp = beyondWindow.value
      ? Math.min(windowEnd - 24 * 60 * 60 * 1000, nowMs + 29 * 24 * 60 * 60 * 1000)
      : lastScheduledAt - nowMs <= 24 * 60 * 60 * 1000
        ? lastScheduledAt + 60 * 60 * 1000
        : lastScheduledAt - 24 * 60 * 60 * 1000;
    const refreshAt = new Date(refreshTimestamp);
    if (refreshAt.getTime() > nowMs) {
      selected.push({
        request: request(
          'refresh-window',
          'Vardiya hatırlatıcılarını yenileyin',
          'İleri tarihli hatırlatıcıların sürmesi için uygulamayı açın.',
          refreshAt,
          false,
          'refresh',
        ),
        timestamp: refreshAt.getTime(),
        priority: 2,
      });
    }
  }

  selected.sort((a, b) => a.timestamp - b.timestamp);
  return {
    requests: selected.map((candidate) => candidate.request),
    droppedCount,
    hasMoreBeyondWindow: beyondWindow.value,
  };
}

export async function syncRemindersWithAdapter(
  snapshot: ReminderSnapshot,
  adapter: ReminderNotificationAdapter,
  now = new Date(),
): Promise<ReminderPlan> {
  const scheduled = await adapter.getScheduled();
  const owned = scheduled.filter((item) => item.identifier.startsWith(REMINDER_ID_PREFIX));
  await Promise.all(owned.map((item) => adapter.cancel(item.identifier)));

  if (!snapshot.reminderSettings.enabled || !(await adapter.hasPermission())) {
    return { requests: [], droppedCount: 0, hasMoreBeyondWindow: false };
  }

  const plan = buildReminderPlan(snapshot, now);
  const created: string[] = [];
  try {
    for (const notification of plan.requests) {
      await adapter.schedule(notification);
      if (notification.identifier) created.push(notification.identifier);
    }
  } catch (error) {
    await Promise.all(created.map((identifier) => adapter.cancel(identifier)));
    throw error;
  }
  return plan;
}

let syncQueue: Promise<void> = Promise.resolve();

export function syncReminders(snapshot: ReminderSnapshot, now = new Date()): Promise<ReminderPlan> {
  const task = syncQueue.then(async () => {
    const { Platform } = await import('react-native');
    if (Platform.OS === 'web') {
      return { requests: [], droppedCount: 0, hasMoreBeyondWindow: false };
    }
    const Notifications = await import('expo-notifications');

    const adapter: ReminderNotificationAdapter = {
      hasPermission: async () => (await Notifications.getPermissionsAsync()).granted,
      getScheduled: async () => {
        const requests = await Notifications.getAllScheduledNotificationsAsync();
        return requests.map((item) => ({ identifier: item.identifier }));
      },
      cancel: async (identifier) => {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      },
      schedule: async (notification) => {
        await Notifications.scheduleNotificationAsync(notification);
      },
    };

    if (snapshot.reminderSettings.enabled && await adapter.hasPermission() && Platform.OS === 'android') {
      await Promise.all([
        Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_DEFAULT, {
          name: 'Vardiya hatırlatıcıları',
          description: 'Vardiya öncesi ve vardiya içi hatırlatmalar',
          importance: Notifications.AndroidImportance.DEFAULT,
          sound: 'default',
          enableVibrate: false,
          enableLights: false,
          bypassDnd: false,
          showBadge: false,
          audioAttributes: { usage: Notifications.AndroidAudioUsage.NOTIFICATION },
        }),
        Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_PROMINENT, {
          name: 'Yüksek öncelikli vardiya hatırlatıcıları',
          description: 'Varsayılan bildirim sesiyle yüksek önem düzeyinde Android bildirimleri',
          importance: Notifications.AndroidImportance.HIGH,
          sound: 'default',
          enableVibrate: false,
          enableLights: false,
          bypassDnd: false,
          showBadge: false,
          audioAttributes: { usage: Notifications.AndroidAudioUsage.NOTIFICATION },
        }),
      ]);
    }

    return syncRemindersWithAdapter(snapshot, adapter, now);
  });
  syncQueue = task.then(() => undefined, () => undefined);
  return task;
}

export async function configureReminderNotificationHandler(): Promise<void> {
  const { Platform } = await import('react-native');
  if (Platform.OS === 'web') return;
  const Notifications = await import('expo-notifications');
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}
