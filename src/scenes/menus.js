/* global Phaser, LEVELS, Save, GameAudio, EmberRun, Menu, panel, label, readPad,
          makeSharedTextures, PALETTE, FONT, BODY_FONT, VIEW_W, VIEW_H, TILE */
// Title, level select, settings, pause and results. Screens follow the stack rule from the
// Screens work as a stack: an overlay pauses what's under it and only the top screen takes input.

function settingsItems(onBack) {
  const s = () => EmberRun.save.settings;
  const bar = (v) => '■'.repeat(Math.round(v * 10)) + '□'.repeat(10 - Math.round(v * 10));
  const vol = (key, d) => () => {
    s()[key] = Math.round(Math.min(1, Math.max(0, s()[key] + d)) * 10) / 10;
    GameAudio.setVolumes(s());
    EmberRun.persist();
  };
  const toggle = (key) => () => { s()[key] = !s()[key]; EmberRun.persist(); };
  return [
    { text: () => `Music  ${bar(s().music)}`, onLeft: vol('music', -0.1), onRight: vol('music', 0.1), onSelect: vol('music', 0.1) },
    { text: () => `Sound  ${bar(s().sfx)}`, onLeft: vol('sfx', -0.1), onRight: vol('sfx', 0.1), onSelect: vol('sfx', 0.1) },
    { text: () => `Screen shake  ${s().shake ? 'ON' : 'OFF'}`, onSelect: toggle('shake'), onLeft: toggle('shake'), onRight: toggle('shake') },
    { text: () => `Flashes  ${s().flashes ? 'ON' : 'OFF'}`, onSelect: toggle('flashes'), onLeft: toggle('flashes'), onRight: toggle('flashes') },
    { text: 'Back', onSelect: onBack },
  ];
}

