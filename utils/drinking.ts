import {
  DEFAULT_SETTINGS,
  cupIcons,
  type Cup,
  type Day,
  type DrinkingState,
  type UserSettings,
  type LegacyTotal,
} from '../types';
import { clockTime, localDate, shiftDate, weekDates, monthDates } from './dateUtils';
import { summary, vitality } from './ecology';
import { INTERVAL_OPTIONS, validTime } from './notifications';

import { deliverLetters, updateLetter, validateLetters, type LetterAction } from './postcards';

export type Action =
  | LetterAction
  | { type: 'check' | 'undo' | 'reset' }
  | { type: 'drink'; ml?: number; date?: string; time?: string; goalMl?: number }
  | {
      type: 'edit';
      date: string;
      id: number;
      ml: number;
      time: string;
      target: string;
      goalMl?: number;
    }
  | { type: 'delete'; date: string; id: number }
  | { type: 'world'; name: string; goalMl?: number; mlPerCup?: number }
  | { type: 'settings'; patch: Partial<UserSettings> };

export function validAmount(n: number) {
  return Number.isSafeInteger(n) && n > 0 && n <= 99999;
}

// Older v3 backups have a default capacity but no list. Materialize it without
// inferring a cup for historical entries, which keep their own ml snapshots.
export function cupsOf(s: UserSettings): Cup[] {
  return s.cups ?? [{ id: 'original', name: '我的水杯', ml: s.mlPerCup, icon: 'water-outline' }];
}

function withCapacity(s: UserSettings, ml: number): UserSettings {
  if (ml === s.mlPerCup) return s;
  return {
    ...s,
    mlPerCup: ml,
    cups: s.cups?.map((c) => (c.id === s.defaultCup ? { ...c, ml } : c)),
  };
}

export function cupPatch(cups: Cup[], defaultCup: string) {
  const chosen = cups.find((c) => c.id === defaultCup);
  if (!chosen) throw Error('请保留一只默认杯子');
  return { cups, defaultCup, mlPerCup: chosen.ml };
}

function validateSettings(s: UserSettings) {
  if (s.cups !== undefined || s.defaultCup !== undefined) {
    const ids = new Set<string>();
    if (!Array.isArray(s.cups) || !s.cups.length) throw Error('杯子列表无效');
    for (const c of s.cups) {
      if (
        !c ||
        typeof c.id !== 'string' ||
        !c.id.trim() ||
        ids.has(c.id) ||
        typeof c.name !== 'string' ||
        !c.name.trim() ||
        c.name.length > 16 ||
        /[\r\n]/.test(c.name) ||
        !validAmount(c.ml) ||
        !cupIcons.includes(c.icon)
      )
        throw Error('杯子无效');
      ids.add(c.id);
    }
    if (s.cups.find((c) => c.id === s.defaultCup)?.ml !== s.mlPerCup) throw Error('默认杯量不一致');
  }
  if (
    (s.reminderMode !== undefined && s.reminderMode !== 'smart' && s.reminderMode !== 'fixed') ||
    !validTime(s.quietStart) ||
    !validTime(s.quietEnd) ||
    !INTERVAL_OPTIONS.includes(s.reminderInterval) ||
    !validAmount(s.goalMl) ||
    !validAmount(s.mlPerCup) ||
    !['auto', 'day', 'night'].includes(s.lighting) ||
    typeof s.haptics !== 'boolean' ||
    (s.widgetReminder !== undefined && typeof s.widgetReminder !== 'boolean') ||
    typeof s.reminderEnabled !== 'boolean'
  )
    throw Error('设置无效');
}

function validateOld(old: LegacyTotal) {
  if (
    !Number.isSafeInteger(old.cups) ||
    old.cups < 0 ||
    typeof old.goalMet !== 'boolean' ||
    (old.mlPerCup !== undefined && !validAmount(old.mlPerCup)) ||
    (old.dailyGoal !== undefined && !validAmount(old.dailyGoal)) ||
    !Number.isSafeInteger(old.cups * (old.mlPerCup ?? 1))
  )
    throw Error('旧记录无效');
}

function validateName(name: string) {
  if (typeof name !== 'string' || !name.trim() || name.length > 16 || /[\r\n]/.test(name))
    throw Error('伙伴名字无效');
}

function newDay({ goalMl, mlPerCup }: UserSettings): Day {
  return { goalMl, mlPerCup, entries: [] };
}

function unlock(s: DrinkingState) {
  const points = vitality(s);
  return points > s.peak ? { ...s, peak: points } : s;
}

