import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { DAYS_OF_WEEK, Task } from '@/types/task';

const ALARM_CHANNEL_ID = 'task-alarms';

/**
 * Configure foreground notification presentation and Android high-priority alarm channel.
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

function buildTriggerForTask(task: Task): Notifications.SchedulableNotificationTriggerInput | null {
  if (!task.reminder_enabled || task.is_paused || !task.reminder_time) {
    return null;
  }

  const [hourStr, minuteStr] = task.reminder_time.split(':');
  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return null;
  }

  const delivery: Notifications.NotificationDelivery = 'alarmClock';
  const channelId = Platform.OS === 'android' ? ALARM_CHANNEL_ID : undefined;

  if (task.category === 'daily') {
    return {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId,
      delivery,
    };
  }

  if (task.category === 'weekly' && task.day_of_week) {
    const weekdayIndex = DAYS_OF_WEEK.indexOf(task.day_of_week);
    if (weekdayIndex === -1) return null;
    return {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: weekdayIndex + 1, // 1 = Sunday ... 7 = Saturday
      hour,
      minute,
      channelId,
      delivery,
    };
  }

  if (task.category === 'monthly' && task.day_of_month) {
    return {
      type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
      day: task.day_of_month,
      hour,
      minute,
      channelId,
      delivery,
    };
  }

  return null;
}

/**
 * Reconcile device local alarms against the authoritative task list from the server.
 * Paused, deleted, or reminder-disabled tasks are automatically excluded.
 */
export async function syncTaskNotifications(tasks: Task[]): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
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
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.MAX,
          data: { taskId: task.id, category: task.category },
        },
        trigger,
      });
    }
  } catch (err) {
    console.warn('Failed to sync local notifications:', err);
  }
}
