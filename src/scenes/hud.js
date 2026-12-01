/* global Phaser, LEVELS, Save, PALETTE, FONT, BODY_FONT, VIEW_W, VIEW_H */
// HUD: runs beside PlayScene and reacts to registry events instead of polling (game-ui-ux).
// Corner-anchored readouts, a level banner, toast messages and a pause button for touch.
class HudScene extends Phaser.Scene {
  constructor() { super('hud'); }

  init(data) { this.levelIndex = data.level || 0; }

  create() {
    const L = LEVELS[this.levelIndex];
    const reg = this.registry;
    const ui = { fontFamily: FONT, fontSize: '18px', color: PALETTE.ink };
    const M = 20; // inset from the screen edge

    this.add.image(M + 8, M + 11, 'coin').setScale(1.2);
    this.emberText = this.add.text(M + 24, M, '', ui);
    this.starIcon = this.add.image(M + 150, M + 11, 'star').setScale(0.65).setAlpha(0.25);
    this.timeText = this.add.text(VIEW_W - M - 52, M, '', ui).setOrigin(1, 0);

    // Pause button: always visible, sized for a thumb, works with mouse too.
    const pb = this.add.container(VIEW_W - M - 18, M + 12);
    const bg = this.add.circle(0, 0, 18, 0xffffff, 0.12).setStrokeStyle(2, 0xffffff, 0.35);
    const bars = this.add.graphics().fillStyle(0xffffff).fillRect(-6, -7, 4, 14).fillRect(2, -7, 4, 14);
    pb.add([bg, bars]).setSize(44, 44).setInteractive({ useHandCursor: true });
    pb.on('pointerdown', () => { const p = window.TouchPad; if (p && p.onPause) p.onPause(); });

    if (this.levelIndex === 0) {
      this.hint = this.add.text(VIEW_W / 2, M + 4, this.isTouch()
        ? 'Hold JUMP for a higher jump · land on enemies to stomp them'
        : 'Arrows move · Space jump (hold = higher) · stomp enemies · Esc pause',
      { fontFamily: BODY_FONT, fontSize: '13px', color: PALETTE.muted }).setOrigin(0.5, 0);
      this.time.delayedCall(9000, () => this.tweens.add({ targets: this.hint, alpha: 0, duration: 800 }));
    }

    // Level banner.
    const banner = this.add.container(VIEW_W / 2, VIEW_H * 0.32);
    banner.add([
      this.add.text(0, -26, `LEVEL ${this.levelIndex + 1}`, { ...ui, fontSize: '16px', color: '#ffd35a' }).setOrigin(0.5),
      this.add.text(0, 8, L.name, { ...ui, fontSize: '38px' }).setOrigin(0.5),
      this.add.text(0, 44, L.blurb, { fontFamily: BODY_FONT, fontSize: '15px', color: PALETTE.muted }).setOrigin(0.5),
    ]);
    banner.setAlpha(0).setScale(0.9);
    this.tweens.chain({ targets: banner, tweens: [
      { alpha: 1, scale: 1, duration: 400, ease: 'Back.out' },
      { alpha: 0, y: banner.y - 20, duration: 500, delay: 1400 },
    ] });

    this.msg = this.add.text(VIEW_W / 2, VIEW_H * 0.22, '', { ...ui, fontSize: '24px', align: 'center' }).setOrigin(0.5).setAlpha(0);

    const onData = (_p, key, value) => {
      if (key === 'embers') this.setEmbers(value, true);
      if (key === 'time') this.timeText.setText(Save.formatTime(value));
      if (key === 'star') this.setStar(value);
    };
    reg.events.on('changedata', onData);
    this.events.on('message', (text, ms) => this.toast(text, ms));
    this.events.once('shutdown', () => reg.events.off('changedata', onData));
    // Registry events don't replay: set the starting values once.
    this.setEmbers(reg.get('embers') || 0, false);
    this.setStar(!!reg.get('star'));
    this.timeText.setText(Save.formatTime(reg.get('time') || 0));
  }

  isTouch() { return window.matchMedia('(pointer: coarse)').matches; }

  setEmbers(n, pop) {
    this.emberText.setText(`${n}/${this.registry.get('total')}`);
    if (!pop) return;
    this.tweens.killTweensOf(this.emberText);
    this.emberText.setScale(1.3);
    this.tweens.add({ targets: this.emberText, scale: 1, duration: 220, ease: 'Back.out' });
  }

  setStar(found) {
    this.starIcon.setAlpha(found ? 1 : 0.25);
    if (found) this.tweens.add({ targets: this.starIcon, scale: { from: 1.4, to: 0.65 }, duration: 400, ease: 'Back.out' });
  }

  toast(text, ms) {
    this.tweens.killTweensOf(this.msg);
    this.msg.setText(text).setAlpha(1).setScale(0.8).setY(VIEW_H * 0.22);
    this.tweens.add({ targets: this.msg, scale: 1, duration: 240, ease: 'Back.out' });
    this.tweens.add({ targets: this.msg, alpha: 0, y: this.msg.y - 16, delay: ms, duration: 400 });
  }
}
