import type { NotificationRequestInput } from 'expo-notifications';
import type { DateTriggerInput } from 'expo-notifications';
import type {
  InShiftReminder,
  PlannedDay,
  ReminderSettings,
  ShiftType,
} from '../types';
import { getEffectiveShiftTime, getShiftDurationMinutes, parseHM } from '../utils/shiftTime';

export const REMINDER_CHANNEL_DEFAULT = 'shift-reminders-v4';
export const REMINDER_CHANNEL_PROMINENT = 'shift-reminders-prominent-v4';
const OBSOLETE_CHANNELS = ['shift-reminders-v3', 'shift-reminders-prominent-v3'];
const VIBRATION_PATTERN = [0, 500, 250, 500];
const PROMINENT_SOUND = 'shift_reminder.wav';
export const REMINDER_ID_PREFIX = 'vp-reminder-';
const TEST_REMINDER_ID_PREFIX = 'vp-test-reminder-';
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
  nextReminder: NextReminder | null;
}

export interface NextReminder {
  timestamp: number;
  shiftName: string;
  kind: 'pre-shift' | 'in-shift';
}

export type ReminderSyncStatus =
  | { state: 'idle' | 'syncing' | 'disabled' | 'permission-denied' | 'error'; nextReminder: null; scheduledCount: number }
  | { state: 'active'; nextReminder: NextReminder | null; scheduledCount: number };

const initialSyncStatus: ReminderSyncStatus = {
  state: 'idle',
  nextReminder: null,
  scheduledCount: 0,
};
let reminderSyncStatus: ReminderSyncStatus = initialSyncStatus;
const syncStatusListeners = new Set<(status: ReminderSyncStatus) => void>();

function publishSyncStatus(status: ReminderSyncStatus): void {
  reminderSyncStatus = status;
  for (const listener of syncStatusListeners) listener(status);
}

export function getReminderSyncStatus(): ReminderSyncStatus {
  return reminderSyncStatus;
}

export function subscribeReminderSyncStatus(
  listener: (status: ReminderSyncStatus) => void,
): () => void {
  syncStatusListeners.add(listener);
  return () => syncStatusListeners.delete(listener);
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
  shiftName?: string;
  kind?: 'pre-shift' | 'in-shift';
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
      sound: prominent ? PROMINENT_SOUND : 'default',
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
            shiftName: shift.name,
            kind: 'in-shift',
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
          shiftName: shift.name,
          kind: 'in-shift',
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
          shiftName: shift.name,
          kind: 'in-shift',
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
          shiftName: shift.name,
          kind: 'pre-shift',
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
  const nextCandidate = selected
    .filter((candidate) => candidate.priority !== 2)
    .sort((a, b) => a.timestamp - b.timestamp)[0];
  const nextReminder: NextReminder | null =
    nextCandidate?.shiftName && nextCandidate.kind
      ? {
          timestamp: nextCandidate.timestamp,
          shiftName: nextCandidate.shiftName,
          kind: nextCandidate.kind,
        }
      : null;

  if (refreshCapacity > 0 && selected.length > 0) {
    const lastScheduledAt = Math.max(...selected.map((candidate) => candidate.timestamp));
    const dayMs = 24 * 60 * 60 * 1000;
    const selectedSet = new Set(selected);
    // Kota nedeniyle kurulamayan ilk bildirim: kapsama bu noktada kesilir.
    const firstDroppedAt = Math.min(
      ...candidates.filter((candidate) => !selectedSet.has(candidate)).map((candidate) => candidate.timestamp),
    );
    let refreshTimestamp: number;
    if (droppedCount > 0) {
      refreshTimestamp = firstDroppedAt - dayMs > nowMs
        ? firstDroppedAt - dayMs
        : nowMs + Math.floor((firstDroppedAt - nowMs) / 2);
    } else if (beyondWindow.value) {
      refreshTimestamp = windowEnd - dayMs;
    } else {
      refreshTimestamp = lastScheduledAt - nowMs <= dayMs
        ? lastScheduledAt + 60 * 60 * 1000
        : lastScheduledAt - dayMs;
    }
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
    nextReminder,
  };
}

export async function syncRemindersWithAdapter(
  snapshot: ReminderSnapshot,
  adapter: ReminderNotificationAdapter,
  now = new Date(),
): Promise<ReminderPlan> {
  const scheduled = await adapter.getScheduled();
  const owned = scheduled.filter((item) => item.identifier.startsWith(REMINDER_ID_PREFIX));

  if (!snapshot.reminderSettings.enabled || !(await adapter.hasPermission())) {
    await Promise.all(owned.map((item) => adapter.cancel(item.identifier)));
    return { requests: [], droppedCount: 0, hasMoreBeyondWindow: false, nextReminder: null };
  }

  const plan = buildReminderPlan(snapshot, now);
  const desiredIds = new Set(plan.requests.map((notification) => notification.identifier));
  await Promise.all(
    owned
      .filter((item) => !desiredIds.has(item.identifier))
      .map((item) => adapter.cancel(item.identifier)),
  );

  // Değişmeyen bildirimler de yeniden kurulur (aynı kimlik eskisinin üzerine yazar).
  // Böylece tam zamanlı alarm izni sonradan verildiğinde eski yaklaşık alarmlar kalmaz.
  for (const notification of plan.requests) {
    await adapter.schedule(notification);
  }
  return plan;
}

