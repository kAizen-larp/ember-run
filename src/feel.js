// Jump-feel rules for Ember Run. No Phaser import: runs in the browser and under `node --test`.
// Target: 3.5-tile jump, 0.35 s to apex, 32 px tiles, 60 Hz.
// A plain projectile formula doesn't model apex hang, which adds height and float time, so the
// base arc is solved for 3.3 tiles in 0.28 s; with the hang it measures 3.50 tiles at 0.350 s
// (checked by test/feel.test.js).
// y points DOWN (negative velocity = up). Everything runs once per fixed 60 Hz physics tick.
(function (root) {
  const TICK = 60;
  const DT = 1 / TICK;

  const FEEL = {
    tick: TICK,
    runSpeed: 8 * 32,             // 8 tiles/s
    groundAccel: (8 * 32) / 0.07, // top speed in 0.07 s
    airMult: 0.65,                // air control, Celeste-like
    riseGravity: 2694,
    fallGravity: 2694 * 1.8,      // 1.8 x rise: snappy fall
    jumpVelocity: -754,
    jumpCut: 0.5,                 // release early = short hop
    apexHang: 0.5,                // half gravity near the top while held
    apexThreshold: 0.4 * 754,
    maxFall: 20 * 32,             // 640 px/s = 10.7 px per tick, under half a tile
    coyoteTicks: 6,               // 0.1 s after leaving a ledge
    bufferTicks: 7,               // 0.12 s before landing
  };

  const NEVER = -1e9;

  function createPlayer() {
    return { tick: 0, lastGround: NEVER, lastPress: NEVER, vx: 0, vy: 0, uncuttable: false };
  }

  // Springs and enemy stomps launch the player. A spring launch ignores the early-release cut
  // (holding jump shouldn't be needed to use a spring); a stomp keeps it so a held button
  // bounces higher. Both clear coyote and buffer so no free jump follows.
  function launch(p, velocity, { cuttable = true } = {}) {
    p.vy = velocity;
    p.lastGround = p.lastPress = NEVER;
    p.uncuttable = !cuttable;
  }

  // input: { dir: -1|0|1, pressed, held, released }  (pressed/released = edge this tick)
  // Returns { jumped } so the scene can fire feedback.
  function stepPlayer(p, input, onFloor, F = FEEL) {
    p.tick += 1;
    let jumped = false;

    if (onFloor && p.vy >= 0) p.lastGround = p.tick; // refresh only while standing, not rising
    if (input.pressed) p.lastPress = p.tick;
    if (p.vy >= 0) p.uncuttable = false;             // a launch ends at its apex

    // Horizontal: accelerate toward the target speed, weaker in the air.
    const target = input.dir * F.runSpeed;
    const accel = F.groundAccel * (onFloor ? 1 : F.airMult) * DT;
    p.vx = p.vx < target ? Math.min(p.vx + accel, target) : Math.max(p.vx - accel, target);

    // Buffer + coyote, consumed together so coyote can't give a second jump.
    if (p.tick - p.lastPress <= F.bufferTicks && p.tick - p.lastGround <= F.coyoteTicks) {
      p.vy = F.jumpVelocity;
      p.lastPress = p.lastGround = NEVER;
      jumped = true;
      if (!input.held) p.vy *= F.jumpCut; // buffered press already released: short hop
    } else if (input.released && p.vy < 0 && !p.uncuttable) {
      p.vy *= F.jumpCut;                  // variable height
    }

    let g = p.vy > 0 ? F.fallGravity : F.riseGravity;
    if ((input.held || p.uncuttable) && Math.abs(p.vy) < F.apexThreshold) g *= F.apexHang;
    p.vy = Math.min(p.vy + g * DT, F.maxFall);

    return { jumped };
  }

  // Launch speeds. Spring: v^2 / 2g = 1150^2 / (2 * 2694) = 245 px, about 7.7 tiles (a bit more
  // with apex hang), so springs reach ledges 5-7 tiles up. Stomp: about 2 tiles, 3 if held.
  const SPRING_VELOCITY = -1150;
  const STOMP_VELOCITY = -600;

  const api = { FEEL, TICK, DT, NEVER, SPRING_VELOCITY, STOMP_VELOCITY, createPlayer, stepPlayer, launch };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Feel = api;
})(typeof window !== 'undefined' ? window : globalThis);
