// Level checks: catch impossible jumps, buried items and soft-locks
// before a player does. Units are tiles; the ground surface is row 15.
const test = require('node:test');
const assert = require('node:assert');
const LEVELS = require('../src/levels.js');

const JUMP_UP = 4;      // a surface this many rows below an item is close enough to jump to it
const JUMP_ACROSS = 3;  // widest plain gap on the critical path
const SPRING_UP = 8;    // rows a spring can lift the player

function grid(L) {
  const solid = new Set();
  const put = (r, c) => solid.add(`${r},${c}`);
  for (const [a, b] of L.ground) for (let c = a; c < b; c++) { put(15, c); put(16, c); }
  for (const [r, a, b] of L.platforms) for (let c = a; c < b; c++) put(r, c);
  for (const [r0, c, r1] of L.walls) for (let r = r0; r < r1; r++) put(r, c);
  const isSolid = (r, c) => solid.has(`${r},${c}`);
  // Columns each mover's top surface can occupy at some point in its travel.
  const moverAt = (r, c) => L.movers.some((m) => {
    const rows = m.dy ? [m.row, m.row + m.dy] : [m.row];
    return r >= Math.min(...rows) && r <= Math.max(...rows) && c >= m.col && c < m.col + m.w + m.dx;
  });
  return { isSolid, isSurface: (r, c) => isSolid(r, c) || moverAt(r, c) };
}

for (const [i, L] of LEVELS.entries()) {
  const name = `level ${i + 1} (${L.name})`;
  const { isSolid, isSurface } = grid(L);
  const inBounds = ([r, c]) => r >= 0 && r < L.rows && c >= 0 && c < L.cols;
  const points = [
    ['start', L.start], ['goal', L.goal], ['star', L.star],
    ...L.coins.map((p) => ['coin', p]), ...L.springs.map((p) => ['spring', p]),
    ...L.checkpoints.map((p) => ['checkpoint', p]),
  ];

  test(`${name}: everything is inside the level and not buried in rock`, () => {
    for (const [what, p] of points) {
      assert.ok(inBounds(p), `${what} at ${p} is outside the level`);
      assert.ok(!isSolid(...p), `${what} at ${p} is inside a solid tile`);
    }
  });

  test(`${name}: start, goal, springs, checkpoints, spikes and enemies stand on solid ground`, () => {
    const standing = [['start', L.start], ['goal', L.goal], ...L.springs.map((p) => ['spring', p]),
      ...L.checkpoints.map((p) => ['checkpoint', p])];
    for (const [what, [r, c]] of standing) assert.ok(isSolid(r + 1, c), `${what} at ${[r, c]} floats`);
    for (const [r, a, b] of L.spikes) for (let c = a; c < b; c++) assert.ok(isSolid(r + 1, c), `spike at ${[r, c]} floats`);
    for (const e of L.enemies) {
      for (let c = e.from; c <= e.to; c++) assert.ok(isSolid(e.row + 1, c), `enemy path at col ${c} has no floor`);
    }
  });

  test(`${name}: every ember and the star can be reached`, () => {
    const reachable = ([r, c]) => {
      for (let dc = -JUMP_ACROSS; dc <= JUMP_ACROSS; dc++) {
        for (let s = r + 1; s <= r + JUMP_UP; s++) if (isSurface(s, c + dc)) return true;
      }
      return L.springs.some(([sr, sc]) => Math.abs(sc - c) <= 5 && sr - r <= SPRING_UP && sr >= r);
    };
    for (const [what, p] of [['star', L.star], ...L.coins.map((q) => ['coin', q])]) {
      assert.ok(reachable(p), `${what} at ${p} has no surface or spring close enough`);
    }
  });

  test(`${name}: pits wider than a jump have a platform or mover to cross on`, () => {
    const g = [...L.ground].sort((a, b) => a[0] - b[0]);
    for (let k = 1; k < g.length; k++) {
      const from = g[k - 1][1], to = g[k][0];
      if (to - from <= JUMP_ACROSS) continue;
      let col = from - 1, ok = true;
      while (col < to) { // walk across: each hop must land within JUMP_ACROSS + 1 columns
        let next = -1;
        for (let c = col + 1; c <= col + JUMP_ACROSS + 1 && c <= to; c++) {
          if (c === to) { next = c; break; }
          for (let r = 9; r <= 14; r++) if (isSurface(r, c)) next = c;
        }
        if (next < 0) { ok = false; break; }
        col = next;
      }
      assert.ok(ok, `pit from col ${from} to ${to} can't be crossed`);
    }
  });

  test(`${name}: checkpoints run left to right and the goal comes last`, () => {
    const cols = L.checkpoints.map(([, c]) => c);
    assert.deepEqual(cols, [...cols].sort((a, b) => a - b));
    assert.ok(L.goal[1] > Math.max(...cols, L.start[1]));
    assert.ok(L.par > 0 && L.coins.length >= 20, 'level has a par time and at least 20 embers');
  });
}

test('levels get longer as the game goes on', () => {
  for (let i = 1; i < LEVELS.length; i++) assert.ok(LEVELS[i].cols > LEVELS[i - 1].cols);
});
