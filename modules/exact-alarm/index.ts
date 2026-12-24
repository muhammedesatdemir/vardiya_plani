import { requireOptionalNativeModule } from 'expo';

interface ExactAlarmModule {
  canSchedule(): boolean;
  openSettings(): void;
}

// Yalnızca Android'de vardır; diğer platformlarda null döner.
const nativeModule = requireOptionalNativeModule<ExactAlarmModule>('ExactAlarm');

export function canScheduleExactAlarms(): boolean {
  return nativeModule?.canSchedule() ?? true;
}

export function openExactAlarmSettings(): void {
  nativeModule?.openSettings();
}
