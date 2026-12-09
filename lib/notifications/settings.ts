// Notification preferences (supabase/migrations/*_notifications.sql). No row means these defaults.

export interface NotificationSettings {
  friendLive: boolean;
  cheers: boolean;
  streakReminder: boolean;
  /** Quiet hours on the person's own clock, [start, end). Equal means none. */
  quietStart: number;
  quietEnd: number;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  friendLive: true,
  cheers: true,
  streakReminder: true,
  quietStart: 22,
  quietEnd: 8,
};

/** "10 PM", "12 AM", "8 AM". */
export function hourLabel(hour: number): string {
  const suffix = hour < 12 ? "AM" : "PM";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${suffix}`;
}

/** Reads an hour 0-23 from a form value, or null. */
export function parseHour(value: string): number | null {
  if (!/^\d{1,2}$/.test(value)) {
    return null;
  }
  const hour = Number(value);
  return hour >= 0 && hour <= 23 ? hour : null;
}

/** "Quiet from 10 PM to 8 AM", or "No quiet hours". */
export function quietHoursLabel(start: number, end: number): string {
  return start === end ? "No quiet hours" : `Quiet from ${hourLabel(start)} to ${hourLabel(end)}`;
}
