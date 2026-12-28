import { mergeTaps, widgetSnapshot, type WidgetBridge } from './widget';
import type { DrinkingState } from '../types';
import { clockTime, getTodayString } from './dateUtils';
import { applyAction, migrate, upgrade, readState, type Action } from './drinking';

// Keep the V1.0.2 key for upgrades. The embedded schema version identifies the format.
const ORIGINAL = 'drinkwater:before-ml';
const BEFORE_IMPORT = 'drinkwater:before-import';
const KEY = 'drinkwater:v2';
const BACKUP = 'drinkwater:previous';
const PRESERVED = 'drinkwater:before-recovery';
const LEGACY_KEYS = ['today_date', 'today_cups', 'user_settings', 'drink_history', 'streak_count'];

interface Storage {
  multiGet(keys: string[]): Promise<readonly (readonly [string, string | null])[]>;
  setItem(key: string, value: string): Promise<void>;
}

export class LoadProblem extends Error {
  constructor(
    readonly kind: 'version' | 'corrupt',
    readonly backupDate?: string,
  ) {
    super(kind === 'version' ? '数据版本不兼容' : '无法解析饮水记录');
  }
}

function decode(value: DrinkingState | Parameters<typeof upgrade>[0]) {
  if (value?.version === 2) return upgrade(value);
  if (value?.version != null && value.version !== 3) throw new LoadProblem('version');
  return readState(value);
}

export function parseBackup(raw: string) {
  const json = JSON.parse(raw);
  // Accept a portable snapshot or the raw recovery export from 1.0.2.
  if (typeof json?.[KEY] === 'string') return decode(JSON.parse(json[KEY]));
  return decode(json);
}

function validBackup(raw: string | null) {
  if (raw === null) return;
  try {
    return decode(JSON.parse(raw));
  } catch {
    return;
  }
}

