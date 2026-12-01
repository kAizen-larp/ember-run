# Ember Run

A small 2D platformer about an ember finding its way home. Three levels of lava, springs, moving stones and smoke monsters, built with [Phaser 4](https://phaser.io) and plain JavaScript. No build step, no image or sound files: every sprite is drawn in code and every sound is synthesized.

**[▶ Play in your browser](https://kaizen-larp.github.io/ember-run/)**

![Ember Run title screen](docs/screenshots/menu.png)

| Ashfall Hills | Cinder Caves | Molten Spire |
|---|---|---|
| ![Level 1](docs/screenshots/level1.png) | ![Level 2](docs/screenshots/level2.png) | ![Level 3](docs/screenshots/level3.png) |

## How to play

Collect the embers, avoid spikes and lava, and reach the gold flag. Grey flags are checkpoints.

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move | ← → or A D | Left stick / D-pad | ◀ ▶ buttons |
| Jump (hold for higher) | Space, ↑, W or Z | A | JUMP button |
| Pause | Esc or P | Start | ❚❚ button |
| Restart level | R | (pause menu) | (pause menu) |

- **Stomp** a smoke monster by landing on it. Touching one from the side burns you out.
- **Springs** throw you about eight tiles up, to routes you can't reach by jumping.
- **Moving stones** carry you across lava pits.
- Every level hides one **star**. Finding it is optional.

Each level is rated out of three stars: one for finishing, one for collecting every ember, one for beating the par time. Best times, stars and settings are saved in your browser.

## Features

- Three levels that grow in length and difficulty, each with its own palette and music
- Tuned jump: coyote time, jump buffering, variable height, apex hang, capped fall speed
- Enemies with a simple brain: they patrol, notice you, chase, and give up when you get away
- Game feel: screen shake, a short freeze on hits, squash and stretch, dust, sparks and glow
- Title screen, level select, settings, pause menu and results screen
- Keyboard, gamepad and touch controls; every menu works with all three
- Accessibility: screen shake and flashes can be turned off, and both start off when the system asks for reduced motion
- Procedural music and sound effects with separate volume controls

## Run it locally

Any static file server works. With Python:

```
python -m http.server 8000
```

Then open <http://localhost:8000>. With Node: `npx serve .`

Add `?level=2` to the address to jump straight into a level, or `?debug` to see the hitboxes.

## Tests

```
npm test
```

Runs [Node's built-in test runner](https://nodejs.org/api/test.html) with no dependencies. 31 tests cover:

- **Jump feel**: full jump height, short hops, jump buffering, coyote time, no double jumps, no falling through floors
- **Springs and stomps**: launch rules
- **Saving**: best scores, unlocking, repairing damaged saves, blocked storage
- **Levels**: nothing buried in rock or floating, every ember reachable, every lava pit crossable

GitHub Actions runs them on every push.

## Project structure

```
index.html            page that loads Phaser and the game scripts
src/
  feel.js             jump physics rules (no Phaser, unit tested)
  levels.js           the three levels as data, in tiles
  save.js             progress and settings (no Phaser, unit tested)
  audio.js            Web Audio synth: buses, sound effects, music
  textures.js         every sprite, drawn in code
  ui.js               shared menu component and gamepad reader
  scenes/
    play.js           the level: physics, enemies, camera, effects
    hud.js            embers, star, timer, level banner
    menus.js          title, level select, settings, pause, results
  shell.js            on-screen touch buttons
  main.js             boot scene and game config
test/                 node:test suites
docs/
  DESIGN.md           design notes: mechanics, levels, numbers
  screenshots/
```

## Built with

- **JavaScript** (ES2020): all game code
- **HTML and CSS**: the page and the touch controls
- **[Phaser 4.2.1](https://phaser.io)**: rendering, Arcade physics, input, tweens and particles (loaded from a CDN)
- **Web Audio API**: synthesized music and sound
- **Node.js** test runner: unit tests
- **Python** (optional): a simple local server
- **GitHub Actions**: tests and the GitHub Pages deployment

## License

[MIT](LICENSE). Phaser is MIT-licensed by Phaser Studio. The fonts [Silkscreen](https://fonts.google.com/specimen/Silkscreen) and [Space Mono](https://fonts.google.com/specimen/Space+Mono) are under the SIL Open Font License and load from Google Fonts.
