import type { DrinkingState, Lighting, Day } from '../types';
import { localDate } from './dateUtils';

export const stages = [
  { name: '初遇荒岛', at: 0 },
  { name: '生命萌芽', at: 300 },
  { name: '山水初成', at: 1500 },
  { name: '满山葱茏', at: 6000 },
];

export const species = [
  { name: '仙人掌', icon: '🌵', at: 0, note: '沙地上的第一位住客。厚实的茎藏着水分。' },
  { name: '三叶草', icon: '☘️', at: 50, note: '沿着潮湿的石缝，三片小叶子舒展开来。' },
  { name: '雏菊', icon: '🌼', at: 100, note: '小小的白色花瓣，围着金黄色的花心。' },
  { name: '蓝闪蝶', icon: '🦋', at: 300, note: '迎着阳光翻飞时，翅膀闪出一抹蓝色。' },
  { name: '蜗牛', icon: '🐌', at: 500, note: '清早沿着叶脉爬行，留下细细的银线。' },
  { name: '睡莲', icon: '🪷', at: 700, note: '圆叶漂在水面，为池水留下一片清凉的阴影。' },
  { name: '蜜蜂', icon: '🐝', at: 1000, note: '在花间往返，细小的花粉粘在脚上。' },
  { name: '树蛙', icon: '🐸', at: 1500, note: '趴在池畔的叶子上，到了黄昏才开始唱歌。' },
  { name: '野蘑菇', icon: '🍄', at: 2100, note: '潮湿的树根旁，多了几把小伞。' },
  { name: '白鹭', icon: '🪶', at: 2800, note: '在浅水中静静等候，偶尔展开白色的双翼。' },
  { name: '松鼠', icon: '🐿️', at: 4200, note: '在枝头跳跃，忙着把种子藏进土里。' },
  { name: '梅花鹿', icon: '🦌', at: 6000, note: '穿过林间斑驳的光，低头在池边饮水。' },
];

export function nightAt(mode: Lighting, hour: number) {
  return mode === 'auto' ? hour < 6 || hour >= 18 : mode === 'night';
}

export function companionDays(start: string, date: string) {
  const calendar = (key: string) => {
    const d = localDate(key);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.max(1, 1 + (calendar(date) - calendar(start)) / 86400000);
}

export function summary(day?: Day) {
  if (!day) return { ml: 0, met: false, points: 0, unknown: 0 };
  const old = day.legacy;
  const unknown = old && !old.mlPerCup ? old.cups : 0;
  const ml = day.entries.reduce((sum, e) => sum + e.ml, (old?.cups ?? 0) * (old?.mlPerCup ?? 0));
  // A partial archive can prove completion but cannot give a reliable ratio.
  const incomplete = old && (!old.dailyGoal || !old.mlPerCup);
  const knownMl = incomplete ? ml - old.cups * (old.mlPerCup ?? 0) : ml;
  const met = Boolean(incomplete && old.goalMet) || knownMl >= day.goalMl;
  return { ml, met, points: met ? 100 : (knownMl * 100) / day.goalMl, unknown };
}

export function vitality(state: DrinkingState) {
  let sum = 0;
  for (const [date, day] of Object.entries(state.days)) {
    if (date <= state.date) sum += summary(day).points;
  }
  return Math.round(sum * 1e8) / 1e8;
}

export function growth(peak: number) {
  const stage = stages.filter((s) => peak >= s.at).length - 1;
  return {
    stage,
    label: stages[stage].name,
    next: stages[stage + 1],
    collected: species.filter((s) => peak >= s.at).length,
  };
}