export function createStore(
  storage: Storage,
  today: (date?: Date) => string = getTodayString,
  widget?: WidgetBridge,
) {
  let current: DrinkingState | undefined;
  // Only the last committed JSON can become a recovery snapshot. Never promote
  // an attempted save until the primary write succeeds.
  let committed: string | undefined;
  let lastWidget: string | undefined;
  async function commit(next: DrinkingState) {
    const raw = JSON.stringify(next);
    await storage.setItem(KEY, raw);
    committed = raw;
  }
  let queue = Promise.resolve();
  let failedSource: string | undefined;

  function enqueue<T>(task: () => Promise<T>) {
    const operation = queue.then(task);
    queue = operation.then(
      () => undefined,
      () => undefined,
    );
    return operation;
  }

  async function read(keys: string[]) {
    const values = Object.fromEntries(await storage.multiGet(keys));
    if (keys.some((key) => !(key in values))) throw new Error('未能完整读取本地存储');
    return Object.fromEntries(keys.map((key) => [key, values[key]]));
  }

  async function load(date: string) {
    failedSource = undefined;
    const raw = await read([KEY, BACKUP]);
    const legacy = raw[KEY] === null ? await read(LEGACY_KEYS) : undefined;
    const backup = validBackup(raw[BACKUP]);
    try {
      const parsed = legacy ? undefined : JSON.parse(raw[KEY]!);
      const state = legacy ? migrate(legacy, date) : decode(parsed);
      // A failed first migration can leave just its seed. Only retry when it
      // matches the legacy source exactly, otherwise offer manual recovery.
      if (legacy && raw[BACKUP] !== null && JSON.stringify(backup) !== JSON.stringify(state)) {
        throw new Error('主记录缺失');
      }
      const migrating = legacy || parsed.version === 2;
      const original = legacy
        ? Object.values(legacy).some((v) => v !== null)
          ? JSON.stringify(legacy)
          : null
        : migrating
          ? raw[KEY]
          : null;
      return { state, migrated: !!migrating, seedBackup: !backup, original };
    } catch (error) {
      if (error instanceof LoadProblem) throw error;
      failedSource = JSON.stringify({ ...raw, ...legacy });
      throw new LoadProblem('corrupt', backup?.date);
    }
  }

  async function publishWidget(next: DrinkingState, through = '') {
    if (!widget) return;
    try {
      const snapshot = widgetSnapshot(next);
      // A pending tap still needs its acknowledgement even if net volume is unchanged.
      if (!through && snapshot === lastWidget) return;
      await widget.syncWidget(snapshot, through);
      lastWidget = snapshot;
    } catch (error) {
      lastWidget = undefined;
      // Primary data is committed. Keep its cursor and retry on the next sync.
      console.warn('小组件将在下次同步时刷新', error);
    }
  }

  async function pending() {
    return widget ? JSON.parse(await widget.widgetPending()) : [];
  }

  function dispatch(action: Action) {
    // Capture the date of the tap even when a previous write spans midnight.
    const tap = new Date();
    const now = clockTime(tap);
    const date = today(tap);
    return enqueue(async () => {
      const { state, migrated, seedBackup, original } = current
        ? { state: current, migrated: false, seedBackup: false, original: null }
        : await load(date);
      const taps = await pending();
      const merged = mergeTaps(state, taps);
      const next = applyAction(merged, date, action, now);
      if (original) await storage.setItem(ORIGINAL, original);
      // Keep the last validated state before replacing the primary snapshot.
      if (seedBackup || migrated || next !== state) {
        await storage.setItem(BACKUP, committed ?? JSON.stringify(state));
      }
      if (migrated || next !== state) await commit(next);
      current = next;
      failedSource = undefined;
      await publishWidget(next, taps[taps.length - 1]?.key);
      return next;
    });
  }

  function recover(mode: 'restore' | 'restart') {
    return enqueue(async () => {
      if (!failedSource || current) throw new Error('请先重新读取本地数据');
      const keys = Object.keys(JSON.parse(failedSource));
      const raw = await read(keys);
      if (JSON.stringify(raw) !== failedSource) throw new Error('本地数据已变化，请重试');
      const date = today();
      const base = mode === 'restore' ? validBackup(raw[BACKUP]) : migrate({}, date);
      if (!base) throw new Error('没有可用备份');
      const taps = await pending();
      const next = applyAction(mergeTaps(base, taps), date, { type: 'check' });
      // If preserving the damaged data fails, leave the original untouched.
      await storage.setItem(PRESERVED, failedSource);
      await commit(next);
      // The primary write has committed. A full disk must not report it as lost.
      if (mode === 'restart') {
        try {
          await storage.setItem(BACKUP, JSON.stringify(next));
        } catch {
          console.warn('下次保存时将重新建立备份');
        }
      }
      current = next;
      failedSource = undefined;
      await publishWidget(next, taps[taps.length - 1]?.key);
      return next;
    });
  }

  function exportRaw() {
    return enqueue(async () =>
      JSON.stringify(await read([KEY, BACKUP, PRESERVED, ...LEGACY_KEYS]), null, 2),
    );
  }

  function exportBackup() {
    return enqueue(async () => {
      if (!current) throw Error('尚未加载');
      const taps = await pending();
      return JSON.stringify(applyAction(mergeTaps(current, taps), today(), { type: 'check' }));
    });
  }

  function importBackup(raw?: string) {
    return enqueue(async () => {
      if (!current) throw Error('尚未加载');
      const source = raw ?? (await read([BEFORE_IMPORT]))[BEFORE_IMPORT];
      if (!source) throw Error('还没有导入前的副本');
      const next = applyAction(parseBackup(source), today(), { type: 'check' });
      const taps = await pending();
      const previous = JSON.stringify(
        applyAction(mergeTaps(current, taps), today(), { type: 'check' }),
      );
      // A failed native acknowledgement must not reapply pre-import taps.
      if (taps.length) next.widgetCursor = taps[taps.length - 1].key;
      await storage.setItem(BACKUP, previous);
      if (raw !== undefined) await storage.setItem(BEFORE_IMPORT, previous);
      await commit(next);
      current = next;
      await publishWidget(next, taps[taps.length - 1]?.key);
      return next;
    });
  }

  return { dispatch, recover, exportRaw, exportBackup, importBackup };
}
