import { useState } from 'react';
import { FloatingPanel } from './motion/FloatingPanel';
import { PressFeedback } from './motion/PressFeedback';
import { Alert, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DrinkingState, Entry } from '../types';
import { useDrinkingData } from '../hooks/DrinkingProvider';
import { clockTime, getTodayString, localDate } from '../utils/dateUtils';
import { summary } from '../utils/ecology';
import { validTime } from '../utils/notifications';
import { ActionButton, Card, Field, isMl, Label, Page, ui, usePalette } from './UI';

export function Editor({
  date,
  entry,
  close,
  amountOnly = false,
  onDrink,
}: {
  onDrink?: (next: DrinkingState) => void;
  date: string;
  entry?: Entry;
  close: () => void;
  amountOnly?: boolean;
}) {
  const { settings, dispatch, days } = useDrinkingData();
  const c = usePalette();
  const [target, setTarget] = useState(date);
  const [time, setTime] = useState(entry?.time ?? clockTime());
  const [amount, setAmount] = useState(String(entry?.ml ?? settings.mlPerCup));
  const [goal, setGoal] = useState(String(settings.goalMl));
  const [saving, setSaving] = useState(false);
  const needGoal = !amountOnly && !days[target];
  const valid = isMl(amount) && (!needGoal || isMl(goal));
  async function save(dismiss: () => void) {
    if (!amountOnly) {
      try {
        localDate(target);
      } catch {
        return Alert.alert('请按 YYYY-MM-DD 填写有效日期');
      }
      if (!validTime(time)) return Alert.alert('请按 HH:mm 填写有效时间');
      const today = getTodayString();
      if (target > today || (target === today && time > clockTime()))
        return Alert.alert('不能记录未来的饮水');
    }
    setSaving(true);
    const ml = Number(amount),
      goalMl = Number(goal);
    const saved = await dispatch(
      entry
        ? { type: 'edit', date, id: entry.id, target, time, ml, goalMl }
        : amountOnly
          ? { type: 'drink', ml }
          : { type: 'drink', date: target, time, ml, goalMl },
    );
    setSaving(false);
    if (saved) {
      if (amountOnly) onDrink?.(saved);
      dismiss();
    }
  }
  function remove(dismiss: () => void) {
    if (!entry) return;
    Alert.alert('删除这条记录？', date + '  ' + entry.time + '  ·  ' + entry.ml + ' ml', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          setSaving(true);
          if (await dispatch({ type: 'delete', id: entry.id, date })) dismiss();
          setSaving(false);
        },
      },
    ]);
  }
  return (
    <FloatingPanel
      placement="bottom"
      onDismiss={close}
      style={{ maxHeight: '88%', overflow: 'hidden', backgroundColor: c.bg }}
      dismissOnBackdrop={false}
    >
      {(dismiss) => (
        <Page
          sheet
          title={entry ? '编辑饮水记录' : amountOnly ? '自定义容量' : '补录饮水'}
          right={<ActionButton kind="soft" title="取消" onPress={dismiss} />}
        >
          <Card>
            <Field label="饮水量（ml）" value={amount} numeric change={setAmount} />
            <View style={ui.wrap}>
              {[100, 200, 250, 350, 500].map((ml) => (
                <ActionButton key={ml} title={ml + ' ml'} onPress={() => setAmount(String(ml))} />
              ))}
            </View>
            {!amountOnly && (
              <>
                <Field
                  label="日期（YYYY-MM-DD）"
                  value={target}
                  maxLength={10}
                  change={setTarget}
                />
                <Field label="本地时间（HH:mm）" value={time} maxLength={5} change={setTime} />
                {needGoal ? (
                  <Field label="补录日的目标（ml）" numeric value={goal} change={setGoal} />
                ) : (
                  <Label muted>当日目标 {days[target]?.goalMl} ml</Label>
                )}
              </>
            )}
            <ActionButton
              title="保存记录"
              kind="main"
              disabled={!valid || saving}
              onPress={() => save(dismiss)}
            />
            {entry && (
              <ActionButton
                title="删除这条记录"
                kind="danger"
                disabled={saving}
                onPress={() => remove(dismiss)}
              />
            )}
          </Card>
          {!valid && <Label color={c.danger}>请填写 1 到 99999 的整数。</Label>}
        </Page>
      )}
    </FloatingPanel>
  );
}

export function Records({ date }: { date: string }) {
  const { days, date: today } = useDrinkingData();
  const [editing, setEditing] = useState<Entry | null | undefined>();
  const day = days[date];
  const c = usePalette();
  const old = day?.legacy;
  const rows = [...(day?.entries ?? [])].sort(
    (a, b) => b.time.localeCompare(a.time) || b.id - a.id,
  );
  const { ml, unknown } = summary(day);
  return (
    <Card>
      <View style={ui.row}>
        <View style={ui.flex}>
          <Label bold size={17}>
            {date === today ? '今日记录' : date}
          </Label>
          <Label muted>
            {ml} ml{unknown ? ' + ' + unknown + ' 杯未换算' : ''}
          </Label>
        </View>
        <ActionButton title="＋ 补录" onPress={() => setEditing(null)} />
      </View>
      {rows.length === 0 && !old?.cups && <Label muted>这一天还没有记录。</Label>}
      {rows.map((row) => (
        <PressFeedback
          key={row.id}
          accessibilityRole="button"
          accessibilityLabel={'编辑 ' + row.time + ' 的 ' + row.ml + ' ml'}
          style={[
            ui.row,
            {
              borderTopWidth: 1,
              borderColor: c.line,
              paddingTop: 12,
              minHeight: 46,
            },
          ]}
          onPress={() => setEditing(row)}
        >
          <Ionicons name="water" size={16} color={c.brand} />
          <Label style={ui.flex}>{row.time}</Label>
          <Label bold size={16}>
            {row.ml} ml
          </Label>
          <Ionicons name="chevron-forward" size={17} color={c.sub} />
        </PressFeedback>
      ))}
      {!!old?.cups && (
        <Label muted>
          旧版汇总 · {old.cups} 杯
          {old.mlPerCup ? '（' + old.cups * old.mlPerCup + ' ml）' : '（杯量未知）'}
          ，无单次时间。
          {!old.dailyGoal || !old.mlPerCup ? '沿用旧版达标结果。' : ''}
        </Label>
      )}
      {editing !== undefined && (
        <Editor date={date} entry={editing ?? undefined} close={() => setEditing(undefined)} />
      )}
    </Card>
  );
}
