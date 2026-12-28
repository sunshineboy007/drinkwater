const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../.expo/logic-tests/utils/storage');
const { migrate, applyAction, statistics } = require('../.expo/logic-tests/utils/drinking');
const {
  shiftDate,
  formatDateChinese,
  untilMidnight,
  weekDates,
} = require('../.expo/logic-tests/utils/dateUtils');
const { DEFAULT_SETTINGS } = require('../.expo/logic-tests/types');
const {
  dailyReminders,
  nextReminder,
  CHANNEL,
  createScheduler,
  dailyCount,
  IOS_DAILY_LIMIT,
  capacityWarning,
  WATER_TITLE,
  TEST_ID,
} = require('../.expo/logic-tests/utils/notifications');

const {
  summary,
  growth,
  vitality,
  companionDays,
  nightAt,
} = require('../.expo/logic-tests/utils/ecology');
const { parseBackup } = require('../.expo/logic-tests/utils/storage');
const currentMl = (state) => summary(state.days[state.date]).ml;
const enabled = { ...DEFAULT_SETTINGS, reminderEnabled: true };
const check = { type: 'check' };
const drink = { type: 'drink' };

function fixture(legacy = {}) {
  const db = {
    date: '2026-12-21',
    reads: 0,
    writes: 0,
    saved: null,
    fail: false,
    other: { ...legacy },
    async multiGet(keys) {
      if (this.readFail) throw Error('read failed');
      if (keys.includes('drinkwater:v2')) this.reads++;
      return keys.map((key) => [
        key,
        key === 'drinkwater:v2' ? this.saved : (this.other[key] ?? null),
      ]);
    },
    async setItem(key, value) {
      if (this.fail) throw Error('disk full');
      if (key !== 'drinkwater:v2') {
        this.other[key] = value;
        return;
      }
      if (this.primaryFail) throw Error('primary failed');
      this.writes++;
      this.saved = value;
    },
  };
  const open = () => createStore(db, () => db.date).dispatch;
  return { db, open, send: open() };
}

test('并发启动只加载一次，昨天只归档一次，重启不重放旧数据', async () => {
  const { db, send, open } = fixture({ today_date: '2026-12-20', today_cups: '8' });
  await Promise.all([send(check), send(check), send(check)]);
  assert.equal(db.reads, 1);
  assert.equal(db.writes, 1);
  assert.equal(Object.keys((await send(check)).days).length - 1, 1);
  await send(drink);
  const state = await open()(check);
  assert.equal(currentMl(state), 250);
  assert.equal(Object.keys(state.days).length - 1, 1);
  assert.equal(statistics(state).streak, 1);
});

test('迁移去重、保留旧达标结论、修正无效勿扰值', () => {
  const record = { date: '2026-12-20', cups: 6, goalMet: true };
  const state = migrate(
    {
      drink_history: JSON.stringify([record, record]),
      user_settings: '{"quietStart":"99:00","reminderEnabled":true}',
    },
    '2026-12-21',
  );
  assert.deepEqual(state.days[record.date].legacy, { cups: 6, goalMet: true });
  assert.equal(Object.keys(state.days).length, 2);
  assert.equal(state.settings.quietStart, '23:00');
  assert.equal(state.settings.reminderEnabled, true);
  assert.equal(statistics(state).streak, 1);
});

test('损坏快照或未知版本不能被默认值覆盖', async () => {
  const { db, send } = fixture();
  for (const value of ['{', '{"version":4}']) {
    db.saved = value;
    await assert.rejects(send(check));
    assert.equal(db.writes, 0);
  }
});

test('连点 50 次、撤销、重置再记录不会丢杯或复活旧值', async () => {
  const { send } = fixture();
  await Promise.all(Array.from({ length: 50 }, () => send(drink)));
  assert.equal(currentMl(await send({ type: 'undo' })), 12250);
  const [, next] = await Promise.all([send({ type: 'reset' }), send(drink)]);
  assert.equal(currentMl(next), 250);
  await send({ type: 'undo' });
  assert.equal(currentMl(await send({ type: 'undo' })), 0);
});

test('写入失败不提交，后续操作仍然执行', async () => {
  const { db, send, open } = fixture();
  await send(drink);
  db.fail = true;
  await assert.rejects(send(drink), /disk full/);
  db.fail = false;
  assert.equal(currentMl(await send(drink)), 500);
  assert.equal(currentMl(await open()(check)), 500);
});

test('午夜前排队的喝水归到原日期，次日修改设置不影响昨天', async () => {
  const { db, send } = fixture({ today_cups: '7', today_date: '2026-12-21' });
  const tap = send(drink);
  db.date = '2026-12-22';
  const settings = send({ type: 'settings', patch: { goalMl: 3000, mlPerCup: 300 } });
  await tap;
  const next = await settings;
  assert.equal(next.days['2026-12-21'].goalMl, 2000);
  assert.equal(summary(next.days['2026-12-21']).ml, 2000);
  assert.equal(summary(next.days['2026-12-21']).met, true);
  assert.equal(currentMl(next), 0);
  assert.equal(next.settings.goalMl, 3000);
  assert.equal(statistics(next).week.avg, 1000);
});

test('连续达标含今天，漏一天中断，缺失日按零杯计入周平均', () => {
  const monday = migrate({ today_cups: '8' }, '2026-12-21');
  const tue = applyAction(monday, '2026-12-22', { type: 'drink', ml: 2000 });
  assert.equal(statistics(tue).streak, 2);
  const thu = applyAction(tue, '2026-12-24', check);
  assert.equal(statistics(thu).streak, 0);
  assert.equal(statistics(thu).week.avg, 1000);
  assert.deepEqual(
    statistics(thu).week.rows.map((d) => d.ml),
    [2000, 2000, 0, 0, 0, 0, 0],
  );
});

test('连续天数不被旧的 30 天上限截断', () => {
  let state = migrate({}, '2026-12-01');
  for (let i = 0; i < 45; i++) {
    state = applyAction(state, state.date, { type: 'drink', ml: 2000 });
    state = applyAction(state, shiftDate(state.date, 1), check);
  }
  assert.equal(statistics(state).streak, 45);
});

test('本地日历正确处理闰年、跨年、周日和午夜', () => {
  assert.equal(shiftDate('2024-02-28', 1), '2024-02-29');
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01');
  assert.equal(weekDates('2027-01-03')[0], '2026-12-28');
  assert.equal(formatDateChinese('2026-12-21'), '2026年12月21日 星期一');
  assert.equal(untilMidnight(new Date(2026, 11, 21, 23, 59, 59, 450)), 550);
});

test('回拨日期后再回来保留两天杯数', async () => {
  const { db, send } = fixture();
  await send(drink);
  db.date = '2026-12-20';
  await send(drink);
  await send(drink);
  db.date = '2026-12-21';
  const state = await send(check);
  assert.equal(currentMl(state), 250);
  assert.equal(summary(state.days['2026-12-20']).ml, 500);
});

test('15 分钟间隔跨夜勿扰，全天排满 64 条且相邻文案不同', () => {
  const slots = dailyReminders({ ...enabled, reminderInterval: 15 });
  assert.equal(slots.length, 64);
  assert.equal(slots[0].hour, 7);
  assert.equal(slots[63].hour, 22);
  assert.equal(slots[63].minute, 45);
  for (let i = 0; i < slots.length; i++) {
    assert.notEqual(slots[i].body, slots[(i + 1) % slots.length].body);
  }
});

