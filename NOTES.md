# Hellfire Hollow: notes for whoever works on the code next

A single-file HTML5 canvas action game: DMC-style combat with Zelda Ocarina-style exploration. Everything (code, art and sound) is plain JavaScript drawn on one `<canvas>`. There are no images or libraries apart from one embedded icon. It runs by opening the `.html` file in any modern browser.

- **Controls:** keyboard, touch, or PS/Xbox/Switch controllers.
- **Players:** 1–2. With no second controller, Sol plays as an AI partner.
- **Shipping:** an Android APK (WebView wrapper) and a Windows EXE (Electron) are built from this same HTML. See the "Shipping" section at the end.

## Files

| File | What it is |
|---|---|
| `app/src/main/assets/index.html` | The built, playable game, shipped in the APK and EXE. Open it in a browser. After a build, copy `src/hellfire-v11.html` here. |
| `src/base-v9.html` | The original base game: page, canvas, main loop and the v1–v9 systems. |
| `src/*.js` layers | Every later version, added as layers on top of the base (order below). |
| `src/patches.json` | A few exact text replacements applied to the base: `[old, new, expectedCount]`. |
| `src/pre.js` | Runs first. It mirrors `localStorage` saves to a file when the Windows app provides `window.hhNative`. |
| `src/build11.py` | The build script: `python3 build11.py` writes `hellfire-v11.html` and `check11.js`. |
| `tests/` | Test scripts (node or Playwright). They expect to run from the folder with the built game. |

## How the build works

1. `build11.py` reads `base-v9.html` and pastes all the layer files, in order, just before the line `/* ---------- main loop ---------- */`.
2. It applies `patches.json`. Each patch must match the expected number of times, or the build stops.
3. It inserts `pre.js` as its own `<script>` before the game script.

**Layer order** (later layers override earlier ones):

```
rig.js rig2.js rig3.js rig4.js combat.js v11.js tut.js boss3d.js v13.js menu.js save.js
emblem.js intro.js title2.js companion.js brothers.js solai.js v20.js v21.js v22.js safe.js
```

**The override pattern used everywhere:**

```js
{const _old=someFunction; someFunction=function(...a){ /* new stuff */ return _old(...a) }}
```

- A later `function foo(){}` declaration replaces an earlier one completely.
- Wrappers like the one above build on the earlier version.
- Because of hoisting, a plain function declaration in a later layer wins over every earlier declaration. A wrapper then wraps whatever is current at that point.

`safe.js` must stay last. It wraps the frame, step and render functions with an error net, so one bad number can't freeze the game.

## Core concepts

- **State machine:** the global `state` is one of `'intro'`, `'title'`, `'play'`, `'pause'`, `'menu'`, `'files'`, `'over'`, `'ending'` and so on. `frame(now)` is the `requestAnimationFrame` loop. `step(dt)` updates the game and `render()` draws it.
- **World:** `world[y][x]` is a grid of rooms, `RW=6` × `RH=4`. Each room has:
  - `{x,y,w,type:'start'|'fight'|'boss',cleared,seen,plats,chestObj,secretObj,tablet,secRoom,B}`.
  - `B` holds the room's live objects (enemies, bullets, effects). It is `null` while no player is in the room.
- **Secret rooms:** a stone tablet (tune door) opens when you play its song on the ocarina. It leads to `room.secRoom`, which is either a vault or a boss room.
- **Per-player and per-room swapping:**
  - Globals like `P` (hero body), `WP` (weapon), `sk`, `skCd`, `orbs`, `kills` and `style` belong to the player currently loaded. Load a player with `use(pl)` and save it back with `flushP()`.
  - Room arrays (`enemies`, `ebul`, `pbul`, `parts`, `fts`, `rings`, `cuts`…) work the same way with `useR(room)` and `flushR()`.
  - Always pair them like this. Otherwise data gets written to the wrong player or room.
- **Players:** `PL` holds 1–2 players. `mkPl(i)` creates one.
  - `enterRoomFor(pl, room)` moves a player between rooms.
  - Spawning happens in `spawnRoom(room)` the first time a room's `B` is built.
- **Input:** `readInputs()` returns `[I1, I2]`, one input object per player. Fields include:
  - `mx`, `my`, `atk`, `jump`, `dash`, `shoot`, `r1`, `atkR`, `dashR`
  - `sk` (a skill id), `taunt`, `sel` (weapon index), `confirm`, `pause` and more.

  Sol's AI simply writes `I2` itself.
- **Projection:** the camera is a three-quarter view.
  - `pj(x,y)` maps a floor point to the screen.
  - `wd(x,y,fn,lift)` draws at a floor point, raised by `lift`.
  - Height is `z`: platforms have height `h`, and the hero has `P.z` and `P.vz`.
