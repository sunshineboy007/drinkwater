import React, { useEffect, useState } from 'react';
import {
  Text,
  useWindowDimensions,
  View,
  Switch,
  Alert,
  Platform,
  Button,
  AppState,
  Linking,
} from 'react-native';
import { useLocalSearchParams, usePathname, useRouter } from 'expo-router';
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
import { ActionButton, Label, Page, ui, usePalette } from '../../components/UI';
import { LayeredPage } from '../../components/motion/LayeredPage';
import { FloatingPanel } from '../../components/motion/FloatingPanel';
import { Segments } from '../../components/motion/Segments';
import { PressFeedback } from '../../components/motion/PressFeedback';
import { WeatherPanel } from '../../components/WeatherPanel';
import { Cups } from '../../components/Cups';
import { Profile } from '../../components/Profile';
import { Item, Mountains } from '../../components/Journal';
import { SoundPanel } from '../../components/SoundPanel';
import { useSound } from '../../hooks/Sound';
import { useEnvironment } from '../../hooks/Environment';
import { modes } from '../../utils/environment';
import { cupsOf } from '../../utils/drinking';
import { companionDays } from '../../utils/ecology';
import { Ionicons } from '@expo/vector-icons';
import { widgetBridge, readAlarmStatus, type AlarmStatus } from '../../hooks/useNotifications';
import { useMotion } from '../../hooks/Motion';
import { clockTime, getTodayString } from '../../utils/dateUtils';

function useAlarmInfo(revision: number, enabled: boolean) {
  const { days, date } = useDrinkingData();
  const today = days[date];
  const visible = usePathname() === '/settings';
  const [info, setInfo] = useState<AlarmStatus>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!visible || !enabled || !readAlarmStatus) {
      setInfo(undefined);
      setFailed(false);
      return;
    }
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
  }, [visible, revision, today, enabled]);
  return { info, failed };
}
function NativeReminder({ info, failed }: ReturnType<typeof useAlarmInfo>) {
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

function useNextReminder(settings: UserSettings, visible: boolean) {
  const [label, setLabel] = useState('');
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
      setLabel(day + ' ' + clockTime(next));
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
  return label;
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
      <PressFeedback
        accessibilityRole="button"
        onPress={open}
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        <Label size={26} bold style={{ textAlign: 'center', fontFamily: 'serif' }}>
          {value}
        </Label>
      </PressFeedback>
      {draft && (
        <FloatingPanel onDismiss={() => setDraft(null)}>
          {(close, then) => (
            <View style={{ backgroundColor: 'white', padding: 12, borderRadius: 20 }}>
              <DateTimePicker
                mode="time"
                display="spinner"
                themeVariant="light"
                value={draft}
                onValueChange={(_, chosen) => setDraft(chosen)}
              />
              <View style={ui.row}>
                <Button title="取消" onPress={close} />
                <Button title="完成" onPress={() => then(() => commit(draft))} />
              </View>
            </View>
          )}
        </FloatingPanel>
      )}
    </>
  );
}

