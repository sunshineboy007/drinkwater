const test = require('node:test');
const assert = require('node:assert/strict');
const {
  effectiveMotion,
  fps,
  sceneCoordinates,
  milestone,
  pushWave,
  flight,
  leafPath,
} = require('../.expo/logic-tests/utils/motion');
const {
  navigationMotion,
  chartEntrance,
  chartExitShare,
  finishBack,
  backProgress,
  staggerProgress,
} = require('../.expo/logic-tests/constants/transitions');

test('页面动效继承静止、系统减弱动态和后台状态，省电仅保留短淡化', () => {
  for (const mode of ['natural', 'soft', 'eco', 'off']) {
    assert.ok(Object.values(navigationMotion(mode, false)).every((n) => n === 0));
  }
  for (const intensity of ['natural', 'soft', 'off']) {
    assert.equal(navigationMotion(effectiveMotion(intensity, true, false), true).tab, 0);
  }
  const eco = navigationMotion('eco', true);
  for (const key of [
    'ink',
    'depth',
    'lift',
    'parallax',
    'rise',
    'shrink',
    'stagger',
    'chart',
    'press',
  ]) {
    assert.equal(eco[key], 0, key);
  }
  for (const key of ['push', 'pop', 'tab', 'dismiss', 'panel', 'swap', 'quiet']) {
    assert.ok(eco[key] > 0 && eco[key] <= 120, key);
  }
});

test('周月图表交替出现，旧图退出期间不叠加另一组数字', () => {
  for (const mode of ['natural', 'soft', 'eco', 'off']) {
    const { swap } = navigationMotion(mode, true);
    let previous = 0;
    for (let ms = 0; ms <= swap; ms++) {
      const opacity = chartEntrance(swap ? ms / swap : 1);
      if (swap && ms <= swap * chartExitShare) assert.equal(opacity, 0);
      assert.ok(opacity >= previous && opacity <= 1);
      previous = opacity;
    }
    assert.equal(previous, 1);
  }
});

test('层叠返回考虑屏宽、划动速度和反向取消，过拖不越界', () => {
  for (const w of [320, 360, 412, 600, 1200]) {
    assert.equal(backProgress(-18, w), 0);
    assert.equal(backProgress(w + 1, w), 1);
    assert.equal(finishBack(backProgress(0.31 * w, w), 60), false);
    assert.equal(finishBack(backProgress(0.33 * w, w), 0), true);
    assert.equal(finishBack(backProgress(0.5 * w, w), -620), false);
    assert.equal(finishBack(backProgress(0.08 * w, w), 950), true);
    assert.equal(finishBack(backProgress(0.02 * w, w), 950), false);
  }
  assert.equal(backProgress(0, 0), 0);
});

test('图鉴六行依次出现，最后一行在 350 毫秒内完成，静止模式内容始终可见', () => {
  for (const mode of ['natural', 'soft', 'eco', 'off']) {
    const { row, stagger } = navigationMotion(mode, true);
    assert.ok(row + 5 * stagger <= 350);
    for (let index = 0; index < 6; index++) {
      assert.equal(staggerProgress(index * stagger, index, row, stagger), row ? 0 : 1);
      let last = 0;
      for (let t = 0; t <= 350; t++) {
        const value = staggerProgress(t, index, row, stagger);
        assert.ok(value >= last && value <= 1);
        last = value;
      }
      assert.equal(last, 1);
    }
  }
});

test('系统减弱动态、静止设置始终优于省电与触摸反馈', () => {
  for (const option of ['natural', 'soft', 'off']) {
    for (const eco of [false, true]) assert.equal(effectiveMotion(option, true, eco), 'off');
  }
  assert.equal(effectiveMotion('off', false, true), 'off');
  assert.equal(effectiveMotion('soft', false, true), 'eco');
  assert.equal(fps('off', true, 1), 0);
});