- **Platforms:** `room.plats` entries look like `{x,y,w,d,h, ow?(walk-under slab), mv?(moving lift), statue?}`.
  - `gnd(x,y,z)` gives the floor height under a point.
  - `pushOut(o,z)` stops things walking into blocks.
- **Jumping:** one jump rises about 62px and a double jump about 115px. Platform steps are 44px apart.
- **Hazards:** attacks are telegraphed with `HZ({...})`:
  - circles: `{k:'c',x,y,r,t,m,dmg,col}`
  - lines: `{k:'l',x,y,a,len,w,t,t0,dur,dmg}`
  - ground zones: `{k:'z',kind:'fire'|'web',...}`
- **Saving:** `save.js` writes `localStorage` keys `hh_save_0`–`hh_save_2`. Permanent progress (hearts, skills, Vesper beaten…) lives in `PROG` under the `hh_prog` key.

## Where things live

| Feature | File(s) |
|---|---|
| Hero 3D rig: skeleton, poses, coat, hair, face, weapon models | `rig.js`, `rig2.js` (`drawWeaponModel`), `rig3.js` (attack and skill poses), `rig4.js` |
| Weapon combos, hitboxes, Shadow Rush, Blade Storm, Rift Cut | `combat.js` |
| Weapon types (`WT` list) | base. Katana is added in `v20.js` and is treated as a Sword for animation (`wtype()`). |
| Bullets and effects at the right height, gun muzzle | `v11.js` |
| Tutorial and controller button glyphs | `tut.js` |
| 3D bosses: wyrm chain body, spider, golem | `boss3d.js` (helpers `ball`, `tube`, `spike3`, `glow3`, `rock3`, `drawItems`, `b3S`/`b3D` projection) |
| 3D bosses: tyrant and Hex Matriarch | `v20.js` |
| Boss types | `BK` table plus `atkK` (attacks), `kindMove` (movement), `B3D[kind]` (models) |
| 3D regular enemies (imp, brute, archer, wisp) and lock-on facing | `v13.js` |
| Pause/equipment menu with the turning box, shop statue, skill slots, hearts | `menu.js` |
| Save files and the CONTINUE screen | `save.js` |
| Intro cinematic and self-playing demo | `intro.js` |
| Title menu | `title2.js` |
| Ryn's idle chat and the D-pad question answers | `companion.js` |
| Brothers' lines and banter, Vesper (AI, fight, farewell) | `brothers.js`. Vesper only appears in realm 3, behind one tune door marked `secRoom.vesper`. |
| Sol AI | `solai.js` (details below) |
| Cinematics (kill-cam, slow motion, zoom, letterbox, impact frames), Witch Time, Inferno Surge, soul shards, battle drums, storms, heartbeat, 3D Ember Drake | `v21.js` (`OD` state, `odCine({slow,dur,zoom,lb,at,imp,lines,card})`) |
| Gauntlet mode (`GA`, `gaStart`, `gaWave`), boss enrage (`e.enr`), 3D Watcher and Hollow Duelist | `v22.js` |

**Sol AI (`solai.js`):**
- Fighting and dodging hazards.
- Floor pathfinding: an A* search on a 24px grid (`solWay`).
- A platform climbing planner: `solRoute`, a Dijkstra search over the platforms using jump reach.
- Room exploring through doors (`solGoRoom`, `solPickRoom`).
- Weapon picking, shopping, revive, and his "no controller" jokes.

## Ideas that fit the design

- More bosses: add a `BK` entry, attacks in an `atkK` wrapper, movement in a `kindMove` wrapper, and a model in `B3D.kind`. See `v20.js` for a full example.
- More weapon types: add to `WT`, map in `wtype()`, then add a model in a `drawWeaponModel` wrapper.
- Trigger a cinematic beat from anywhere with `odCine({...})`. The step wrapper scales `dt` by `OD.ts`, but hit-stop always runs in real time.

## Testing

- **Node tests:** `node test10.js check11.js` and `node smoke8.js check11.js` run the game in a fake canvas. Every boss type and attack, the tutorial, combos and structures are covered.
- **Browser tests:** the Playwright scripts (`climbtest.js`, `vestest20.js`, `exptest.js`) load the built HTML in Chromium.
- `smoke8.js` has a rare flake (about 1 run in 8, also on v20): a hit-stop can freeze the secret room during its 5-frame chest check.
- Tests skip the intro with `state='title';TS2.t=1;COMP.off=true;`. Set `SOLAI.on=false` when a test needs one player.

## Shipping (the repo, not included here)

GitHub Actions builds the Android APK, which loads `app/src/main/assets/index.html` in a WebView. It also builds the Windows installer and portable EXE (Electron, in the `pc/` folder) and publishes all three to the release tagged "latest".
