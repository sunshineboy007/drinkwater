import React, { useEffect, useState } from 'react';
import { View, Switch, Alert, Platform, Modal, Button, AppState, Linking } from 'react-native';
import { usePathname } from 'expo-router';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import Constants from 'expo-constants';
import { useDrinkingData } from '../../hooks/DrinkingProvider';
import {
  INTERVAL_OPTIONS,
  minutes,
  dailyCount,
  nextReminder,
  capacityWarning,
  IOS_DAILY_LIMIT,
} from '../../utils/notifications';
import type { UserSettings } from '../../types';
import { ActionButton, Card, Label, Page, ui, usePalette } from '../../components/UI';
import { Cups } from '../../components/Cups';
import { Profile } from '../../components/Profile';
import { Portrait } from '../../components/Lagoon';
import { widgetBridge, readAlarmStatus, type AlarmStatus } from '../../hooks/useNotifications';
import { useMotion } from '../../hooks/Motion';
import { clockTime, getTodayString } from '../../utils/dateUtils';

function NativeReminder({ revision }: { revision: number }) {
  const { days, date } = useDrinkingData();
  const today = days[date];
  const visible = usePathname() === '/settings';
  const [info, setInfo] = useState<AlarmStatus>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!visible || !readAlarmStatus) return;
    const read = readAlarmStatus;
    let timer: ReturnType<typeof setTimeout> | undefined,
      alive = true;
    async function update() {
      clearTimeout(timer);
      if (AppState.currentState !== 'active') return;
      try {
        const value = await read();
        if (!alive) return;
        setInfo(value);
        setFailed(false);
        // Refresh just after the due time while this screen is visible.
        if (value.next > 0 && AppState.currentState === 'active') {
          const delay = value.next - Date.now() + 1600;
          timer = setTimeout(update, delay > 0 ? delay : 30000);
        }
      } catch {
        if (alive) setFailed(true);
      }
    }
    void update();
    const sub = AppState.addEventListener('change', update);
    return () => {
      alive = false;
      sub.remove();
      clearTimeout(timer);
    };
  }, [visible, revision, today]);
  if (failed) return <Label>暂时读不到提醒状态，请重新安排提醒。</Label>;
  if (!info) return null;
  const when = (stamp: number) => {
    const d = new Date(stamp);
    return d.getMonth() + 1 + '月' + d.getDate() + '日 ' + clockTime(d);
  };
  const result =
    info.result === 'submitted'
      ? '已提交通知'
      : info.result === 'blocked'
        ? '通知权限或通道已关闭'
        : info.result === 'skipped'
          ? '已过时或处于勿扰时段，已跳过'
          : '通知提交失败';
  const late = info.next > 0 && info.next < Date.now() - 1000;
  const xiaomi = /xiaomi|redmi|poco/i.test(info.brand);
  return (
    <>
      <Label bold>
        {info.failed || !info.next
          ? '提醒尚未排好，请重新安排'
          : (late ? '已过计划时间，等待系统触发 · ' : '下次计划提醒 · ') + when(info.next)}
      </Label>
      {info.next > 0 && !info.precise && <Label muted>当前为非精确提醒，可能延迟。</Label>}
      {info.due > 0 && (
        <Label muted>
          上次计划 {when(info.due)} · {info.recovered ? '返回应用时补查' : '系统触发'}{' '}
          {when(info.handled)} · {result}
        </Label>
      )}
      {info.restricted && <Label>系统正在限制本应用的后台活动。</Label>}
      {(xiaomi || info.restricted || late || info.recovered) && (
        <>
          <Label muted>
            {xiaomi
              ? '若锁屏后收不到提醒，请检查后台自启动和应用省电策略。'
              : '若提醒延迟，请检查应用的后台活动限制。'}
          </Label>
          <ActionButton
            kind="soft"
            title="查看应用系统设置"
            onPress={() => {
              Linking.openSettings().catch(() => Alert.alert('请手动打开应用信息'));
            }}
          />
        </>
      )}
    </>
  );
}

function NextReminder({ settings }: { settings: UserSettings }) {
  const [label, setLabel] = useState('');
  const visible = usePathname() === '/settings';
  useEffect(() => {
    if (!visible) return;
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      if (AppState.currentState !== 'active') return;
      const now = new Date();
      const next = nextReminder(settings, now);
      if (!next) return;
      const day = getTodayString(now) === getTodayString(next) ? '今天' : '明天';
      setLabel('下次计划提醒 · ' + day + ' ' + clockTime(next));
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(update, Math.min(+midnight, +next) - +now + 100);
    }
    update();
    const sub = AppState.addEventListener('change', update);
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [visible, settings]);
  return label ? <Label bold>{label}</Label> : null;
}

