/* global Sfx, game */
// Page shell around the game: a start screen (gives the page keyboard focus and unlocks
// sound, both of which need one click) and on-screen buttons for touch devices.
(function () {
  const isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

  // Read by PlayScene each physics tick.
  const pad = { left: false, right: false, jump: false, onJumpDown: null, onJumpUp: null };
  window.TouchPad = pad;

  const css = document.createElement('style');
  css.textContent = `
    .er-start { position: fixed; inset: 0; z-index: 20; display: grid; place-items: center;
      background: rgba(13, 12, 22, 0.82); color: #f4f1ff; border: 0; cursor: pointer;
      font: 600 18px/1.5 ui-monospace, Consolas, monospace; text-align: center; padding: 24px; }
    .er-start:focus-visible { outline: 3px solid #ffd35a; outline-offset: -6px; }
    .er-start b { display: block; font-size: 44px; letter-spacing: 0.04em; color: #ff8a3d; margin-bottom: 6px; }
    .er-start span { display: block; color: #b8b2d6; font-weight: 400; font-size: 15px; }
    .er-start .go { margin-top: 22px; display: inline-block; padding: 12px 26px; border-radius: 10px;
      background: #ff8a3d; color: #1b1426; font-weight: 700; }
    .er-pad { position: fixed; inset: auto 0 0 0; z-index: 10; display: flex; justify-content: space-between;
      padding: 0 max(16px, env(safe-area-inset-right, 0px)) calc(16px + env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px));
      pointer-events: none; user-select: none; -webkit-user-select: none; touch-action: none; }
    .er-pad div { display: flex; gap: 14px; }
    .er-pad button { pointer-events: auto; width: 72px; height: 72px; border-radius: 50%;
      border: 2px solid rgba(244, 241, 255, 0.35); background: rgba(244, 241, 255, 0.12);
      color: #f4f1ff; font: 700 26px/1 system-ui, sans-serif; touch-action: none; }
    .er-pad button.on { background: rgba(255, 138, 61, 0.55); border-color: #ff8a3d; }
    .er-pad .jump { width: 88px; height: 88px; font-size: 18px; }
  `;
  document.head.appendChild(css);

  // ---------- start screen ----------
  const start = document.createElement('button');
  start.type = 'button';
  start.className = 'er-start';
  start.innerHTML = isTouch
    ? '<div><b>EMBER RUN</b><span>Collect the embers, dodge the spikes, reach the gold flag.</span><span>◀ ▶ to move · JUMP (hold for higher)</span><div class="go">Tap to play</div></div>'
    : '<div><b>EMBER RUN</b><span>Collect the embers, dodge the spikes, reach the gold flag.</span><span>Arrows / A D move · Space / W / Z jump (hold for higher) · R restart · M shake</span><div class="go">Click or press any key</div></div>';
  document.body.appendChild(start);

  const begin = () => {
    if (!start.isConnected) return;
    start.remove();
    window.focus();
    if (typeof Sfx !== 'undefined') Sfx.init();
    const play = window.game && window.game.scene.getScene('play');
    if (play && play.scene.isActive()) play.scene.restart(); // fresh timer from the first click
  };
  start.addEventListener('click', begin);
  window.addEventListener('keydown', begin, { once: true });
  start.focus();

  // ---------- touch buttons ----------
  if (!isTouch) return;
  const bar = document.createElement('div');
  bar.className = 'er-pad';
  bar.innerHTML = '<div><button type="button" data-k="left" aria-label="Move left">◀</button>' +
    '<button type="button" data-k="right" aria-label="Move right">▶</button></div>' +
    '<button type="button" class="jump" data-k="jump" aria-label="Jump">JUMP</button>';
  document.body.appendChild(bar);

  for (const b of bar.querySelectorAll('button')) {
    const k = b.dataset.k;
    const down = (e) => {
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      if (pad[k]) return;
      pad[k] = true; b.classList.add('on');
      if (k === 'jump' && pad.onJumpDown) pad.onJumpDown();
    };
    const up = (e) => {
      e.preventDefault();
      if (!pad[k]) return;
      pad[k] = false; b.classList.remove('on');
      if (k === 'jump' && pad.onJumpUp) pad.onJumpUp();
    };
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
})();