// Animated backdrop shared by the title screens.
function titleBackdrop(scene) {
  const t = LEVELS[0].theme;
  const g = scene.add.graphics();
  g.fillGradientStyle(t.sky, t.sky, t.mid, t.mid, 1).fillRect(0, 0, VIEW_W, VIEW_H);
  const vx = VIEW_W * 0.74;
  const crater = scene.add.image(vx - 20, 236, 'glow-red').setScale(1.1, 0.7).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8);
  scene.tweens.add({ targets: crater, alpha: 0.45, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  // Flat-topped cone with a lit left flank and two thin lava rivulets.
  g.fillStyle(0x261f3f).fillPoints([{ x: vx - 330, y: VIEW_H }, { x: vx - 58, y: 236 }, { x: vx + 18, y: 236 }, { x: vx + 300, y: VIEW_H }], true);
  g.fillStyle(0x2f2750).fillPoints([{ x: vx - 330, y: VIEW_H }, { x: vx - 58, y: 236 }, { x: vx - 30, y: 236 }, { x: vx - 160, y: VIEW_H }], true);
  g.fillStyle(0xff6a2b).fillEllipse(vx - 20, 237, 76, 8);
  const rivulet = (pts, alpha) => { g.lineStyle(3, 0xff6a2b, alpha); g.strokePoints(pts.map(([x, y]) => ({ x: vx + x, y })), false); };
  rivulet([[-40, 238], [-48, 270], [-44, 300], [-58, 340]], 0.8);
  rivulet([[-6, 238], [2, 262], [-4, 290]], 0.5);
  g.fillStyle(t.mid).fillEllipse(180, VIEW_H + 40, 700, 260).fillEllipse(VIEW_W - 60, VIEW_H + 60, 600, 220);
  scene.add.particles(0, 0, 'dot', {
    x: { min: 0, max: VIEW_W }, y: VIEW_H + 10, lifespan: 7000, speedY: { min: -60, max: -20 },
    speedX: { min: -10, max: 10 }, scale: { start: 0.7, end: 0.1 }, alpha: { start: 0.9, end: 0 },
    tint: [PALETTE.ember, PALETTE.emberHot, 0xff5a3d], frequency: 90, blendMode: 'ADD',
  });
  scene.add.image(VIEW_W / 2, VIEW_H / 2, 'vignette');
}

class TitleScene extends Phaser.Scene {
  constructor() { super('title'); }

  create() {
    makeSharedTextures(this);
    titleBackdrop(this);
    GameAudio.stop();

    // Title: letters drop in one by one.
    const word = 'EMBER RUN';
    const letters = [];
    [...word].forEach((ch, i) => {
      const t = this.add.text(VIEW_W / 2 + (i - (word.length - 1) / 2) * 52, 120, ch, {
        fontFamily: FONT, fontSize: '68px', color: '#ff8a3d', stroke: '#1b1426', strokeThickness: 8,
      }).setOrigin(0.5).setAlpha(0).setY(70);
      letters.push(t);
      this.tweens.add({ targets: t, alpha: 1, y: 120, duration: 420, delay: 120 + i * 60, ease: 'Back.out' });
      this.tweens.add({ targets: t, y: 114, duration: 1400, delay: 900 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    });
    const glow = this.add.image(VIEW_W / 2, 125, 'glow').setScale(4.5, 1.2).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.22);
    this.children.moveBelow(glow, letters[0]);
    label(this, VIEW_W / 2, 182, 'a tiny ember on a long way home', 16, PALETTE.muted);

    // Mascot hopping beside the menu.
    const hero = this.add.image(VIEW_W / 2 - 230, 420, 'player').setOrigin(0.5, 1).setScale(2.2);
    const heroGlow = this.add.image(hero.x, hero.y - 30, 'glow').setScale(1.4).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
    this.mascot = [hero, heroGlow];
    this.tweens.add({ targets: hero, y: 380, scaleY: 2.5, scaleX: 2, duration: 320, yoyo: true, repeat: -1, repeatDelay: 600, ease: 'Quad.out' });

    this.started = false;
    this.prompt = label(this, VIEW_W / 2, 330, window.matchMedia('(pointer: coarse)').matches ? 'TAP TO START' : 'PRESS ANY KEY', 22, '#ffd35a', FONT);
    this.tweens.add({ targets: this.prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });
    const start = () => {
      if (this.started) return;
      this.started = true;
      GameAudio.init();
      GameAudio.setVolumes(EmberRun.save.settings);
      GameAudio.sfx('ui-ok');
      this.prompt.destroy();
      this.showMain();
    };
    this.input.keyboard.once('keydown', start);
    this.input.once('pointerdown', start);
    label(this, VIEW_W / 2, VIEW_H - 18, 'made with Phaser 4 · v1.0', 12, PALETTE.dim);
  }

  update() {
    if (this.menu) this.menu.update();
    if (!this.started) {
      const p = readPad(this);
      if (p && (p.a || p.start)) this.input.keyboard.emit('keydown', {});
    }
  }

  clearPanel(showMascot = false) {
    if (this.mascot) this.mascot.forEach((m) => m.setVisible(showMascot));
    if (this.menu) { this.menu.destroy(); this.menu = null; }
    if (this.layer) { this.layer.destroy(true); this.layer = null; }
    this.layer = this.add.container(0, 0);
  }

  showMain() {
    this.clearPanel(true);
    const save = EmberRun.save;
    const cont = Math.min(save.unlocked, LEVELS.length) - 1;
    const items = [
      { text: save.unlocked > 1 ? `Continue · Level ${cont + 1}` : 'Play', onSelect: () => this.startLevel(cont) },
      { text: 'Levels', onSelect: () => this.showLevels() },
      { text: 'Settings', onSelect: () => this.showSettings() },
    ];
    this.menu = new Menu(this, items, { x: VIEW_W / 2 + 40, y: 290, gap: 52, size: 26 });
    this.menu.nodes.forEach((n) => this.layer.add(n));
    this.layer.add(this.menu.marker);
  }

  showLevels() {
    this.clearPanel();
    this.layer.add(label(this, VIEW_W / 2, 238, 'CHOOSE A LEVEL', 20, PALETTE.ink, FONT));
    const save = EmberRun.save;
    const items = LEVELS.map((L, i) => ({ L, i, locked: i >= save.unlocked, onSelect: () => { if (i < save.unlocked) this.startLevel(i); } }));
    items.push({ back: true, onSelect: () => this.showMain() });
    this.menu = new Menu(this, items, {
      x: VIEW_W / 2, y: 360, gap: 230, horizontal: true, onBack: () => this.showMain(),
      render: (item, x, y) => (item.back ? this.backButton(x, y) : this.levelCard(item, x, y)),
    });
    this.menu.nodes.forEach((n) => this.layer.add(n));
  }

  levelCard({ L, i, locked }, x, y) {
    const rec = EmberRun.save.levels[String(i)];
    const c = this.add.container(x, y);
    const bg = this.add.graphics();
    const draw = (focused) => {
      bg.clear();
      bg.fillStyle(PALETTE.panel, 0.92).fillRoundedRect(-100, -95, 200, 190, 14);
      bg.lineStyle(focused ? 4 : 2, focused ? 0xffd35a : PALETTE.panelEdge).strokeRoundedRect(-100, -95, 200, 190, 14);
    };
    draw(false);
    c.add(bg);
    c.add(this.add.text(0, -70, `${i + 1}`, { fontFamily: FONT, fontSize: '30px', color: locked ? PALETTE.dim : '#ff8a3d' }).setOrigin(0.5));
    c.add(this.add.text(0, -36, locked ? 'Locked' : L.name, { fontFamily: FONT, fontSize: '15px', color: locked ? PALETTE.dim : PALETTE.ink }).setOrigin(0.5));
    if (!locked) {
      const stars = rec ? rec.stars : 0;
      c.add(this.add.text(0, -6, '★'.repeat(stars) + '☆'.repeat(3 - stars), { fontFamily: BODY_FONT, fontSize: '22px', color: '#ffd35a' }).setOrigin(0.5));
      const best = rec ? Save.formatTime(rec.bestTime) : '--:--.--';
      const embers = rec ? `${rec.bestEmbers}/${L.coins.length}` : `0/${L.coins.length}`;
      const lines = [`Best  ${best}`, `Embers  ${embers}`, `Par  ${Save.formatTime(L.par)}`];
      c.add(this.add.text(0, 44, lines.join('\n'), { fontFamily: BODY_FONT, fontSize: '13px', color: PALETTE.muted, align: 'center', lineSpacing: 4 }).setOrigin(0.5));
      if (rec && rec.secret) c.add(this.add.image(78, -74, 'star').setScale(0.55));
    } else {
      c.add(this.add.text(0, 20, 'Finish the level\nbefore it', { fontFamily: BODY_FONT, fontSize: '13px', color: PALETTE.dim, align: 'center' }).setOrigin(0.5));
    }
    c.setSize(200, 190);
    c.setFocus = (f) => { draw(f); c.setScale(f ? 1.05 : 1); };
    return c;
  }

  backButton(x, y) {
    const c = this.add.container(VIEW_W / 2, VIEW_H - 60);
    const t = this.add.text(0, 0, '◀ Back', { fontFamily: FONT, fontSize: '20px', color: PALETTE.ink }).setOrigin(0.5);
    c.add(t).setSize(140, 40);
    c.setFocus = (f) => t.setColor(f ? '#ffd35a' : PALETTE.ink);
    return c;
  }

  showSettings() {
    this.clearPanel();
    this.layer.add(panel(this, VIEW_W / 2, 350, 460, 300));
    this.layer.add(label(this, VIEW_W / 2, 232, 'SETTINGS', 20, PALETTE.ink, FONT));
    this.menu = new Menu(this, settingsItems(() => this.showMain()), { x: VIEW_W / 2, y: 280, gap: 44, size: 18, onBack: () => this.showMain() });
    this.menu.nodes.forEach((n) => this.layer.add(n));
    this.layer.add(this.menu.marker);
    this.layer.add(label(this, VIEW_W / 2, 488, '← → to change · Esc to go back', 13, PALETTE.dim));
  }

  startLevel(i) {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 13, 12, 22);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('play', { level: i }));
  }
}

