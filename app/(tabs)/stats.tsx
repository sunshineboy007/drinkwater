import { useMemo, useState } from 'react';
import { Mountains } from '../../components/Journal';
import { Average, GrowingBar } from '../../components/motion/JournalChart';
import { Segments } from '../../components/motion/Segments';
import { FadeThrough, useEntrance, useTransition } from '../../components/motion/PageTransition';
import { Text, Pressable, View } from 'react-native';
import { useDrinkingData } from '../../hooks/DrinkingProvider';
import { statistics } from '../../utils/drinking';
import { localDate, monthDates, shiftDate, weekDates } from '../../utils/dateUtils';
import { ActionButton, Card, Label, Page, ui, usePalette } from '../../components/UI';
import { Album } from '../../components/Postcards';
import { Records } from '../../components/Records';

export default function TimeScreen() {
  const data = useDrinkingData();
  const c = usePalette();
  const [selected, setSelected] = useState<string>();
  const [direction, setDirection] = useState(0);
  const motion = useTransition();
  const growth = useEntrance(motion.chart);
  const [monthly, setMonthly] = useState(false);
  const focus = selected && selected <= data.date ? selected : data.date;
  const { days, date } = data;
  const { streak, total, week, month } = useMemo(
    () => statistics({ days, date }, focus),
    [days, date, focus],
  );
  const period = monthly ? month : week;
  const first = period.rows[0].date;
  const last = period.rows[period.rows.length - 1].date;
  const start = (localDate(first).getDay() + 6) % 7;
  const next = shiftDate(last, 1);
  const previous = shiftDate(first, -1);
  const goal = data.settings.goalMl;
  const peak = Math.max(goal, ...period.rows.map((r) => r.ml));
  const scale = Math.max(1, 10 ** (Math.floor(Math.log10(peak)) - 1));
  const step = Math.ceil(peak / (5 * scale)) * scale;
  const max = step * 5;
  const goalLine = period.rows.every((r) => !days[r.date] || days[r.date].goalMl === goal);
  const offset = (key: string) => (monthly ? monthDates(key) : weekDates(key));
  function select(target?: string) {
    const destination = target ?? data.date;
    setDirection(destination === focus ? 0 : destination > focus ? 1 : -1);
    setSelected(target);
  }
  function move(target: string) {
    const dates = offset(target);
    const index = period.rows.findIndex((r) => r.date === focus);
    const value = dates[Math.min(index, dates.length - 1)];
    select(value > data.date ? data.date : value);
  }
  return (
    <Page
      menu
      title="饮山记"
      right={<ActionButton title="今天" onPress={() => select(undefined)} />}
    >
      <Segments
        labels={['按周', '按月']}
        style={{ marginHorizontal: 14 }}
        selected={monthly ? 1 : 0}
        onChange={(i) => {
          setDirection(0);
          setMonthly(i === 1);
        }}
      />
      <View style={{ gap: 7 }}>
        <View style={ui.row}>
          <ActionButton
            kind="link"
            title="‹"
            onPress={() => move(previous)}
            style={{ width: 46 }}
          />
          <Label bold size={16} style={{ flex: 1, textAlign: 'center' }}>
            {monthly
              ? first.slice(0, 7)
              : first.slice(5).replace('-', '.') + ' — ' + last.slice(5).replace('-', '.')}
          </Label>
          <ActionButton
            kind="link"
            title="›"
            onPress={() => move(next)}
            disabled={next > data.date}
            style={{ width: 46 }}
          />
        </View>
        <View
          style={{
            alignItems: 'center',
            paddingVertical: 6,
            overflow: 'hidden',
            borderRadius: 16,
          }}
        >
          <Mountains />
          <Label size={16}>日均饮水</Label>
          <Average amount={Math.round(period.avg)} />
        </View>
        <FadeThrough
          key={(monthly ? 'month' : 'week') + first}
          style={{ gap: 7 }}
          direction={direction}
          chart
        >
          {!monthly ? (
            <View style={{ flexDirection: 'row', paddingTop: 12 }}>
              <View style={{ width: max >= 10000 ? 54 : 40, height: 152 }}>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <Text
                    key={i}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={{
                      position: 'absolute',
                      right: 6,
                      bottom: (i * 152) / 5 - 8,
                      fontSize: 11,
                      color: c.sub,
                    }}
                  >
                    {i * step}
                  </Text>
                ))}
              </View>
              <View style={[ui.flex, { flexDirection: 'row' }]}>
                {week.rows.map((row, i) => {
                  const future = row.date > date,
                    active = row.date === focus;
                  return (
                    <Pressable
                      key={row.date}
                      disabled={future}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active, disabled: future }}
                      accessibilityLabel={
                        row.date +
                        (future ? ' 未到' : ' ' + row.ml + ' ml' + (row.met ? ' 已达标' : ''))
                      }
                      onPress={() => select(row.date)}
                      style={{
                        flex: 1,
                        alignItems: 'center',
                        gap: 5,
                        opacity: future ? 0.4 : 1,
                      }}
                    >
                      <View
                        style={{
                          height: 152,
                          width: '100%',
                          alignItems: 'center',
                          justifyContent: 'flex-end',
                          borderBottomWidth: 1,
                          borderColor: c.line,
                        }}
                      >
                        {!future && row.ml > 0 ? (
                          <GrowingBar height={Math.max(3, (151 * row.ml) / max)} progress={growth}>
                            <Mountains bar met={row.met} index={i} />
                          </GrowingBar>
                        ) : (
                          <View style={{ width: '65%', height: 3, backgroundColor: c.line }} />
                        )}
                      </View>
                      <View
                        style={{
                          paddingHorizontal: 6,
                          borderRadius: 10,
                          alignItems: 'center',
                          backgroundColor: active ? c.tint : 'transparent',
                        }}
                      >
                        <Label bold={active} color={active ? c.brand : c.ink}>
                          {'一二三四五六日'[i]}
                        </Label>
                        <Label muted size={12}>
                          {Number(row.date.slice(-2))}
                        </Label>
                      </View>
                    </Pressable>
                  );
                })}
                {goalLine && (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: 151 * (1 - goal / max),
                      borderTopWidth: 1,
                      borderStyle: 'dashed',
                      borderColor: c.brand,
                    }}
                  />
                )}
              </View>
            </View>
          ) : (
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
                      row.date +
                      (future ? ' 未到' : ' ' + row.ml + ' ml' + (row.met ? ' 已达标' : ''))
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
          )}
          {monthly ? (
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
          ) : (
            <Label muted style={ui.center}>
              {focus} · {period.rows.find((r) => r.date === focus)?.ml ?? 0} ml · 金色为达标日
            </Label>
          )}
        </FadeThrough>
      </View>
      <Album />
      <Card>
        <View style={ui.row}>
          <Label bold size={16}>
            {monthly ? '月' : '周'}合计 {period.ml} ml
          </Label>
          <Label>达标 {period.met} 天</Label>
        </View>
        <Label muted>
          连续达标 {streak} 天 · 累计 {total.ml} ml
        </Label>
        {total.unknown > 0 && (
          <Label muted>旧记录有 {total.unknown} 杯容量未知。总量和日均只计已知毫升数。</Label>
        )}
      </Card>
      <FadeThrough key={focus} direction={direction}>
        <Records date={focus} />
      </FadeThrough>
    </Page>
  );
}
