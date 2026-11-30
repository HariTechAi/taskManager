export type TaskCategory = 'daily' | 'weekly' | 'monthly';

export type DayOfWeek =
  | 'Sunday'
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export interface Task {
  id: number;
  title: string;
  category: TaskCategory;
  reminder_enabled: boolean;
  reminder_time: string | null;
  day_of_week: DayOfWeek | null;
  day_of_month: number | null;
  is_paused: boolean;
  created_at: string;
  updated_at: string;
}

export interface TaskPayload {
  title: string;
  category: TaskCategory;
  reminder_enabled: boolean;
  reminder_time: string | null;
  day_of_week: DayOfWeek | null;
  day_of_month: number | null;
  is_paused?: boolean;
}

/**
 * Format 24-hour "HH:MM" into "6:00 AM" / "9:00 PM".
 */
export function formatTime12h(time24: string | null): string {
  if (!time24) return '';
  const [hourStr, minStr] = time24.split(':');
  const hour = Number(hourStr);
  const minute = Number(minStr);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return time24;
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const minPadded = String(minute).padStart(2, '0');
  return `${hour12}:${minPadded} ${suffix}`;
}

/**
 * Format integer day of month into ordinal (1 -> "1st", 2 -> "2nd", 3 -> "3rd", 15 -> "15th").
 */
export function formatOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

/**
 * Build human-readable schedule line for a task card.
 */
export function formatTaskSchedule(task: Task): string {
  const timePart = task.reminder_time ? formatTime12h(task.reminder_time) : null;

  if (task.category === 'daily') {
    return timePart ? `${timePart} · Every day` : 'Every day · No specific time';
  }
  if (task.category === 'weekly') {
    const dayPart = task.day_of_week ? `Every ${task.day_of_week}` : 'Every week';
    return timePart ? `${timePart} · ${dayPart}` : `${dayPart} · No specific time`;
  }
  const monthPart = task.day_of_month
    ? `${formatOrdinalDay(task.day_of_month)} of every month`
    : 'Every month';
  return timePart ? `${timePart} · ${monthPart}` : `${monthPart} · No specific time`;
}
