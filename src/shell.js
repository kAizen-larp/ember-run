// On-screen buttons for touch devices. PlayScene reads window.TouchPad every physics tick;
// menus are tapped directly, so the pad only shows while a level is being played.
(function () {
  const pad = { left: false, right: false, jump: false, onJumpDown: null, onJumpUp: null, onPause: null };
  window.TouchPad = pad;
  const isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (!isTouch) return;

  const css = document.createElement('style');
  css.textContent = `
    .er-pad { position: fixed; inset: auto 0 0 0; z-index: 10; display: flex; justify-content: space-between;
      padding: 0 max(16px, env(safe-area-inset-right, 0px)) calc(16px + env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px));
      pointer-events: none; user-select: none; -webkit-user-select: none; touch-action: none; }
    .er-pad[hidden] { display: none !important; }
    .er-pad div { display: flex; gap: 14px; }
    .er-pad button { pointer-events: auto; width: 72px; height: 72px; border-radius: 50%;
      border: 2px solid rgba(244, 241, 255, 0.35); background: rgba(244, 241, 255, 0.12);
      color: #f4f1ff; font: 700 26px/1 system-ui, sans-serif; touch-action: none; }
    .er-pad button.on { background: rgba(255, 138, 61, 0.55); border-color: #ff8a3d; }
    .er-pad .jump { width: 88px; height: 88px; font-size: 18px; }
  `;
  document.head.appendChild(css);

  const bar = document.createElement('div');
  bar.className = 'er-pad';
  bar.hidden = true;
  bar.innerHTML = '<div><button type="button" data-k="left" aria-label="Move left">◀</button>' +
    '<button type="button" data-k="right" aria-label="Move right">▶</button></div>' +
    '<button type="button" class="jump" data-k="jump" aria-label="Jump">JUMP</button>';
  document.body.appendChild(bar);

  for (const b of bar.querySelectorAll('button')) {
    const k = b.dataset.k;
    const down = (e) => {
      e.preventDefault();
      if (b.setPointerCapture) b.setPointerCapture(e.pointerId);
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

  // Show the pad only while a level is running and not paused.
  const sync = () => {
    const g = window.game;
    const play = g && g.scene && g.scene.getScene('play');
    const show = !!(play && play.sys.isActive());
    if (bar.hidden === show) bar.hidden = !show;
    requestAnimationFrame(sync);
  };
  requestAnimationFrame(sync);
})();