test('白天勿扰、起止相同、禁用和非法输入', () => {
  const slots = dailyReminders({ ...enabled, quietStart: '12:00', quietEnd: '14:00' });
  assert.equal(slots.length, 44);
  assert.ok(slots.every((s) => s.hour < 12 || s.hour >= 14));
  assert.equal(dailyReminders({ ...enabled, quietStart: '07:00' }).length, 48);
  assert.deepEqual(dailyReminders(DEFAULT_SETTINGS), []);
  for (const quietStart of ['7:0', '24:00', '09:60', 'abc']) {
    assert.throws(() => dailyReminders({ ...enabled, quietStart }));
  }
  assert.throws(() => dailyReminders({ ...enabled, reminderInterval: 0 }));
});

function schedulerFixture(maxSlots = Infinity) {
  const pending = new Map();
  const calls = [];
  const driver = {
    maxSlots,
    allowed: async () => true,
    pending: async () => [...pending.values()],
    cancel: async (id) => {
      calls.push(['cancel', id]);
      pending.delete(id);
    },
    schedule: async ({ identifier, body, hour, minute }) => {
      calls.push(['schedule', identifier]);
      pending.set(identifier, {
        identifier,
        content: { title: WATER_TITLE, body },
        trigger: { type: 'daily', hour, minute, channelId: CHANNEL },
      });
    },
  };
  return { pending, calls, driver, scheduler: createScheduler(driver) };
}

test('差量更新保留相同时刻，关闭和撤销权限仅清除喝水通知', async () => {
  const { pending, calls, driver, scheduler } = schedulerFixture();
  pending.set('other', { identifier: 'other', content: { title: 'other' } });
  pending.set('legacy', { identifier: 'legacy', content: { title: WATER_TITLE } });
  await scheduler.sync(enabled);
  assert.ok(!pending.has('legacy'));
  assert.equal(pending.size, 33);
  calls.length = 0;
  await scheduler.sync({ ...enabled, dailyGoal: 6 });
  assert.equal(calls.length, 0);
  await scheduler.sync({ ...enabled, reminderInterval: 60 });
  assert.equal(pending.size, 17);
  assert.equal(calls.filter(([kind]) => kind === 'cancel').length, 16);
  await Promise.all([scheduler.sync(enabled), scheduler.sync(DEFAULT_SETTINGS)]);
  assert.deepEqual([...pending.keys()], ['other']);
  await scheduler.sync(enabled);
  driver.allowed = async () => false;
  assert.ok(await scheduler.sync(enabled));
  assert.deepEqual([...pending.keys()], ['other']);
});

test('通知中途失败会清理新增通知，允许相同计划重试', async () => {
  const { driver, scheduler, pending } = schedulerFixture();
  const add = driver.schedule;
  driver.schedule = async (slot) => {
    if (pending.size === 2) throw Error('schedule failed');
    await add(slot);
  };
  await assert.rejects(scheduler.sync(enabled));
  assert.equal(pending.size, 0);
  driver.schedule = add;
  await scheduler.sync(enabled);
  assert.equal(pending.size, 32);
});

test('往返于已有日期时分别恢复日目标和杯量', async () => {
  const { db, send } = fixture({ today_cups: '8' });
  await send(check);
  db.date = '2026-12-22';
  await send({ type: 'settings', patch: { goalMl: 3000, mlPerCup: 150 } });
  db.date = '2026-12-21';
  const previous = await send(check);
  assert.equal(previous.settings.goalMl, 2000);
  assert.equal(previous.settings.mlPerCup, 250);
  db.date = '2026-12-22';
  const today = await send(check);
  assert.equal(today.settings.goalMl, 3000);
  assert.equal(today.settings.mlPerCup, 150);
  assert.equal(summary(today.days['2026-12-21']).met, true);
});

test('快速连改两项设置和无效时间均不会覆盖有效设置', async () => {
  const { send } = fixture();
  await Promise.all([
    send({ type: 'settings', patch: { goalMl: 3000 } }),
    send({ type: 'settings', patch: { quietEnd: '08:15' } }),
  ]);
  await assert.rejects(send({ type: 'settings', patch: { quietEnd: 'x' } }));
  const { settings } = await send(check);
  assert.equal(settings.goalMl, 3000);
  assert.equal(settings.quietEnd, '08:15');
});

test('仅新安装默认关闭提醒，老用户保留显式设置和原版默认值', async () => {
  for (const [legacy, expected] of [
    [{}, false],
    [{ today_date: '2026-12-21', today_cups: '0' }, true],
    [{ user_settings: '{"dailyGoal":6}' }, true],
    [{ today_cups: '1', user_settings: '{"reminderEnabled":false}' }, false],
    [{ user_settings: '{"reminderEnabled":true}' }, true],
  ]) {
    const { send, open } = fixture(legacy);
    assert.equal((await send(check)).settings.reminderEnabled, expected);
    assert.equal((await open()(check)).settings.reminderEnabled, expected);
  }
});

test('过期或损坏的历史可选值不会进入当前设置', () => {
  const state = migrate(
    {
      drink_history: JSON.stringify([
        { date: '2026-12-20', cups: 4, goalMet: false, dailyGoal: 0, mlPerCup: 'abc' },
      ]),
    },
    '2026-12-21',
  );
  const previous = applyAction(state, '2026-12-20', check);
  assert.equal(previous.settings.goalMl, 2000);
  assert.equal(previous.settings.mlPerCup, 250);
  assert.equal(currentMl(previous), 0);
  assert.equal(summary(previous.days[previous.date]).unknown, 4);
});

test('主快照损坏后恢复上一份有效记录，保留损坏原文且只能恢复一次', async () => {
  const { db, send, open } = fixture();
  await send(drink);
  await send(drink);
  db.saved = '{damaged';
  const store = createStore(db, () => db.date);
  await assert.rejects(store.dispatch(check), { kind: 'corrupt', backupDate: db.date });
  assert.equal(JSON.parse(await store.exportRaw())['drinkwater:v2'], '{damaged');
  assert.equal(currentMl(await store.recover('restore')), 250);
  assert.equal(JSON.parse(db.other['drinkwater:before-recovery'])['drinkwater:v2'], '{damaged');
  await assert.rejects(store.recover('restart'));
  assert.equal(currentMl(await open()(check)), 250);
});

test('重新开始前必须保全原始数据，备份失败不能覆盖主快照', async () => {
  const { db } = fixture();
  const store = createStore(db, () => db.date);
  db.saved = '!broken';
  await assert.rejects(store.dispatch(check), { kind: 'corrupt' });
  await assert.rejects(store.recover('restore'));
  db.fail = true;
  await assert.rejects(store.recover('restart'), /disk full/);
  assert.equal(db.saved, '!broken');
  db.fail = false;
  assert.equal(currentMl(await store.recover('restart')), 0);
  assert.equal(JSON.parse(db.other['drinkwater:before-recovery'])['drinkwater:v2'], '!broken');
});

test('数据版本过高、读失败、用户确认前原文变化均阻止重置', async () => {
  const { db } = fixture();
  const store = createStore(db, () => db.date);
  db.saved = '{"version":4}';
  await assert.rejects(store.dispatch(check), { kind: 'version' });
  await assert.rejects(store.recover('restart'));
  db.readFail = true;
  await assert.rejects(store.dispatch(check), /read failed/);
  await assert.rejects(store.recover('restart'));
  db.readFail = false;
  db.saved = '{';
  await assert.rejects(store.dispatch(check), { kind: 'corrupt' });
  db.saved = 'changed';
  await assert.rejects(store.recover('restart'));
  assert.equal(db.writes, 0);
});

