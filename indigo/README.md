# Indigo: a GameCube emulator with a GameCube-style menu

Indigo is an **emulator**: a program that pretends to be a Nintendo GameCube so GameCube software can run in your web browser. It starts like the console does, with a power button, a rolling-cube intro and a purple cube menu with **Start Game**, **Memory Card**, **Clock** and **Options**.

It is not a game itself. It comes with three small demo programs, made for Indigo, so there is something to play right away:

- **Cube Dash**: a little racing game. Steer between the walls, jump the low barriers, grab the gold cubes.
- **Cube Garden**: a 3D scene of lit, textured cubes in fog. Move the camera around it.
- **Controller Test**: shows every button, stick and trigger as you press them.

## How to open it

1. Download `dist/index.html` from this folder (on GitHub: open the file, then **Download raw file**).
2. Double-click it. It opens in Chrome, Edge, Firefox or Safari. No install and no internet needed.
3. Press **POWER** (click it, tap it, press Enter, or press A on a controller).

Everything is in that one file: the emulator, the menu and the demos.

## Playing your own games

In the menu choose **Start Game**, then **Open a game file**, or drop the file anywhere on the page.

- GameCube disc images: **.iso**, **.gcm** and **.ciso**. Indigo shows the game's own banner and title.
- Homebrew programs: **.dol** and **.elf**.
- **.rvz** and **.gcz** files need converting first: in Dolphin, right-click the game and choose **Convert File**, then pick ISO.
- Wii games are not supported.

Browsers can't keep large game files, so after you close the page you open the disc file again to play it. Indigo remembers the game in its list.

**Honest status:** homebrew and the built-in demos run well. Most big retail games do **not** run yet: they may stop at a black screen, and game sound from the console's audio chip isn't emulated yet. Indigo is a new emulator written from scratch. Dolphin is the mature choice for retail games.

Indigo includes no Nintendo software, BIOS or games. Use games you own.

## Controls

| GameCube | Keyboard | Xbox / PlayStation controller |
|---|---|---|
| Control Stick | Arrow keys (Shift = half tilt) | Left stick |
| A / B / X / Y | X / Z / C / S | A / B / X / Y (✕ / ○ / □ / △) |
| Z | D | Bumpers (LB / RB, L1 / R1) |
| L / R | Q / W | Triggers |
| START | Enter | Start / Options |
| C Stick | I / J / K / L | Right stick |
| D-Pad | T / F / G / H | D-Pad |
| Emulator menu | Esc | Back / Share |

Change the keyboard keys in **Options → Controls**. Phones and tablets get on-screen buttons.

## In a game

Press **Esc** (or **Back/Share** on a controller) for the emulator menu:

- **Save state / Load state** keep and restore the exact moment, one slot per game.
- **Reset** restarts the game, **Quit to menu** goes back to the cube menu.
- The speed meter shows frames per second.

## Memory cards

**Memory Card** in the menu shows Slot A and Slot B. Games save to these cards, which are kept in your browser. You can insert 59, 251 or 1019-block cards. You can also import and export single saves (.gci), and download or load whole card images (.raw, the same format Dolphin uses).

## What's inside (for the curious)

- A PowerPC "Gekko" CPU core with an interpreter and a recompiler that turns game code into JavaScript (about 3× faster), including the GameCube's paired-single math.
- The console's hardware: video output, controllers, memory cards, clock, audio streaming, audio memory, DVD drive and interrupts.
- The "Flipper" graphics chip on WebGL 2: vertex formats, lighting, texture formats, the TEV color combiner, fog, blending, and EFB copies.
- Disc support: reads the banner and file table, and boots by running the disc's own loader.

## Building from source

You need Node.js 20+, and `clang` + `ld.lld` (LLVM 18) to compile the demos for the GameCube's CPU.

```
cd indigo
npm install
npm run build      # writes dist/index.html
npm test           # CPU, hardware and disc tests (add JIT=1 to test the recompiler)
```

Folders: `src/emu` is the emulator, `src/ui` the menu, `demos` the built-in programs (C), `sdk` a tiny GameCube SDK used by the demos and tests, `tests` the test programs, `tools` the build scripts.

GameCube is a trademark of Nintendo. Indigo is an independent project, not affiliated with or endorsed by Nintendo.
