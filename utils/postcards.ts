import type { DrinkingState, Postcard, PostcardStyle } from '../types';
import { localDate, mondayOf, shiftDate, weekDates } from './dateUtils';
import { growth, companionDays, summary, stages } from './ecology';

export const themes: Record<PostcardStyle, string> = {
  sun: '晨光物语',
  moon: '月下山水',
  journal: '自然手账',
};
export const weekEnd = (week: string) => shiftDate(week, 6);
export function dateRange(week: string) {
  const end = weekEnd(week);
  return week.slice(5).replace('-', '.') + ' — ' + end.slice(5).replace('-', '.');
}
export function weekFacts(s: Pick<DrinkingState, 'days'>, week: string) {
  let nights = 0,
    drinks = 0;
  const rows = weekDates(week).map((date) => {
    const day = s.days[date];
    const { ml, met, unknown, points } = summary(day);
    for (const { time } of day?.entries ?? []) {
      if (time < '06:00' || time >= '18:00') nights++;
      drinks++;
    }
    return { ml, met, unknown, points, goal: day?.goalMl ?? 0 };
  });
  return { rows, nights, drinks };
}
export function totals({ rows }: Postcard['facts']) {
  const ml = rows.reduce((n, d) => n + d.ml, 0);
  return {
    ml,
    avg: Math.round(ml / 7),
    met: rows.filter((d) => d.met).length,
    unknown: rows.reduce((n, d) => n + d.unknown, 0),
    points: Math.round(rows.reduce((n, d) => n + d.points, 0)),
  };
}
function letter(facts: Postcard['facts'], age: number) {
  const { ml, met, unknown } = totals(facts);
  const line =
    !ml && !unknown
      ? '我在树荫下歇了好几回。\n想来坐坐的时候，湖边总有位置。'
      : age >= 100 && age < 107
        ? '数着数着，我们已经相伴一百天了。\n今天也给你留了湖边最好的位置。'
        : met === 7
          ? '这一周，你每天都记得照顾自己。\n我也跟着你，养成了好习惯。'
          : facts.nights > facts.drinks / 2
            ? '这几天，夜里常能见到你。\n月亮照着水面，也照着回家的路。'
            : met >= 4
              ? '这周你常来湖边，我很开心。\n忙完了，记得也给自己留点空。'
              : '偶尔停下来，听一会儿水声吧。\n我在岸边，陪你慢慢来。';
  const seed = Math.floor((age - 1) / 7);
  const hello = [
    '一片叶子落下来，\n在水面上打了三个小转儿。',
    '今天的晚风吹过树梢，\n我听见整棵树都在沙沙地响。',
    '我在溪边找到一块小石头，\n圆圆的，像一颗小月亮。',
    '我在岸边趴了好久，\n看小鱼从石头后面探出头来。',
  ];
  return [
    hello[seed % hello.length],
    line,
    ['下周见，老地方。', '祝你下周也有好心情。', '想你的时候，我就看看湖面。'][seed % 3],
  ].join('\n\n');
}

// Persist the facts, text and scene rather than a screenshot. The revision
// selects immutable bundled art, so old weeks do not follow profile changes.
export function deliverLetters(s: DrinkingState, asOf = s.date): DrinkingState {
  if (!s.world) return s;
  const stop = mondayOf(s.date);
  const previous = shiftDate(stop, -7);
  if (s.postcards?.[previous] || s.world.created >= stop) return s;
  const cards = { ...s.postcards };
  const weeks = Object.keys(cards).sort();
  let start = weeks.length ? shiftDate(weeks[weeks.length - 1], 7) : mondayOf(s.world.created);
  if (start >= stop) return s;
  const days = Object.keys(s.days).sort();
  let index = 0,
    points = 0;
  let lastStage = weeks.length ? cards[weeks[weeks.length - 1]].scene.stage : 0;
  for (; start < stop; start = shiftDate(start, 7)) {
    const end = weekEnd(start);
    while (index < days.length && days[index] <= end)
      points += summary(s.days[days[index++]]).points;
    const stage = Math.max(
      lastStage,
      end >= asOf ? growth(s.peak).stage : 0,
      growth(Math.round(points * 1e8) / 1e8).stage,
    );
    const age = companionDays(s.world.created, end);
    const facts = weekFacts(s, start);
    const night =
      s.settings.lighting === 'night' ||
      (s.settings.lighting === 'auto' && facts.nights > facts.drinks / 2);
    const style: PostcardStyle =
      stage > lastStage
        ? 'journal'
        : night
          ? 'moon'
          : Math.floor((age - 1) / 7) % 3 === 2
            ? 'journal'
            : 'sun';
    cards[start] = {
      week: start,
      read: false,
      style,
      scene: { version: 1, name: s.world.name, age, stage, night },
      facts,
      body: letter(facts, age),
    };
    lastStage = stage;
  }
  return { ...s, postcards: cards };
}
// Home and the widget surface only last week's letter. Older mail lives in the album.
export function unreadLetter(s: DrinkingState) {
  if (!s.world) return;
  const card = s.postcards?.[mondayOf(s.date, 1)];
  return card && !card.read ? card : undefined;
}

export type LetterAction =
  | { type: 'letter'; week: string; op: 'read' | 'refresh' }
  | { type: 'letter'; week: string; op: 'style'; style: PostcardStyle };
export function updateLetter(s: DrinkingState, action: LetterAction): DrinkingState {
  const card = s.postcards?.[action.week];
  if (!card || card.week !== action.week) throw Error('找不到这封来信');
  let next: Postcard;
  if (action.op === 'refresh') {
    const facts = weekFacts(s, card.week);
    next = { ...card, facts, body: letter(facts, card.scene.age) };
  } else if (action.op === 'style') {
    if (!Object.prototype.hasOwnProperty.call(themes, action.style)) throw Error('未知样式');
    next = { ...card, style: action.style };
  } else {
    if (card.read) return s;
    next = { ...card, read: true };
  }
  return { ...s, postcards: { ...s.postcards, [card.week]: next } };
}
export function validateLetters(cards: DrinkingState['postcards']) {
  if (cards === undefined) return;
  if (!cards || typeof cards !== 'object' || Array.isArray(cards)) throw Error('相册无效');
  const n = (x: number) => Number.isSafeInteger(x) && x >= 0;
  for (const [key, card] of Object.entries(cards)) {
    const { scene, facts } = card;
    if (
      key !== card.week ||
      localDate(key).getDay() !== 1 ||
      typeof card.read !== 'boolean' ||
      !Object.prototype.hasOwnProperty.call(themes, card.style) ||
      typeof card.body !== 'string' ||
      card.body.length > 512 ||
      typeof scene.name !== 'string' ||
      !scene.name.trim() ||
      scene.name.length > 16 ||
      /[\r\n]/.test(scene.name) ||
      !n(scene.age) ||
      scene.age < 1 ||
      !n(scene.stage) ||
      scene.stage >= stages.length ||
      typeof scene.night !== 'boolean' ||
      scene.version !== 1 ||
      !n(facts.drinks) ||
      !n(facts.nights) ||
      facts.nights > facts.drinks ||
      !Array.isArray(facts.rows) ||
      facts.rows.length !== 7 ||
      facts.rows.some(
        (d) =>
          !n(d.ml) ||
          !n(d.unknown) ||
          !n(d.goal) ||
          typeof d.met !== 'boolean' ||
          !Number.isFinite(d.points) ||
          d.points < 0 ||
          d.points > 100,
      )
    )
      throw Error('山间来信格式无效');
  }
}