class PauseScene extends Phaser.Scene {
  constructor() { super('pause'); }

  init(data) { this.levelIndex = data.level || 0; }

  create() {
    this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x0d0c16, 0.7).setOrigin(0).setInteractive(); // swallow clicks
    panel(this, VIEW_W / 2, VIEW_H / 2, 420, 320);
    label(this, VIEW_W / 2, VIEW_H / 2 - 120, 'PAUSED', 26, PALETTE.ink, FONT);
    GameAudio.duckMusic(0.35, 999);
    this.showMain();
  }

  showMain() {
    if (this.menu) this.menu.destroy();
    this.menu = new Menu(this, [
      { text: 'Resume', onSelect: () => this.resume() },
      { text: 'Restart level', onSelect: () => this.leave(() => this.scene.get('play').restart()) },
      { text: 'Settings', onSelect: () => this.showSettings() },
      { text: 'Quit to title', onSelect: () => this.leave(() => { this.scene.stop('play'); this.scene.start('title'); }) },
    ], { x: VIEW_W / 2, y: VIEW_H / 2 - 50, gap: 48, size: 22, onBack: () => this.resume() });
  }

  showSettings() {
    this.menu.destroy();
    this.menu = new Menu(this, settingsItems(() => this.showMain()), { x: VIEW_W / 2, y: VIEW_H / 2 - 70, gap: 38, size: 17, onBack: () => this.showMain() });
  }

  update() { if (this.menu) this.menu.update(); }

  resume() { this.leave(() => {}); }

  leave(then) {
    GameAudio.duckMusic(1, 0);
    this.scene.resume('play');
    then();
    this.scene.stop();
  }
}

