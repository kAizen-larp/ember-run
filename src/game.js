/* global Phaser, Feel, LEVEL */
// Ember Run: a one-level platformer built with Phaser 4.
//   phaser-core           one Game, Boot/Play/Hud scenes, registry for shared state
//   phaser-arcade-physics static merged ground bodies, colliders + overlaps registered once
//   platformer            feel.js: coyote, buffer, variable height, apex hang, fall cap
//   game-feel             trauma shake, hit-stop, squash/stretch, particles, tiers

const T = LEVEL.tile;
const WORLD_W = LEVEL.cols * T;
const WORLD_H = LEVEL.rows * T;
const VIEW_W = 960;
const VIEW_H = 540;
const DEBUG = new URLSearchParams(location.search).has('debug');

const COLORS = {
  sky: 0x14121f, hill: 0x1d1a2e, hillFar: 0x19172a,
  stone: 0x29253d, stoneDark: 0x211e33, moss: 0x7bd389, edge: 0x3b365a,
  ember: 0xff8a3d, emberHot: 0xffd35a, spike: 0xe8e4ff, danger: 0xff5a5f, flag: 0x7bd389,
};

// ---------- tiny synth (no audio files) ----------
const Sfx = {
  ctx: null,
  on: true,
  init() {
    if (this.ctx) return;
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.on = false; }
  },
  blip(freq, dur = 0.08, type = 'square', vol = 0.06, slide = 0) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  },
  jump() { this.blip(330, 0.11, 'square', 0.045, 260); },
  land() { this.blip(110, 0.07, 'triangle', 0.08, -40); },
  coin() { this.blip(880, 0.06, 'square', 0.04); setTimeout(() => this.blip(1320, 0.08, 'square', 0.035), 55); },
  check() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.blip(f, 0.1, 'triangle', 0.06), i * 70)); },
  die() { this.blip(220, 0.35, 'sawtooth', 0.07, -180); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.blip(f, 0.16, 'triangle', 0.07), i * 110)); },
};

// ---------- Boot: draw every texture in code ----------
class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  create() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    const tex = (key, w, h, draw) => { g.clear(); draw(g); g.generateTexture(key, w, h); };

    tex('tileTop', T, T, (d) => {
      d.fillStyle(COLORS.stone).fillRect(0, 0, T, T);
      d.fillStyle(COLORS.edge).fillRect(0, 0, T, 6);
      d.fillStyle(COLORS.moss).fillRect(0, 0, T, 3);
      d.fillStyle(COLORS.stoneDark).fillRect(4, 14, 9, 5).fillRect(19, 22, 8, 4);
    });
    tex('tileFill', T, T, (d) => {
      d.fillStyle(COLORS.stoneDark).fillRect(0, 0, T, T);
      d.fillStyle(COLORS.stone).fillRect(6, 8, 10, 5).fillRect(18, 20, 9, 5);
    });
    tex('spike', T, 14, (d) => {
      d.fillStyle(COLORS.spike);
      for (let i = 0; i < 4; i++) d.fillTriangle(i * 8, 14, i * 8 + 4, 0, i * 8 + 8, 14);
    });
    tex('player', 24, 30, (d) => {
      d.fillStyle(COLORS.ember).fillRoundedRect(0, 0, 24, 30, 7);
      d.fillStyle(COLORS.emberHot).fillRoundedRect(3, 3, 18, 9, 4);
      d.fillStyle(0x1b1426).fillRect(13, 13, 4, 6).fillRect(19, 13, 3, 6);
    });
    tex('coin', 14, 14, (d) => {
      d.fillStyle(COLORS.ember).fillCircle(7, 7, 7);
      d.fillStyle(COLORS.emberHot).fillCircle(6, 6, 4);
    });
    tex('flag', 20, 44, (d) => {
      d.fillStyle(0xbdb7d9).fillRect(0, 0, 3, 44);
      d.fillStyle(0xffffff).fillTriangle(3, 2, 20, 9, 3, 16);
    });
    tex('dot', 6, 6, (d) => { d.fillStyle(0xffffff).fillCircle(3, 3, 3); });
    tex('pixel', 2, 2, (d) => { d.fillStyle(0xffffff).fillRect(0, 0, 2, 2); });
    g.destroy();

    this.registry.set('shake', !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.scene.start('play');
  }
}