test('省电模式不维持环境帧，静置后降帧，交互帧率有上限', () => {
  assert.equal(fps('eco', false, 0), 0);
  assert.equal(fps('eco', true, 50), 20);
  for (const mode of ['natural', 'soft']) {
    assert(fps(mode, false, 22) < fps(mode, false, 1));
    assert(fps(mode, true, 0) <= 30);
  }
});

test('四档里程碑按首次跨过的最高阈值播放，撤销和超量不再触发', () => {
  for (let i = 1; i <= 4; i++) {
    assert.equal(milestone(i * 25 - 1, i * 25, i - 1), i);
    assert.equal(milestone(i * 25 - 1, i * 25, i), 0);
    assert.equal(milestone(i * 25, i * 25 + 1, 0), 0);
  }
  assert.equal(milestone(5, 80, 0), 3);
  assert.equal(milestone(100, 125, 4), 0);
  assert.equal(milestone(24.9, 25, 0), 1);
});

test('长屏、短屏与平板使用同一插画坐标系', () => {
  for (const frame of [
    { width: 376.2, left: -8.4, top: 0 },
    { width: 412, left: 0, top: -43 },
    { width: 855, left: -12, top: -88 },
  ]) {
    const { left, top, scale } = sceneCoordinates(frame);
    assert(Math.abs(left + 180 * scale - (frame.left + frame.width * 0.5)) < 1e-7);
    assert(Math.abs(top + 349 * scale - (frame.top + (349 * frame.width) / 376.2)) < 1e-7);
  }
});

test('长时间划水时波纹队列最多保留最近八个落点', () => {
  const waves = [];
  for (let i = 0; i < 10000; i++)
    pushWave(waves, { x: i, y: 320, born: i, strength: 1, fast: false });
  assert.equal(waves.length, 8);
  assert.equal(waves[0].x, 9992);
});

test('水珠从按钮出发，越过顶点后落向水面，落叶落在开阔水域', () => {
  const a = { x: 180, y: 575 },
    b = { x: 149, y: 355 };
  assert.deepEqual(flight(0, a, b), a);
  assert(Math.abs(flight(1, a, b).x - b.x) < 1e-7);
  assert.equal(flight(1, a, b).y, b.y);
  assert(flight(0.96, a, b).y < b.y);
  for (let i = 0; i <= 100; i++) {
    const { x, y } = leafPath(1, i / 100);
    assert(x > 115 && x < 205 && y > 340 && y < 360);
  }
});

const { createFox, foxPart } = require('../.expo/logic-tests/utils/fox');

test('狐狸日夜分区与插画对应，水面不会被当成狐狸', () => {
  for (const [night, points] of [
    [
      false,
      [
        [512, 555],
        [564, 561],
        [549, 624],
        [759, 670],
        [683, 814],
      ],
    ],
    [
      true,
      [
        [544, 675],
        [657, 616],
        [617, 702],
        [768, 654],
        [578, 785],
      ],
    ],
  ]) {
    assert.deepEqual(
      points.map(([x, y]) => foxPart(night, x, y)),
      ['left', 'right', 'head', 'body', 'tail'],
    );
    assert.equal(foxPart(night, 442, 798), undefined);
  }
});

test('自然模式目标 30 帧，静置降帧，单次眨眼结束后放松', () => {
  assert.equal(fps('natural', false, 0), 30);
  assert.equal(fps('natural', true, 90), 30);
  assert.equal(fps('natural', false, 90), 8);
  const fox = createFox(false, 'natural', () => 0.5);
  assert.equal(fox.tick(8.49).lid, 0);
  fox.tick(8.5);
  assert(fox.tick(8.59).lid > 0.99);
  assert.equal(fox.tick(8.8).lid, 0);
  assert.equal(fox.active(9.2), false);
});

