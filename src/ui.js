/* global Phaser, GameAudio, PALETTE, FONT, BODY_FONT */
// Shared UI pieces: one menu component that works with keyboard, mouse,
// touch and gamepad, always has one item focused, and gives focus its own look.

// Gamepad snapshot with a deadzone; edges are computed by the caller.
function readPad(scene) {
  const gp = scene.input.gamepad;
  const pad = gp && gp.total ? gp.getPad(0) : null;
  if (!pad || !pad.connected) return null;
  const DZ = 0.35;
  const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
  const ax = pad.axes.length ? pad.axes[0].getValue() : 0;
  const ay = pad.axes.length > 1 ? pad.axes[1].getValue() : 0;
  return {
    left: ax < -DZ || b(14), right: ax > DZ || b(15), up: ay < -DZ || b(12), down: ay > DZ || b(13),
    a: b(0), b: b(1), start: b(9) || b(8),
  };
}

function panel(scene, x, y, w, h, alpha = 0.92) {
  const g = scene.add.graphics();
  g.fillStyle(PALETTE.panel, alpha).fillRoundedRect(x - w / 2, y - h / 2, w, h, 14);
  g.lineStyle(2, PALETTE.panelEdge, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 14);
  return g;
}

function label(scene, x, y, text, size = 18, color = PALETTE.ink, font = BODY_FONT) {
  return scene.add.text(x, y, text, { fontFamily: font, fontSize: `${size}px`, color, align: 'center' }).setOrigin(0.5);
}

// items: [{ text: () => string, onSelect, onLeft, onRight, disabled }]
class Menu {
  constructor(scene, items, { x, y, gap = 46, size = 22, horizontal = false, onBack = null, render = null } = {}) {
    this.scene = scene;
    this.items = items;
    this.onBack = onBack;
    this.horizontal = horizontal;
    this.index = Math.max(0, items.findIndex((i) => !i.disabled));
    this.prevPad = {};
    this.nodes = items.map((item, i) => {
      const px = horizontal ? x + (i - (items.length - 1) / 2) * gap : x;
      const py = horizontal ? y : y + i * gap;
      const node = render ? render(item, px, py, i)
        : scene.add.text(px, py, '', { fontFamily: FONT, fontSize: `${size}px`, color: PALETTE.ink }).setOrigin(0.5);
      const hit = node.hitArea || node;
      hit.setInteractive({ useHandCursor: !item.disabled });
      hit.on('pointerover', () => { if (!item.disabled) this.focus(i, false); });
      hit.on('pointerdown', () => { if (!item.disabled) { this.focus(i, false); this.select(); } });
      return node;
    });
    this.marker = scene.add.text(0, 0, '▶', { fontFamily: FONT, fontSize: `${size * 0.8}px`, color: '#ffd35a' }).setOrigin(0.5);
    this.keyHandler = (e) => this.onKey(e);
    scene.input.keyboard.on('keydown', this.keyHandler);
    scene.events.once('shutdown', () => this.destroy());
    this.refresh();
  }

  onKey(e) {
    const prev = this.horizontal ? ['ArrowLeft', 'KeyA'] : ['ArrowUp', 'KeyW'];
    const next = this.horizontal ? ['ArrowRight', 'KeyD'] : ['ArrowDown', 'KeyS'];
    if (prev.includes(e.code)) this.move(-1);
    else if (next.includes(e.code)) this.move(1);
    else if (!this.horizontal && ['ArrowLeft', 'KeyA'].includes(e.code)) this.adjust(-1);
    else if (!this.horizontal && ['ArrowRight', 'KeyD'].includes(e.code)) this.adjust(1);
    else if (['Enter', 'Space', 'KeyZ'].includes(e.code)) this.select();
    else if (['Escape', 'Backspace', 'KeyX'].includes(e.code) && this.onBack) { GameAudio.sfx('ui-back'); this.onBack(); }
  }

  // Call from the scene's update() for gamepad navigation.
  update() {
    const p = readPad(this.scene);
    if (!p) return;
    const edge = (k) => p[k] && !this.prevPad[k];
    if (edge(this.horizontal ? 'left' : 'up')) this.move(-1);
    if (edge(this.horizontal ? 'right' : 'down')) this.move(1);
    if (!this.horizontal && edge('left')) this.adjust(-1);
    if (!this.horizontal && edge('right')) this.adjust(1);
    if (edge('a')) this.select();
    if (edge('b') && this.onBack) { GameAudio.sfx('ui-back'); this.onBack(); }
    this.prevPad = p;
  }

  move(d) {
    let i = this.index;
    for (let n = 0; n < this.items.length; n++) {
      i = (i + d + this.items.length) % this.items.length;
      if (!this.items[i].disabled) break;
    }
    this.focus(i, true);
  }

  focus(i, sound) {
    if (i === this.index) return;
    this.index = i;
    if (sound) GameAudio.sfx('ui-move');
    this.refresh();
  }

  adjust(d) {
    const item = this.items[this.index];
    const fn = d < 0 ? item.onLeft : item.onRight;
    if (fn) { fn(); GameAudio.sfx('ui-move'); this.refresh(); }
  }

  select() {
    const item = this.items[this.index];
    if (!item || item.disabled) return;
    GameAudio.init();
    GameAudio.sfx('ui-ok');
    if (item.onSelect) item.onSelect();
    if (this.nodes) this.refresh();
  }

  refresh() {
    this.items.forEach((item, i) => {
      const node = this.nodes[i];
      const focused = i === this.index;
      if (node.setFocus) { node.setFocus(focused); return; }
      node.setText(typeof item.text === 'function' ? item.text() : item.text);
      node.setColor(item.disabled ? PALETTE.dim : focused ? '#ffd35a' : PALETTE.ink);
      node.setScale(focused ? 1.08 : 1);
    });
    const n = this.nodes[this.index];
    if (n && !n.setFocus) {
      this.marker.setVisible(true).setPosition(n.x - n.width / 2 - 26, n.y);
      this.scene.tweens.killTweensOf(this.marker);
      this.scene.tweens.add({ targets: this.marker, x: this.marker.x + 5, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    } else this.marker.setVisible(false);
  }

  destroy() {
    if (!this.nodes) return;
    this.scene.input.keyboard.off('keydown', this.keyHandler);
    this.nodes.forEach((n) => n.destroy());
    this.marker.destroy();
    this.nodes = null;
  }
}