// ---------- Play ----------
class PlayScene extends Phaser.Scene {
  constructor() { super('play'); }

  init() {
    // Run state resets here (phaser-core: never in the constructor).
    this.state = Feel.createPlayer();
    this.dead = false;
    this.finished = false;
    this.startedAt = 0;
    this.trauma = 0;
    this.shakeT = 0;
    this.hitStopId = 0;
    this.pressLatch = false;
    this.releaseLatch = false;
    this.wasOnFloor = true;
    this.checkpoint = { x: LEVEL.start.col * T + T / 2, y: (LEVEL.start.row + 1) * T };
    this.registry.set('embers', 0);
    this.registry.set('total', LEVEL.coins.length);
    this.registry.set('time', 0);
    this.registry.set('result', null);
  }

  create() {
    this.cameras.main.setBackgroundColor(COLORS.sky);
    this.drawBackdrop();

    this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H + 200);
    this.physics.world.setBoundsCollision(true, true, true, false); // open bottom: pits kill

    this.buildLevel();
    this.buildPlayer();
    this.buildFx();

    // Register colliders and overlaps once (phaser-arcade-physics).
    this.physics.add.collider(this.player, this.solids);
    this.physics.add.overlap(this.player, this.coins, (_p, coin) => this.collect(coin));
    this.physics.add.overlap(this.player, this.hazards, () => this.die());
    this.physics.add.overlap(this.player, this.flags, (_p, flag) => this.reachCheckpoint(flag));
    this.physics.add.overlap(this.player, this.goal, () => this.win());

    // The controller runs on every fixed physics tick, not every render frame.
    this.physics.world.on('worldstep', this.tick, this);