test('白天缓慢抚摸才眯眼，松手后恢复，快速滑动不会触发', () => {
  const fox = createFox(false, 'natural', () => 0.5);
  fox.touch('head', 0);
  fox.stroke(0.32, 12, 'head');
  const p = fox.tick(1);
  assert(p.lid > 0.9 && p.left < 0 && p.right > 0);
  assert(fox.tick(1.8).lid > 0.9);
  fox.release(1.8);
  assert.equal(fox.tick(2.9).lid, 0);
  fox.touch('head', 3);
  fox.stroke(3.12, 43, 'head');
  fox.stroke(3.7, 45, 'head');
  assert.equal(fox.tick(4.2).lid, 0);
});

test('双耳独立，尾尖迟于尾根，连点不积压动作', () => {
  const fox = createFox(false, 'natural');
  fox.touch('left', 0);
  assert(fox.tick(0.12).left > 0);
  assert.equal(fox.tick(0.12).right, 0);
  fox.release(0.13);
  assert.equal(fox.touch('right', 0.2), false);
  fox.release(0.25);
  assert.equal(fox.active(1), false);
  fox.touch('tail', 2);
  const p = fox.tick(2.1);
  assert(p.tail > 0 && p.tip === 0);
  assert(fox.tick(2.51).tip > 0.92);
  fox.release(2.6);
  assert.equal(fox.tick(4).tip, 0);
});

test('近岸与喝水可以引发观察，远岸及冷却中的水波无效，触摸可打断', () => {
  const fox = createFox(false, 'natural', () => 0.2);
  fox.water(0.1, 69, 350);
  assert.equal(fox.active(0.2), false);
  fox.water(0.3, 196, 330);
  assert(fox.tick(0.95).gaze > 0.8);
  fox.touch('tail', 1);
  fox.release(1.05);
  assert.equal(fox.tick(1.3).gaze, 0);
  fox.water(3, 192, 332);
  assert.equal(fox.active(3.5), false);
  fox.water(10, 0, 0, true);
  assert(fox.tick(10.7).gaze > 0.95);
});

test('夜间记水不惊醒，轻触偶尔浅醒，先动耳再睁眼，萤火虫只引起耳颤', () => {
  const fox = createFox(true, 'natural', () => 0.1);
  fox.water(0, 200, 319, true);
  assert.equal(fox.active(0.2), false);
  fox.touch('head', 1);
  fox.release(1.05);
  const p = fox.tick(1.2);
  assert(p.right > 0 && p.lid === 0);
  assert(fox.tick(2).lid > 0.95);
  assert.equal(fox.tick(3.3).lid, 0);
  fox.light(15, true);
  assert(fox.tick(15.26).left > 0);
  assert.equal(fox.tick(15.26).lid, 0);
  fox.light(16, false);
  assert.equal(fox.active(16.3), false);
  const asleep = createFox(true, 'natural', () => 0.8);
  asleep.touch('head', 1);
  assert.equal(asleep.tick(2).lid, 0);
});

test('静止与省电无自发呼吸、眨眼及萤火虫响应，省电保留主动触摸', () => {
  for (const mode of ['off', 'eco']) {
    const fox = createFox(true, mode, () => 0);
    for (let t = 0; t < 180; t += 0.2) {
      fox.light(t, true);
      assert(Object.values(fox.tick(t)).every((v) => v === 0));
    }
    fox.touch('right', 181);
    assert.equal(fox.tick(181.13).right !== 0, mode === 'eco');
  }
});

const { createDayFlight } = require('../.expo/logic-tests/utils/dayFlight');

test('日景黄蝶持续扇翅，先飞近再升高，狐狸先转耳再抬头追看', () => {
  const flight = createDayFlight('natural', () => 0.5);
  const fox = createFox(false, 'natural', () => 0.5);
  const samples = [];
  for (let i = 0; i <= 210; i++) {
    const t = i / 30;
    const f = flight.tick(t);
    samples.push({ ...fox.tick(t, f), ...f });
  }
  assert(Math.max(...samples.map((s) => s.beat)) - Math.min(...samples.map((s) => s.beat)) > 1.95);
  const ears = samples.findIndex((s) => s.left > 1);
  const head = samples.findIndex((s) => s.pitch > 1);
  assert(ears > 0 && head > ears);
  assert(samples[132].pitch > 7);
  assert(samples[132].y < samples[90].y - 50);
  assert.equal(samples[200].pitch, 0);
  assert.equal(samples[200].gaze, 0);
});