test('主记录丢失时不重新迁移旧数据，备份可以跨天恢复', async () => {
  const { db, send } = fixture({ today_cups: '7' });
  await send(drink);
  await send(drink);
  db.saved = null;
  db.date = '2026-12-22';
  const store = createStore(db, () => db.date);
  await assert.rejects(store.dispatch(check), { kind: 'corrupt' });
  const state = await store.recover('restore');
  assert.equal(currentMl(state), 0);
  assert.equal(summary(state.days['2026-12-21']).ml, 2000);
});

test('主写入失败后原记录不变，重试不会丢杯', async () => {
  const { db, send } = fixture();
  await send(drink);
  db.primaryFail = true;
  await assert.rejects(send(drink));
  assert.equal(currentMl(JSON.parse(db.saved)), 250);
  db.primaryFail = false;
  assert.equal(currentMl(await send(drink)), 500);
});

test('iOS 每日上限预留测试位，拒绝 64 和 96 条计划，安卓可正常排满', async () => {
  const ios = schedulerFixture(IOS_DAILY_LIMIT);
  const android = schedulerFixture();
  const quarter = { ...enabled, reminderInterval: 15 };
  const allDay = { ...quarter, quietStart: quarter.quietEnd };
  const sixty = { ...quarter, quietStart: '22:00' };
  assert.equal(dailyCount(sixty), 60);
  assert.equal(dailyCount(allDay), 96);
  assert.ok(capacityWarning(quarter, IOS_DAILY_LIMIT));
  assert.ok(await ios.scheduler.sync(quarter));
  assert.ok(await ios.scheduler.sync(allDay));
  assert.equal(ios.pending.size, 0);
  assert.equal(await ios.scheduler.sync(sixty), '');
  ios.pending.set(TEST_ID, { identifier: TEST_ID, content: { title: WATER_TITLE } });
  await ios.scheduler.sync(sixty);
  assert.equal(ios.pending.size, 61);
  await ios.scheduler.sync(DEFAULT_SETTINGS);
  assert.equal(ios.pending.size, 0);
  await android.scheduler.sync(allDay);
  assert.equal(android.pending.size, 96);
});

test('非安卓冷启动无需全量重排，系统丢失的提醒能自动补齐', async () => {
  const { driver, pending, calls, scheduler } = schedulerFixture();
  await scheduler.sync(enabled);
  calls.length = 0;
  const cold = createScheduler(driver);
  await cold.sync(enabled);
  assert.deepEqual(calls, []);
  pending.delete('water-13-0');
  await cold.sync(enabled);
  assert.ok(pending.has('water-13-0'));
  assert.equal(pending.size, 32);
  assert.deepEqual(calls, [['schedule', 'water-13-0']]);
});

test('安卓冷启动恢复仅存于 Expo 缓存的闹钟，保留测试与其他通知', async () => {
  const { driver, pending, calls, scheduler } = schedulerFixture();
  driver.androidClock = () => 'inexact:-480';
  await scheduler.sync(enabled);
  pending.set(TEST_ID, { identifier: TEST_ID, content: { title: WATER_TITLE } });
  pending.set('other', { identifier: 'other', content: { title: 'other' } });
  calls.length = 0;
  const cold = createScheduler(driver);
  await cold.sync(enabled);
  assert.equal(calls.length, 32);
  assert.ok(calls.every(([op, id]) => op === 'schedule' && /^water-\d+-\d+$/.test(id)));
  assert.equal(pending.size, 34);
  calls.length = 0;
  await cold.sync(enabled);
  assert.deepEqual(calls, []);
  pending.get('water-7-0').trigger.hour = 9;
  pending.get('water-7-30').trigger.channelId = 'old';
  pending.get('water-8-0').trigger.type = 'timeInterval';
  await cold.sync(enabled);
  assert.deepEqual(
    calls,
    ['water-7-0', 'water-7-30', 'water-8-0'].map((id) => ['schedule', id]),
  );
});

test('安卓精确权限变化、时区切换和手动修复都会重新注册，不重复新增', async () => {
  const { driver, calls, scheduler, pending } = schedulerFixture();
  for (const clock of ['inexact:0', 'exact:0', 'exact:-480', 'inexact:-480']) {
    driver.androidClock = () => clock;
    calls.length = 0;
    await scheduler.sync(enabled);
    await scheduler.sync(enabled);
    assert.equal(calls.length, 32);
    assert.equal(pending.size, 32);
  }
  calls.length = 0;
  await scheduler.sync(enabled, true);
  assert.equal(calls.length, 32);
  await scheduler.sync(DEFAULT_SETTINGS, true);
  assert.equal(pending.size, 0);
});

test('安卓重复注册失败保留有效记录，下次自动重试', async () => {
  const { driver, calls, scheduler, pending } = schedulerFixture();
  driver.androidClock = () => 'exact';
  await scheduler.sync(enabled);
  const schedule = driver.schedule;
  driver.schedule = async () => {
    throw Error('alarm unavailable');
  };
  await assert.rejects(scheduler.sync(enabled, true));
  assert.equal(pending.size, 32);
  driver.schedule = schedule;
  calls.length = 0;
  await scheduler.sync(enabled);
  assert.equal(calls.length, 32);
});

test('下一次计划按勿扰结束时间锚定，处理整点、跨夜、白天勿扰和全天', () => {
  const at = (h, m, d = 3) => new Date(2026, 6, d, h, m);
  assert.equal(nextReminder(DEFAULT_SETTINGS, at(8, 0)), undefined);
  assert.deepEqual(nextReminder(enabled, at(6, 59)), at(7, 0));
  assert.deepEqual(nextReminder(enabled, at(7, 0)), at(7, 30));
  assert.deepEqual(nextReminder(enabled, at(22, 30)), at(7, 0, 4));
  assert.deepEqual(
    nextReminder({ ...enabled, quietStart: '12:00', quietEnd: '14:05' }, at(13, 10)),
    at(14, 5),
  );
  assert.deepEqual(nextReminder({ ...enabled, quietStart: '07:00' }, at(23, 59)), at(0, 0, 4));
});

test('相同的设置不触发写入', async () => {
  const { send, db } = fixture();
  await send(check);
  await send({ type: 'settings', patch: { quietEnd: '07:00' } });
  assert.equal(db.writes, 1);
});

test('首次迁移中断后重试能够继续使用原始数据', async () => {
  const { db, send } = fixture({ today_cups: '3' });
  db.primaryFail = true;
  await assert.rejects(send(check), /primary failed/);
  db.primaryFail = false;
  const next = await send(check);
  assert.equal(currentMl(next), 750);
  assert.equal(next.settings.reminderEnabled, true);
});

test('冷启动恢复最早与最晚的提醒不改动相邻计划', async () => {
  const { scheduler, pending, calls } = schedulerFixture();
  await scheduler.sync(enabled);
  for (const id of ['water-7-0', 'water-22-30']) {
    pending.delete(id);
    calls.length = 0;
    await scheduler.sync(enabled);
    assert.deepEqual(calls, [['schedule', id]]);
  }
});

test('超限的旧计划会发出明确提示并清理旧喝水提醒，缩短时段后恢复', async () => {
  const { scheduler, pending } = schedulerFixture(IOS_DAILY_LIMIT);
  await scheduler.sync(enabled);
  const over = { ...enabled, reminderInterval: 15 };
  assert.match(await scheduler.sync(over), /64.*60/);
  assert.equal(pending.size, 0);
  assert.equal(await scheduler.sync({ ...over, quietEnd: '08:00' }), '');
  assert.equal(pending.size, 60);
});