export function readState(s: DrinkingState): DrinkingState {
  if (
    s.version !== 3 ||
    (s.widgetCursor !== undefined && typeof s.widgetCursor !== 'string') ||
    !s.days ||
    typeof s.days !== 'object' ||
    Array.isArray(s.days) ||
    !Number.isFinite(s.peak) ||
    s.peak < 0 ||
    !Number.isSafeInteger(s.nextId) ||
    s.nextId < 1
  )
    throw Error('记录格式不兼容');
  localDate(s.date);
  validateSettings(s.settings);
  validateLetters(s.postcards);
  if (!s.settings.cups)
    s = { ...s, settings: { ...s.settings, ...cupPatch(cupsOf(s.settings), 'original') } };
  if (s.world !== null) {
    localDate(s.world.created);
    validateName(s.world.name);
  }
  const ids = new Set<number>();
  for (const [date, day] of Object.entries(s.days)) {
    localDate(date);
    if (!validAmount(day.goalMl) || !validAmount(day.mlPerCup) || !Array.isArray(day.entries))
      throw Error('历史记录无效');
    if (day.legacy !== undefined) validateOld(day.legacy);
    for (const e of day.entries) {
      if (
        (e.widgetKey !== undefined && typeof e.widgetKey !== 'string') ||
        !Number.isSafeInteger(e.id) ||
        e.id < 1 ||
        e.id >= s.nextId ||
        ids.has(e.id) ||
        !validTime(e.time) ||
        !validAmount(e.ml)
      )
        throw Error('明细无效');
      ids.add(e.id);
    }
  }
  const day = s.days[s.date];
  if (day?.goalMl !== s.settings.goalMl || day.mlPerCup !== s.settings.mlPerCup)
    throw Error('当日设置不一致');
  return unlock(s);
}

interface Snapshot {
  version: 2;
  date: string;
  todayCups: number;
  settings: Omit<UserSettings, 'lighting' | 'haptics' | 'goalMl'> & { dailyGoal: number };
  history: (LegacyTotal & { date: string })[];
}

export function upgrade(old: Snapshot) {
  const { dailyGoal, mlPerCup, reminderEnabled, reminderInterval, quietStart, quietEnd } =
    old.settings;
  if (old.version !== 2 || !Array.isArray(old.history) || !validAmount(dailyGoal))
    throw Error('旧版本数据无效');
  const settings = {
    ...DEFAULT_SETTINGS,
    goalMl: dailyGoal * mlPerCup,
    mlPerCup,
    reminderEnabled,
    reminderInterval,
    quietStart,
    quietEnd,
  };
  validateSettings(settings);
  const days: DrinkingState['days'] = {};
  for (const row of old.history) {
    localDate(row.date);
    const legacy: LegacyTotal = { cups: row.cups, goalMet: row.goalMet };
    if (row.mlPerCup && validAmount(row.mlPerCup)) legacy.mlPerCup = row.mlPerCup;
    if (row.dailyGoal && validAmount(row.dailyGoal)) legacy.dailyGoal = row.dailyGoal;
    validateOld(legacy);
    days[row.date] = {
      entries: [],
      legacy,
      mlPerCup: legacy.mlPerCup ?? mlPerCup,
      goalMl:
        legacy.dailyGoal && legacy.mlPerCup ? legacy.dailyGoal * legacy.mlPerCup : settings.goalMl,
    };
  }
  localDate(old.date);
  const day = newDay(settings);
  if (old.todayCups !== 0)
    day.legacy = { cups: old.todayCups, goalMet: old.todayCups >= dailyGoal, dailyGoal, mlPerCup };
  days[old.date] = day;
  return readState({ version: 3, date: old.date, days, settings, world: null, peak: 0, nextId: 1 });
}

export function migrate(old: Record<string, string | null>, today: string): DrinkingState {
  const saved = JSON.parse(old.user_settings ?? '{}');
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw Error('旧设置无效');
  const settings = {
    ...DEFAULT_SETTINGS,
    dailyGoal: 8,
    reminderEnabled: Object.values(old).some((v) => v != null),
    ...saved,
  };
  if (!validTime(settings.quietStart) || !validTime(settings.quietEnd)) {
    settings.quietStart = DEFAULT_SETTINGS.quietStart;
    settings.quietEnd = DEFAULT_SETTINGS.quietEnd;
  }
  if (!INTERVAL_OPTIONS.includes(settings.reminderInterval))
    settings.reminderInterval = DEFAULT_SETTINGS.reminderInterval;
  return upgrade({
    version: 2,
    date: old.today_date || today,
    todayCups: Number(old.today_cups ?? 0),
    settings,
    history: JSON.parse(old.drink_history ?? '[]'),
  });
}