test('黄蝶命中跟随位置，连点不重置飞离轨迹，省电时只在点击后短暂出现', () => {
  const off = createDayFlight('off');
  assert.equal(off.tap(0, 439, 640), false);
  assert.equal(off.tick(1), undefined);
  const eco = createDayFlight('eco');
  assert.equal(eco.tick(10), undefined);
  assert.equal(eco.tap(10, 120, 400), false);
  assert(eco.tap(10, 439, 640));
  const p = eco.tick(10.65);
  assert(p.x < 390);
  assert(!eco.tap(10.7, 439, 640));
  assert(eco.tap(10.7, p.x, p.y));
  assert.equal(eco.tick(12.7), undefined);
  assert.equal(eco.active(12.7), false);
});

test('追蝶中触摸可平滑打断，松手后不补播，夜间不追蝶', () => {
  const day = createFox(false, 'natural', () => 0.5);
  const night = createFox(true, 'natural', () => 0.5);
  const cue = { attention: 1, y: 567 };
  day.tick(1, cue);
  const p = day.tick(2, cue);
  assert(p.pitch > 2);
  day.touch('tail', 2);
  assert.equal(day.tick(2, cue).pitch, p.pitch);
  day.release(2.05);
  assert.equal(day.tick(2.35, cue).pitch, 0);
  assert(day.tick(2.45, cue).tip > 0.8);
  assert.equal(day.tick(5, cue).pitch, 0);
  night.tick(1, cue);
  assert.equal(night.tick(2, cue).pitch, 0);
});

test('轻嗅、低头看水和蹭手的头部动作不同，均能恢复原位', () => {
  const fox = createFox(false, 'natural', () => 0.5);
  for (let i = 0; i <= 450; i++) fox.tick(i / 30);
  const sniff = fox.tick(15.55);
  assert(sniff.pitch > 3 && sniff.reach > 5);
  assert.equal(fox.tick(17.2).pitch, 0);
  fox.water(18, 190, 321);
  assert(fox.tick(18.8).pitch < -4);
  fox.touch('head', 20);
  fox.stroke(20.4, 12, 'head');
  const pet = fox.tick(21);
  assert(pet.pitch > 4 && pet.lid > 0.8);
  fox.release(21.1);
  assert.equal(fox.tick(23).pitch, 0);
});

const {
  createVisit,
  visitFrame,
  firefly,
  visitOpacity,
  wingFrame,
} = require('../.expo/logic-tests/utils/foxVisit');

test('day and night visits follow all twelve poses then settle at their original frame', () => {
  for (const dark of [true, false]) {
    const frames = dark ? 192 : 205;
    const indices = Array.from({ length: frames }, (_, i) => visitFrame(dark, (i + 0.1) / 30));
    assert.deepEqual(
      indices.filter((x, i) => x !== indices[i - 1]),
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
    );
    const visit = createVisit(dark, 'natural', () => 0);
    assert.equal(visit.tick(0.5, true), undefined);
    assert.equal(visit.tick(1, false), 0);
    visit.invite(2);
    assert.equal(visit.tick(3, false), 2);
    assert.equal(visit.tick(1 + frames / 30 + 0.001, false), undefined);
    assert.equal(visit.tick(40, false), undefined);
    assert.equal(visit.tick(dark ? 100 : 57, false), 0);
    assert.equal(visitOpacity(dark, 0), 0);
    assert.equal(visitOpacity(dark, 2), 1);
    assert.equal(visitOpacity(dark, frames / 30), 0);
  }
  assert.equal(firefly(0).alpha, 0);
  assert.equal(firefly(6.4).alpha, 0);
  assert.ok(firefly(3).y < firefly(1).y);
});

