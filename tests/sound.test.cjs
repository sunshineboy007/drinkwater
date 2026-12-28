const test = require('node:test');
const assert = require('node:assert/strict');
const { readSound, soundDefaults, soundMix, canHear } = require('../.expo/logic-tests/utils/sound');
test('sound is opt-in, malformed local preferences never enable it and gains are bounded', () => {
  assert.deepEqual(readSound('{'), soundDefaults);
  const p = readSound('{"enabled":"yes","effects":1,"rain":125,"volume":-20,"water":"full"}');
  assert.equal(p.enabled, false);
  assert.equal(p.effects, false);
  assert.equal(p.rain, 100);
  assert.equal(p.volume, 0);
  assert.equal(p.water, 80);
});
test('full-screen only, explicit audition, background and volume', () => {
  const p = { ...soundDefaults, enabled: true, fullOnly: true };
  assert.equal(canHear(soundDefaults, true, true, true, false), false);
  assert.equal(canHear(soundDefaults, true, false, false, true), true);
  assert.equal(canHear(p, true, true, false, false), false);
  assert.equal(canHear(p, true, false, true, false), true);
  assert.equal(canHear(p, false, true, true, true), false);
  assert.equal(canHear({ ...p, volume: 0 }, true, true, true, true), false);
});
test('soundscape follows time and rain, honors channel limits and mutes', () => {
  const scene = { phase: 'dawn', rain: 0, wind: -0.5, cloud: 0.8 };
  const mix = (p = {}, s = {}, eco = false) =>
    soundMix({ ...soundDefaults, ...p }, { ...scene, ...s }, eco, 0.1);
  assert.equal(mix().call, 'thrush');
  assert.equal(mix({}, { phase: 'day' }).call, 'cicada');
  assert.equal(mix({}, { phase: 'dusk' }).call, 'birds');
  assert.ok(mix({}, { phase: 'night' }).loops.crickets > 0);
  assert.equal(mix({}, { phase: 'night' }).call, undefined);
  assert.equal(mix({}, { rain: 0.85 }).call, 'drops');
  assert.ok(mix({}, { rain: 0.85 }).loops.stream < mix().loops.stream);
  assert.equal(mix({ rain: 0 }, { rain: 1 }).gain, 0);
  assert.equal(mix({ wildlife: 0 }).gain, 0);
  for (const phase of ['dawn', 'day', 'dusk', 'night'])
    for (const rain of [0, 0.1, 0.8, 1])
      for (const eco of [false, true]) {
        const { loops, call } = mix({}, { phase, rain }, eco);
        if (eco) assert.equal(call, undefined);
        assert.ok(Object.keys(loops).length <= (eco ? 2 : 3));
        assert.ok(Object.values(loops).every((v) => v > 0 && v <= 1));
        assert.deepEqual(
          mix({ water: 0, wind: 0, rain: 0, wildlife: 0 }, { phase, rain }, eco).loops,
          {},
        );
      }
});