function changeDay(s: DrinkingState, date: string) {
  if (s.date === date) return s;
  localDate(date);
  const day = s.days[date] ?? newDay(s.settings);
  const settings = { ...withCapacity(s.settings, day.mlPerCup), goalMl: day.goalMl };
  return { ...s, settings, date, days: { ...s.days, [date]: day } };
}

export function applyAction(
  previous: DrinkingState,
  date: string,
  action: Action,
  now = clockTime(),
): DrinkingState {
  const state = deliverLetters(changeDay(previous, date), previous.date);
  const { days, settings } = state;
  const today = days[date];
  function save(day: Day) {
    return unlock({ ...state, days: { ...days, [date]: day } });
  }
  switch (action.type) {
    case 'letter':
      return updateLetter(state, action);
    case 'check':
      return state === previous ? state : unlock(state);
    case 'reset':
      return save(newDay(settings));
    case 'undo': {
      if (today.entries.length) return save({ ...today, entries: today.entries.slice(0, -1) });
      const old = today.legacy;
      if (!old?.cups || !old.dailyGoal || !old.mlPerCup) return state;
      return save({
        ...today,
        legacy: { ...old, cups: old.cups - 1, goalMet: old.cups - 1 >= old.dailyGoal },
      });
    }
    case 'delete':
    case 'edit':
    case 'drink': {
      const next = { ...state, days: { ...days } };
      let id: number;
      if (action.type !== 'drink') {
        const src = days[action.date];
        if (!src?.entries.some((e) => e.id === action.id)) throw Error('记录已变更');
        id = action.id;
        next.days[action.date] = { ...src, entries: src.entries.filter((e) => e.id !== id) };
        if (action.type === 'delete') return unlock(next);
      } else id = next.nextId++;

      const target = action.type === 'edit' ? action.target : (action.date ?? date);
      localDate(target);
      const time = action.time ?? now;
      const ml = action.ml ?? settings.mlPerCup;
      if (!validAmount(ml) || !validTime(time) || target > date || (target === date && time > now))
        throw Error('请检查饮水量或时间');
      const day = next.days[target] ?? {
        ...newDay(settings),
        goalMl: action.goalMl ?? settings.goalMl,
      };
      if (!validAmount(day.goalMl)) throw Error('目标无效');
      const entries = [...day.entries, { id, time, ml }].sort((a, b) => a.id - b.id);
      next.days[target] = { ...day, entries };
      return unlock(next);
    }
    case 'world':
    case 'settings': {
      const patch =
        action.type === 'settings'
          ? action.patch
          : {
              goalMl: action.goalMl ?? settings.goalMl,
              mlPerCup: action.mlPerCup ?? settings.mlPerCup,
            };
      const updated = { ...withCapacity(settings, patch.mlPerCup ?? settings.mlPerCup), ...patch };
      validateSettings(updated);
      let world = state.world;
      if (action.type === 'world') {
        validateName(action.name);
        world = { created: world?.created ?? date, name: action.name.trim() };
      } else if (
        Object.keys(patch).every(
          (k) => updated[k as keyof UserSettings] === settings[k as keyof UserSettings],
        )
      )
        return state;
      const day = { ...today, goalMl: updated.goalMl, mlPerCup: updated.mlPerCup };
      return unlock({ ...state, settings: updated, world, days: { ...days, [date]: day } });
    }
  }
}

export function statistics(state: Pick<DrinkingState, 'days' | 'date'>, focus = state.date) {
  const { days, date } = state;
  let streak = summary(days[date]).met ? 1 : 0;
  for (let d = shiftDate(date, -1); summary(days[d]).met; d = shiftDate(d, -1)) streak++;
  function period(dates: string[]) {
    const rows = dates.map((key) => ({ date: key, ...summary(days[key]) }));
    const elapsed = rows.filter((r) => r.date <= date);
    const ml = elapsed.reduce((sum, r) => sum + r.ml, 0);
    const unknown = elapsed.reduce((sum, r) => sum + r.unknown, 0);
    return {
      rows,
      ml,
      unknown,
      met: elapsed.filter((r) => r.met).length,
      avg: ml / Math.max(1, elapsed.length),
    };
  }
  return {
    streak,
    week: period(weekDates(focus)),
    month: period(monthDates(focus)),
    total: period(Object.keys(days)),
  };
}