test('visitors stay disabled in eco and off, soft mode slows the take and accepts a later invitation', () => {
  for (const mode of ['eco', 'off']) {
    const v = createVisit(true, mode);
    v.invite(5);
    assert.equal(v.tick(5, false), undefined);
    assert.equal(v.tick(300, false), undefined);
  }
  const v = createVisit(false, 'soft');
  v.tick(1, false);
  assert.equal(v.tick(2, false), 0.82);
  assert.equal(v.tick(11, false), undefined);
  v.invite(12);
  assert.equal(v.tick(12, false), 0);
});

test('butterfly uses all wing poses and follows its visible tap target', () => {
  const flight = createDayFlight('natural', () => 0);
  const wing = new Set();
  for (let i = 0; i < 205; i++) wing.add(wingFrame(i / 30));
  assert.deepEqual([...wing].sort(), [0, 1, 2, 3]);
  const b = flight.tick(2.45, 2);
  assert.ok(b.y < 580);
  assert.equal(flight.tap(2.45, 439, 640), false);
  assert.equal(flight.tap(2.45, b.x, b.y), true);
  assert.ok(flight.tick(3.1, 2).x < b.x - 40);
});

const { createShoal, fishCount, links } = require('../.expo/logic-tests/utils/shoal');
const stillLake = { waves: [], drinks: [], finger: { x: 0, y: 0, held: false, start: 0 } };
test('鱼群随成长增加，夜间和轻柔模式控制数量，省帧与暂停恢复时保持连续', () => {
  assert.deepEqual(
    [
      fishCount(0, false, false),
      fishCount(3, false, false),
      fishCount(3, true, false),
      fishCount(3, false, true),
    ],
    [2, 5, 3, 2],
  );
  const swim = createShoal(3, false, false);
  for (let i = 0; i < 280; i++) {
    const fish = swim(i / 8, stillLake);
    for (const f of fish) {
      assert.ok(f.x >= 66 && f.x <= 303 && f.y >= 336 && f.y <= 518);
      assert.equal(f.spine.length, links + 1);
      assert.ok(f.spine.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
    }
  }
  const f = swim(35, stillLake)[0],
    { x, y } = f;
  swim(60, stillLake);
  assert.ok(Math.hypot(x - f.x, y - f.y) < 12);
});
test('轻触和喝水落点会惊动近处鱼群，长按波纹不重复惊鱼，悬停后靠近', () => {
  const wave = { x: 130, y: 454, born: 0, strength: 1, fast: false };
  const run = (input, frames) => {
    const swim = createShoal(0, false, false);
    for (let i = 0; i < frames; i++) swim(i / 30, input);
    return swim(frames / 30, input)[0];
  };
  const base = run(stillLake, 10);
  assert.ok(run({ ...stillLake, waves: [wave] }, 10).speed > base.speed + 25);
  assert.deepEqual(run({ ...stillLake, waves: [{ ...wave, strength: 0.48 }] }, 10), base);
  assert.deepEqual(run({ ...stillLake, drinks: [wave] }, 10), base);
  assert.ok(run({ ...stillLake, drinks: [wave] }, 30).speed > run(stillLake, 30).speed + 20);
  const finger = { held: true, x: 90, y: 386, start: 0 };
  const curious = run({ ...stillLake, finger }, 150);
  assert.ok(Math.hypot(curious.x - finger.x, curious.y - finger.y) < 45);
});

test('初始两条小鱼不会一起藏在石头后面，日夜各观察两分钟', () => {
  const { stones } = require('../.expo/logic-tests/utils/shoal');
  for (const night of [false, true]) {
    const swim = createShoal(0, night, false);
    for (let i = 0; i < 1200; i++) {
      const school = swim(i / 10, stillLake);
      const visible = school.some((fish) =>
        stones.every(([x, y, rx, ry]) => ((x - fish.x) / rx) ** 2 + ((y - fish.y) / ry) ** 2 >= 1),
      );
      assert.ok(visible);
    }
  }
});
