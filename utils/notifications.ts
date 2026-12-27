import type { UserSettings } from '../types';
import { reminderQuotes } from './quotes';

export const INTERVAL_OPTIONS = [15, 30, 45, 60, 90];
export const IOS_PENDING_LIMIT = 64;
export const IOS_DAILY_LIMIT = IOS_PENDING_LIMIT - 4;
export const TEST_ID = 'water-test';
export const WATER_TITLE = '喝水提醒 💧';
export const CHANNEL = 'water-reminder-default';

export function validTime(time: string): boolean {
  return typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

export function minutes(time: string): number {
  if (!validTime(time)) throw new Error('请输入 24 小时制时间，例如 07:00');
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

// Start at the end of quiet hours. Equal endpoints disable quiet hours.
export function dailyCount(settings: UserSettings) {
  if (!settings.reminderEnabled) return 0;
  if (!INTERVAL_OPTIONS.includes(settings.reminderInterval)) throw new Error('无效提醒间隔');
  const span = (minutes(settings.quietStart) - minutes(settings.quietEnd) + 1440) % 1440;
  return Math.ceil((span || 1440) / settings.reminderInterval);
}

export function capacityWarning(settings: UserSettings, limit: number) {
  const count = dailyCount(settings);
  return count > limit
    ? `当前设置每天需要 ${count} 次提醒，最多支持 ${limit} 次。请延长提醒间隔或增加勿扰时间。`
    : '';
}

interface Pending {
  identifier: string;
  content: { title: string | null; body: string | null };
  trigger?: unknown;
}

function slotAt(start: number, interval: number, i: number) {
  const time = (start + i * interval) % 1440;
  const hour = Math.floor(time / 60);
  const minute = time % 60;
  return { hour, minute, identifier: `water-${hour}-${minute}` };
}

// Use the same local wall-clock slots as DAILY, including across midnight.
export function nextReminder(settings: UserSettings, now = new Date()) {
  const count = dailyCount(settings);
  if (!count) return undefined;
  const start = minutes(settings.quietEnd);
  let earliest: Date | undefined;
  for (let i = 0; i < count; i++) {
    const { hour, minute } = slotAt(start, settings.reminderInterval, i);
    const date = new Date(now);
    date.setHours(hour, minute, 0, 0);
    if (date <= now) {
      date.setDate(date.getDate() + 1);
      date.setHours(hour, minute, 0, 0);
    }
    if (!earliest || date < earliest) earliest = date;
  }
  return earliest;
}

export function dailyReminders(
  settings: UserSettings,
  existing = new Map<string, string | null>(),
) {
  const slots: { identifier: string; hour: number; minute: number; body: string }[] = [];
  const count = dailyCount(settings);
  if (!count) return slots;
  const start = minutes(settings.quietEnd);
  const at = (i: number) => slotAt(start, settings.reminderInterval, i);
  for (let i = 0; i < count; i++) {
    const { hour, minute, identifier } = at(i);
    const previous = slots[i - 1]?.body;
    // Repairing a missing slot should not invalidate a neighbouring reminder.
    const next = existing.get(at((i + 1) % count).identifier);
    const last = i === 0 ? existing.get(at(count - 1).identifier) : slots[0]?.body;
    const choices = reminderQuotes.filter((q) => q !== previous && q !== next && q !== last);
    const saved = existing.get(identifier);
    const body =
      saved && saved !== previous && (i !== count - 1 || saved !== slots[0]?.body)
        ? saved
        : choices[Math.floor(Math.random() * choices.length)];
    slots.push({ identifier, hour, minute, body });
  }
  return slots;
}

type Slot = ReturnType<typeof dailyReminders>[number];

export function androidReminderPlan(settings: UserSettings) {
  if (!settings.reminderEnabled) return '{}';
  const quietStart = minutes(settings.quietStart),
    quietEnd = minutes(settings.quietEnd);
  const slots = Array.from(
    { length: dailyCount(settings) },
    (_, i) => (quietEnd + i * settings.reminderInterval) % 1440,
  );
  return JSON.stringify({
    key: [quietStart, quietEnd, settings.reminderInterval, settings.reminderMode ?? 'smart'].join(
      '/',
    ),
    smart: settings.reminderMode !== 'fixed',
    interval: settings.reminderInterval,
    quietStart,
    quietEnd,
    slots,
    title: WATER_TITLE,
    quotes: reminderQuotes,
  });
}

interface ReminderDriver {
  setDaily?: (plan: string) => Promise<void>;
  androidClock?: () => string;
  maxSlots: number;
  allowed: () => Promise<boolean>;
  pending: () => Promise<Pending[]>;
  cancel: (id: string) => Promise<void>;
  schedule: (slot: Slot) => Promise<unknown>;
}

function matchesDaily(trigger: unknown, slot: Slot) {
  const t = trigger as Record<string, unknown> | null;
  return (
    t?.type === 'daily' &&
    t.hour === slot.hour &&
    t.minute === slot.minute &&
    t.channelId === CHANNEL
  );
}

function isWater(item: Pending) {
  // Releases before the daily schedule used random IDs.
  return (
    /^water-\d+-\d+$/.test(item.identifier) ||
    item.identifier === TEST_ID ||
    item.content.title === WATER_TITLE
  );
}

export function createScheduler(driver: ReminderDriver) {
  let queue = Promise.resolve();
  let lastClock: string | undefined;
  let migrated = false;

  function enqueue<T>(task: () => Promise<T>) {
    const next = queue.then(task);
    queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  function sync(settings: UserSettings, force = false) {
    return enqueue(async () => {
      if (driver.setDaily) {
        const enabled = settings.reminderEnabled && (await driver.allowed());
        // A stale Expo request must never block registering the native schedule.
        await driver.setDaily(enabled ? androidReminderPlan(settings) : '{}');
        if (!migrated || force) {
          const old = (await driver.pending()).filter(isWater);
          for (const item of old) await driver.cancel(item.identifier);
          migrated = true;
        }
        return settings.reminderEnabled && !enabled ? '系统通知未开启，提醒已暂停。' : '';
      }
      const all = await driver.pending();
      const water = all.filter(isWater);
      const available = Math.max(0, driver.maxSlots - (all.length - water.length));
      const warning = capacityWarning(settings, available);
      const allowed = settings.reminderEnabled && !warning && (await driver.allowed());
      const existing = new Map(water.map((n) => [n.identifier, n.content.body]));
      const slots = allowed ? dailyReminders(settings, existing) : [];
      const desired = new Set(slots.map((slot) => slot.identifier));
      for (const id of existing.keys()) {
        if (id === TEST_ID && allowed) continue;
        if (!desired.has(id)) await driver.cancel(id);
      }
      if (!allowed) lastClock = undefined;
      if (warning) return '提醒暂停。' + warning;
      if (!allowed) return settings.reminderEnabled ? '系统通知未开启，提醒已暂停。' : '';

      // Android lists Expo's stored requests, not AlarmManager's live alarms.
      // Re-register in place on cold start and clock/access changes. Same IDs
      // replace the old alarms without a cancel-all gap or touching the test.
      const clock = driver.androidClock?.();
      const rearm = force || clock !== lastClock;
      const triggers = new Map(water.map((n) => [n.identifier, n.trigger]));
      const added: string[] = [];
      try {
        for (const slot of slots) {
          if (
            !rearm &&
            existing.get(slot.identifier) === slot.body &&
            (!driver.androidClock || matchesDaily(triggers.get(slot.identifier), slot))
          )
            continue;
          await driver.schedule(slot);
          if (!existing.has(slot.identifier)) added.push(slot.identifier);
        }
        lastClock = clock;
      } catch (error) {
        lastClock = undefined;
        for (const id of added) await driver.cancel(id);
        throw error;
      }
      return '';
    });
  }

  return { sync, enqueue };
}
