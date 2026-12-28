import type { DrinkingState } from '../types';
import { applyAction } from './drinking';
import { summary } from './ecology';
import { mondayOf } from './dateUtils';
import { minutes } from './notifications';

interface Tap {
  key: string;
  date: string;
  time: string;
  ml: number;
  undo?: string;
}

export interface WidgetBridge {
  addListener?: (name: 'onWidgetTap', listener: () => void) => { remove(): void };
  takeWidgetLetter?(): Promise<string | null>;
  widgetPending(): Promise<string>;
  syncWidget(snapshot: string, through: string): Promise<void>;
}

// The cursor is committed in the same AsyncStorage write as the entries.
// A process death before native acknowledgement must not count the taps twice.
export function mergeTaps(state: DrinkingState, taps: Tap[]) {
  const start = taps.findIndex((t) => t.key === state.widgetCursor) + 1;
  for (const tap of taps.slice(start)) {
    if (!tap.key || !tap.date || !tap.time) throw Error('小组件记录无效');
    if (tap.undo) {
      const entry = state.days[tap.date]?.entries.find((e) => e.widgetKey === tap.undo);
      if (entry)
        state = applyAction(state, tap.date, { type: 'delete', date: tap.date, id: entry.id });
    } else {
      state = applyAction(state, tap.date, { type: 'drink', ml: tap.ml, time: tap.time }, tap.time);
      const entries = state.days[tap.date].entries;
      entries[entries.length - 1].widgetKey = tap.key;
    }
    state = { ...state, widgetCursor: tap.key };
  }
  return state;
}

export function widgetSnapshot(state: DrinkingState) {
  const { date, settings: s } = state;
  const day = state.days[date];
  const legacy = summary({ ...day, entries: [] });

  const mailWeek = mondayOf(date, 1);
  const letter = state.postcards?.[mailWeek];
  return JSON.stringify({
    mailWeek,
    mailUnread: !!letter && !letter.read,
    ready: !!state.world,
    date,
    goal: s.goalMl,
    cup: s.mlPerCup,
    lighting: s.lighting,
    enabled: s.widgetReminder ?? s.reminderEnabled,
    smart: s.reminderMode !== 'fixed',
    interval: s.reminderInterval,
    start: minutes(s.quietStart),
    end: minutes(s.quietEnd),
    base: legacy.ml,
    legacyMet: legacy.met,
    unknown: legacy.unknown,
    partial: day.legacy && (!day.legacy.dailyGoal || !day.legacy.mlPerCup) ? legacy.ml : 0,
    entries: day.entries.map((e) => ({ key: e.widgetKey ?? '', time: e.time, ml: e.ml })),
  });
}
