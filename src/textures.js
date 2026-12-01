/* global Phaser */
// Every texture in Ember Run is drawn here in code: no image files.
// Shared textures are made once in BootScene; per-level tiles are tinted from the level theme.
const TILE = 32;
const PALETTE = {
  ink: '#f4f1ff', muted: '#b8b2d6', dim: '#7d77a0',
  ember: 0xff8a3d, emberHot: 0xffd35a, white: 0xffffff, danger: 0xff5a5f, good: 0x7bd389,
  panel: 0x15121f, panelEdge: 0x3b365a,
};
const FONT = '"Silkscreen", ui-monospace, Consolas, monospace';
const BODY_FONT = '"Space Mono", ui-monospace, Consolas, monospace';

function drawTexture(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

// Soft radial glow made with a 2D canvas gradient (Graphics has no gradients).
function glowTexture(scene, key, size, rgb, alpha = 1) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, size, size);
  const ctx = tex.getContext();
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  g.addColorStop(0.35, `rgba(${rgb}, ${alpha * 0.45})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  tex.refresh();
}

function gradientTexture(scene, key, w, h, stops) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  const ctx = tex.getContext();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  tex.refresh();
}

function hex(n) { return `#${n.toString(16).padStart(6, '0')}`; }

function makeSharedTextures(scene) {
  // Player: an ember spirit. Two frames: eyes open and blinking.
  const player = (blink) => (d) => {
    d.fillStyle(PALETTE.ember).fillRoundedRect(0, 2, 24, 28, 8);
    d.fillStyle(0xff6a2b).fillRoundedRect(0, 18, 24, 12, { tl: 0, tr: 0, bl: 8, br: 8 });
    d.fillStyle(PALETTE.emberHot).fillRoundedRect(4, 5, 16, 8, 4);
    d.fillStyle(PALETTE.emberHot).fillTriangle(6, 3, 10, -4, 13, 3).fillTriangle(12, 3, 17, -2, 19, 4);
    d.fillStyle(0x1b1426);
    if (blink) d.fillRect(12, 16, 5, 2).fillRect(18, 16, 4, 2);
    else d.fillRoundedRect(12, 13, 5, 7, 2).fillRoundedRect(18, 13, 4, 7, 2);
  };
  drawTexture(scene, 'player', 24, 30, player(false));
  drawTexture(scene, 'player-blink', 24, 30, player(true));

  // Snuff: a smoke blob enemy. Calm and alert frames.
  const snuff = (alert) => (d) => {
    d.fillStyle(alert ? 0x6b4a73 : 0x4a4560).fillEllipse(15, 15, 30, 26);
    d.fillStyle(alert ? 0x8b6293 : 0x5f5a7a).fillEllipse(12, 10, 16, 10);
    d.fillStyle(0xffffff).fillCircle(10, 14, 4).fillCircle(20, 14, 4);
    d.fillStyle(alert ? PALETTE.danger : 0x1b1426).fillCircle(alert ? 11 : 10, 15, 2).fillCircle(alert ? 21 : 20, 15, 2);
    if (alert) d.fillStyle(0x1b1426).fillTriangle(5, 8, 14, 11, 6, 11).fillTriangle(25, 8, 16, 11, 24, 11);
  };
  drawTexture(scene, 'snuff', 30, 28, snuff(false));
  drawTexture(scene, 'snuff-alert', 30, 28, snuff(true));

  drawTexture(scene, 'coin', 14, 14, (d) => {
    d.fillStyle(PALETTE.ember).fillCircle(7, 7, 7);
    d.fillStyle(PALETTE.emberHot).fillCircle(6, 6, 4);
    d.fillStyle(0xffffff).fillCircle(5, 4, 1.5);
  });
  drawTexture(scene, 'star', 30, 30, (d) => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 6.5 : 14, a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push({ x: 15 + r * Math.cos(a), y: 15 + r * Math.sin(a) });
    }
    d.fillStyle(PALETTE.emberHot).fillPoints(pts, true);
    d.fillStyle(0xffffff).fillCircle(12, 11, 2.5);
  });
  drawTexture(scene, 'spike', TILE, 14, (d) => {
    for (let i = 0; i < 4; i++) {
      d.fillStyle(0xe8e4ff).fillTriangle(i * 8, 14, i * 8 + 4, 0, i * 8 + 8, 14);
      d.fillStyle(0x9d97c0).fillTriangle(i * 8 + 4, 0, i * 8 + 8, 14, i * 8 + 5, 14);
    }
  });
  const spring = (up) => (d) => {
    d.fillStyle(0x3b365a).fillRoundedRect(2, 18, 28, 8, 3);
    d.lineStyle(3, 0xbdb7d9);
    const top = up ? 0 : 10;
    for (let i = 0; i < 3; i++) d.lineBetween(8, 18 - i * ((18 - top) / 3), 24, 18 - (i + 0.5) * ((18 - top) / 3));
    d.fillStyle(PALETTE.good).fillRoundedRect(0, top, 32, 6, 3);
  };
  drawTexture(scene, 'spring', TILE, 26, spring(false));
  drawTexture(scene, 'spring-up', TILE, 26, spring(true));
  drawTexture(scene, 'flag', 22, 46, (d) => {
    d.fillStyle(0xbdb7d9).fillRect(0, 0, 3, 46);
    d.fillStyle(0xffffff).fillTriangle(3, 2, 22, 10, 3, 18);
  });
  drawTexture(scene, 'dot', 6, 6, (d) => { d.fillStyle(0xffffff).fillCircle(3, 3, 3); });
  drawTexture(scene, 'pixel', 2, 2, (d) => { d.fillStyle(0xffffff).fillRect(0, 0, 2, 2); });

  glowTexture(scene, 'glow', 128, '255, 150, 70');
  glowTexture(scene, 'glow-hot', 64, '255, 220, 120');
  glowTexture(scene, 'glow-red', 128, '255, 70, 40', 0.9);

  // Vignette: darkens the screen edges so the lit player reads first.
  if (!scene.textures.exists('vignette')) {
    const w = 960, h = 540;
    const tex = scene.textures.createCanvas('vignette', w, h);
    const ctx = tex.getContext();
    const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    tex.refresh();
  }
}