async function ensureReminderChannel(
  Notifications: typeof import('expo-notifications'),
  soundMode: ReminderSettings['soundMode'],
): Promise<void> {
  const prominent = soundMode === 'prominent';
  // Android, oluşturulan kanalın ses ve titreşimini sonradan değiştirmez:
  // bu ayarlar değişirse kanal kimliği de yükseltilmelidir.
  await Notifications.setNotificationChannelAsync(
    prominent ? REMINDER_CHANNEL_PROMINENT : REMINDER_CHANNEL_DEFAULT,
    {
      name: prominent ? 'Yüksek öncelikli vardiya hatırlatıcıları' : 'Vardiya hatırlatıcıları',
      description: prominent
        ? 'Özel uzun zil sesiyle yüksek önem düzeyinde vardiya hatırlatıcıları'
        : 'Vardiya öncesi ve vardiya içi hatırlatmalar',
      importance: prominent
        ? Notifications.AndroidImportance.HIGH
        : Notifications.AndroidImportance.DEFAULT,
      sound: prominent ? PROMINENT_SOUND : 'default',
      enableVibrate: true,
      vibrationPattern: VIBRATION_PATTERN,
      enableLights: false,
      bypassDnd: false,
      showBadge: false,
      audioAttributes: { usage: Notifications.AndroidAudioUsage.NOTIFICATION },
    },
  );
}

let syncQueue: Promise<void> = Promise.resolve();

export function syncReminders(snapshot: ReminderSnapshot, now = new Date()): Promise<ReminderPlan> {
  const task = syncQueue.then(async () => {
    publishSyncStatus({ state: 'syncing', nextReminder: null, scheduledCount: 0 });
    const { Platform } = await import('react-native');
    if (Platform.OS === 'web') {
      publishSyncStatus({ state: 'disabled', nextReminder: null, scheduledCount: 0 });
      return { requests: [], droppedCount: 0, hasMoreBeyondWindow: false, nextReminder: null };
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

    const permissionGranted = snapshot.reminderSettings.enabled && await adapter.hasPermission();
    if (permissionGranted && Platform.OS === 'android') {
      await Promise.all([
        ensureReminderChannel(Notifications, 'default'),
        ensureReminderChannel(Notifications, 'prominent'),
        ...OBSOLETE_CHANNELS.map((id) => Notifications.deleteNotificationChannelAsync(id)),
      ]);
    }

    const plan = await syncRemindersWithAdapter(snapshot, adapter, now);
    if (!snapshot.reminderSettings.enabled) {
      publishSyncStatus({ state: 'disabled', nextReminder: null, scheduledCount: 0 });
    } else if (!permissionGranted) {
      publishSyncStatus({ state: 'permission-denied', nextReminder: null, scheduledCount: 0 });
    } else {
      publishSyncStatus({
        state: 'active',
        nextReminder: plan.nextReminder,
        scheduledCount: plan.requests.length,
      });
    }
    return plan;
  });
  const handledTask = task.catch((error: unknown) => {
    publishSyncStatus({ state: 'error', nextReminder: null, scheduledCount: 0 });
    throw error;
  });
  syncQueue = handledTask.then(() => undefined, () => undefined);
  return handledTask;
}

export async function scheduleReminderTest(
  soundMode: ReminderSettings['soundMode'],
): Promise<void> {
  const { Platform } = await import('react-native');
  if (Platform.OS === 'web') throw new Error('Yerel bildirimler web platformunda desteklenmiyor.');
  const Notifications = await import('expo-notifications');
  const permissions = await Notifications.getPermissionsAsync();
  if (!permissions.granted) {
    throw new Error('Bildirim izni verilmedi. Sistem ayarlarından bildirim iznini açın.');
  }
  if (Platform.OS === 'android') {
    await ensureReminderChannel(Notifications, soundMode);
  }
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((notification) => notification.identifier.startsWith(TEST_REMINDER_ID_PREFIX))
      .map((notification) => Notifications.cancelScheduledNotificationAsync(notification.identifier)),
  );
  await Notifications.scheduleNotificationAsync({
    identifier: `${TEST_REMINDER_ID_PREFIX}${Date.now()}`,
    content: {
      title: 'Vardiya hatırlatıcı testi',
      body: 'Yerel bildirim teslimatı çalışıyor.',
      sound: soundMode === 'prominent' ? PROMINENT_SOUND : 'default',
      data: { kind: 'test' },
    },
    trigger: {
      type: 'date' as DateTriggerInput['type'],
      date: new Date(Date.now() + 5_000),
      channelId: soundMode === 'prominent' ? REMINDER_CHANNEL_PROMINENT : REMINDER_CHANNEL_DEFAULT,
    },
  });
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
