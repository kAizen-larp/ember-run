/* global Phaser, Save, GameAudio, makeSharedTextures, TitleScene, PlayScene, HudScene,
          PauseScene, ResultsScene, VIEW_W, VIEW_H, FONT, PALETTE */
// Entry point: progress store, boot scene, and the one Phaser.Game.

// localStorage can throw just by being read in sandboxed frames, so ask carefully.
let storage = null;
try { storage = window.localStorage; } catch { storage = null; }
const store = Save.createStore(storage);

const EmberRun = {
  save: store.load(),
  persist() { store.save(this.save); },
  debug: new URLSearchParams(location.search).has('debug'),
};
window.EmberRun = EmberRun;

class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  create() {
    makeSharedTextures(this);
    GameAudio.setVolumes(EmberRun.save.settings);
    const loading = this.add.text(VIEW_W / 2, VIEW_H / 2, 'loading…', { fontFamily: 'monospace', fontSize: '16px', color: PALETTE.muted }).setOrigin(0.5);
    // Wait for the web fonts so no text is drawn with the fallback face first.
    const fonts = document.fonts
      ? Promise.race([
        Promise.all([document.fonts.load('20px "Silkscreen"'), document.fonts.load('16px "Space Mono"')]),
        new Promise((r) => setTimeout(r, 2500)),
      ])
      : Promise.resolve();
    fonts.catch(() => {}).finally(() => {
      loading.destroy();
      const start = new URLSearchParams(location.search).get('level');
      if (start !== null) this.scene.start('play', { level: Math.max(0, Math.min(2, Number(start) - 1 || 0)) });
      else this.scene.start('title');
    });
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: '#14121f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { gamepad: true },
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 }, debug: EmberRun.debug } },
  scene: [BootScene, TitleScene, PlayScene, HudScene, PauseScene, ResultsScene],
});
Object.assign(window, { game });