test('完整旧快照首次升级前留原文，已知杯量换算，未知杯量不虚构', async () => {
  const { db, send, open } = fixture();
  const old = JSON.stringify({
    version: 2,
    date: db.date,
    todayCups: 2,
    settings: {
      dailyGoal: 6,
      mlPerCup: 300,
      quietStart: '22:00',
      quietEnd: '08:00',
      reminderEnabled: true,
      reminderInterval: 45,
    },
    history: [
      { date: '2026-12-19', cups: 6, goalMet: true },
      { date: '2026-12-20', cups: 2, goalMet: false, dailyGoal: 8, mlPerCup: 200 },
    ],
  });
  db.saved = old;
  const state = await send(check);
  assert.equal(db.other['drinkwater:before-ml'], old);
  assert.equal(state.settings.goalMl, 1800);
  assert.equal(currentMl(state), 600);
  assert.deepEqual(state.days[db.date].entries, []);
  assert.equal(state.settings.reminderInterval, 45);
  assert.equal(statistics(state).total.unknown, 6);
  assert.equal(statistics(state).total.ml, 1000);
  assert.equal(summary(state.days['2026-12-20']).points, 25);
  assert.equal(summary(state.days['2026-12-19']).points, 100);
  assert.deepEqual(await open()(check), state);
  assert.deepEqual(parseBackup(JSON.stringify({ 'drinkwater:v2': old })), state);
  assert.equal(currentMl(await send({ type: 'undo' })), 300);
});

test('自定义毫升数与历史杯量独立，撤销按录入顺序', async () => {
  const { send, db } = fixture();
  await send(drink);
  await send({ type: 'settings', patch: { mlPerCup: 360 } });
  await send(drink);
  const state = await send({ type: 'drink', ml: 123, time: '00:00' });
  assert.equal(currentMl(state), 733);
  const first = state.days[db.date].entries[0];
  assert.equal(first.ml, 250);
  await send({
    type: 'edit',
    id: first.id,
    date: db.date,
    target: db.date,
    time: '00:00',
    ml: 310,
  });
  assert.equal(currentMl(await send({ type: 'undo' })), 670);
  assert.equal(currentMl(await send({ type: 'delete', id: first.id, date: db.date })), 360);
  await assert.rejects(send({ type: 'delete', id: first.id, date: db.date }));
});

test('补录和跨日移动保持原目标，重复修改不重复计算生命力', async () => {
  const { send, db } = fixture();
  const date = '2026-12-20';
  const add = await send({ type: 'drink', ml: 500, date, time: '12:20', goalMl: 1000 });
  assert.equal(vitality(add), 50);
  const id = add.days[date].entries[0].id;
  await send({ type: 'settings', patch: { goalMl: 3000 } });
  const edit = { type: 'edit', id, date, target: date, ml: 750, time: '14:20' };
  await send(edit);
  const next = await send(edit);
  assert.equal(vitality(next), 75);
  assert.equal(next.days[date].goalMl, 1000);
  const moved = await send({ ...edit, target: db.date, time: '00:00' });
  assert.equal(vitality(moved), 25);
  assert.deepEqual(moved.days[date].entries, []);
  assert.equal(moved.peak, 75);
});

test('每日最多 100 点，撤销、重置、修改目标及重启后仍保留阶段和图鉴', async () => {
  const { send, open } = fixture();
  for (const date of ['2026-12-19', '2026-12-20', '2026-12-21']) {
    await send({ type: 'drink', ml: 3000, time: '00:00', date });
  }
  const full = await send(drink);
  assert.equal(vitality(full), 300);
  assert.equal(statistics(full).streak, 3);
  assert.equal(growth(full.peak).stage, 1);
  await send({ type: 'settings', patch: { goalMl: 5000 } });
  await send({ type: 'undo' });
  await send({ type: 'reset' });
  const state = await open()(check);
  assert.equal(vitality(state), 200);
  assert.equal(state.peak, 300);
  assert.deepEqual(growth(state.peak), growth(full.peak));
  assert.equal(statistics(state).streak, 2);
  assert.equal(growth(1500).stage, 2);
  assert.equal(growth(6000).collected, 12);
});

test('首次引导、改名、手动昼夜和相伴日不受漏记影响', async () => {
  const { send, open, db } = fixture();
  assert.equal((await send(check)).world, null);
  await assert.rejects(send({ type: 'world', name: '   ' }));
  const first = await send({ type: 'world', name: ' 小满 ', goalMl: 1500, mlPerCup: 200 });
  assert.equal(first.world.name, '小满');
  db.date = '2027-01-01';
  await send({ type: 'world', name: '米粒' });
  await send({ type: 'settings', patch: { lighting: 'night', haptics: false } });
  const state = await open()(check);
  assert.equal(state.settings.lighting, 'night');
  assert.equal(state.settings.haptics, false);
  assert.equal(state.world.name, '米粒');
  assert.equal(companionDays(state.world.created, db.date), 12);
  assert.equal(companionDays('2024-02-28', '2024-03-01'), 3);
  assert.equal(statistics(state).streak, 0);
  for (const hour of [0, 5, 6, 17, 18, 23]) {
    assert.equal(nightAt('auto', hour), hour < 6 || hour >= 18);
    assert.equal(nightAt('day', hour), false);
    assert.equal(nightAt('night', hour), true);
  }
});

test('周月跨年和闰日统计，未来日期不进入日均值', () => {
  let s = migrate({}, '2024-02-29');
  s = applyAction(s, s.date, { type: 'drink', ml: 2900 });
  const feb = statistics(s).month;
  assert.equal(feb.rows.length, 29);
  assert.equal(feb.avg, 100);
  s = applyAction(s, '2025-01-01', { type: 'drink', ml: 500 });
  s = applyAction(s, s.date, { type: 'drink', date: '2024-12-31', ml: 1000 });
  const stats = statistics(s);
  assert.equal(stats.total.ml, 4400);
  assert.equal(stats.month.avg, 500);
  assert.equal(stats.week.avg, 500);
  assert.equal(statistics(s, '2024-12-31').month.ml, 1000);
});

test('备份可在另一台设备恢复，导入前快照可回退', async () => {
  const a = fixture(),
    b = fixture();
  const source = createStore(a.db, () => a.db.date);
  await source.dispatch({ type: 'world', name: '山茶' });
  await source.dispatch({ type: 'drink', ml: 150 });
  const raw = await source.exportBackup();
  const target = createStore(b.db, () => b.db.date);
  const original = await target.dispatch(drink);
  await assert.rejects(target.importBackup());
  const imported = await target.importBackup(raw);
  assert.equal(currentMl(imported), 150);
  assert.equal(imported.world.name, '山茶');
  await target.dispatch(drink);
  assert.deepEqual(await target.importBackup(), original);
  assert.deepEqual(await b.open()(check), original);
});

test('拒绝损坏、明细 ID 重复、非法时间、未知版本、非法目标的导入，写失败不发布', async () => {
  const { db } = fixture();
  const store = createStore(db, () => db.date);
  const good = await store.dispatch(drink);
  const raw = await store.exportBackup();
  const day = good.days[db.date];
  for (const bad of [
    '{',
    '{}',
    JSON.stringify({ ...good, version: 8 }),
    JSON.stringify({ ...good, peak: -1 }),
    JSON.stringify({ ...good, world: { created: db.date, name: '' } }),
    JSON.stringify({ ...good, settings: { ...good.settings, goalMl: 0 } }),
    JSON.stringify({ ...good, days: {} }),
    JSON.stringify({
      ...good,
      days: { [db.date]: { ...day, entries: [...day.entries, ...day.entries] } },
    }),
    raw.replace(/"time":"[^"]+"/, '"time":"24:11"'),
  ]) {
    await assert.rejects(store.importBackup(bad));
    assert.equal(db.saved, raw);
  }
  assert.equal(db.other['drinkwater:before-import'], undefined);
  db.primaryFail = true;
  await assert.rejects(store.importBackup(JSON.stringify(migrate({}, db.date))));
  assert.equal(await store.exportBackup(), raw);
  assert.equal(db.saved, raw);
});