class ResultsScene extends Phaser.Scene {
  constructor() { super('results'); }

  init(data) { this.data_ = data; }

  create() {
    const { level, result, stars, newBest, previousBest, deaths } = this.data_;
    const last = level === LEVELS.length - 1;
    this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x0d0c16, 0.6).setOrigin(0).setInteractive();
    const p = panel(this, VIEW_W / 2, VIEW_H / 2, 520, 400);
    p.setAlpha(0);
    this.tweens.add({ targets: p, alpha: 1, duration: 250 });

    label(this, VIEW_W / 2, 92, last ? 'YOU MADE IT HOME!' : 'LEVEL CLEAR!', 30, '#ffd35a', FONT);
    label(this, VIEW_W / 2, 128, LEVELS[level].name, 16, PALETTE.muted);

    // Stars pop in one at a time.
    for (let i = 0; i < 3; i++) {
      const s = this.add.image(VIEW_W / 2 + (i - 1) * 64, 186, 'star').setScale(0).setAlpha(i < stars ? 1 : 0.2);
      if (i >= stars) s.setTint(0x555066);
      this.tweens.add({ targets: s, scale: 1.6, duration: 300, delay: 300 + i * 220, ease: 'Back.out',
        onStart: () => { if (i < stars) GameAudio.sfx('coin'); } });
    }

    const rows = [
      ['Time', `${Save.formatTime(result.time)}${newBest ? '   NEW BEST' : previousBest !== null ? `   best ${Save.formatTime(previousBest)}` : ''}`],
      ['Embers', `${result.embers} / ${result.total}`],
      ['Par time', Save.formatTime(result.par)],
      ['Hidden star', result.secret ? 'Found!' : 'Not found'],
      ['Falls', `${deaths}`],
    ];
    rows.forEach(([k, v], i) => {
      const y = 238 + i * 26;
      this.add.text(VIEW_W / 2 - 180, y, k, { fontFamily: BODY_FONT, fontSize: '15px', color: PALETTE.muted });
      this.add.text(VIEW_W / 2 + 180, y, v, { fontFamily: BODY_FONT, fontSize: '15px', color: k === 'Time' && newBest ? '#ffd35a' : PALETTE.ink }).setOrigin(1, 0);
    });

    const items = [];
    if (!last) items.push({ text: 'Next level', onSelect: () => this.go('play', { level: level + 1 }) });
    items.push({ text: 'Retry', onSelect: () => this.go('play', { level }) });
    items.push({ text: last ? 'Back to title' : 'Level select', onSelect: () => this.go('title') });
    this.time.delayedCall(900, () => {
      this.menu = new Menu(this, items, { x: VIEW_W / 2, y: 400, gap: 150, size: 18, horizontal: true });
    });
    if (last) label(this, VIEW_W / 2, 446, 'Thanks for playing!', 14, PALETTE.muted);
  }

  update() { if (this.menu) this.menu.update(); }

  go(key, data) {
    this.scene.stop('play');
    this.scene.stop('hud');
    this.scene.start(key, data);
  }
}
