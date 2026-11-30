import { requireOptionalNativeModule } from 'expo-modules-core';

export interface NativeAlarmPayload {
  id: number;
  title: string;
  category: 'daily' | 'weekly' | 'monthly';
  hour: number;
  minute: number;
  dayOfWeek: number; // 1 = Sunday .. 7 = Saturday, 0 if unused
  dayOfMonth: number; // 1..31, 0 if unused
}

interface TaskAlarmNativeModule {
  syncAlarms(alarmsJson: string): Promise<number>;
  cancelAllAlarms(): Promise<void>;
  dismissActiveAlarm(): Promise<void>;
  triggerTestAlarm(title: string, delaySeconds: number): Promise<void>;
  canScheduleExactAlarms(): boolean;
  openExactAlarmSettings(): void;
  canUseFullScreenIntent(): boolean;
  openFullScreenIntentSettings(): void;
}

const TaskAlarmNative = requireOptionalNativeModule<TaskAlarmNativeModule>('TaskAlarm');

export function isNativeAlarmAvailable(): boolean {
  return TaskAlarmNative !== null;
}

export async function syncNativeAlarms(alarms: NativeAlarmPayload[]): Promise<number> {
  if (!TaskAlarmNative) return 0;
  return TaskAlarmNative.syncAlarms(JSON.stringify(alarms));
}

export async function cancelAllNativeAlarms(): Promise<void> {
  if (!TaskAlarmNative) return;
  return TaskAlarmNative.cancelAllAlarms();
}

export async function dismissActiveNativeAlarm(): Promise<void> {
  if (!TaskAlarmNative) return;
  return TaskAlarmNative.dismissActiveAlarm();
}

export async function triggerTestNativeAlarm(
  title = 'Test Alarm',
  delaySeconds = 5
): Promise<void> {
  if (!TaskAlarmNative) {
    throw new Error('Native alarm module is only available in the built Android APK.');
  }
  return TaskAlarmNative.triggerTestAlarm(title, delaySeconds);
}

export function canScheduleExactAlarms(): boolean {
  if (!TaskAlarmNative) return true;
  return TaskAlarmNative.canScheduleExactAlarms();
}

export function openExactAlarmSettings(): void {
  TaskAlarmNative?.openExactAlarmSettings();
}

export function canUseFullScreenIntent(): boolean {
  if (!TaskAlarmNative) return true;
  return TaskAlarmNative.canUseFullScreenIntent();
}

export function openFullScreenIntentSettings(): void {
  TaskAlarmNative?.openFullScreenIntentSettings();
}