test('拒绝未来时间和非正整数，不修改原状态', async () => {
  const { send, db } = fixture();
  const s = await send(check);
  for (const action of [
    { type: 'drink', date: '2026-12-22' },
    { type: 'drink', date: '2026-02-29' },
    { type: 'drink', time: '13:01' },
    ...[-1, 0, 0.5, Infinity, NaN].map((ml) => ({ type: 'drink', ml })),
  ]) {
    assert.throws(() => applyAction(s, db.date, action, '13:00'));
  }
  assert.equal(currentMl(s), 0);
});

test('安卓原生计划与首页计算共用时点，覆盖全天、跨夜和部分间隔', () => {
  const { androidReminderPlan } = require('../.expo/logic-tests/utils/notifications');
  for (const [quietStart, quietEnd, reminderInterval] of [
    ['23:00', '07:00', 30],
    ['08:30', '08:30', 15],
    ['09:07', '17:11', 45],
    ['13:01', '13:00', 90],
  ]) {
    const settings = { ...enabled, quietStart, quietEnd, reminderInterval };
    const plan = JSON.parse(androidReminderPlan(settings));
    assert.deepEqual(
      plan.slots,
      dailyReminders(settings).map((s) => s.hour * 60 + s.minute),
    );
    assert.equal(plan.title, WATER_TITLE);
    assert(plan.quotes.length > 1);
  }
  assert.deepEqual(JSON.parse(androidReminderPlan({ ...enabled, reminderEnabled: false })), {});
});

test('安卓迁移先写原生计划，移除旧版水提醒，保留其他通知，关闭立即清空', async () => {
  const log = [];
  const scheduler = createScheduler({
    setDaily: async (raw) => log.push(JSON.parse(raw).slots?.length || 0),
    pending: async () =>
      ['water-7-0', TEST_ID, 'calendar'].map((identifier) => ({
        identifier,
        content: { title: 'demo' },
      })),
    allowed: async () => true,
    cancel: async (id) => log.push(id),
    schedule: async () => assert.fail('不应重复注册 DAILY'),
  });
  const off = { ...enabled, reminderEnabled: false };
  await Promise.all([scheduler.sync(enabled), scheduler.sync(enabled), scheduler.sync(off)]);
  assert.deepEqual(log, [32, 'water-7-0', TEST_ID, 32, 0]);
});

test('安卓原生注册失败不撤销旧提醒，后续可以重试，拒绝权限会停排', async () => {
  let fail = true,
    allowed = true;
  const log = [];
  const scheduler = createScheduler({
    setDaily: async (raw) => {
      if (fail) throw Error('native error');
      log.push(JSON.parse(raw).slots?.length || 0);
    },
    pending: async () => [{ identifier: 'water-9-0', content: { title: WATER_TITLE } }],
    allowed: async () => allowed,
    cancel: async (id) => log.push(id),
  });
  await assert.rejects(scheduler.sync(enabled));
  assert.deepEqual(log, []);
  fail = false;
  assert.equal(await scheduler.sync(enabled), '');
  allowed = false;
  assert.match(await scheduler.sync(enabled), /未开启/);
  assert.deepEqual(log, [32, 'water-9-0', 0]);
});

function widgetFixture() {
  const { db } = fixture();
  const bridge = {
    taps: [],
    last: null,
    fail: false,
    async widgetPending() {
      return JSON.stringify(this.taps);
    },
    async syncWidget(raw, through) {
      if (this.fail) throw Error('widget offline');
      this.last = JSON.parse(raw);
      if (through) this.taps.splice(0, this.taps.findIndex((t) => t.key === through) + 1);
    },
    tap(key, time = '10:00', ml = 250, undo) {
      this.taps.push({ key, date: db.date, time, ml, undo });
    },
  };
  const open = () => createStore(db, () => db.date, bridge);
  return { db, bridge, open, store: open() };
}

test('桌面快速记水与应用写入共享明细，杯量、目标和昼夜投影一致', async () => {
  const { bridge, store, open } = widgetFixture();
  await store.dispatch({ type: 'world', name: '阿橘', mlPerCup: 320, goalMl: 1600 });
  await store.dispatch({ type: 'settings', patch: { widgetReminder: true, lighting: 'night' } });
  assert.deepEqual(
    [
      bridge.last.ready,
      bridge.last.cup,
      bridge.last.goal,
      bridge.last.enabled,
      bridge.last.lighting,
    ],
    [true, 320, 1600, true, 'night'],
  );
  for (let n = 1; n <= 4; n++) bridge.tap('a' + n, '08:34', 320);
  const result = await store.dispatch(drink);
  assert.equal(currentMl(result), 1600);
  assert.equal(result.peak, 100);
  assert.equal(bridge.last.entries.length, 5);
  assert.equal(bridge.taps.length, 0);
  assert.equal(currentMl(await open().dispatch(check)), 1600);
});

test('桌面撤销只删除对应的一杯，重复撤销不影响应用记录', async () => {
  const { bridge, store } = widgetFixture();
  bridge.tap('a');
  await store.dispatch({ type: 'drink', ml: 125 });
  bridge.tap('b', '10:02', 250, 'a');
  bridge.tap('c', '10:03', 250, 'a');
  const s = await store.dispatch(check);
  assert.equal(currentMl(s), 125);
  assert.equal(s.days[s.date].entries[0].id, 2);
});

test('桌面多日离线记录保留实际日期时间和历史目标', async () => {
  const { bridge, store, db } = widgetFixture();
  await store.dispatch(check);
  bridge.tap('a', '23:59', 300);
  db.date = shiftDate(db.date, 1);
  bridge.tap('b', '00:01', 200);
  const s = await store.dispatch({ type: 'settings', patch: { goalMl: 500 } });
  assert.equal(currentMl(s), 200);
  assert.equal(s.days['2026-12-21'].entries[0].time, '23:59');
  assert.equal(s.days['2026-12-21'].goalMl, 2000);
  assert.equal(statistics(s).total.ml, 500);
});

test('桌面同步主存储失败可重试，确认失败后重启不重复计入', async () => {
  const { bridge, store, db, open } = widgetFixture();
  await store.dispatch(check);
  bridge.tap('a');
  db.primaryFail = true;
  await assert.rejects(store.dispatch(check));
  assert.equal(bridge.taps.length, 1);
  db.primaryFail = false;
  bridge.fail = true;
  assert.equal(currentMl(await store.dispatch(check)), 250);
  bridge.tap('b');
  bridge.fail = false;
  assert.equal(currentMl(await open().dispatch(check)), 500);
  assert.equal(bridge.taps.length, 0);
});

test('导出包括未同步桌面记录，导入替换和回滚都不重放', async () => {
  const { bridge, store } = widgetFixture();
  await store.dispatch(check);
  const first = await store.exportBackup();
  bridge.tap('a');
  assert.equal(currentMl(parseBackup(await store.exportBackup())), 250);
  assert.equal(currentMl(await store.importBackup(first)), 0);
  assert.equal(bridge.taps.length, 0);
  assert.equal(currentMl(await store.importBackup()), 250);
  assert.equal(currentMl(await store.dispatch(check)), 250);
});

