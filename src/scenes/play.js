/* global Phaser, Feel, LEVELS, Save, GameAudio, EmberRun, TILE, PALETTE, readPad,
          makeSharedTextures, makeLevelTextures */
// The level itself. What each part handles:
//   phaser-arcade-physics  merged static ground, immovable movers, colliders/overlaps once
//   platformer             Feel.stepPlayer on every fixed 60 Hz tick; springs and stomps
//   game-ai                enemy FSM (patrol / alert / dead), 10 Hz perception, hysteresis
//   camera-systems         deadzone + look-ahead, exponential smoothing, clamped to the level
//   game-feel              trauma shake, hit-stop, squash/stretch, particles, feedback tiers
const VIEW_W = 960;
const VIEW_H = 540;

class PlayScene extends Phaser.Scene {
  constructor() { super('play'); }

  init(data) {
    this.levelIndex = data && Number.isInteger(data.level) ? data.level : 0;
    this.L = LEVELS[this.levelIndex];
    this.W = this.L.cols * TILE;
    this.H = this.L.rows * TILE;
    this.state = Feel.createPlayer();
    this.dead = false;
    this.finished = false;
    this.elapsed = 0;
    this.trauma = 0;
    this.shakeT = 0;
    this.hitStopId = 0;
    this.pressLatch = false;
    this.releaseLatch = false;
    this.prevPadJump = false;
    this.wasOnFloor = true;
    this.riding = null;
    this.tickCount = 0;
    this.facing = 1;
    this.lookX = 0;
    this.deaths = 0;
    const [sr, sc] = this.L.start;
    this.checkpoint = { x: sc * TILE + TILE / 2, y: (sr + 1) * TILE };
    this.registry.set('embers', 0);
    this.registry.set('total', this.L.coins.length);
    this.registry.set('star', false);
    this.registry.set('time', 0);
  }

  create() {
    makeSharedTextures(this);
    makeLevelTextures(this, this.levelIndex, this.L.theme);

    this.drawBackdrop();
    this.physics.world.setBounds(0, 0, this.W, this.H + 200);
    this.physics.world.setBoundsCollision(true, true, true, false); // open bottom: lava kills

    this.buildTerrain();
    this.buildLava();
    this.buildMovers();
    this.buildPickups();
    this.buildEnemies();
    this.buildPlayer();
    this.buildFx();

    // Colliders and overlaps, registered once (phaser-arcade-physics).
    this.physics.add.collider(this.player, this.solids);
    this.physics.add.collider(this.player, this.movers, (p, m) => {
      if (p.body.touching.down && m.body.touching.up) this.riding = m;
    });
    this.physics.add.overlap(this.player, this.coins, (_p, c) => this.collect(c));
    this.physics.add.overlap(this.player, this.hazards, () => this.die());
    this.physics.add.overlap(this.player, this.springs, (_p, s) => this.bounceSpring(s));
    this.physics.add.overlap(this.player, this.enemies, (_p, e) => this.touchEnemy(e));
    this.physics.add.overlap(this.player, this.flags, (_p, f) => this.reachCheckpoint(f));
    this.physics.add.overlap(this.player, this.goal, () => this.win());
    if (this.starItem) this.physics.add.overlap(this.player, this.starItem, () => this.collectStar());

    this.physics.world.on('worldstep', this.tick, this);
    this.setupInput();

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.W, this.H);
    cam.setBackgroundColor(this.L.theme.sky);
    this.focus = { x: this.player.x, y: this.player.y - 40 };
    cam.centerOn(this.focus.x, this.focus.y);
    cam.fadeIn(350, 13, 12, 22);

    this.vignette = this.add.image(VIEW_W / 2, VIEW_H / 2, 'vignette').setScrollFactor(0).setDepth(50);

