# Ember Run: design notes

**Pitch.** A tiny ember runs home across a volcanic land. It's a short, precise platformer: easy to finish, harder to master for three stars.

**Session length.** About 5 minutes for a first clear. Par times total 2 min 45 s.

**Player.** One character with two verbs: run and jump. Every other mechanic changes how those two verbs play out.

## Movement (src/feel.js)

All numbers assume 32 px tiles and a fixed 60 Hz physics step.

| Knob | Value | Why |
|---|---|---|
| Run speed | 8 tiles/s | Quick to cross a screen in 3-4 s |
| Time to top speed | 0.07 s ground, ×0.65 in the air | Snappy, still steerable mid-air |
| Full jump | 3.5 tiles, top reached in 0.35 s | Measured by the tests: 3.49 tiles, 0.367 s |
| Fall gravity | 1.8 × rise gravity | Short airtime, a heavy landing |
| Apex hang | ½ gravity near the top while held | A beat to aim the landing |
| Short hop | ~30% of a full jump | Releasing early cuts upward speed in half |
| Coyote time | 6 ticks (0.1 s) | Can still jump just after leaving a ledge |
| Jump buffer | 7 ticks (0.12 s) | A press just before landing still counts |
| Fall cap | 20 tiles/s | Under half a tile per tick, so no falling through floors |
| Spring | ~7.9 tiles | Ignores the early-release cut |
| Stomp bounce | ~2 tiles, 3 if held | Rewards holding jump through the stomp |

## Mechanics

| Mechanic | Introduced | Tested under pressure |
|---|---|---|
| Spikes | L1 col 27, on flat ground | L3: two strips around an enemy |
| Lava pits (3 wide) | L1 col 19 | Every level |
| Smoke enemies | L1 col 48, alone on flat ground | L3: two enemies back to back |
| Springs | L1 col 82, leads to an optional ledge | L3 col 39: the only route over an 18-tile lava pit |
| Moving stones | L2 col 14, low and slow over a short pit | L3: a high stone between two ledges |
| Hidden star | One per level, always off the main path | |

**Enemies.** Two states: *patrol* (55 px/s back and forth) and *alert* (chase at 105 px/s, within the patrol range). They sense at 10 Hz. They notice you within 150 px on the same level and lose you beyond 230 px; the gap stops them flickering between states. Landing on top while falling defeats them; any other touch kills the player.

## Levels (src/levels.js)

| Level | Width | Embers | Par | Idea |
|---|---|---|---|---|
| Ashfall Hills | 100 tiles | 23 | 40 s | Teach each mechanic where failure is cheap |
| Cinder Caves | 120 tiles | 28 | 55 s | Wide lava pits, crossed on moving stones |
| Molten Spire | 140 tiles | 29 | 70 s | Combine everything, fewer rests |

Difficulty rises in a sawtooth: a checkpoint and a flat stretch come before each hard section. `test/levels.test.js` checks that nothing is buried or floating, every ember is within jump or spring reach, and every pit wider than 3 tiles has something to cross on.

## Feedback tiers (game feel)

| Tier | Events | Shake | Freeze | Particles |
|---|---|---|---|---|
| Small | Ember, light landing | 0.1 | none | 4-8 |
| Medium | Heavy landing, spring, stomp | 0.2-0.35 | 50 ms on stomp | 8-14 |
| Large | Death, win | 0.35-0.85 | 110 ms on death | 30-50 |

Screen shake uses smooth summed sine waves under a decaying "trauma" value, and moves the view only, never the physics. Shake and flashes can each be turned off, and both start off when the system asks for reduced motion.

## Scoring

One star for finishing, one for every ember, one for beating par. The best time, best ember count, stars and hidden star are kept per level. Finishing a level unlocks the next.

## Out of scope for 1.0

More levels, a level editor, online leaderboards, rebindable keys.