test('同步进行中又从桌面点了一杯，新操作保留到下次读取', async () => {
  const { bridge, store } = widgetFixture();
  await store.dispatch(check);
  bridge.tap('a');
  const sync = bridge.syncWidget.bind(bridge);
  bridge.syncWidget = async (raw, key) => {
    bridge.tap('b');
    await sync(raw, key);
    bridge.syncWidget = sync;
  };
  assert.equal(currentMl(await store.dispatch(check)), 250);
  assert.equal(bridge.taps.length, 1);
  assert.equal(currentMl(await store.dispatch(check)), 500);
});

test('1.7.3 升级保留旧杯量，旧备份可读，杯子和默认选择随 JSON 往返', async () => {
  const { store, bridge, open } = widgetFixture();
  const { cupPatch, readState } = require('../.expo/logic-tests/utils/drinking');
  const first = await store.dispatch({ type: 'world', name: '小满', mlPerCup: 270 });
  const legacy = JSON.parse(JSON.stringify(first));
  delete legacy.settings.cups;
  delete legacy.settings.defaultCup;
  const migrated = readState(legacy);
  assert.equal(migrated.settings.cups[0].ml, 270);
  assert.equal(migrated.settings.defaultCup, migrated.settings.cups[0].id);
  const old = await store.dispatch(drink);
  const mug = { id: 'mug', name: '白瓷马克杯', ml: 365, icon: 'cafe-outline' };
  const cups = [...first.settings.cups, mug];
  await store.dispatch({ type: 'settings', patch: cupPatch(cups, 'mug') });
  assert.equal(bridge.last.cup, 365);
  const second = await store.dispatch(drink);
  assert.equal(currentMl(second), 635);
  await store.dispatch({ type: 'world', name: '小满', mlPerCup: 410 });
  const reopened = await open().dispatch(check);
  assert.equal(reopened.settings.cups[1].ml, 410);
  assert.equal(currentMl(reopened), 635);
  const clone = parseBackup(await store.exportBackup());
  assert.deepEqual(clone.settings.cups, reopened.settings.cups);
  assert.equal(clone.settings.defaultCup, 'mug');
  const final = await store.dispatch({ type: 'settings', patch: cupPatch([cups[0]], cups[0].id) });
  assert.equal(currentMl(final), 635);
  assert.equal(currentMl(old), 270);
  assert.equal(bridge.last.cup, 270);
  assert.equal((await store.dispatch(drink)).days[final.date].entries.at(-1).ml, 270);
});

test('无效杯量、重复编号、错误图标和不存在的默认杯不能覆盖有效数据', async () => {
  const { store } = widgetFixture();
  const { settings } = await store.dispatch(check);
  const c = settings.cups[0];
  for (const patch of [
    { cups: [] },
    { cups: [c, c] },
    { defaultCup: 'lost' },
    { cups: [{ ...c, icon: 'bad' }] },
    { cups: [{ ...c, name: ' ' }] },
    { cups: [{ ...c, ml: 0 }] },
    { cups: [{ ...c, ml: 251 }] },
    { reminderMode: 'invalid' },
  ]) {
    await assert.rejects(store.dispatch({ type: 'settings', patch }));
  }
  assert.deepEqual((await store.dispatch(check)).settings, settings);
});

test('小组件与安卓闹钟使用一致的模式、间隔，切换通知不影响独立小组件提醒', async () => {
  const { store, bridge } = widgetFixture();
  const { androidReminderPlan } = require('../.expo/logic-tests/utils/notifications');
  const change = async (patch) =>
    JSON.parse(androidReminderPlan((await store.dispatch({ type: 'settings', patch })).settings));
  const smart = await change({ reminderEnabled: true, widgetReminder: true, reminderInterval: 60 });
  assert.equal(smart.smart, true);
  assert.equal(smart.smart, bridge.last.smart);
  assert.equal(smart.interval, bridge.last.interval);
  const fixed = await change({ reminderMode: 'fixed' });
  assert.notEqual(fixed.key, smart.key);
  assert.equal(fixed.smart, false);
  assert.equal(bridge.last.smart, false);
  assert.deepEqual(await change({ reminderEnabled: false, reminderMode: 'smart' }), {});
  assert.equal(bridge.last.enabled, true);
  assert.equal(bridge.last.smart, true);
  assert.equal(parseBackup(await store.exportBackup()).settings.reminderMode, 'smart');
});

test('切换默认杯时待同步的小组件记录沿用点击时容量，撤销后不会重复导入', async () => {
  const { store, bridge, open } = widgetFixture();
  const { cupPatch } = require('../.expo/logic-tests/utils/drinking');
  const { settings } = await store.dispatch({ type: 'world', name: '小满', mlPerCup: 375 });
  const mug = { id: 'bottle', name: '保温杯', icon: 'flask-outline', ml: 500 };
  bridge.tap('initial', '09:31', 375);
  const changed = await store.dispatch({
    type: 'settings',
    patch: cupPatch([...settings.cups, mug], mug.id),
  });
  assert.equal(currentMl(changed), 375);
  bridge.tap('next', '09:33', bridge.last.cup);
  assert.equal(currentMl(await store.dispatch(check)), 875);
  bridge.tap('undo', '09:34', 500, 'next');
  assert.equal(currentMl(await open().dispatch(check)), 375);
  assert.equal(currentMl(await open().dispatch(check)), 375);
});

