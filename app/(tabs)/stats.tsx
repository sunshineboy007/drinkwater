import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useDrinkingData } from '../../hooks/DrinkingProvider';
import { statistics } from '../../utils/drinking';
import { localDate, monthDates, shiftDate, weekDates } from '../../utils/dateUtils';
import { ActionButton, Card, Label, Page, ui, usePalette } from '../../components/UI';
import { Album } from '../../components/Postcards';
import { Records } from '../../components/Records';

export default function TimeScreen() {
  const data = useDrinkingData();
  const c = usePalette();
  const [selected, select] = useState<string>();
  const [monthly, setMonthly] = useState(false);
  const focus = selected && selected <= data.date ? selected : data.date;
  const { streak, total, week, month } = statistics(data, focus);
  const period = monthly ? month : week;
  const first = period.rows[0].date;
  const last = period.rows[period.rows.length - 1].date;
  const start = (localDate(first).getDay() + 6) % 7;
  const next = shiftDate(last, 1);
  const previous = shiftDate(first, -1);
  const max = Math.max(1, ...period.rows.map((row) => row.ml));
  const offset = (key: string) => (monthly ? monthDates(key) : weekDates(key));
  function move(target: string) {
    const dates = offset(target);
    const index = period.rows.findIndex((r) => r.date === focus);
    const value = dates[Math.min(index, dates.length - 1)];
    select(value > data.date ? data.date : value);
  }
  return (
    <Page
      menu
      focus={0.435}
      title="时光"
      sub={'连续达标 ' + streak + ' 天   ·   累计 ' + total.ml + ' ml'}
      right={<ActionButton title="今天" onPress={() => select(undefined)} />}
    >
      <Album />
      <View style={ui.row}>
        <ActionButton
          title="按周"
          kind={!monthly ? 'main' : 'soft'}
          style={ui.flex}
          onPress={() => setMonthly(false)}
        />
        <ActionButton
          title="按月"
          kind={monthly ? 'main' : 'soft'}
          style={ui.flex}
          onPress={() => setMonthly(true)}
        />
      </View>
      <Card>
        <View style={ui.row}>
          <ActionButton title="‹" onPress={() => move(previous)} style={{ width: 46 }} />
          <Label bold size={16} style={{ flex: 1, textAlign: 'center' }}>
            {monthly ? first.slice(0, 7) : first + ' 至 ' + last.slice(5)}
          </Label>
          <ActionButton
            title="›"
            onPress={() => move(next)}
            disabled={next > data.date}
            style={{ width: 46 }}
          />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {Array.from('一二三四五六日').map((day) => (
            <Label
              key={day}
              muted
              style={{ width: '14.28%', textAlign: 'center', marginBottom: 6 }}
            >
              {day}
            </Label>
          ))}
          {start > 0 && <View style={{ width: `${start * 14.28}%` }} />}
          {period.rows.map((row) => {
            const future = row.date > data.date;
            const active = focus === row.date;
            return (
              <Pressable
                key={row.date}
                disabled={future}
                accessibilityRole="button"
                accessibilityLabel={
                  row.date + (future ? ' 未到' : ' ' + row.ml + ' ml' + (row.met ? ' 已达标' : ''))
                }
                onPress={() => select(row.date)}
                style={{
                  width: '14.28%',
                  paddingVertical: 5,
                  alignItems: 'center',
                  gap: 4,
                  borderRadius: 14,
                  backgroundColor: active ? c.tint : 'transparent',
                  opacity: future ? 0.38 : 1,
                }}
              >
                {!monthly && (
                  <View
                    style={{
                      height: 75,
                      width: 14,
                      justifyContent: 'flex-end',
                      borderRadius: 9,
                      backgroundColor: c.bg,
                    }}
                  >
                    {!future && row.ml > 0 && (
                      <View
                        style={{
                          height: Math.max(3, (75 * row.ml) / max),
                          borderRadius: 9,
                          backgroundColor: row.met ? c.brand : c.accent,
                        }}
                      />
                    )}
                  </View>
                )}
                <Label bold={active} color={active ? c.brand : c.ink}>
                  {Number(row.date.slice(-2))}
                </Label>
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 5,
                    backgroundColor: future
                      ? 'transparent'
                      : row.met
                        ? c.brand
                        : row.ml || row.unknown
                          ? c.accent
                          : c.line,
                  }}
                />
              </Pressable>
            );
          })}
        </View>
        <View style={ui.wrap}>
          <Label color={c.brand} bold>
            ● 达标
          </Label>
          <Label muted>
            <Label color={c.accent}>●</Label> 未达标
          </Label>
          <Label muted>
            <Label color={c.line}>●</Label> 无记录
          </Label>
        </View>
        <Label bold size={16}>
          {monthly ? '月' : '周'}合计 {period.ml} ml
        </Label>
        <Label muted>
          日均 {Math.round(period.avg)} ml · 达标 {period.met} 天
        </Label>
        {total.unknown > 0 && (
          <Label muted>旧记录有 {total.unknown} 杯容量未知。总量和日均只计已知毫升数。</Label>
        )}
      </Card>
      <Records key={focus} date={focus} />
    </Page>
  );
}
