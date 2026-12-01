// node --test test/   (no dependencies)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { FEEL, DT, createPlayer, stepPlayer } = require('../src/feel.js');

// Tiny flat-ground world: floor at y = 0, y grows downward, ledge at x = 0 when `ledge` is set.
function makeWorld({ ledge = false } = {}) {
  const p = createPlayer();
  const w = { p, x: -100, y: 0, onFloor: true, jumps: 0 };
  w.tick = (input) => {
    const { jumped } = stepPlayer(p, { dir: 0, pressed: false, held: false, released: false, ...input }, w.onFloor);
    if (jumped) w.jumps += 1;
    w.x += p.vx * DT;
    w.y += p.vy * DT;
    const floorHere = !ledge || w.x < 0;
    if (floorHere && w.y >= 0) { w.y = 0; p.vy = 0; w.onFloor = true; } else w.onFloor = false;
  };
  return w;
}

function fullJump(record) {
  const w = makeWorld();
  w.tick({});                                   // settle on the floor
  const rows = [[0, w.y]];                     // standing position on the tick the jump fires
  let t = 0, minY = 0, apexTick = 0, n = 1;
  w.tick({ pressed: true, held: true });       // jump fires on this tick
  rows.push([DT, w.y]);
  while (!w.onFloor && n < 200) {
    n += 1; t = n * DT;
    w.tick({ held: true });
    rows.push([t, w.y]);
    if (w.y < minY) { minY = w.y; apexTick = n; }
  }
  if (record) fs.writeFileSync(record, 't,y\n' + rows.map((r) => r.join(',')).join('\n') + '\n');
  return { apexTiles: -minY / 32, apexTime: apexTick * DT, jumps: w.jumps };
}

test('full jump reaches about 3.5 tiles and lands', () => {
  const r = fullJump(path.join(__dirname, 'jump.csv'));
  assert.ok(r.apexTiles > 3.2 && r.apexTiles < 3.9, `apex ${r.apexTiles.toFixed(2)} tiles`);
  assert.equal(r.jumps, 1);
});

test('tap gives a short hop (15-60% of full)', () => {
  const full = fullJump().apexTiles;
  const w = makeWorld();
  w.tick({});
  w.tick({ pressed: true, held: true });
  w.tick({ released: true });
  let minY = 0;
  for (let i = 0; i < 120 && !w.onFloor; i++) { w.tick({}); minY = Math.min(minY, w.y); }
  const ratio = (-minY / 32) / full;
  assert.ok(ratio > 0.15 && ratio < 0.6, `tap ratio ${ratio.toFixed(2)}`);
});

test('press 1 tick before landing is buffered', () => {
  const w = makeWorld();
  w.tick({}); w.tick({ pressed: true, held: true });
  let pressedAt = -1;
  for (let i = 0; i < 200 && w.jumps < 2; i++) {
    // press once the player is falling and about to land (within one tick of the floor)
    const nearFloor = w.p.vy > 0 && w.y + w.p.vy * DT >= -1 && pressedAt < 0;
    if (nearFloor) pressedAt = i;
    w.tick({ pressed: nearFloor, held: true });
  }
  assert.equal(w.jumps, 2, 'second jump fired from the buffer');
});

test('buffered press released before landing gives a short hop, not a full jump', () => {
  const w = makeWorld();
  w.tick({}); w.tick({ pressed: true, held: true });
  for (let i = 0; i < 200 && !(w.p.vy > 0 && w.y + w.p.vy * DT >= -40); i++) w.tick({ held: true });
  w.tick({ pressed: true, held: true });
  w.tick({ released: true });
  let landed = false, minY = 0;
  for (let i = 0; i < 400 && w.jumps < 2; i++) w.tick({});
  for (let i = 0; i < 120 && !landed; i++) { w.tick({}); minY = Math.min(minY, w.y); landed = w.onFloor; }
  assert.equal(w.jumps, 2);
  assert.ok(-minY / 32 < 2, `buffered tap height ${(-minY / 32).toFixed(2)} tiles`);
});

test('coyote: jump works 6 ticks after walking off a ledge, not 7', () => {
  for (const [late, expect] of [[FEEL.coyoteTicks, 1], [FEEL.coyoteTicks + 1, 0]]) {
    const w = makeWorld({ ledge: true });
    w.x = -1; w.p.vx = 300;                       // running right, about to leave the ledge
    let offTicks = -1, i = 0;
    while (w.jumps === 0 && i++ < 60) {
      if (!w.onFloor && offTicks < 0) offTicks = 0;
      if (offTicks >= 0) offTicks += 1;
      w.tick({ dir: 1, pressed: offTicks === late, held: offTicks === late });
      if (offTicks > late + 2) break;
    }
    assert.equal(w.jumps, expect, `pressed ${late} ticks after leaving the ledge`);
  }
});

test('no double jump from the coyote window', () => {
  const w = makeWorld();
  w.tick({});
  w.tick({ pressed: true, held: true });
  w.tick({ pressed: true, held: true });          // mash again on the next tick
  w.tick({ pressed: true, held: true });
  assert.equal(w.jumps, 1);
});

test('fall speed stays under half a tile per tick (no tunnelling)', () => {
  assert.ok(FEEL.maxFall * DT < 16);
});