const sections = [
  '我的杯子',
  '喝水提醒',
  '环境与天气',
  '山间声音',
  '场景动效',
  '本地数据',
] as const;
type Section = (typeof sections)[number] | '伙伴与饮水目标';
function Row({
  index,
  label,
  value,
  open,
  toggle,
}: {
  index: number;
  label: string;
  value?: string;
  open: () => void;
  toggle?: React.ReactNode;
}) {
  const c = usePalette();
  return (
    <View style={[ui.row, { minHeight: 55, borderBottomWidth: 0.6, borderColor: c.line }]}>
      <PressFeedback
        accessibilityRole="button"
        accessibilityLabel={label + '详情'}
        style={[ui.row, { flex: 1, minHeight: 54 }]}
        onPress={open}
      >
        <Item index={index} size={47} />
        <Label size={17} bold style={ui.flex}>
          {label}
        </Label>
        {value && (
          <Label size={15} style={{ flexShrink: 1, maxWidth: '38%' }}>
            {value}
          </Label>
        )}
        {(!toggle || index === 1 || index === 3) && (
          <Ionicons name="chevron-forward" size={17} color={c.sub} />
        )}
      </PressFeedback>
      {toggle}
    </View>
  );
}
export default function SettingsScreen() {
  const motion = useMotion();
  const { world, date, settings, notifications, dispatch, backup, busy } = useDrinkingData();
  const smartAvailable = !!widgetBridge && !!readAlarmStatus;
  const smart = smartAvailable && settings.reminderMode !== 'fixed';
  const widgetEnabled = !!widgetBridge && (settings.widgetReminder ?? settings.reminderEnabled);
  const c = usePalette();
  const sound = useSound(),
    { prefs } = useEnvironment();
  const width = useWindowDimensions().width;
  const { section } = useLocalSearchParams<{ section?: string }>(),
    router = useRouter();
  const [selected, open] = useState<Section>();
  const [direct, setDirect] = useState(false);
  const [diagnose, showInfo] = useState(false);
  const visible = usePathname() === '/settings';
  // A bell shortcut must not flash the settings list underneath the tab fade.
  const shortcut = section === 'reminder' && visible;
  const detail = shortcut ? '喝水提醒' : selected;
  const isReminder = detail === '喝水提醒';
  const scheduled = settings.reminderEnabled && !notifications.issue;
  const status = useAlarmInfo(notifications.revision, scheduled && isReminder);
  const fallback = useNextReminder(
    settings,
    visible && isReminder && scheduled && !readAlarmStatus,
  );
  const next = status.info?.next;
  const reset = () => {
    open(undefined);
    setDirect(false);
    showInfo(false);
  };
  useEffect(() => {
    if (!visible) reset();
    else if (shortcut) {
      setDirect(true);
      open('喝水提醒');
      router.setParams({ section: '' });
    }
  }, [shortcut, visible, router]);
  const values = [
    cupsOf(settings).length + ' 个',
    smart ? '智能' : '固定',
    modes[prefs.mode],
    undefined,
    { off: '静止', natural: '自然', soft: '轻柔' }[motion.intensity],
    undefined,
  ];
  const notificationSwitch = (
    <Switch
      accessibilityLabel={widgetBridge ? '通知提醒' : '开启提醒'}
      value={settings.reminderEnabled}
      onValueChange={notifications.toggle}
      disabled={notifications.busy}
      trackColor={{ true: c.brand }}
    />
  );
  const summary = !settings.reminderEnabled
    ? widgetEnabled
      ? '仅小组件'
      : '未开启'
    : notifications.issue || status.failed || status.info?.failed
      ? '请检查设置'
      : readAlarmStatus
        ? next
          ? clockTime(new Date(next))
          : status.info
            ? '待安排'
            : '…'
        : fallback.slice(-5);
  const when =
    scheduled && next
      ? next < Date.now() - 1000
        ? '已过计划时间'
        : getTodayString(new Date(next)) === date
          ? '下次提醒'
          : '下次提醒 · 明天'
      : !readAlarmStatus && scheduled
        ? '下次提醒 · ' + fallback.slice(0, 2)
        : '通知提醒';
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

  const list = (
    <Page
      menu
      title="我的"
      art="fox"
      hero={
        <PressFeedback
          accessibilityRole="button"
          accessibilityLabel="修改名字、目标和杯量"
          onPress={() => open('伙伴与饮水目标')}
          style={{ width: '56%', paddingLeft: 22, marginTop: Math.min(width * 0.08, 42) }}
        >
          <View
            style={{
              alignSelf: 'flex-start',
              borderRadius: 14,
              backgroundColor: c.bg + '88',
              paddingHorizontal: 9,
              paddingVertical: 4,
            }}
          >
            <View style={[ui.row, { justifyContent: 'flex-start' }]}>
              <Text
                numberOfLines={1}
                style={{ flexShrink: 1, color: c.ink, fontSize: 27, fontWeight: '700' }}
              >
                {world?.name}
              </Text>
              <Ionicons name="pencil-outline" color={c.ink} size={17} />
            </View>
            {world && <Label size={15}>相伴第 {companionDays(world.created, date)} 天</Label>}
          </View>
        </PressFeedback>
      }
    >
      <PressFeedback
        accessibilityLabel="修改每日目标和默认杯量"
        accessibilityRole="button"
        onPress={() => open('伙伴与饮水目标')}
        style={[
          ui.row,
          {
            backgroundColor: c.tint,
            overflow: 'hidden',
            borderRadius: 19,
            borderWidth: 0.6,
            borderColor: c.line,
            paddingVertical: 10,
          },
        ]}
      >
        <Mountains />
        {[
          ['每日目标', settings.goalMl],
          ['默认杯量', settings.mlPerCup],
        ].map(([k, v], i) => (
          <View
            key={k}
            style={{
              flex: 1,
              alignItems: 'center',
              borderLeftWidth: i ? 0.75 : 0,
              borderColor: c.sub,
            }}
          >
            <Label size={16}>{k}</Label>
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={{
                fontSize: Math.min(36, width * 0.084),
                fontFamily: 'serif',
                color: c.ink,
                fontWeight: 'bold',
              }}
            >
              {v}
              <Text style={{ fontSize: 16 }}> ml</Text>
            </Text>
          </View>
        ))}
      </PressFeedback>
      <View>
        {sections.map((label, i) => (
          <Row
            key={label}
            label={label}
            index={c.night && i === 2 ? 6 : i}
            value={values[i]}
            open={() => open(label)}
            toggle={
              i === 1 ? (
                notificationSwitch
              ) : i === 3 ? (
                <Switch
                  accessibilityLabel="山间声音"
                  value={sound.prefs.enabled}
                  onValueChange={(enabled) => sound.change({ enabled })}
                  trackColor={{ true: c.brand }}
                />
              ) : undefined
            }
          />
        ))}
      </View>
      {notifications.issue && (
        <ActionButton
          kind="danger"
          title={notifications.issue + ' · 查看提醒'}
          onPress={() => open('喝水提醒')}
        />
      )}
      <Label muted style={ui.center}>
        饮山 · v{Constants.expoConfig?.version} · 相伴始于 {world?.created}
      </Label>
    </Page>
  );
  const page =
    detail && visible
      ? (goBack: () => void) =>
          detail === '伙伴与饮水目标' ? (
            <Profile close={goBack} />
          ) : (
            <Page
              key={detail}
              title={detail}
              back={goBack}
              art={isReminder ? 'bell' : 'valley'}
              hero={
                isReminder ? (
                  <View style={{ paddingLeft: 22, marginTop: 13, width: '62%' }}>
                    <Label bold size={17}>
                      {when}
                    </Label>
                    <Text
                      adjustsFontSizeToFit
                      numberOfLines={1}
                      style={{
                        fontFamily: 'serif',
                        fontWeight: 'bold',
                        fontSize: summary.includes(':') ? Math.min(width * 0.13, 61) : 26,
                        color: c.ink,
                      }}
                    >
                      {summary}
                    </Text>
                  </View>
                ) : undefined
              }
            >
              {detail === '我的杯子' && <Cups />}
              {detail === '山间声音' && <SoundPanel />}
              {isReminder && (
                <>
                  <View>
                    <Row
                      index={0}
                      label={widgetBridge ? '通知提醒' : '开启提醒'}
                      open={() => {
                        if (!notifications.busy)
                          void notifications.toggle(!settings.reminderEnabled);
                      }}
                      toggle={notificationSwitch}
                    />
                    {!!widgetBridge && (
                      <Row
                        index={4}
                        label="桌面小组件提醒"
                        open={() => handleChange('widgetReminder', !widgetEnabled)}
                        toggle={
                          <Switch
                            accessibilityLabel="桌面小组件提醒"
                            value={widgetEnabled}
                            onValueChange={(v) => handleChange('widgetReminder', v)}
                            trackColor={{ true: c.brand }}
                          />
                        }
                      />
                    )}
                  </View>
                  {smartAvailable && (
                    <>
                      <Segments
                        labels={['智能提醒', '固定提醒']}
                        selected={smart ? 0 : 1}
                        onChange={(i) => handleChange('reminderMode', i ? 'fixed' : 'smart')}
                      />
                      <Label muted>
                        {smart
                          ? '每次喝水后重新计时，今日达标后暂停。'
                          : '从勿扰结束时起，按固定时间表提醒。'}
                      </Label>
                    </>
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
                      {notifications.exact === false && (
                        <>
                          <Label>系统未允许精确闹钟，定时提醒可能延迟。</Label>
                          <ActionButton
                            title="允许准时提醒"
                            onPress={notifications.openAlarmSettings}
                          />
                        </>
                      )}
                      {notifications.exact === null && (
                        <Label muted>无法读取精确闹钟权限，请在系统“闹钟和提醒”中检查。</Label>
                      )}
                      <Label muted>
                        {smart
                          ? '提醒间隔'
                          : '每天计划 ' +
                            dailyCount({ ...settings, reminderEnabled: true }) +
                            ' 次 · 提醒间隔'}
                      </Label>
                      <View style={ui.wrap}>
                        {INTERVAL_OPTIONS.map((m) => (
                          <ActionButton
                            key={m}
                            style={{ flex: 1, minWidth: 46, paddingHorizontal: 3 }}
                            title={m + ' 分'}
                            kind={settings.reminderInterval === m ? 'main' : 'soft'}
                            onPress={() => handleChange('reminderInterval', m)}
                          />
                        ))}
                      </View>
                      <View
                        style={[
                          ui.row,
                          {
                            backgroundColor: c.tint,
                            paddingVertical: 9,
                            borderRadius: 18,
                            overflow: 'hidden',
                          },
                        ]}
                      >
                        <Mountains />
                        <View style={{ flex: 1 }}>
                          <View style={[ui.row, { justifyContent: 'center', gap: 1 }]}>
                            <Item index={6} size={32} />
                            <Label>勿扰开始</Label>
                          </View>
                          <TimeInput
                            value={settings.quietStart}
                            onChange={(v) => handleChange('quietStart', v)}
                          />
                        </View>
                        <View style={{ flex: 1, borderLeftWidth: 1, borderColor: c.line }}>
                          <View style={[ui.row, { justifyContent: 'center', gap: 1 }]}>
                            <Item index={7} size={32} />
                            <Label>勿扰结束</Label>
                          </View>
                          <TimeInput
                            value={settings.quietEnd}
                            onChange={(v) => handleChange('quietEnd', v)}
                          />
                        </View>
                      </View>
                      <Label muted>
                        {smart ? '提醒落在勿扰时段会顺延。' : ''}起止相同表示全天提醒。
                      </Label>
                      {scheduled && Platform.OS === 'android' && (
                        <Row
                          index={8}
                          label="提醒诊断"
                          value={diagnose ? '收起' : undefined}
                          open={() => showInfo(!diagnose)}
                        />
                      )}
                      {scheduled && Platform.OS === 'android' && diagnose && (
                        <>
                          {readAlarmStatus && <NativeReminder {...status} />}
                          <ActionButton
                            kind="soft"
                            title="重新安排提醒"
                            disabled={notifications.busy}
                            onPress={notifications.repair}
                          />{' '}
                        </>
                      )}
                      {settings.reminderEnabled && (
                        <ActionButton
                          title="10 秒后测试提醒"
                          onPress={notifications.testReminder}
                        />
                      )}
                    </>
                  )}
                </>
              )}
              {detail === '环境与天气' && (
                <>
                  <WeatherPanel />
                  <View style={ui.row}>
                    <Label>轻触反馈</Label>
                    <Switch
                      value={settings.haptics}
                      onValueChange={(v) => handleChange('haptics', v)}
                      trackColor={{ true: c.brand }}
                    />
                  </View>
                </>
              )}
              {detail === '场景动效' && (
                <>
                  <Segments
                    labels={['静止', '轻柔', '自然']}
                    selected={['off', 'soft', 'natural'].indexOf(motion.intensity)}
                    onChange={(i) =>
                      motion.change({ intensity: (['off', 'soft', 'natural'] as const)[i] })
                    }
                  />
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
                      ? '系统已减弱动态效果，山水画面保持静止。'
                      : motion.mode === 'off'
                        ? '场景保持静止，水位照常更新。'
                        : motion.mode === 'eco'
                          ? (motion.systemEco ? '系统省电已开启。' : '') +
                            '仅触摸或记水时短暂播放动效。'
                          : '轻划湖面试试。点首页的全屏图标进入静境，双击空白处退出。'}
                  </Label>
                </>
              )}
              {detail === '本地数据' && (
                <>
                  <Label muted>
                    JSON 备份含饮水记录、伙伴和个人设置，请妥善保管。导入会替换当前数据。
                  </Label>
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
                </>
              )}
            </Page>
          )
      : undefined;
  return (
    <LayeredPage onDismiss={reset} direct={direct || shortcut} page={page}>
      {list}
    </LayeredPage>
  );
}
