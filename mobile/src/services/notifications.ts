import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import {
  isNativeAlarmAvailable,
  NativeAlarmPayload,
  syncNativeAlarms,
} from '../../modules/task-alarm';
import { DAYS_OF_WEEK, Task } from '@/types/task';

const ALARM_CHANNEL_ID = 'task-alarms';

/**
 * Configure foreground notification presentation and request notification permissions.
 */
export async function initNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ALARM_CHANNEL_ID, {
      name: 'Task Alarms',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 500, 250, 500],
      sound: 'default',
      enableLights: true,
      enableVibrate: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  if (existingStatus === 'granted') {
    return true;
  }

  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

function buildNativePayload(task: Task): NativeAlarmPayload | null {
  if (!task.reminder_enabled || task.is_paused || !task.reminder_time) {
    return null;
  }

  const [hourStr, minuteStr] = task.reminder_time.split(':');
  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return null;
  }

  let dayOfWeek = 0;
  if (task.category === 'weekly') {
    const idx = task.day_of_week ? DAYS_OF_WEEK.indexOf(task.day_of_week) : -1;
    if (idx === -1) return null;
    dayOfWeek = idx + 1; // 1 = Sunday .. 7 = Saturday
  }

  let dayOfMonth = 0;
  if (task.category === 'monthly') {
    if (!task.day_of_month) return null;
    dayOfMonth = task.day_of_month;
  }

  return {
    id: task.id,
    title: task.title,
    category: task.category,
    hour,
    minute,
    dayOfWeek,
    dayOfMonth,
  };
}

function buildTriggerForTask(task: Task): Notifications.SchedulableNotificationTriggerInput | null {
  const payload = buildNativePayload(task);
  if (!payload) return null;

  const delivery: Notifications.NotificationDelivery = 'alarmClock';
  const channelId = Platform.OS === 'android' ? ALARM_CHANNEL_ID : undefined;

  if (payload.category === 'daily') {
    return {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: payload.hour,
      minute: payload.minute,
      channelId,
      delivery,
    };
  }

  if (payload.category === 'weekly') {
    return {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: payload.dayOfWeek,
      hour: payload.hour,
      minute: payload.minute,
      channelId,
      delivery,
    };
  }

  if (payload.category === 'monthly') {
    return {
      type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
      day: payload.dayOfMonth,
      hour: payload.hour,
      minute: payload.minute,
      channelId,
      delivery,
    };
  }

  return null;
}

/**
 * Reconcile device alarms against the authoritative task list from the server.
 * Uses the native Android AlarmManager + Ringtone service in built APKs,
 * falling back to expo-notifications in Expo Go / web preview.
 */
export async function syncTaskNotifications(tasks: Task[]): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
    if (Platform.OS === 'android' && isNativeAlarmAvailable()) {
      // Clear any legacy expo-notifications schedules so they never double-fire
      await Notifications.cancelAllScheduledNotificationsAsync();

      const nativePayloads = tasks
        .map(buildNativePayload)
        .filter((item): item is NativeAlarmPayload => item !== null);
      await syncNativeAlarms(nativePayloads);
      return;
    }

    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;

    await Notifications.cancelAllScheduledNotificationsAsync();

    for (const task of tasks) {
      const trigger = buildTriggerForTask(task);
      if (!trigger) continue;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Task Reminder',
          body: task.title,
          sound: Platform.OS === 'ios' ? 'alarm.wav' : 'default',
          priority: Notifications.AndroidNotificationPriority.MAX,
          data: { taskId: task.id, category: task.category },
        },
        trigger,
      });
    }
  } catch (err) {
    console.warn('Failed to sync alarms:', err);
  }
}
