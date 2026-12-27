import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import type { WidgetBridge } from '../utils/widget';
import type { UserSettings } from '../types';
import {
  CHANNEL,
  createScheduler,
  IOS_DAILY_LIMIT,
  IOS_PENDING_LIMIT,
  TEST_ID,
  WATER_TITLE,
} from '../utils/notifications';

const supported = Platform.OS === 'android' || Platform.OS === 'ios';
const needsAlarmAccess = Platform.OS === 'android' && Number(Platform.Version) >= 31;
export type AlarmStatus = {
  next: number;
  due: number;
  handled: number;
  result: string;
  recovered: boolean;
  restricted: boolean;
  brand: string;
  precise: boolean;
  failed: boolean;
};
const alarms =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<
        Partial<WidgetBridge> & {
          canScheduleExactAlarms: () => boolean | null;
          openSettings: () => Promise<void>;
          setDaily?: (json: string) => Promise<void>;
          testReminder?: () => Promise<void>;
          diagnostics?: () => Promise<string>;
        }
      >('WaterAlarms')
    : null;

export const widgetBridge =
  alarms?.widgetPending && alarms.syncWidget ? (alarms as WidgetBridge) : undefined;

const nativeClock = alarms?.setDaily && alarms.testReminder && alarms.diagnostics ? alarms : null;
export const readAlarmStatus = nativeClock
  ? async (): Promise<AlarmStatus> => JSON.parse(await nativeClock.diagnostics!())
  : undefined;

function exactAccess() {
  if (!needsAlarmAccess) return true;
  try {
    return alarms?.canScheduleExactAlarms() ?? null;
  } catch {
    return null;
  }
}

async function openAlarmSettings() {
  try {
    if (!alarms) throw Error('Unavailable');
    await alarms.openSettings();
  } catch {
    Alert.alert('请手动检查闹钟权限', '在系统设置中搜索“闹钟和提醒”，找到本应用并允许。');
  }
}

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function permission(ask: boolean) {
  if (!supported) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: '日常喝水提醒',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let status = await Notifications.getPermissionsAsync();
  if (ask && !status.granted && status.canAskAgain) {
    status = await Notifications.requestPermissionsAsync();
  }
  if (status.granted && Platform.OS === 'android') {
    const channel = await Notifications.getNotificationChannelAsync(CHANNEL);
    if (channel?.importance === Notifications.AndroidImportance.NONE) return false;
  }
  return status.granted;
}

function explainDenied() {
  Alert.alert('通知未开启', '请在系统设置中允许喝水通知，然后返回应用。', [
    { text: '取消', style: 'cancel' },
    {
      text: '去设置',
      onPress: () => {
        Linking.openSettings().catch(() => Alert.alert('请手动打开系统设置'));
      },
    },
  ]);
}

function createNativeScheduler() {
  return createScheduler({
    setDaily: nativeClock ? (plan) => nativeClock.setDaily!(plan) : undefined,
    androidClock:
      Platform.OS === 'android'
        ? () => [exactAccess(), new Date().getTimezoneOffset()].join(':')
        : undefined,
    allowed: () => permission(false),
    maxSlots: Platform.OS === 'ios' ? IOS_DAILY_LIMIT : Infinity,
    pending: () => Notifications.getAllScheduledNotificationsAsync(),
    cancel: (id) => Notifications.cancelScheduledNotificationAsync(id),
    schedule: ({ identifier, hour, minute, body }) =>
      Notifications.scheduleNotificationAsync({
        identifier,
        content: { title: WATER_TITLE, body, sound: 'default' },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          channelId: CHANNEL,
        },
      }),
  });
}

export function useNotifications(
  settings: UserSettings,
  change: (enabled: boolean) => Promise<unknown>,
) {
  const [issue, setIssue] = useState('');
  const [exact, setExact] = useState(exactAccess);
  const [busy, setBusy] = useState(false);
  const [scheduler] = useState(createNativeScheduler);
  const [revision, setRevision] = useState(0);
  const { reminderEnabled } = settings;

  const sync = useCallback(
    async (force = false) => {
      if (!supported) return;
      setExact(exactAccess());
      try {
        const problem = await scheduler.sync(settings, force);
        setIssue(problem);
        if (nativeClock) setRevision((r) => r + 1);
        return !problem;
      } catch {
        setIssue('提醒同步失败，请重试。');
        Alert.alert('提醒同步失败', '请到设置页重试，原有提醒可能仍会发送。');
        return false;
      }
    },
    [settings, scheduler],
  );

  useEffect(() => {
    sync();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => listener.remove();
  }, [sync]);

  async function toggle(enabled: boolean) {
    if (!supported && enabled) return Alert.alert('请在手机端开启提醒');
    setBusy(true);
    try {
      if (enabled && !(await permission(true))) return explainDenied();
      if (enabled === reminderEnabled) await sync(true);
      else await change(enabled);
    } catch {
      Alert.alert('无法开启通知', '请检查系统通知权限后重试。');
    } finally {
      setBusy(false);
    }
  }

  async function repair() {
    setBusy(true);
    try {
      if (await sync(true)) {
        Alert.alert(
          '已重新安排喝水提醒',
          exactAccess() === false
            ? '系统尚未允许准时提醒，通知可能延迟。'
            : '已按当前间隔和勿扰时段重新安排。',
        );
      }
    } finally {
      setBusy(false);
    }
  }

  function testReminder() {
    scheduler
      .enqueue(async () => {
        if (!reminderEnabled || !(await permission(false))) return explainDenied();
        if (Platform.OS === 'ios') {
          const pending = await Notifications.getAllScheduledNotificationsAsync();
          if (pending.filter((n) => n.identifier !== TEST_ID).length >= IOS_PENDING_LIMIT) {
            return Alert.alert('通知队列已满', '请先减少每天的提醒次数。');
          }
        }
        if (nativeClock) await nativeClock.testReminder!();
        else
          await Notifications.scheduleNotificationAsync({
            identifier: TEST_ID,
            content: { title: WATER_TITLE, body: '测试提醒已送达', sound: 'default' },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
              seconds: 10,
              channelId: CHANNEL,
            },
          });
        Alert.alert('已安排测试提醒', '预计 10 秒后送达，系统省电策略可能延迟通知。');
      })
      .catch(() => Alert.alert('测试提醒安排失败，请重试。'));
  }

  return {
    issue,
    revision,
    busy,
    exact,
    openAlarmSettings,
    repair,
    toggle,
    testReminder,
    retry: () => toggle(reminderEnabled),
  };
}
