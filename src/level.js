// Level 1 of Ember Run, in tiles (32 px). Row 0 is the top; the ground surface is row 15.
// Sized to the measured jump (3.5 tiles up, ~4.8 tiles across at full speed):
// critical-path steps are 2 tiles up and gaps are 3 tiles wide.
(function (root) {
  const LEVEL = {
    tile: 32,
    cols: 90,
    rows: 17,
    start: { col: 2, row: 14 },

    // [fromCol, toCol) for the two-row ground strip at rows 15-16. The gaps are pits.
    ground: [[0, 19], [22, 36], [39, 52], [55, 90]],

    // [row, fromCol, toCol) one-tile-thick platforms
    platforms: [
      [13, 9, 13],
      [13, 30, 34], [11, 34, 38],
      [13, 58, 61], [11, 62, 65], [9, 66, 69],
      [13, 74, 78],
    ],

    // [row, fromCol, toCol) spike strips sitting on a surface
    spikes: [[14, 27, 29], [14, 45, 48], [14, 61, 64], [14, 79, 82]],

    // [row, col] embers to collect
    coins: [
      [14, 4], [14, 6], [14, 8],
      [12, 9], [12, 10], [12, 11], [12, 12],
      [13, 20], [13, 21],
      [10, 34], [10, 35], [10, 36], [10, 37],
      [12, 46],
      [8, 66], [8, 67], [8, 68],
      [12, 74], [12, 75], [12, 76], [12, 77],
      [14, 83], [14, 84], [14, 85],
    ],

    checkpoints: [[14, 41], [14, 57]],
    goal: [14, 87],
    walls: [[10, 89, 15]], // [fromRow, col, toRow) solid column at the far right
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL;
  else root.LEVEL = LEVEL;
})(typeof window !== 'undefined' ? window : globalThis);
