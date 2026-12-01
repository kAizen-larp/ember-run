// Ember Run levels, in tiles (32 px). Row 0 is the top; the ground surface is row 15,
// so things standing on the ground sit on row 14.
//
// Sized to the measured jump: 3.5 tiles up, about 4.8 tiles across at full
// speed. Critical-path steps are at most 2 tiles up and plain gaps at most 3 tiles wide; wider
// pits are crossed on moving platforms, and springs (about 7.7 tiles) reach the high routes.
//
// Fields
//   ground      [fromCol, toCol)              two-row ground strips (rows 15-16); gaps are lava
//   platforms   [row, fromCol, toCol)         one-tile platforms
//   walls       [fromRow, col, toRow)         solid columns
//   spikes      [row, fromCol, toCol)         spike strips sitting on a surface
//   springs     [row, col]                    launch pads
//   movers      {row, col, w, dx, dy, period} platforms that slide dx/dy tiles and back
//   enemies     {row, from, to}               patrol range in columns
//   coins       [row, col]                    embers
//   star        [row, col]                    one hidden star ember per level
//   checkpoints [row, col]
//   goal        [row, col]
(function (root) {
  const LEVELS = [
    {
      name: 'Ashfall Hills',
      blurb: 'Learn to run, jump and stomp.',
      cols: 100, rows: 17, par: 40,
      start: [14, 2],
      theme: { sky: 0x14121f, far: 0x1a1730, mid: 0x221d38, glow: 0xff6a2b, stone: 0x29253d, stoneDark: 0x211e33, edge: 0x3b365a, moss: 0x7bd389 },
      song: { bpm: 112, root: 196, scale: [0, 3, 5, 7, 10], bass: [0, 0, 3, 2], arp: [0, 2, 4, 2, 5, 4, 2, null] },
      ground: [[0, 19], [22, 36], [39, 52], [55, 72], [75, 100]],
      platforms: [[13, 9, 13], [13, 30, 34], [11, 34, 38], [13, 58, 61], [11, 62, 65], [9, 66, 69], [10, 86, 90]],
      walls: [[10, 99, 15]],
      spikes: [[14, 27, 29], [14, 45, 48], [14, 61, 64]],
      springs: [[14, 82]],
      movers: [],
      enemies: [{ row: 14, from: 48, to: 51 }, { row: 14, from: 76, to: 80 }],
      coins: [
        [14, 4], [14, 6], [14, 8], [12, 9], [12, 10], [12, 11], [12, 12], [13, 20], [13, 21],
        [10, 34], [10, 35], [10, 36], [10, 37], [12, 46], [8, 66], [8, 67], [8, 68],
        [9, 86], [9, 87], [9, 89], [14, 92], [14, 93], [14, 94],
      ],
      star: [9, 88],
      checkpoints: [[14, 41], [14, 57], [14, 75]],
      goal: [14, 96],
    },
    {
      name: 'Cinder Caves',
      blurb: 'Ride the moving stones across the lava.',
      cols: 120, rows: 17, par: 55,
      start: [14, 2],
      theme: { sky: 0x170f16, far: 0x22121c, mid: 0x2e1622, glow: 0xff4d2e, stone: 0x33232c, stoneDark: 0x281b22, edge: 0x4a2f3b, moss: 0xffb35c },
      song: { bpm: 124, root: 174.6, scale: [0, 2, 3, 7, 8], bass: [0, 0, 4, 3], arp: [0, 2, 4, 5, 4, 2, 3, null] },
      ground: [[0, 14], [22, 40], [48, 64], [70, 88], [96, 120]],
      platforms: [[14, 66, 68], [9, 40, 47], [12, 56, 60], [9, 103, 108]],
      walls: [[10, 119, 15]],
      spikes: [[14, 34, 36], [14, 74, 77]],
      springs: [[14, 37], [14, 100]],
      movers: [
        { row: 14, col: 14, w: 3, dx: 5, dy: 0, period: 3.2 },
        { row: 13, col: 41, w: 2, dx: 4, dy: 0, period: 2.8 },
        { row: 14, col: 89, w: 2, dx: 5, dy: 0, period: 2.8 },
      ],
      enemies: [{ row: 14, from: 25, to: 30 }, { row: 14, from: 53, to: 60 }, { row: 14, from: 79, to: 85 }, { row: 14, from: 108, to: 113 }],
      coins: [
        [14, 5], [14, 7], [14, 9], [12, 16], [12, 18], [12, 20], [13, 34], [13, 35],
        [8, 41], [8, 42], [8, 43], [11, 43], [11, 45], [11, 56], [11, 57], [11, 58], [11, 59],
        [13, 66], [13, 67], [13, 75], [13, 76], [12, 91], [12, 93], [8, 104], [8, 105], [8, 106], [14, 114], [14, 115],
      ],
      star: [8, 46],
      checkpoints: [[14, 50], [14, 72], [14, 97]],
      goal: [14, 116],
    },
    {
      name: 'Molten Spire',
      blurb: 'Everything you learned, all at once.',
      cols: 140, rows: 17, par: 70,
      start: [14, 2],
      theme: { sky: 0x1a0c0c, far: 0x2a1210, mid: 0x381811, glow: 0xff3b1f, stone: 0x3a2622, stoneDark: 0x2c1c19, edge: 0x5a3229, moss: 0xff8a3d },
      song: { bpm: 136, root: 164.8, scale: [0, 1, 5, 7, 8], bass: [0, 0, 1, 0, 4, 3, 1, 0], arp: [0, 3, 4, 3, 5, 4, 3, 1] },
      ground: [[0, 12], [26, 40], [58, 80], [86, 104], [112, 140]],
      platforms: [[13, 13, 15], [11, 17, 19], [13, 21, 23], [9, 42, 47], [9, 56, 60], [12, 72, 77], [12, 92, 96], [9, 103, 108]],
      walls: [[10, 139, 15]],
      spikes: [[14, 64, 67], [14, 74, 76], [14, 116, 119], [14, 128, 131]],
      springs: [[14, 39], [14, 99]],
      movers: [
        { row: 9, col: 48, w: 2, dx: 5, dy: 0, period: 3.0 },
        { row: 14, col: 81, w: 2, dx: 3, dy: 0, period: 2.2 },
        { row: 14, col: 105, w: 2, dx: 5, dy: 0, period: 2.6 },
      ],
      enemies: [
        { row: 14, from: 28, to: 32 }, { row: 14, from: 34, to: 37 }, { row: 14, from: 68, to: 72 },
        { row: 14, from: 88, to: 92 }, { row: 14, from: 94, to: 97 }, { row: 14, from: 120, to: 126 },
      ],
      coins: [
        [14, 4], [14, 6], [12, 13], [12, 14], [10, 17], [10, 18], [12, 21], [12, 22],
        [13, 30], [13, 35], [8, 43], [8, 44], [8, 45], [8, 50], [8, 52], [8, 57], [8, 58],
        [13, 65], [11, 73], [11, 74], [11, 75], [13, 82], [13, 84], [11, 93], [11, 94],
        [13, 117], [13, 129], [14, 132], [14, 133],
      ],
      star: [8, 106],
      checkpoints: [[14, 27], [14, 60], [14, 87], [14, 113]],
      goal: [14, 136],
    },
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = LEVELS;
  else root.LEVELS = LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
