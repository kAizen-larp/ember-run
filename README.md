# Ember Run

A one-level 2D platformer built with Phaser 4. Open `index.html` in a browser (it loads Phaser 4.2.1 from a CDN, so you need internet). Add `?debug` to the URL to see the hitboxes.

**Controls:** Arrows / A D move · Space / W / Z jump (hold for a higher jump) · R restart · M screen shake on/off

## Checks

```
node --test test/
```

The tests cover: full-jump height, short hop on a tap, buffered jump, buffered tap gives a short hop, coyote time (works at 6 ticks, not 7), no double jump, and no tunnelling. The jump test measures the real jump at 3.49 tiles reaching the top in 0.367 s (target 3.5 tiles / 0.35 s, within 5%).