    this.scene.launch('hud', { level: this.levelIndex });
    this.scene.bringToTop('hud');
    GameAudio.play(this.L.song);
    this.events.once('shutdown', () => { this.scene.stop('hud'); });
  }

  // ---------- world building ----------
  drawBackdrop() {
    const t = this.L.theme;
    this.add.image(0, 0, `sky-${this.levelIndex}`).setOrigin(0).setScrollFactor(0).setDisplaySize(VIEW_W, VIEW_H).setDepth(-20);
    const rand = new Phaser.Math.RandomDataGenerator([this.L.name]);
    const stars = this.add.graphics().setScrollFactor(0.05, 0).setDepth(-19);
    for (let i = 0; i < 90; i++) {
      stars.fillStyle(0xffffff, rand.realInRange(0.1, 0.5));
      stars.fillCircle(rand.between(0, VIEW_W * 1.5), rand.between(0, 260), rand.realInRange(0.5, 1.4));
    }
    // Volcano on the horizon with a glowing crater.
    const vx = VIEW_W * 0.7, vy = 330;
    const volcano = this.add.graphics().setScrollFactor(0.08, 0.3).setDepth(-18);
    this.add.image(vx - 20, vy - 146, 'glow-red').setScrollFactor(0.08, 0.3).setDepth(-18).setScale(1, 0.6).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.65);
    volcano.fillStyle(t.mid).fillPoints([{ x: vx - 270, y: 440 }, { x: vx - 54, y: vy - 148 }, { x: vx + 10, y: vy - 148 }, { x: vx + 260, y: 440 }], true);
    volcano.fillStyle(t.glow).fillEllipse(vx - 22, vy - 147, 62, 6);
    volcano.lineStyle(2, t.glow, 0.75).strokePoints([{ x: vx - 36, y: vy - 146 }, { x: vx - 42, y: vy - 118 }, { x: vx - 38, y: vy - 96 }, { x: vx - 50, y: vy - 64 }], false);
    volcano.lineStyle(2, t.glow, 0.45).strokePoints([{ x: vx - 8, y: vy - 146 }, { x: vx - 2, y: vy - 126 }, { x: vx - 8, y: vy - 104 }], false);
    const hills = (factor, color, base, amp, step, depth) => {
      const h = this.add.graphics().setScrollFactor(factor, 0.5).setDepth(depth);
      h.fillStyle(color);
      h.beginPath();
      const span = this.W * factor + VIEW_W + step;
      h.moveTo(0, this.H + 200);
      for (let x = 0; x <= span; x += step) {
        h.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin(x * 0.0061 + factor * 9) * Math.cos(x * 0.0023 + depth)));
      }
      h.lineTo(span, this.H + 200);
      h.closePath();
      h.fillPath();
    };
    hills(0.2, t.far, 390, 120, 40, -17);
    hills(0.4, t.mid, 450, 110, 32, -16);
    // Drifting ash and sparks in front of the hills.
    this.add.particles(0, 0, 'dot', {
      x: { min: 0, max: VIEW_W }, y: VIEW_H + 10, lifespan: 9000, speedY: { min: -30, max: -12 },
      speedX: { min: -8, max: 8 }, scale: { start: 0.5, end: 0.1 }, alpha: { start: 0.7, end: 0 },
      tint: [PALETTE.ember, PALETTE.emberHot, 0xff5a3d], frequency: 220, blendMode: 'ADD',
    }).setScrollFactor(0).setDepth(-15);
  }

  buildTerrain() {
    const i = this.levelIndex;
    this.solids = this.physics.add.staticGroup();
    const solid = (col, row, wCols, hRows) => {
      const x = col * TILE, y = row * TILE, w = wCols * TILE, h = hRows * TILE;
      this.add.tileSprite(x, y, w, TILE, `tile-top-${i}`).setOrigin(0);
      if (hRows > 1) this.add.tileSprite(x, y + TILE, w, h - TILE, `tile-fill-${i}`).setOrigin(0);
      // One merged body per strip, so the player never snags on tile seams.
      this.solids.add(this.add.rectangle(x + w / 2, y + h / 2, w, h).setVisible(false));
    };
    for (const [a, b] of this.L.ground) solid(a, 15, b - a, 3);
    for (const [row, a, b] of this.L.platforms) solid(a, row, b - a, 1);
    for (const [r0, col, r1] of this.L.walls) solid(col, r0, 1, r1 - r0);

    this.hazards = this.physics.add.staticGroup();
    for (const [row, a, b] of this.L.spikes) {
      const x = a * TILE, w = (b - a) * TILE, y = (row + 1) * TILE;
      this.add.tileSprite(x, y - 14, w, 14, 'spike').setOrigin(0);
      this.hazards.add(this.add.rectangle(x + w / 2, y - 5, w - 8, 10).setVisible(false)); // forgiving hitbox
    }
  }

  buildLava() {
    const g = [...this.L.ground].sort((a, b) => a[0] - b[0]);
    const pits = [];
    for (let k = 1; k < g.length; k++) pits.push([g[k - 1][1], g[k][0]]);
    for (const [a, b] of pits) {
      const x = a * TILE, w = (b - a) * TILE, y = 15.5 * TILE;
      const lava = this.add.tileSprite(x, y, w, 24, `lava-${this.levelIndex}`).setOrigin(0).setDepth(2);
      this.add.rectangle(x, y + 24, w, this.H, 0x8f1a12).setOrigin(0).setDepth(2);
      this.tweens.add({ targets: lava, tilePositionX: 64, duration: 2600, repeat: -1 });
      const glow = this.add.image(x + w / 2, y + 4, 'glow-red').setDisplaySize(w + 140, 180).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55).setDepth(1);
      this.tweens.add({ targets: glow, alpha: 0.3, duration: 900 + a * 7, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
  }

  buildMovers() {
    this.movers = this.physics.add.group({ allowGravity: false, immovable: true });
    for (const m of this.L.movers) {
      const s = this.add.tileSprite(m.col * TILE, m.row * TILE, m.w * TILE, TILE, `mover-${this.levelIndex}`).setOrigin(0).setDepth(3);
      this.movers.add(s);
      s.body.setAllowGravity(false).setImmovable(true);
      s.body.pushable = false;
      s.spec = m;
      s.home = { x: s.x, y: s.y };
    }
  }

  buildPickups() {
    this.coins = this.physics.add.staticGroup();
    for (const [row, col] of this.L.coins) {
      const x = col * TILE + TILE / 2, y = row * TILE + TILE / 2;
      this.add.image(x, y, 'glow').setScale(0.35).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setDepth(3).setName(`g${row}-${col}`);
      const c = this.coins.create(x, y, 'coin').setDepth(4);
      c.glowName = `g${row}-${col}`;
      // Bob the art only; the static body stays put, which is fine for a pickup.
      this.tweens.add({ targets: c, y: y - 4, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: col * 40 });
    }

    if (this.L.star) {
      const [row, col] = this.L.star;
      const x = col * TILE + TILE / 2, y = row * TILE + TILE / 2;
      this.starGlow = this.add.image(x, y, 'glow-hot').setScale(1.6).setBlendMode(Phaser.BlendModes.ADD).setDepth(3);
      this.starItem = this.physics.add.staticImage(x, y, 'star').setDepth(4);
      this.tweens.add({ targets: this.starItem, angle: 360, duration: 5000, repeat: -1 });
      this.tweens.add({ targets: this.starGlow, scale: 2.1, alpha: 0.6, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }

    this.springs = this.physics.add.staticGroup();
    for (const [row, col] of this.L.springs) {
      const s = this.springs.create(col * TILE + TILE / 2, (row + 1) * TILE - 13, 'spring').setDepth(4);
      s.body.setSize(26, 14).setOffset(3, 12);
    }

    this.flags = this.physics.add.staticGroup();
    for (const [row, col] of this.L.checkpoints) {
      const f = this.flags.create(col * TILE + TILE / 2, (row + 1) * TILE - 23, 'flag').setTint(0x8d87ad).setDepth(4);
      f.reached = false;
    }
    const [gr, gc] = this.L.goal;
    const gx = gc * TILE + TILE / 2, gy = (gr + 1) * TILE - 32;
    this.add.image(gx, gy, 'glow-hot').setScale(2.2).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.6).setDepth(3);
    this.goal = this.physics.add.staticImage(gx, gy, 'flag').setTint(PALETTE.emberHot).setScale(1.4).setDepth(4);
    this.goal.refreshBody();
    this.tweens.add({ targets: this.goal, angle: { from: -3, to: 3 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  buildEnemies() {
    this.enemies = this.physics.add.group({ allowGravity: false, immovable: true });
    for (const spec of this.L.enemies) {
      const e = this.enemies.create(spec.from * TILE + TILE / 2, (spec.row + 1) * TILE - 14, 'snuff').setDepth(5);
      e.body.setAllowGravity(false).setSize(24, 22).setOffset(3, 5);
      e.ai = { state: 'patrol', dir: 1, minX: spec.from * TILE + TILE / 2, maxX: spec.to * TILE + TILE / 2, sensed: false };
      this.tweens.add({ targets: e, scaleY: 0.9, scaleX: 1.08, duration: 360, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: spec.from * 13 });
    }
  }

  buildPlayer() {
    // Invisible physics body + a visual sprite pivoting at the feet: juice never touches collision.
    this.player = this.physics.add.image(this.checkpoint.x, this.checkpoint.y - 15, 'pixel').setVisible(false);
    this.player.body.setSize(20, 28).setAllowGravity(false);
    this.player.setCollideWorldBounds(true);
    this.playerGlow = this.add.image(this.player.x, this.player.y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55).setDepth(5);
    this.look = this.add.image(this.player.x, this.player.y, 'player').setOrigin(0.5, 1).setDepth(6);
    // Blink now and then.
    this.time.addEvent({ delay: 2600, loop: true, callback: () => {
      if (this.dead) return;
      this.look.setTexture('player-blink');
      this.time.delayedCall(110, () => this.look.setTexture('player'));
    } });
  }

  buildFx() {
    this.dust = this.add.particles(0, 0, 'dot', {
      speed: { min: 30, max: 110 }, angle: { min: 200, max: 340 }, lifespan: 340,
      scale: { start: 0.9, end: 0 }, alpha: { start: 0.7, end: 0 }, tint: 0xcfc8ef, emitting: false,
    }).setDepth(7);
    this.sparks = this.add.particles(0, 0, 'dot', {
      speed: { min: 60, max: 280 }, lifespan: 560, gravityY: 500,
      scale: { start: 1, end: 0 }, tint: [PALETTE.ember, PALETTE.emberHot, 0xffffff], emitting: false, blendMode: 'ADD',
    }).setDepth(8);
    this.smoke = this.add.particles(0, 0, 'dot', {
      speed: { min: 40, max: 150 }, lifespan: 600, scale: { start: 1.6, end: 0 },
      alpha: { start: 0.6, end: 0 }, tint: [0x6b6488, 0x4a4560], emitting: false,
    }).setDepth(8);
    // Ember trail while moving fast or in the air.
    this.trail = this.add.particles(0, 0, 'dot', {
      lifespan: 300, speed: { min: 5, max: 25 }, scale: { start: 0.6, end: 0 }, alpha: { start: 0.8, end: 0 },
      tint: [PALETTE.ember, PALETTE.emberHot], frequency: 35, blendMode: 'ADD', emitting: false,
    }).setDepth(5);
  }

  // ---------- input ----------
  setupInput() {
    const kb = this.input.keyboard;
    this.keys = kb.addKeys('LEFT,RIGHT,UP,A,D,W,Z,SPACE,R,P,ESC');
    kb.addCapture('SPACE,UP,DOWN,LEFT,RIGHT');
    const jumpCodes = new Set(['Space', 'ArrowUp', 'KeyW', 'KeyZ']);
    // Latch edges from DOM events so a press and release between two ticks still counts.
    this.keyDown = (e) => {
      GameAudio.init();
      if (jumpCodes.has(e.code) && !e.repeat) this.pressLatch = true;
      if (e.code === 'KeyR' && !this.finished) this.restart();
      if ((e.code === 'Escape' || e.code === 'KeyP') && !this.finished) this.openPause();
    };
    this.keyUp = (e) => { if (jumpCodes.has(e.code)) this.releaseLatch = true; };
    kb.on('keydown', this.keyDown);
    kb.on('keyup', this.keyUp);
    this.pad = window.TouchPad || { left: false, right: false, jump: false };
    this.pad.onJumpDown = () => { GameAudio.init(); this.pressLatch = true; };
    this.pad.onJumpUp = () => { this.releaseLatch = true; };
    this.pad.onPause = () => this.openPause();
    this.events.once('shutdown', () => { kb.off('keydown', this.keyDown); kb.off('keyup', this.keyUp); });
  }

  openPause() {
    if (this.dead || this.finished || !this.scene.isActive()) return;
    GameAudio.sfx('ui-back');
    this.scene.pause();
    this.scene.launch('pause', { level: this.levelIndex });
  }

  restart() { this.scene.restart({ level: this.levelIndex }); }

  readInput() {
    const k = this.keys, p = this.pad, gp = readPad(this) || {};
    const padJump = !!gp.a;
    if (padJump && !this.prevPadJump) this.pressLatch = true;
    if (!padJump && this.prevPadJump) this.releaseLatch = true;
    if (gp.start && !this.prevPadStart) this.openPause();
    this.prevPadJump = padJump;
    this.prevPadStart = !!gp.start;
    const held = k.SPACE.isDown || k.UP.isDown || k.W.isDown || k.Z.isDown || p.jump || padJump;
    const right = k.RIGHT.isDown || k.D.isDown || p.right || gp.right;
    const left = k.LEFT.isDown || k.A.isDown || p.left || gp.left;
    const input = { dir: (right ? 1 : 0) - (left ? 1 : 0), pressed: this.pressLatch, held, released: this.releaseLatch && !held };
    this.pressLatch = this.releaseLatch = false;
    return input;
  }

  // ---------- one fixed 60 Hz physics tick ----------
  tick() {
    this.tickCount += 1;
    this.moveMovers();
    this.thinkEnemies();
    if (this.dead || this.finished) { this.pressLatch = this.releaseLatch = false; return; }

    const body = this.player.body;
    // Ride a moving platform: carry the player by the distance it moved this step.
    if (this.riding) {
      body.x += this.riding.body.deltaX();
      body.y += Math.max(0, this.riding.body.deltaY());
    }
    const onFloor = body.blocked.down || (body.touching.down && !!this.riding);
    this.riding = null;

    this.state.vx = body.velocity.x;
    const fallSpeed = this.state.vy;
    this.state.vy = body.velocity.y;
    if (onFloor && !this.wasOnFloor) this.landed(fallSpeed);
    this.wasOnFloor = onFloor;

    const input = this.readInput();
    if (input.dir) this.facing = input.dir;
    const { jumped } = Feel.stepPlayer(this.state, input, onFloor);
    body.setVelocity(this.state.vx, this.state.vy);
    if (jumped) this.jumped();

    if (this.player.y > this.H + 40) this.die();
  }

  moveMovers() {
    const t = this.tickCount / Feel.TICK;
    for (const s of this.movers.getChildren()) {
      const m = s.spec, w = (2 * Math.PI) / m.period;
      // x(t) = home + d * (1 - cos wt) / 2, so velocity = d * w * sin(wt) / 2.
      const tx = s.home.x + m.dx * TILE * (1 - Math.cos(w * t)) / 2;
      const ty = s.home.y + m.dy * TILE * (1 - Math.cos(w * t)) / 2;
      // Steer toward the exact curve so rounding never drifts.
      s.body.setVelocity((tx - s.body.x) * Feel.TICK, (ty - s.body.y) * Feel.TICK);
    }
  }

  // game-ai: perception at 10 Hz writes facts; the state machine reads them every tick.
  thinkEnemies() {
    const sense = this.tickCount % 6 === 0;
    for (const e of this.enemies.getChildren()) {
      const ai = e.ai;
      if (ai.state === 'dead' || !e.active) continue;
      if (sense) {
        const dx = this.player.x - e.x;
        const sameLevel = Math.abs(this.player.body.bottom - e.body.bottom) < 48;
        const near = Math.abs(dx) < (ai.state === 'alert' ? 230 : 150); // hysteresis: harder to lose than to notice
        ai.sensed = !this.dead && sameLevel && near;
        ai.dx = dx;
      }
      if (ai.state === 'patrol' && ai.sensed) {
        ai.state = 'alert';
        e.setTexture('snuff-alert');
        this.tweens.add({ targets: e, y: e.y - 8, duration: 120, yoyo: true });
      } else if (ai.state === 'alert' && !ai.sensed) {
        ai.state = 'patrol';
        e.setTexture('snuff');
      }
      let speed = 55;
      if (ai.state === 'alert') { ai.dir = Math.sign(ai.dx) || ai.dir; speed = 105; }
      if (e.x <= ai.minX) ai.dir = ai.state === 'alert' ? Math.max(0, ai.dir) : 1;
      if (e.x >= ai.maxX) ai.dir = ai.state === 'alert' ? Math.min(0, ai.dir) : -1;
      if (e.x < ai.minX - 1) e.x = ai.minX;
      if (e.x > ai.maxX + 1) e.x = ai.maxX;
      e.body.setVelocityX(ai.dir * speed);
      e.setFlipX(ai.dir < 0);
    }
  }

  update(_time, delta) {
    const b = this.player.body;
    this.look.setPosition(b.center.x, b.bottom).setFlipX(this.facing < 0);
    // Lean into the run.
    this.look.rotation = Phaser.Math.Linear(this.look.rotation, (this.state.vx / Feel.FEEL.runSpeed) * 0.08, 0.2);
    this.playerGlow.setPosition(b.center.x, b.center.y).setVisible(!this.dead);
    const moving = Math.abs(this.state.vx) > 180 || !b.blocked.down;
    this.trail.emitting = moving && !this.dead && !this.finished;
    this.trail.setPosition(b.center.x, b.center.y + 6);

    if (!this.dead && !this.finished) {
      this.elapsed += delta / 1000;
      this.registry.set('time', this.elapsed);
    }
    this.updateCamera(delta / 1000);
    this.updateShake(delta / 1000);
  }

  // camera-systems: deadzone + eased look-ahead, exponential smoothing (frame-rate independent).
  updateCamera(dt) {
    const cam = this.cameras.main;
    const b = this.player.body;
    const goalLook = Math.abs(this.state.vx) > 40 ? Math.sign(this.state.vx) * 110 : this.lookX * 0.98;
    this.lookX += (goalLook - this.lookX) * (1 - Math.exp(-2.5 * dt));
    const tx = b.center.x + this.lookX;
    // Vertical: follow when standing, or when the player leaves a band around the focus.
    let ty = this.focus.y;
    const py = b.center.y - 40;
    if (b.blocked.down || b.touching.down || Math.abs(py - this.focus.y) > 90) ty = py;
    this.focus.x += (tx - this.focus.x) * (1 - Math.exp(-7 * dt));
    this.focus.y += (ty - this.focus.y) * (1 - Math.exp(-4 * dt));
    cam.centerOn(this.focus.x, this.focus.y);
  }

  // ---------- game feel ----------
  addTrauma(amount) { this.trauma = Math.min(1, this.trauma + amount); }

  updateShake(dt) {
    // Hit-stop pauses physics only, so this delta keeps running and the shake keeps decaying.
    const cam = this.cameras.main;
    if (this.trauma <= 0) { if (cam.x || cam.y) cam.setPosition(0, 0); return; }
    this.trauma = Math.max(0, this.trauma - 1.4 * dt);
    const s = EmberRun.save.settings.shake ? this.trauma * this.trauma : 0;
    this.shakeT += dt * 30;
    // Summed sines, not per-frame random: smooth, never a buzz. Moves the viewport only.
    cam.setPosition(Math.round(12 * s * Math.sin(this.shakeT * 1.7)), Math.round(8 * s * Math.sin(this.shakeT * 2.3)));
  }

  hitStop(ms) {
    const id = ++this.hitStopId;
    this.physics.pause();
    setTimeout(() => { if (id === this.hitStopId && this.sys.isActive()) this.physics.resume(); }, ms);
  }

  flash(r, g, b) {
    if (EmberRun.save.settings.flashes) this.cameras.main.flash(140, r, g, b);
  }

  pop(sx, sy, ms = 180) {
    this.tweens.killTweensOf(this.look); // a retrigger must not fight the previous tween
    this.look.setScale(sx, sy);
    this.tweens.add({ targets: this.look, scaleX: 1, scaleY: 1, duration: ms, ease: 'Back.out' });
  }

  jumped() {
    this.pop(0.72, 1.3);
    this.dust.explode(5, this.player.body.center.x, this.player.body.bottom);
    GameAudio.sfx('jump');
  }

  landed(speed) {
    const b = this.player.body;
    if (speed > 560) {                       // medium tier: a real drop
      this.pop(1.38, 0.66, 220);
      this.dust.explode(10, b.center.x, b.bottom);
      this.addTrauma(0.3);
      GameAudio.sfx('land');
    } else if (speed > 150) {                // small tier: an ordinary hop
      this.pop(1.18, 0.84);
      this.dust.explode(4, b.center.x, b.bottom);
    }
  }

  collect(coin) {
    coin.disableBody(true, true);
    const glow = this.children.getByName(coin.glowName);
    if (glow) glow.destroy();
    this.sparks.explode(8, coin.x, coin.y);
    this.addTrauma(0.1);
    this.registry.inc('embers', 1);
    GameAudio.sfx('coin');
  }

  collectStar() {
    if (this.registry.get('star')) return;
    this.registry.set('star', true);
    this.sparks.explode(30, this.starItem.x, this.starItem.y);
    this.starItem.disableBody(true, true);
    this.tweens.add({ targets: this.starGlow, scale: 5, alpha: 0, duration: 500, onComplete: () => this.starGlow.destroy() });
    this.addTrauma(0.35);
    this.scene.get('hud').events.emit('message', 'Hidden star found!', 1400);
    GameAudio.sfx('star');
  }

  bounceSpring(s) {
    if (this.dead || this.state.vy < -100 || this.player.body.bottom > s.body.top + 16) return;
    Feel.launch(this.state, Feel.SPRING_VELOCITY, { cuttable: false });
    this.player.body.setVelocityY(this.state.vy);
    s.setTexture('spring-up');
    this.time.delayedCall(160, () => s.setTexture('spring'));
    this.pop(0.6, 1.45, 260);
    this.dust.explode(8, s.x, s.y - 4);
    this.addTrauma(0.2);
    GameAudio.sfx('spring');
  }

  touchEnemy(e) {
    if (this.dead || this.finished || e.ai.state === 'dead') return;
    const b = this.player.body;
    const stomp = this.state.vy > 0 && b.bottom <= e.body.top + 14;
    if (!stomp) { this.die(); return; }
    // Medium tier: a satisfying stomp.
    e.ai.state = 'dead';
    e.body.enable = false;
    this.tweens.killTweensOf(e);
    this.tweens.add({ targets: e, scaleY: 0.2, scaleX: 1.5, alpha: 0, duration: 220, onComplete: () => e.destroy() });
    this.smoke.explode(14, e.x, e.y);
    Feel.launch(this.state, Feel.STOMP_VELOCITY, { cuttable: true });
    b.setVelocityY(this.state.vy);
    this.pop(0.75, 1.3);
    this.addTrauma(0.35);
    this.hitStop(50);
    GameAudio.sfx('stomp');
  }

  reachCheckpoint(flag) {
    if (flag.reached) return;
    flag.reached = true;
    flag.setTint(PALETTE.good);
    this.checkpoint = { x: flag.x, y: flag.y + 23 };
    this.tweens.add({ targets: flag, scaleY: { from: 0.4, to: 1 }, duration: 260, ease: 'Back.out' });
    this.dust.explode(12, flag.x, flag.y + 22);
    this.scene.get('hud').events.emit('message', 'Checkpoint', 1100);
    GameAudio.sfx('check');
  }

  die() {
    if (this.dead || this.finished) return;
    this.dead = true;
    this.deaths += 1;
    const b = this.player.body;
    // Large tier: big shake, short hit-stop, one flash, a burst.
    this.addTrauma(0.85);
    this.hitStop(110);
    this.flash(255, 90, 95);
    this.sparks.explode(30, b.center.x, b.center.y);
    this.look.setVisible(false);
    this.trail.emitting = false;
    GameAudio.sfx('die');
    this.time.delayedCall(650, () => this.respawn());
  }

  respawn() {
    this.state = Feel.createPlayer();
    this.player.body.reset(this.checkpoint.x, this.checkpoint.y - 15);
    this.focus.x = this.player.x;
    this.look.setVisible(true);
    this.pop(0.6, 1.4, 260);
    this.wasOnFloor = false;
    this.dead = false;
  }

  win() {
    if (this.finished || this.dead) return;
    this.finished = true;
    this.player.body.setVelocity(0, 0);
    this.state.vx = this.state.vy = 0;
    this.sparks.explode(50, this.goal.x, this.goal.y - 10);
    this.addTrauma(0.35);
    this.pop(0.7, 1.35, 300);
    GameAudio.sfx('win');

    const result = {
      time: this.elapsed, embers: this.registry.get('embers'), total: this.L.coins.length,
      par: this.L.par, secret: this.registry.get('star'),
    };
    const r = Save.record(EmberRun.save, this.levelIndex, result, LEVELS.length);
    EmberRun.save = r.save;
    EmberRun.persist();
    this.time.delayedCall(700, () => {
      this.scene.pause();
      this.scene.launch('results', { level: this.levelIndex, result, stars: r.stars, newBest: r.newBest, previousBest: r.previousBest, deaths: this.deaths });
    });
  }
}