    this.setupInput();

    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_W, WORLD_H);
    cam.startFollow(this.player, true, 0.14, 0.1);
    cam.setDeadzone(90, 70);

    if (!this.scene.isActive('hud')) this.scene.launch('hud');
    this.startedAt = this.time.now;
    // No manual 'worldstep' cleanup: Arcade destroys the world (and its listeners) on shutdown
    // and builds a fresh one on restart; touching this.physics.world here throws.
  }

  drawBackdrop() {
    const g = this.add.graphics().setScrollFactor(0.2, 0);
    const rand = new Phaser.Math.RandomDataGenerator(['ember']);
    for (let i = 0; i < 70; i++) {
      g.fillStyle(0xffffff, rand.realInRange(0.15, 0.6));
      g.fillCircle(rand.between(0, WORLD_W * 0.3 + VIEW_W), rand.between(10, 300), rand.realInRange(0.6, 1.6));
    }
    const hills = (factor, color, base, amp, step) => {
      const h = this.add.graphics().setScrollFactor(factor, 1);
      h.fillStyle(color);
      h.beginPath();
      h.moveTo(0, WORLD_H);
      for (let x = 0; x <= WORLD_W * factor + VIEW_W + step; x += step) {
        h.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin(x * 0.006 + factor * 9) * Math.cos(x * 0.0023)));
      }
      h.lineTo(WORLD_W * factor + VIEW_W + step, WORLD_H);
      h.closePath();
      h.fillPath();
    };
    hills(0.25, COLORS.hillFar, 360, 120, 40);
    hills(0.5, COLORS.hill, 430, 110, 32);
  }

  buildLevel() {
    this.solids = this.physics.add.staticGroup();
    this.hazards = this.physics.add.staticGroup();
    this.coins = this.physics.add.staticGroup();
    this.flags = this.physics.add.staticGroup();

    // One merged body per strip, so the player can't snag on tile seams (platformer gotcha).
    const solid = (col, row, wCols, hRows) => {
      const x = col * T, y = row * T, w = wCols * T, h = hRows * T;
      this.add.tileSprite(x, y, w, T, 'tileTop').setOrigin(0);
      if (hRows > 1) this.add.tileSprite(x, y + T, w, h - T, 'tileFill').setOrigin(0);
      const body = this.add.rectangle(x + w / 2, y + h / 2, w, h).setVisible(false);
      this.solids.add(body);
    };
    for (const [a, b] of LEVEL.ground) solid(a, 15, b - a, 2);
    for (const [row, a, b] of LEVEL.platforms) solid(a, row, b - a, 1);
    for (const [r0, col, r1] of LEVEL.walls) solid(col, r0, 1, r1 - r0);

    for (const [row, a, b] of LEVEL.spikes) {
      const x = a * T, w = (b - a) * T, y = (row + 1) * T;
      this.add.tileSprite(x, y - 14, w, 14, 'spike').setOrigin(0);
      const hit = this.add.rectangle(x + w / 2, y - 5, w - 8, 10).setVisible(false); // forgiving hitbox
      this.hazards.add(hit);
    }

    for (const [row, col] of LEVEL.coins) {
      const c = this.coins.create(col * T + T / 2, row * T + T / 2, 'coin');
      // Bob the art only; the static body stays put, which is fine for a pickup.
      this.tweens.add({ targets: c, y: c.y - 4, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: col * 40 });
    }

    for (const [row, col] of LEVEL.checkpoints) {
      const f = this.flags.create(col * T + T / 2, (row + 1) * T - 22, 'flag').setTint(0x8d87ad);
      f.reached = false;
    }

    const [gr, gc] = LEVEL.goal;
    this.goal = this.physics.add.staticImage(gc * T + T / 2, (gr + 1) * T - 22, 'flag').setTint(COLORS.emberHot).setScale(1.4);
    this.goal.refreshBody();
    this.tweens.add({ targets: this.goal, angle: { from: -3, to: 3 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  buildPlayer() {
    // Physics body (invisible) + a visual sprite pivoting at the feet, so squash/stretch
    // never touches collision (game-feel: juice is visual-only).
    this.player = this.physics.add.image(this.checkpoint.x, this.checkpoint.y - 15, 'pixel').setVisible(false);
    this.player.body.setSize(20, 28);
    this.player.body.setAllowGravity(false);
    this.player.setCollideWorldBounds(true);
    this.look = this.add.image(this.player.x, this.player.y, 'player').setOrigin(0.5, 1).setDepth(5);
    this.facing = 1;
  }

  buildFx() {
    this.dust = this.add.particles(0, 0, 'dot', {
      speed: { min: 30, max: 110 }, angle: { min: 200, max: 340 }, lifespan: 320,
      scale: { start: 0.9, end: 0 }, alpha: { start: 0.7, end: 0 }, tint: 0xcfc8ef, emitting: false,
    }).setDepth(4);
    this.sparks = this.add.particles(0, 0, 'dot', {
      speed: { min: 60, max: 260 }, lifespan: 520, gravityY: 500,
      scale: { start: 1, end: 0 }, tint: [COLORS.ember, COLORS.emberHot, 0xffffff], emitting: false,
    }).setDepth(6);
  }

  setupInput() {
    const kb = this.input.keyboard;
    this.keys = kb.addKeys('LEFT,RIGHT,UP,A,D,W,Z,SPACE,R,M');
    kb.addCapture('SPACE,UP,DOWN,LEFT,RIGHT');
    const jumpCodes = new Set(['Space', 'ArrowUp', 'KeyW', 'KeyZ']);
    // Latch edges from DOM events so a press and release between two ticks still counts.
    kb.on('keydown', (e) => {
      Sfx.init();
      if (jumpCodes.has(e.code) && !e.repeat) this.pressLatch = true;
      if (e.code === 'KeyR') this.scene.restart();
      if (e.code === 'KeyM') this.registry.set('shake', !this.registry.get('shake'));
    });
    kb.on('keyup', (e) => { if (jumpCodes.has(e.code)) this.releaseLatch = true; });

    // On-screen buttons (src/shell.js) feed the same latches as the keyboard.
    this.pad = window.TouchPad || { left: false, right: false, jump: false };
    this.pad.onJumpDown = () => { Sfx.init(); this.pressLatch = true; };
    this.pad.onJumpUp = () => { this.releaseLatch = true; };
  }

  jumpHeld() {
    const k = this.keys;
    return k.SPACE.isDown || k.UP.isDown || k.W.isDown || k.Z.isDown || this.pad.jump;
  }

  // One fixed 60 Hz physics tick.
  tick() {
    if (this.dead || this.finished) { this.pressLatch = this.releaseLatch = false; return; }
    const body = this.player.body;
    const k = this.keys;
    const onFloor = body.blocked.down;

    // Collisions zero the axis that hit something (wall, floor, ceiling).
    this.state.vx = body.velocity.x;
    const fallingSpeed = this.state.vy;
    this.state.vy = body.velocity.y;

    if (onFloor && !this.wasOnFloor) this.landed(fallingSpeed);
    this.wasOnFloor = onFloor;

    const held = this.jumpHeld();
    const input = {
      dir: ((k.RIGHT.isDown || k.D.isDown || this.pad.right) ? 1 : 0) - ((k.LEFT.isDown || k.A.isDown || this.pad.left) ? 1 : 0),
      pressed: this.pressLatch,
      held,
      released: this.releaseLatch && !held,
    };
    this.pressLatch = this.releaseLatch = false;
    if (input.dir) this.facing = input.dir;

    const { jumped } = Feel.stepPlayer(this.state, input, onFloor);
    body.setVelocity(this.state.vx, this.state.vy);
    if (jumped) this.jumped();

    if (this.player.y > WORLD_H + 40) this.die();
  }

  update(_time, delta) {
    // Visual follows the body every render frame.
    const b = this.player.body;
    this.look.setPosition(b.center.x, b.bottom);
    this.look.setFlipX(this.facing < 0);

    if (!this.dead && !this.finished) this.registry.set('time', (this.time.now - this.startedAt) / 1000);
    this.updateShake(delta);
  }

  // ---------- juice (game-feel) ----------
  addTrauma(amount) { this.trauma = Math.min(1, this.trauma + amount); }

  updateShake(delta) {
    // Hit-stop pauses physics only, so the scene's frame delta keeps running and the shake
    // keeps decaying through the freeze instead of sticking off-centre.
    const realDt = delta / 1000;
    const cam = this.cameras.main;
    if (this.trauma <= 0) { if (cam.x || cam.y) cam.setPosition(0, 0); return; }
    this.trauma = Math.max(0, this.trauma - 1.4 * realDt);
    const s = this.registry.get('shake') ? this.trauma * this.trauma : 0;
    this.shakeT += realDt * 30;
    // Summed sines, not per-frame random: smooth, never a buzz. Moves the viewport only.
    cam.setPosition(Math.round(12 * s * Math.sin(this.shakeT * 1.7)), Math.round(8 * s * Math.sin(this.shakeT * 2.3)));
  }

  hitStop(ms) {
    const id = ++this.hitStopId;
    this.physics.pause();
    setTimeout(() => { if (id === this.hitStopId && this.scene.isActive()) this.physics.resume(); }, ms); // real time
  }

  pop(sx, sy, ms = 180) {
    this.tweens.killTweensOf(this.look); // a retrigger must not fight the previous tween
    this.look.setScale(sx, sy);
    this.tweens.add({ targets: this.look, scaleX: 1, scaleY: 1, duration: ms, ease: 'Back.out' });
  }

  jumped() {
    this.pop(0.72, 1.3);
    this.dust.explode(5, this.player.body.center.x, this.player.body.bottom);
    Sfx.jump();
  }

  landed(speed) {
    const b = this.player.body;
    if (speed > 560) {                       // medium tier: a real drop
      this.pop(1.38, 0.66, 220);
      this.dust.explode(10, b.center.x, b.bottom);
      this.addTrauma(0.3);
      Sfx.land();
    } else if (speed > 150) {                // small tier: an ordinary hop
      this.pop(1.18, 0.84);
      this.dust.explode(4, b.center.x, b.bottom);
    }
  }

  collect(coin) {
    coin.disableBody(true, true);
    this.sparks.explode(8, coin.x, coin.y);
    this.addTrauma(0.12);
    this.registry.inc('embers', 1);
    Sfx.coin();
  }

  reachCheckpoint(flag) {
    if (flag.reached) return;
    flag.reached = true;
    flag.setTint(COLORS.flag);
    this.checkpoint = { x: flag.x, y: flag.y + 22 };
    this.tweens.add({ targets: flag, scaleY: { from: 0.4, to: 1 }, duration: 260, ease: 'Back.out' });
    this.dust.explode(12, flag.x, flag.y + 22);
    this.scene.get('hud').events.emit('message', 'Checkpoint', 1200);
    Sfx.check();
  }

  die() {
    if (this.dead || this.finished) return;
    this.dead = true;
    const b = this.player.body;
    // Large tier: big shake, short hit-stop, one flash, a burst.
    this.addTrauma(0.85);
    this.hitStop(110);
    this.cameras.main.flash(140, 255, 90, 95);
    this.sparks.explode(28, b.center.x, b.center.y);
    this.look.setVisible(false);
    Sfx.die();
    this.time.delayedCall(650, () => this.respawn());
  }

  respawn() {
    this.state = Feel.createPlayer();
    this.player.body.reset(this.checkpoint.x, this.checkpoint.y - 15);
    this.look.setVisible(true);
    this.pop(0.6, 1.4, 260);
    this.wasOnFloor = false;
    this.dead = false;
  }

  win() {
    if (this.finished) return;
    this.finished = true;
    this.player.body.setVelocity(0, 0);
    const t = this.registry.get('time');
    this.registry.set('result', { time: t, embers: this.registry.get('embers'), total: LEVEL.coins.length });
    this.sparks.explode(40, this.goal.x, this.goal.y - 10);
    this.addTrauma(0.35);
    this.pop(0.7, 1.35, 300);
    Sfx.win();
  }
}

// ---------- HUD (parallel scene; reacts to registry events) ----------
class HudScene extends Phaser.Scene {
  constructor() { super('hud'); }

  create() {
    const font = { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '18px', color: '#f4f1ff' };
    this.emberText = this.add.text(20, 16, '', font);
    this.timeText = this.add.text(VIEW_W - 20, 16, '', font).setOrigin(1, 0);
    this.hint = this.add.text(VIEW_W / 2, 20,
      window.TouchPad && window.matchMedia('(pointer: coarse)').matches
        ? 'Hold JUMP for a higher jump'
        : 'Arrows move · Space jump (hold = higher) · R restart · M shake',
      { ...font, fontSize: '13px', color: '#b8b2d6' }).setOrigin(0.5, 0);
    this.msg = this.add.text(VIEW_W / 2, 120, '', { ...font, fontSize: '28px', align: 'center' }).setOrigin(0.5).setAlpha(0);

    const reg = this.registry;
    const onData = (_p, key, value) => {
      if (key === 'embers') this.setEmbers(value, true);
      if (key === 'time') this.timeText.setText(`${value.toFixed(1)} s`);
      if (key === 'shake') this.flash(value ? 'Screen shake on' : 'Screen shake off', 1000);
      if (key === 'result' && value) {
        this.flash(`You made it!\n${value.time.toFixed(1)} s  ·  ${value.embers}/${value.total} embers\nPress R to run again`, 0);
      }
    };
    reg.events.on('changedata', onData);
    this.events.on('message', (text, ms) => this.flash(text, ms));
    this.scene.get('play').events.on('shutdown', () => this.flash('', 1));
    this.events.once('shutdown', () => reg.events.off('changedata', onData));
    this.setEmbers(reg.get('embers') || 0, false);
  }

  setEmbers(n, pop) {
    this.emberText.setText(`◆ ${n} / ${this.registry.get('total')}`);
    if (n > 0 && this.hint.alpha === 1) this.tweens.add({ targets: this.hint, alpha: 0, duration: 600, delay: 1500 });
    if (!pop) return;
    this.tweens.killTweensOf(this.emberText);
    this.emberText.setScale(1.35);
    this.tweens.add({ targets: this.emberText, scale: 1, duration: 220, ease: 'Back.out' });
  }

  flash(text, ms) {
    this.tweens.killTweensOf(this.msg);
    this.msg.setText(text).setAlpha(text ? 1 : 0).setScale(text ? 0.8 : 1);
    if (!text) return;
    this.tweens.add({ targets: this.msg, scale: 1, duration: 260, ease: 'Back.out' });
    if (ms > 0) this.tweens.add({ targets: this.msg, alpha: 0, delay: ms, duration: 400 });
  }
}

// ---------- boot ----------
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: '#14121f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 }, debug: DEBUG } },
  scene: [BootScene, PlayScene, HudScene],
});
Object.assign(window, { game });