function TimeInput({ value, onChange }: { value: string; onChange: (time: string) => void }) {
  const [draft, setDraft] = useState<Date | null>(null);
  const date = new Date(2000, 0, 15);
  date.setHours(0, minutes(value), 0, 0);
  function commit(chosen: Date) {
    const next = [chosen.getHours(), chosen.getMinutes()]
      .map((n) => String(n).padStart(2, '0'))
      .join(':');
    if (next !== value) onChange(next);
    setDraft(null);
  }
  function open() {
    if (Platform.OS === 'ios') setDraft(date);
    else if (Platform.OS === 'android')
      DateTimePickerAndroid.open({
        mode: 'time',
        value: date,
        is24Hour: true,
        onValueChange: (_, chosen) => commit(chosen),
      });
    else Alert.alert('请在手机上设置勿扰时间');
  }

  return (
    <>
      <ActionButton title={value} onPress={open} />
      {draft && (
        <Modal transparent animationType="fade" onRequestClose={() => setDraft(null)}>
          <View
            style={{ flex: 1, justifyContent: 'center', padding: 18, backgroundColor: '#0007' }}
          >
            <View style={{ backgroundColor: 'white', padding: 12, borderRadius: 20 }}>
              <DateTimePicker
                mode="time"
                display="spinner"
                themeVariant="light"
                value={draft}
                onValueChange={(_, chosen) => setDraft(chosen)}
              />
              <View style={ui.row}>
                <Button title="取消" onPress={() => setDraft(null)} />
                <Button title="完成" onPress={() => commit(draft)} />
              </View>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}

export default function SettingsScreen() {
  const motion = useMotion();
  const { world, settings, notifications, dispatch, backup, busy } = useDrinkingData();
  const smartAvailable = !!widgetBridge && !!readAlarmStatus;
  const smart = smartAvailable && settings.reminderMode !== 'fixed';
  const widgetEnabled = !!widgetBridge && (settings.widgetReminder ?? settings.reminderEnabled);
  const [editing, setEditing] = useState(false);
  const c = usePalette();
  function handleChange<K extends keyof UserSettings>(key: K, value: UserSettings[K]) {
    if (
      Platform.OS === 'ios' &&
      (key === 'quietStart' || key === 'quietEnd' || key === 'reminderInterval')
    ) {
      const warning = capacityWarning({ ...settings, [key]: value }, IOS_DAILY_LIMIT);
      if (warning) return Alert.alert('未保存提醒设置', warning);
    }
    void dispatch({ type: 'settings', patch: { [key]: value } });
  }

  function handleResetToday() {
    Alert.alert('重置今日数据', '确定要重置今日喝水记录吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '确定',
        style: 'destructive',
        onPress: () => {
          void dispatch({ type: 'reset' });
        },
      },
    ]);
  }

  return (
    <Page menu focus={0.37} title="我的" sub="伙伴、饮水与提醒偏好">
      <Card>
        <View style={ui.row}>
          <Portrait size={64} />
          <View style={ui.flex}>
            <Label bold size={19}>
              {world?.name}
            </Label>
            <Label muted>相伴始于 {world?.created}</Label>
          </View>
        </View>
        <Label>
          每日目标 {settings.goalMl} ml · 一杯 {settings.mlPerCup} ml
        </Label>
        <ActionButton title="修改名字、目标和杯量" onPress={() => setEditing(true)} />
      </Card>
      <Card>
        <Cups />
      </Card>
      <Card title="喝水提醒">
        {smartAvailable && (
          <>
            <View style={ui.row}>
              <ActionButton
                title="智能提醒"
                style={ui.flex}
                kind={smart ? 'main' : 'soft'}
                onPress={() => handleChange('reminderMode', 'smart')}
              />
              <ActionButton
                title="固定提醒"
                style={ui.flex}
                kind={!smart ? 'main' : 'soft'}
                onPress={() => handleChange('reminderMode', 'fixed')}
              />
            </View>
            <Label muted>
              {smart
                ? '每次喝水后重新计时，今日达标后暂停。'
                : '从勿扰结束时起，按固定时间表提醒。'}
            </Label>
          </>
        )}
        <View style={ui.row}>
          <Label>{widgetBridge ? '通知提醒' : '开启提醒'}</Label>
          <Switch
            value={settings.reminderEnabled}
            onValueChange={notifications.toggle}
            disabled={notifications.busy}
            trackColor={{ true: c.brand }}
          />
        </View>
        {!!widgetBridge && (
          <View style={ui.row}>
            <Label>桌面小组件提醒</Label>
            <Switch
              accessibilityLabel="桌面小组件提醒"
              value={widgetEnabled}
              onValueChange={(v) => handleChange('widgetReminder', v)}
              trackColor={{ true: c.brand }}
            />
          </View>
        )}
        {!!notifications.issue && (
          <ActionButton
            kind="danger"
            title={notifications.issue + ' 点击重试'}
            onPress={notifications.retry}
            disabled={notifications.busy}
          />
        )}
        {(settings.reminderEnabled || widgetEnabled) && (
          <>
            {settings.reminderEnabled &&
              !notifications.issue &&
              (readAlarmStatus ? (
                <NativeReminder revision={notifications.revision} />
              ) : (
                <NextReminder settings={settings} />
              ))}
            {notifications.exact === false && (
              <>
                <Label>系统未允许精确闹钟，定时提醒可能延迟。</Label>
                <ActionButton title="允许准时提醒" onPress={notifications.openAlarmSettings} />
              </>
            )}
            {notifications.exact === null && (
              <Label muted>无法读取精确闹钟权限，请在系统“闹钟和提醒”中检查。</Label>
            )}
            <Label muted>
              {smart
                ? '距上次喝水'
                : '每天计划 ' +
                  dailyCount({ ...settings, reminderEnabled: true }) +
                  ' 次 · 提醒间隔'}
            </Label>
            <View style={ui.wrap}>
              {INTERVAL_OPTIONS.map((m) => (
                <ActionButton
                  key={m}
                  title={m + ' 分'}
                  kind={settings.reminderInterval === m ? 'main' : 'soft'}
                  onPress={() => handleChange('reminderInterval', m)}
                />
              ))}
            </View>
            <View style={ui.row}>
              <View style={{ flex: 1, gap: 6 }}>
                <Label muted>勿扰开始</Label>
                <TimeInput
                  value={settings.quietStart}
                  onChange={(v) => handleChange('quietStart', v)}
                />
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Label muted>勿扰结束</Label>
                <TimeInput
                  value={settings.quietEnd}
                  onChange={(v) => handleChange('quietEnd', v)}
                />
              </View>
            </View>
            <Label muted>{smart ? '提醒落在勿扰时段会顺延。' : ''}起止相同表示全天提醒。</Label>
            {settings.reminderEnabled && Platform.OS === 'android' && !notifications.issue && (
              <ActionButton
                kind="soft"
                title="重新安排提醒"
                disabled={notifications.busy}
                onPress={notifications.repair}
              />
            )}
            {settings.reminderEnabled && (
              <ActionButton title="10 秒后测试提醒" onPress={notifications.testReminder} />
            )}
          </>
        )}
      </Card>
      <Card title="绿洲外观">
        <View style={ui.row}>
          {(
            [
              ['auto', '自动'],
              ['day', '白天'],
              ['night', '夜晚'],
            ] as const
          ).map(([mode, title]) => (
            <ActionButton
              key={mode}
              style={ui.flex}
              title={title}
              onPress={() => handleChange('lighting', mode)}
              kind={settings.lighting === mode ? 'main' : 'soft'}
            />
          ))}
        </View>
        <Label muted>自动模式按手机当地时间在 06:00 和 18:00 切换。</Label>
        <View style={ui.row}>
          <Label>轻触反馈</Label>
          <Switch
            value={settings.haptics}
            onValueChange={(v) => handleChange('haptics', v)}
            trackColor={{ true: c.brand }}
          />
        </View>
      </Card>
      <Card title="场景动效">
        <View style={ui.row}>
          {(
            [
              ['off', '静止'],
              ['soft', '轻柔'],
              ['natural', '自然'],
            ] as const
          ).map(([intensity, title]) => (
            <ActionButton
              key={intensity}
              title={title}
              style={ui.flex}
              kind={motion.intensity === intensity ? 'main' : 'soft'}
              onPress={() => motion.change({ intensity })}
            />
          ))}
        </View>
        <View style={ui.row}>
          <Label>动效省电模式</Label>
          <Switch
            accessibilityLabel="动效省电模式"
            value={motion.eco}
            onValueChange={(eco) => motion.change({ eco })}
            trackColor={{ true: c.brand }}
          />
        </View>
        <Label muted>
          {motion.reduced
            ? '系统已减弱动态效果，绿洲保持静止。'
            : motion.mode === 'off'
              ? '场景保持静止，水位照常更新。'
              : motion.mode === 'eco'
                ? (motion.systemEco ? '系统省电已开启。' : '') + '仅触摸或记水时短暂播放动效。'
                : '轻划湖面试试。点首页的全屏图标进入静境，双击空白处退出。'}
        </Label>
      </Card>
      <Card title="本地数据">
        <Label muted>JSON 备份含饮水记录、伙伴和个人设置，请妥善保管。导入会替换当前数据。</Label>
        <View style={ui.row}>
          <ActionButton
            style={ui.flex}
            disabled={busy}
            title="导出备份"
            onPress={() => backup('export')}
          />
          <ActionButton
            style={ui.flex}
            disabled={busy}
            title="导入备份"
            onPress={() => backup('import')}
          />
        </View>
        <ActionButton
          kind="link"
          disabled={busy}
          title="恢复至上次导入前"
          onPress={() => backup('rollback')}
        />
        <ActionButton kind="danger" title="重置今日记录" onPress={handleResetToday} />
      </Card>
      <Label muted style={ui.center}>
        云上绿洲 · v{Constants.expoConfig?.version}
      </Label>
      {editing && (
        <Modal animationType="slide" visible onRequestClose={() => setEditing(false)}>
          <Profile close={() => setEditing(false)} />
        </Modal>
      )}
    </Page>
  );
}