function makeLevelTextures(scene, i, t) {
  drawTexture(scene, `tile-top-${i}`, TILE, TILE, (d) => {
    d.fillStyle(t.stone).fillRect(0, 0, TILE, TILE);
    d.fillStyle(t.edge).fillRect(0, 0, TILE, 7);
    d.fillStyle(t.moss).fillRect(0, 0, TILE, 3);
    d.fillStyle(t.moss, 0.6).fillRect(3, 3, 3, 3).fillRect(17, 3, 4, 2).fillRect(26, 3, 2, 3);
    d.fillStyle(t.stoneDark).fillRect(4, 14, 9, 5).fillRect(19, 22, 8, 4);
  });
  drawTexture(scene, `tile-fill-${i}`, TILE, TILE, (d) => {
    d.fillStyle(t.stoneDark).fillRect(0, 0, TILE, TILE);
    d.fillStyle(t.stone).fillRect(6, 8, 10, 5).fillRect(18, 20, 9, 5).fillRect(1, 25, 5, 4);
  });
  drawTexture(scene, `mover-${i}`, TILE, TILE, (d) => {
    d.fillStyle(t.edge).fillRect(0, 0, TILE, TILE);
    d.fillStyle(t.moss).fillRect(0, 0, TILE, 3);
    d.fillStyle(t.stone).fillRect(3, 8, 26, 18);
    d.fillStyle(0xffd35a, 0.85).fillCircle(16, 17, 3);
  });
  drawTexture(scene, `lava-${i}`, 64, 24, (d) => {
    d.fillStyle(0xc2261a).fillRect(0, 0, 64, 24);
    d.fillStyle(t.glow).fillRect(0, 0, 64, 6);
    d.fillStyle(0xffb347);
    for (let x = 0; x < 64; x += 16) d.fillEllipse(x + 8, 3, 12, 5);
    d.fillStyle(0x8f1a12).fillRect(0, 14, 64, 10);
  });
  gradientTexture(scene, `sky-${i}`, 8, 540, [[0, hex(t.sky)], [0.6, hex(t.far)], [1, hex(t.mid)]]);
}