const { totals } = require('../.expo/logic-tests/utils/postcards');
const letterWeek = '2026-12-21';
const followingMonday = '2026-12-28';
const createFox = { type: 'world', name: '晨光' };
test('周一只结算上周，周日加入且没有达标也能收到，跨年补齐空白周', () => {
  const sun = '2026-12-27';
  let s = applyAction(migrate({}, sun), sun, createFox);
  s = applyAction(s, sun, { ...drink, time: '22:00', ml: 150 }, '23:00');
  assert.equal(s.postcards, undefined);
  s = applyAction(s, followingMonday, { ...drink, ml: 500 });
  const card = s.postcards[letterWeek];
  assert.deepEqual(
    [card.read, card.scene.age, card.scene.night, card.style],
    [false, 1, true, 'moon'],
  );
  assert.equal(totals(card.facts).ml, 150);
  assert.equal(totals(card.facts).met, 0);
  assert.equal(currentMl(s), 500);
  assert.equal(applyAction(s, followingMonday, check), s);
  s = applyAction(s, '2027-01-11', check);
  assert.deepEqual(Object.keys(s.postcards), [letterWeek, followingMonday, '2027-01-04']);
  assert.equal(s.postcards[letterWeek], card);
  assert.equal(totals(s.postcards[followingMonday].facts).ml, 500);
  assert.equal(totals(s.postcards['2027-01-04'].facts).ml, 0);
  assert.ok(Object.values(s.postcards).every((c) => !c.read));
});
test('改名、昼夜切换和补录不改变旧信，确认重做时保留场景、已读状态和所选画面', () => {
  let s = applyAction(migrate({}, letterWeek), letterWeek, createFox);
  s = applyAction(s, followingMonday, check);
  const original = s.postcards[letterWeek];
  const act = (action) => {
    s = applyAction(s, followingMonday, action);
  };
  act({ ...createFox, name: '阿橘' });
  act({ type: 'settings', patch: { lighting: 'night' } });
  act({ ...drink, date: letterWeek, ml: 500, time: '14:30' });
  assert.equal(s.postcards[letterWeek], original);
  const letter = { type: 'letter', week: letterWeek };
  act({ ...letter, op: 'read' });
  act({ ...letter, op: 'style', style: 'journal' });
  act({ ...letter, op: 'refresh' });
  const changed = s.postcards[letterWeek];
  assert.equal(changed.scene, original.scene);
  assert.deepEqual(
    [changed.scene.name, changed.scene.night, changed.read, changed.style],
    ['晨光', false, true, 'journal'],
  );
  assert.notEqual(changed.body, original.body);
  assert.equal(totals(changed.facts).ml, 500);
  assert.equal(totals(original.facts).ml, 0);
  act({
    type: 'edit',
    date: letterWeek,
    target: followingMonday,
    id: s.days[letterWeek].entries[0].id,
    ml: 400,
    time: '00:00',
  });
  assert.equal(s.postcards[letterWeek], changed);
  act({ ...letter, op: 'refresh' });
  assert.equal(totals(s.postcards[letterWeek].facts).ml, 0);
  assert.equal(currentMl(s), 400);
});
test('旧版备份可补信，新相册随备份往返，损坏快照不能导入', () => {
  const old = applyAction(migrate({}, letterWeek), letterWeek, createFox);
  const s = applyAction(parseBackup(JSON.stringify(old)), followingMonday, check);
  assert.deepEqual(parseBackup(JSON.stringify(s)), s);
  for (const corrupt of [
    (c) => (c.scene.version = 5),
    (c) => (c.style = 'invalid'),
    (c) => (c.read = 1),
    (c) => c.facts.rows.pop(),
    (c) => (c.facts.rows[1].ml = -1),
  ]) {
    const copy = structuredClone(s);
    corrupt(copy.postcards[letterWeek]);
    assert.throws(() => parseBackup(JSON.stringify(copy)));
  }
});
test('跨周的桌面记录在对应日期结算，写入已读失败可以重试，重启不会重发', async () => {
  const { db, bridge, store, open } = widgetFixture();
  await store.dispatch(createFox);
  db.date = '2026-12-27';
  bridge.tap('sun1', '20:20', 330);
  db.date = followingMonday;
  bridge.tap('mon1', '08:10', 200);
  const s = await store.dispatch(check);
  assert.equal(totals(s.postcards[letterWeek].facts).ml, 330);
  assert.equal(currentMl(s), 200);
  const mark = { type: 'letter', op: 'read', week: letterWeek };
  db.fail = true;
  await assert.rejects(store.dispatch(mark));
  db.fail = false;
  assert.equal((await store.dispatch(check)).postcards[letterWeek].read, false);
  await store.dispatch(mark);
  db.date = '2027-03-01';
  const next = await open().dispatch(check);
  assert.equal(next.postcards[letterWeek].read, true);
  assert.equal(Object.values(next.postcards).filter((c) => !c.read).length, 9);
});
test('永久成长在周末结算时保留，后续解锁不会改变已寄出的场景', () => {
  const start = applyAction(migrate({}, letterWeek), letterWeek, createFox);
  const delivered = applyAction({ ...start, peak: 320 }, followingMonday, check);
  assert.equal(delivered.postcards[letterWeek].scene.stage, 1);
  const next = applyAction({ ...delivered, peak: 1650 }, '2027-01-04', check);
  assert.equal(next.postcards[followingMonday].scene.stage, 2);
  assert.equal(next.postcards[letterWeek].scene.stage, 1);
});

