const test = require('node:test');
const assert = require('node:assert');
const Save = require('../src/save.js');
const Feel = require('../src/feel.js');

test('fresh save: only level 1 unlocked, default settings', () => {
  const s = Save.fresh();
  assert.equal(s.unlocked, 1);
  assert.deepEqual(s.settings, Save.DEFAULT_SETTINGS);
});

test('rating: 1 star to finish, +1 all embers, +1 under par', () => {
  assert.equal(Save.rate({ time: 99, embers: 3, total: 10, par: 60 }), 1);
  assert.equal(Save.rate({ time: 99, embers: 10, total: 10, par: 60 }), 2);
  assert.equal(Save.rate({ time: 50, embers: 10, total: 10, par: 60 }), 3);
});

test('record keeps the best of each stat and unlocks the next level', () => {
  let s = Save.fresh();
  let r = Save.record(s, 0, { time: 70, embers: 5, total: 10, par: 60 }, 3);
  assert.equal(r.newBest, true);
  assert.equal(r.save.unlocked, 2);
  r = Save.record(r.save, 0, { time: 80, embers: 10, total: 10, par: 60, secret: true }, 3);
  assert.equal(r.newBest, false);
  assert.equal(r.previousBest, 70);
  assert.deepEqual(r.save.levels['0'], { bestTime: 70, bestEmbers: 10, stars: 2, secret: true });
  r = Save.record(r.save, 2, { time: 10, embers: 0, total: 5, par: 60 }, 3);
  assert.equal(r.save.unlocked, 3, 'never unlocks past the last level');
});

test('migrate repairs damaged saves instead of crashing', () => {
  const s = Save.migrate({ unlocked: 'x', levels: { 0: { bestTime: 'bad', stars: 9 } }, settings: { music: 'loud', sfx: 0.2 } });
  assert.equal(s.unlocked, 1);
  assert.equal(s.levels['0'].bestTime, null);
  assert.equal(s.levels['0'].stars, 3);
  assert.equal(s.settings.music, Save.DEFAULT_SETTINGS.music);
  assert.equal(s.settings.sfx, 0.2);
});

test('store survives storage that throws', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const store = Save.createStore(broken);
  const s = store.load();
  s.unlocked = 2;
  store.save(s);
  assert.equal(store.load().unlocked, 2, 'falls back to memory');
});

test('formatTime', () => {
  assert.equal(Save.formatTime(75.5), '01:15.50');
  assert.equal(Save.formatTime(null), '--:--.--');
});

test('spring launch ignores the early-release cut; stomp keeps it', () => {
  const run = (cuttable) => {
    const p = Feel.createPlayer();
    Feel.launch(p, Feel.SPRING_VELOCITY, { cuttable });
    Feel.stepPlayer(p, { dir: 0, pressed: false, held: false, released: true }, false);
    return p.vy;
  };
  assert.ok(run(false) < Feel.SPRING_VELOCITY * 0.9, 'spring keeps its speed');
  assert.ok(run(true) > Feel.SPRING_VELOCITY * 0.6, 'stomp gets cut');
});

test('a launch blocks a coyote jump right after', () => {
  const p = Feel.createPlayer();
  Feel.stepPlayer(p, { dir: 0 }, true);
  Feel.launch(p, Feel.STOMP_VELOCITY);
  const before = p.vy;
  Feel.stepPlayer(p, { dir: 0, pressed: true, held: true }, false);
  assert.ok(p.vy > before, 'no second launch from coyote');
});