const { unreadLetter } = require('../.expo/logic-tests/utils/postcards');
test('首页和桌面只展示上周未读信，读完不补弹旧信，不传递正文或伙伴名', async () => {
  const { store, bridge, db, open } = widgetFixture();
  await store.dispatch(createFox);
  assert.equal(bridge.last.mailUnread, false);
  db.date = '2027-01-11';
  const next = await store.dispatch(check);
  const mail = unreadLetter(next);
  assert.equal(bridge.last.mailWeek, '2027-01-04');
  assert.equal(bridge.last.mailWeek, mail.week);
  assert.equal(bridge.last.mailUnread, true);
  assert.equal(JSON.stringify(bridge.last).includes(mail.scene.name), false);
  assert.equal(JSON.stringify(bridge.last).includes(mail.body.split('\n')[0]), false);
  const before = bridge.last;
  const { days } = next;
  const read = await store.dispatch({ type: 'letter', op: 'read', week: mail.week });
  assert.deepEqual(bridge.last, { ...before, mailUnread: false });
  assert.equal(read.days, days);
  assert.equal(read.peak, next.peak);
  assert.equal(read.settings, next.settings);
  assert.equal(unreadLetter(read), undefined);
  assert.ok(!read.postcards[letterWeek].read);
  assert.equal(unreadLetter(await open().dispatch(check)), undefined);
});
test('桌面跨周记水后再读信，读信不影响下次提醒和撤销', async () => {
  const { db, bridge, store } = widgetFixture();
  await store.dispatch(createFox);
  db.date = '2026-12-27';
  bridge.tap('sunday', '23:57', 220);
  db.date = followingMonday;
  bridge.tap('monday', '00:03', 330);
  const next = await store.dispatch(check);
  assert.equal(totals(unreadLetter(next).facts).ml, 220);
  assert.equal(bridge.last.mailUnread, true);
  const previous = bridge.last;
  await store.dispatch({ type: 'letter', op: 'read', week: letterWeek });
  assert.deepEqual(bridge.last, { ...previous, mailUnread: false });
  bridge.tap('undo', '00:04', 330, 'monday');
  assert.equal(currentMl(await store.dispatch(check)), 0);
  assert.equal(bridge.last.mailUnread, false);
});
test('单纯翻页或重复回到前台不重复同步，待确认的零净变化点击不能省略', async () => {
  const { db, bridge, store } = widgetFixture();
  const sync = bridge.syncWidget.bind(bridge);
  const calls = [];
  bridge.syncWidget = async (raw, through) => {
    calls.push(through);
    return sync(raw, through);
  };
  await store.dispatch(createFox);
  db.date = followingMonday;
  await store.dispatch(check);
  const n = calls.length;
  await store.dispatch(check);
  await store.dispatch({ type: 'letter', week: letterWeek, op: 'style', style: 'journal' });
  assert.equal(calls.length, n);
  bridge.tap('one', '08:30');
  bridge.tap('two', '08:31', 250, 'one');
  await store.dispatch(check);
  assert.equal(calls.at(-1), 'two');
  assert.equal(bridge.taps.length, 0);
  assert.equal(calls.length, n + 1);
});
test('明信片保存或桌面同步失败后，以最后成功的本地快照为准并补同步', async (t) => {
  const { db, bridge, store } = widgetFixture();
  await store.dispatch(createFox);
  db.date = followingMonday;
  await store.dispatch(check);
  const before = db.saved;
  const action = { type: 'letter', week: letterWeek, op: 'read' };
  db.primaryFail = true;
  await assert.rejects(store.dispatch(action));
  assert.equal(db.saved, before);
  assert.equal(bridge.last.mailUnread, true);
  db.primaryFail = false;
  bridge.fail = true;
  t.mock.method(console, 'warn', () => {});
  await store.dispatch(action);
  assert.equal(bridge.last.mailUnread, true);
  assert.equal(db.other['drinkwater:previous'], before);
  bridge.fail = false;
  const after = await store.dispatch(check);
  assert.equal(bridge.last.mailUnread, false);
  assert.equal(after.postcards[letterWeek].read, true);
});
test('恢复和撤回导入时同时还原桌面未读状态，备份链不串用', async () => {
  const { db, bridge, store } = widgetFixture();
  await store.dispatch(createFox);
  db.date = followingMonday;
  await store.dispatch(check);
  const unmarked = await store.exportBackup();
  await store.dispatch({ type: 'letter', week: letterWeek, op: 'read' });
  await store.importBackup(unmarked);
  assert.ok(bridge.last.mailUnread);
  await store.importBackup();
  assert.ok(!bridge.last.mailUnread);
  const restored = db.saved;
  await store.dispatch(drink);
  assert.equal(db.other['drinkwater:previous'], restored);
});
const env = require('../.expo/logic-tests/utils/environment');
const weatherApi = require('../.expo/logic-tests/utils/weatherApi');
const shanghai = { name: '上海', lat: 31.23, lon: 121.47 };
const stamp = Date.parse('2026-01-01T00:25:00Z');
const forecastData = {
  current: {
    weather_code: 61,
    cloud_cover: 88,
    precipitation: 0.3,
    wind_speed_10m: 21,
    wind_direction_10m: 90,
  },
  daily: { time: ['2026-01-01'], sunrise: ['2026-01-01T07:10'], sunset: ['2026-01-01T17:30'] },
  timezone: 'Asia/Shanghai',
};
test('四个时段和 30 分钟渐变边界，固定光照保持不变', () => {
  for (const [t, a, b] of [
    [300, 'night', 'dawn'],
    [480, 'dawn', 'day'],
    [1020, 'day', 'dusk'],
    [1140, 'dusk', 'night'],
  ]) {
    assert.equal(env.daylight(t - 15, 'auto').phase, a);
    assert.deepEqual(env.daylight(t, 'auto'), { from: a, to: b, phase: b, mix: 0.5 });
    assert.equal(env.daylight(t + 15, 'auto').phase, b);
    assert.equal(env.daylight(t, 'night').phase, 'night');
  }
  assert.equal(env.daylight(1439, 'auto').phase, 'night');
  assert.equal(env.daylight(0, 'auto').phase, 'night');
});
test('自然天气可以跨重启复现，跨时段连续且有三种天气', () => {
  const seen = new Set();
  for (let i = 0; i < 120; i++) {
    const t = stamp + i * 10800000,
      x = env.natural(t, 15);
    seen.add(x.sky);
    assert.deepEqual(x, env.natural(t, 15));
    const boundary = Math.floor(t / 10800000) * 10800000;
    assert.deepEqual(env.natural(boundary - 1, 15), env.natural(boundary, 15));
    assert.ok(x.cloud >= 0 && x.cloud <= 1 && x.rain >= 0 && x.rain <= 1 && Math.abs(x.wind) <= 1);
  }
  assert.equal(seen.size, 3);
});
test('环境配置损坏时保持离线，拒绝越界坐标及未知模式', () => {
  assert.deepEqual(env.restorePrefs('broken', 9), { seed: 9, mode: 'natural', sky: 'clear' });
  const prefs = env.restorePrefs(
    JSON.stringify({
      mode: 'constructor',
      city: { ...shanghai, lon: 199 },
      seed: 4,
      twilight: 'day',
      sky: 'fog',
    }),
    8,
  );
  assert.equal(prefs.seed, 4);
  assert.equal(prefs.mode, 'natural');
  assert.equal(prefs.sky, 'clear');
  assert.equal(prefs.twilight, undefined);
  assert.equal(prefs.city, undefined);
});
test('现实模式使用所选城市时间和日出，旧版白天和夜晚选项优先', () => {
  const cache = weatherApi.parseForecast(forecastData, shanghai, stamp);
  const p = { mode: 'real', city: shanghai, seed: 2 };
  assert.deepEqual(env.clockAt(stamp, cache.zone), { date: '2026-01-01', minute: 505 });
  assert.equal(env.resolveEnvironment(p, 'auto', stamp, cache).phase, 'dawn');
  assert.equal(env.resolveEnvironment(p, 'night', stamp, cache).phase, 'night');
  assert.equal(
    env.resolveEnvironment({ ...p, twilight: 'dusk' }, 'day', stamp, cache).phase,
    'day',
  );
  assert.equal(env.resolveEnvironment(p, 'auto', stamp, cache).sky, 'rain');
});
test('旧缓存、未来缓存、异地或格式错误的缓存都不会生效', () => {
  const f = weatherApi.parseForecast(forecastData, shanghai, stamp);
  assert.ok(env.usable(f, shanghai, stamp + env.expireMs - 1));
  assert.ok(!env.usable(f, shanghai, stamp + env.expireMs));
  assert.ok(!env.usable(f, shanghai, stamp - 1));
  assert.ok(!env.usable(f, { ...shanghai, lat: 31 }, stamp));
  for (const bad of [
    { zone: 0 },
    { rain: 4 },
    { at: String(stamp) },
    { sun: [null] },
    { wind: NaN },
    { cloud: -1 },
  ])
    assert.ok(!env.usable({ ...f, ...bad }, shanghai, stamp));
  const p = { mode: 'real', city: shanghai, seed: 2 };
  assert.deepEqual(
    env.resolveEnvironment(p, 'auto', stamp + env.expireMs, f),
    env.resolveEnvironment({ ...p, mode: 'natural' }, 'auto', stamp + env.expireMs),
  );
});
test('天气映射、降水、风向、日出缺失与接口异常', () => {
  for (const [code, sky] of [
    [0, 'clear'],
    [3, 'cloud'],
    [45, 'cloud'],
    [71, 'cloud'],
    [51, 'rain'],
    [61, 'rain'],
    [81, 'rain'],
    [95, 'rain'],
  ]) {
    const data = env.weatherCode(code, 98, 123, 85, 90);
    assert.equal(data.sky, sky);
    assert.equal(data.wind, -1);
    assert.ok(data.rain <= 1);
  }
  assert.deepEqual(
    weatherApi.parseForecast({ ...forecastData, daily: null }, shanghai, stamp).sun,
    [],
  );
  assert.throws(() => weatherApi.parseForecast({ current: {} }, shanghai, stamp));
  assert.throws(() => weatherApi.forecastURL({ ...shanghai, lat: NaN }));
});
test('城市离线搜索，天气请求不包含名字或任何饮水数据', () => {
  assert.deepEqual(weatherApi.localCities(' 上海市 '), [shanghai]);
  assert.equal(weatherApi.localCities('').length, 0);
  const list = weatherApi.parseCities({
    results: [
      { name: '上海', latitude: 31.23, longitude: 121.47 },
      { name: '错误', latitude: 91, longitude: 21 },
    ],
  });
  assert.deepEqual(list, [shanghai]);
  assert.ok(!weatherApi.forecastURL({ ...shanghai, name: 'secret' }).includes('secret'));
  assert.ok(weatherApi.cityURL('A&B').includes('A%26B'));
});
test('自由模式有 12 种场景，不受缓存影响', () => {
  const f = weatherApi.parseForecast(forecastData, shanghai, stamp);
  for (const phase of Object.keys(env.phases))
    for (const sky of Object.keys(env.skies)) {
      const twilight = ['dawn', 'dusk'].includes(phase) ? phase : undefined;
      const p = { mode: 'free', sky, city: shanghai, twilight, seed: 9 };
      assert.deepEqual(
        env.resolveEnvironment(p, twilight ? 'auto' : phase, stamp, f),
        env.fixedScene(phase, sky),
      );
    }
});
