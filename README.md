# Hellfire Hollow for Android

This project wraps the Hellfire Hollow game (one HTML file, art included) in a small Android app. The game is bundled inside the app, so it plays with no internet.

What the app does: full screen, locked to landscape, screen stays awake, touch controls appear when you touch the screen, PlayStation/Xbox controllers work. The Back button or swipe pauses the game while you play and only leaves from the title screen, so an edge swipe next to the on-screen stick will not close it.

## Saving (v14)

Like Ocarina of Time: open the menu (D-pad up / Tab / MENU), press **Circle / B** (Shift on a keyboard, or the SAVE button on touch) and choose FILE 1, 2 or 3. Your realm, the rooms you cleared, weapons, red orbs, hearts and skills are saved. On the title screen choose **CONTINUE** (Square / X on a controller, C on a keyboard, or tap it) to pick a file and keep playing. Erase a file there with Triangle / Y (Delete on a keyboard). Close the menu with Options / Start or Tab.

## Windows PC version

The Releases page has two Windows files:

- **Hellfire-Hollow-Setup.exe** (recommended): installs the game with a desktop and Start menu shortcut. To update, download the newest Setup and run it; it replaces the old version and keeps your saves.
- **Hellfire-Hollow.exe**: the no-install version. Replace the file to update.

Both keep saves in `%APPDATA%\Hellfire Hollow\saves.json` (outside the .exe), so updating never loses progress. Back that file up to keep a copy of your saves.

- F11 switches between full screen and a window. Alt+F4 quits.
- Keyboard and USB / Bluetooth PlayStation, Xbox or Switch controllers work.
- The files are not signed, so Windows may show "Windows protected your PC". Click **More info**, then **Run anyway**.

## Added in v37: 16 MISSIONS, DEMON CRYSTALS, A TERRAIN FOR EVERY ROOM, THE CLIMB TO SPACE, SMOOTHER FRAMES
- **Missions.** Every realm is now a mission (16 in all). To finish one you:
  - destroy its **demon crystal** (it pulses out shots and calls demons to guard it; breaking it weakens the underworld)
  - clear the whole land, every room
  - beat the realm lord

  Then the next mission starts. The old side-mission list is gone. Your objectives show at the top left, and the crystal room is marked on the map.
- **A different terrain in every room.** Mossy glades, drowned cisterns, molten basins, frozen steppes, bone yards, crystal caverns, rusted foundries, living flesh halls, black glass cliffs, moon craters and star bridges. Each room has its own name, floor and wall colours, floating particles, landmark and props.
- **Walk straight into the next room.** Rooms slide into each other as you go through a door, with no black fade.
- **The story after VSP saves you:**
  - **The climb (missions 7-9).** You play as **VSP**, Vesper's human half. He can't use swords and his body is weak (half damage from the staff, less health), but every hit throws lightning into the enemy and the two nearest demons, and every 4th hit calls a bolt from the sky. Chests give him lightning staffs instead of swords.
  - **Espar's peak.** At the top, **Espar** (the demon half) sits on his throne about to eat the black orb. Halfway through the fight he eats it and gets faster.
  - **They become one.** When you beat him, VSP says Espar doesn't get to use Vesper's name and stabs him in the heart with his staff. The two halves become **Vesper**. Ryn and Sol attack him and get thrown back, and he slowly walks into his portal. They chase him, but it closes.
  - **Higher (missions 10-12).** You're Ryn again, climbing after him. Breaking the **last crystal** makes the whole underworld start to collapse.
  - **The Collapse (mission 13).** Escape upward before the timer runs out, with rocks falling everywhere.
  - **Space (missions 14-16).** The underworld has grown so tall it's in space, with Earth below. Climb to the throne of the world and stop Vesper (black hair; white hair and wings in Demon Surge).
- **Smoother frames:**
  - **One screen when nobody is holding Sol's controller.** He comes with you through every door. Before, the game drew two whole screens whenever he wandered into another room, and the screen kept splitting and joining.
  - **Steady frame rate.** The game finds the highest frame rate your screen and device can hold without stutter (for example 144, 72 or 60 on a 144 Hz tablet). If it has to, it lowers sharpness a little before dropping under 60. Effects stay at full.
  - **No freezes when entering rooms.** The next rooms' walls and floors are painted ahead of time, instead of all at once the moment you walk in.
  - **Lighter work when the screen is busy.** In crowded fights each demon's picture is redrawn a bit less often (they still move every frame), and hearts and repeated text are stamped from ready-made pictures.
  - **FPS COUNTER setting.** Shows the frame rate, the target and the sharpness.

## Added in v36: VESPER'S THRONE, VSP, THE FALSE HOME, MISSIONS, PLACES, SAFER EFFECTS, OVER 60 FPS
- **Vesper's throne room.** The last room of Chapter 2 is now a throne room: a tall gothic throne with a burning eye, horns, spires, skull armrests, braziers, a red carpet and banners. Vesper's Demon sits on it and never moves.
  - **The barrier** blocks every hit. Break it (bar under the boss bar) and you have about 6 seconds to hurt him before it grows back.
  - **He beats you.** Partway through the fight he casts ABYSSAL VERDICT and Ryn and Sol fall.
- **VSP saves you.** Vesper's human half is called **VSP** (blue hair). He holds back the demon's sword, but he isn't there for Ryn and Sol: he only wants his other half back. You play as VSP from here, with his sword Duskfang.
- **The False Home.** The demon runs to a fake copy of the brothers' house in the underworld: the same fireplace and pictures, but the wallpaper is cracked and glowing, one face in the family portrait is clawed out, the fire burns violet and the windows look out on the Abyss. Follow him through his portal.
  - **The orb:** a black orb rises from the fireplace. It burns his barrier away and gives him more power, and he **stands up** to fight: faster, with every attack he has.
- **They become one.** Beat him and VSP stabs him with Duskfang. The two halves merge into **Vesper, whole**: black hair, horns and red eyes. When he goes into Demon Surge his hair turns white and his wings come out. Ryn and Sol are too weak to fight him, so he leaves through his portal for the world above.
- **The world above.** Follow him through the portal to a broken bell tower above the clouds and a sleeping city, and beat Vesper before he destroys the world. Chapter 2 ends "to be continued".
- **VSP is the 3rd playable character.** After the rescue, choose him in SETTINGS > CHARACTER. The human half you meet in Chapter 1 is called VSP now too.
- **Missions.** Every realm gives you 3 jobs at a time (top left), and new ones appear as you finish them:
  - hunt a WANTED demon in a named place
  - find a lost soul
  - purge rooms, open chests, open a Tune Gate, beat a guardian
  - defeat demons with guns or in Demon Surge, land a big combo, clear a room without getting hit
  - Rewards are orbs and health; the hunt and the lost soul also leave a treasure chest. Mission rooms are marked on the map.
- **Places, not a maze.** Every room is now a named place with its own landmark on the back wall: chapels with stained glass, dead gardens, crypts, burning libraries, lantern markets, moon shrines, forges and banner halls. The name shows when you walk in.
- **Look around the room.** Right stick (when the ocarina is put away), or the , and . keys, pans the camera across the room.
- **Over 60 FPS.** On 90/120/144 Hz screens the game now draws as many frames as the screen shows. If the device can't keep up, it holds a steady 60 by itself. Effects are never turned down for speed any more.
- **No strobing, even on FULL effects:**
  - Screen flashes are capped, and a flash right after another is much softer.
  - The flash that turned the whole screen negative is gone (a dark pulse instead).
  - The hero glows softly while invincible instead of blinking 10 times a second.
  - The title lightning is one slow glow.
- **Easier to see the fight:**
  - a coloured ring on the floor under each hero
  - chatter shows as short subtitles at the top instead of big bubbles over the action
  - skill names are small labels instead of giant words in the middle
  - new BRIGHTNESS setting (NORMAL / BRIGHT / BRIGHTEST), BRIGHT by default
- **Sol uses Demon Surge** against bosses, crowds, or when he's hurt.
- **Note:** the world is still made of connected rooms. A fully open world without rooms would mean rebuilding the game. This version turns the rooms into named places and gives you missions that send you to them.

## Added in v35: WALK THROUGH THE TUNE GATE, BURNING DEMON EYES
- **The open Tune Gate is the way in.** When you play the right song, the door sinks and a swirl of light fills the doorway: walk into it to enter the secret room. You no longer have to run down to a portal on the floor. When you leave the secret room, you step back out of the same door, on top of its platform.
- **Burning demon eyes:** every demon's eyes now glow into its face, with a bright iris, a slit pupil and a glint, flickering like fire.

## Added in v34: SONGS YOU CAN READ, TUNE GATES, STONE PLATFORMS
- **The song is easy to see now.** Near a tune tablet, the song shows in its own panel:
  - big notes; the ones you've played turn green and the next one pulses
  - the button for each note is written under it (for a controller, the keyboard, or touch)
  - the panel moves to the bottom of the screen when the gate stands high, so it never covers the gate
  - the notes no longer float up into the hearts and the style rank, and the ocarina button reminder moved to the bottom of the screen
  - while you stand at a gate, the five-note row above the hero's head is hidden, so there is only one row of notes to read
- **Tune tablets are now Tune Gates:**
  - a carved stone archway in the stone of each realm, with a keystone gem and a heavy iron-banded door with the song engraved on a staff
  - every note you play lights up its rune on the door
  - the right song sinks the door into the floor with light pouring out
  - mossy, frosted, ember-cracked or gold-trimmed depending on the realm
- **Stone platforms:** stairs, pillars and bridges are built of real stone now: cut flagstones on top and block courses with mortar on the sides. The edges are worn and lit, in the colors of each realm.
- **Ocarina and Sol:** while the ocarina is out, the D-pad only plays notes; it no longer also picks an answer when Sol asks you something.
- **Tutorial fix:** in the tutorial's MENU step, D-pad up opens the menu even if the ocarina is still in your hands. Before, it played a note instead, and you could get stuck.

## Added in v33: CONTROLLERS FIXED, NEW TITLE SCREEN, BETTER INTRO AND LIGHT
- **Xbox controllers now play exactly like the PS5 controller:** bottom = jump, right = dash, left = shoot, top = sword.
  - Some Xbox-style controllers, and some tablets, report their buttons by *name* instead of by *position*. On those, B jumped and X swung the sword.
  - The first time a non-PlayStation controller is used on the title screen, the game shows a picture of a controller and asks for four presses (bottom, right, left, top). It remembers the answer for that controller.
  - You can redo it any time in **Settings > BUTTON SETUP**, or skip it with START/MENU.
  - An "Xbox Wireless Controller" was also being mistaken for a PlayStation controller, which showed ✕○□△ on screen. It now shows A B X Y.
- **New title screen:** a gothic cathedral at the edge of the Hollow, under a blood moon.
  - Its rose window glows behind the logo, clouds drift across the moon, and lightning flickers in the distance. Moonbeams fall over ruined arches lit by hellfire.
  - A lake of fire mirrors the cathedral, fog rolls over it, and the hero stands backlit by the glow.
- **Intro:**
  - The first shot now shows the Hollow itself: a swirling abyss with debris falling into it.
  - The second shot has a cathedral window pouring colored light.
- **Combat light:**
  - Hits and explosions flash light across the room.
  - Sword swings light up the floor around you.
  - Boss attack circles glow red as they charge.
- **Blades catch the light:** a glint runs along swords, spears, axes and scythes now and then.

## Added in v32: iPhone and iPad app
- **Hellfire Hollow now builds as an iPhone/iPad app** (Hellfire-Hollow.ipa on the Releases page). It is the same game as on Android and PC, full screen in landscape, with touch controls and controller support, and your saves are kept in the app's own folder.
- **How to install it for free (from your Windows PC):**
  1. On the PC, install **iTunes** and **iCloud** from Apple's website (not the Microsoft Store versions; if you have those, uninstall them first). Then install **Sideloadly** from sideloadly.io.
  2. Download **Hellfire-Hollow.ipa** from the Releases page.
  3. Plug the iPhone into the PC with a cable and tap **Trust** on the phone.
  4. Open Sideloadly, drag the .ipa in, type your Apple ID email, press **Start**, and enter your Apple ID password when it asks.
  5. On the iPhone: **Settings > General > VPN & Device Management**, tap your Apple ID and tap **Trust**. On iOS 16 or newer, also turn on **Settings > Privacy & Security > Developer Mode** (the phone restarts once).
- **The 7-day limit:** with a free Apple ID, Apple makes sideloaded apps stop opening after 7 days. Plug in and press Start in Sideloadly again (saves stay), or turn on Sideloadly's auto-refresh so the PC renews it over Wi-Fi.
- When a new build is out, the iPhone app tells you. Install the new .ipa the same way.

## Added in v31: THE HOLLOW MAESTRO
- **New boss: the Hollow Maestro**, Conductor of the Pit. A skeletal conductor in a tattered tailcoat with a wild white mane and a crown of thin horns floats above the floor, conducting with a bone baton. Two giant spectral hands, tied to his wrists by ghostly threads and burning with blue soul-fire at the wrists, play the arena like a drum:
  - **Crescendo:** the hands drum their way across the floor toward you, beat after beat. Enraged, he plays more and faster beats, and the last one sends out a shockwave.
  - **Sweep:** a hand sweeps a long stretch of the floor. Dash out of the row of circles.
  - **Clap:** the hands fly to both sides of you and clap together. Enraged, the clap sends out a shockwave.
  - **Baton:** the baton flicks out fans of glowing music notes.
  - **Grasp:** a hand rises high above you and dives down to grab. Enraged, both hands do it, one after the other.
- He joins the boss pool, so he can guard any realm's boss rooms.

## Fixed in v30: SMOOTH FRAME RATE (same look)
- **Why it dropped frames on strong PCs:** every frame the game sent the browser about 22,000 separate drawing commands, three quarters of them for the demons (about 600 per demon). Chapter 2 on Hard has many demons, and when Sol explores on his own the screen splits and everything is drawn twice. The browser handles those commands one at a time, so the graphics card was mostly waiting. A fast PC that runs big 3D games still slowed down, because the bottleneck was the number of commands, not the graphics card.
- **Demons now take about half the work.** Each demon is drawn into its own picture, which is redrawn every other frame (taking turns between demons) and placed at the demon's exact position every frame, so movement stays smooth. A hit flash, a new move or a size change redraws it at once. Claws, spikes, ribs, horn ridges, wing bones and teeth are drawn as one shape each instead of one shape per piece. A demon seen in both halves of a split screen is drawn once.
- **No more freeze at doors.** Each new room used to build its stone wall and floor all at once when you stepped in (a freeze of 40 to 100 thousandths of a second, every door, and Sol walks through a lot of doors). Now the rooms behind the doors you are walking toward are built a little every frame before you get there.
- **Laptops with two graphics chips** now run the game on the strong one.
- **The F3 FPS meter shows which graphics chip draws the game.** If it says SwiftShader, Microsoft Basic Render Driver or llvmpipe (shown in red), Windows is not letting the game use the graphics card: updating the graphics driver fixes that.
- None of the effects changed: the same lighting, shadows, fog, particles and detail on every effects setting, including CALM.

## Added in v29: REAL ROOMS, REAL LIGHT
- **Realistic stone walls.** Every room builds its own wall when you enter: courses of cut stone blocks that are each a little different (shade, size, chips, cracks), deep mortar, beveled edges catching the light, stone grain, damp streaks and grime, a heavy plinth at the base, stone-framed arches with keystones and deep recesses, iron torch sconces with soot stains above them, hanging banners, and a ceiling that fades into darkness. Each realm wears differently: moss and hanging vines in the Woods, algae and an old waterline in the Ruins, cobwebs and faint runes in the Crypt, glowing lava cracks in Hellfire, soot and ash drifts in the Ashen Wastes, frost and icicles in the Frozen Abyss, and stained-glass windows in the Blood Cathedral.
- **Realistic floors.** Real flagstones of different lengths instead of a checkerboard, each stone a different shade with worn edges, cracks and chips, plus puddles, moss, ash, frost patches, scorch marks or blood depending on the realm. The floor is drawn in true perspective.
- **Realistic light.** Warm, gently flickering torchlight that colors the stone, a soft light around each hero, glowing bullets and flames that light the floor around them, darkness tinted for each realm, light shafts with drifting dust, low fog over the floor, and soft shadows that every hero and demon casts away from nearby torches. Demons catch a rim of warm torchlight on their edges and the heroes a cool one.
- **Demons die for real.** Instead of blinking away, defeated demons topple over, sink to the ground and burn away into embers.
- **New boss: the Grave Warden**, Keeper of the Last Light: a towering armored undead with a hooked chain and an iron lantern of soul-fire that really lights the room around it. Watch for its lantern sweeps, spectral chains, homing soul orbs, and LIGHTS OUT, when the torches die down and hands burst from the dark floor.
- **New weapon type: Gauntlets**, armored fists with fast punch combos. Six of them (Thunder Knuckles, Ember Fists, Frost Gauntlets, Grave Knuckles, Sunfire Fists, Void Knuckles), each with its own signature: a flurry of punches and a ground-shaking uppercut that breaks shields.
- Calm effects mode keeps all of this gentle: the torches barely flicker and the light shafts are dimmer. On slower devices the game turns the extra lighting off by itself before it lets the frame rate drop.

## Added in v28: SIGNATURE SKILLS, GUNS, NEW LOOK
- **Every weapon has its own signature skill that matches its name.** Just keep pressing attack (Triangle / Y, J on a keyboard, SWORD on touch): the last hit of the combo fires it by itself, with the skill's name on screen. The first word of the name picks the power (Crimson heals you, Ember and Sunfire burn, Frozen freezes, Stormbound chains lightning, Void drags foes together, Hollow stuns and weakens, Gilded stuns with light, Cursed and Widow curse, Doom marks foes to explode, Grave raises bone spikes, Ripper makes foes bleed, Venom poisons, Hellhound sends ghost hounds...) and the last word picks the move (Fang bites, Talons and Claws rend, Hooks yank foes in, Reaper and Reaver reap, Whisper marks and cuts, Vow and Verdict call pillars of light, Oath bursts eight blades out, Edge throws a blade wave, Cleaver and Axe cleave, Sorrow rains tears, Requiem sends spirits, Howl blasts, Breaker and Maul split the ground, Rain, Heron, Lotus, Moon, Lance, Needle...). So "Ember Fang" and "Frozen Fang" are different skills, and all 100 sword names are different. The menu's EQUIPMENT page shows each weapon's signature.
- **Guns.** Eight guns, each with its own model in the hero's hands and its own way of firing: **Twin Hellhounds** (two pistols, one in each hand), **Grave Digger** (shotgun), **Nightglass Rifle** (sniper shot through every foe), **Hellstorm** (gatling that spins up), **Judgment Day** (rockets), **Thunderclap** (bouncing grenades), **Dragon's Breath** (flamethrower) and **Arc Caster** (chain lightning). You start with the pistols; boss and secret chests always give a new gun, other chests sometimes, and the statue shop sells them. A box next to your skills shows your gun.
- **New controls on a controller: L1 switches guns, L2 switches swords and spears.** Keyboard: G switches guns (R / F still switch weapons). Touch: the small arrows button switches guns.
- **More realistic heroes.** All-new body drawing on the same animations: longer legs and a more upright stance, a smaller head with a jaw, chin, ears, eyes, brows and nose, a neck, broad shoulders and a narrow waist, round shaded muscles, boots with soles, gloves with thumbs, bracers, thigh holsters, a belt with a buckle, a chest harness, a high collar, and a long coat split into four tails that sway and flutter. Hair is soft strands now: Ryn's is parted with bangs, Sol's is swept back (and more golden), Vesper's is slicked back.
- **More realistic demons.** Imps are wiry demons on bent-back legs with ribs, bat wings, curled horns, a snapping jaw and a spaded tail. Brutes are hulking giants with a barrel chest, tusks, horns, huge fists and glowing lava cracks. Wraith archers are hooded cloaks with skull faces and real recurve bows. Wisps are horned skulls with bat wings. Hellhounds have shaded muscles and a burning maw. Every boss gets round shading on its body too.
- **Sharper picture.** The game now draws at your screen's real resolution (up to 1920 x 1080) instead of stretching a 960 x 540 picture, so the new faces, hair, armor and text are crisp. If the frame rate drops, it lowers the resolution a step by itself and raises it again when there is room (the F3 FPS meter shows the current resolution).
- **New boss: the Gunslinger Revenant**, a skeleton outlaw in a wide-brim hat and a torn duster with two revolvers: quick-draw volleys (watch the aim lines), fan-the-hammer sprays, bullets that bounce off the walls, and the Dead Man's Hand (cards that blow up where they land).
- **New enemy: the Hellguard**, an armored brute with a tower shield. Hits from the front are BLOCKED. Go around it, or smash the guard with a heavy hit (signature skills, rockets, grenades, big lunges) for a GUARD BREAK.
- **New weapon types: Battle Axe** (huge cleaving swings) and **Rapier** (a fast, thin dueling sword), each with six names and signatures.
- **Sol uses guns too**: he gets every gun you find and switches between them in fights.
- FPS meter moved to **F3** (or the ` key), so F still switches weapons.

## Fixed in v27
- Saves that went through the old "create your hero" screen (removed in v24) had black hair on Ryn and Sol and had lost every weapon and the Spirit Ocarina. Ryn and Sol now always look like themselves, and loading such a save gives the ocarina back plus replacement weapons (once).
- Every player always keeps the Spirit Ocarina; starting CHAPTER 2 from the title gives a proper starting kit.
- Shorter Chapter 2 room title so it doesn't run into the hearts in split screen.

## Added in v26: SPEED
- **About twice as fast to draw.** The darkness/lighting layer used to cut a fresh soft-light shape for every lamp, enemy and bullet on a full-size layer (about half of every frame). It's now drawn on a small layer with one ready-made light shape. The floor is drawn as 3 shapes instead of about 400, arms and legs on the 3D models take 2 shapes instead of 6, and glowing bullets use ready-made glow images instead of live blur. Draw calls per frame dropped by about half; it looks the same.
- **Auto quality.** If frames start taking too long (lots of enemies, split screen), the game quietly turns down blur glows, particles and lighting detail, and turns them back up when there's room.
- **High refresh screens** (120/144 Hz) run a steady 60-72 fps instead of trying to draw every refresh.
- **PC:** the game now asks Windows for the graphics card even if Chrome isn't sure about the driver.
- **FPS meter:** press F3 (or the ` key) on the keyboard to show or hide it.

## Added in v25: CHAPTER 2 - THE OTHER HALF
- **The story continues.** After the first ending comes Chapter 2: long ago Vesper begged the Hollow for power, and it took half of him and grew that half into a giant demon. Ryn and Sol descend into the Abyss to win back his soul shards and put his other half back. (Already finished Chapter 1? CHAPTER 2 is on the title menu.)
- **Three new realms:** Ashen Wastes (falling ash), Frozen Abyss (snow), Blood Cathedral (crimson and gold).
- **Final boss: Vesper's Demon**, a giant winged demon with Vesper's white mane, torn coat and a giant sword: sword sweeps, hellfire rain, soul spirals, rift lines, slams and summons.
- **Story scenes** drawn in the game with the real characters and the demon, with a typewriter dialogue box (tap or press to continue, SKIP to skip).
- **New weapon type: Blood Lance** (uses the Spear moves).
- **Safer effects:** the full-screen impact flashes and the lightning screen flash are gone for good. In CALM (the default) there is no time-stop at all and no lightning; in NORMAL the time-stop is short and only lightly tinted.

## Added in v24
- **Updates inside the app.** The Android app and the installed Windows game check for a newer build when they start. If there is one, the title screen shows UPDATE AVAILABLE and an UPDATE option; picking it downloads and installs the new version, and your saves stay. (Android asks once to allow installs from Hellfire Hollow. The no-install .exe opens the download page instead.)
- **Calmer screen.** New EFFECTS setting in Settings: CALM (the new default), NORMAL or FULL. CALM turns off flashes, zooms, letterboxes, speed lines, lightning, the red heartbeat screen and the battle drums, and cuts screen shake and particles.
- **The open world is gone.** Beating realm 3 now ends the brothers' story (with a different ending if you've freed Vesper) and returns to the title. Nothing gets wiped.
- **New enemy: the Hellhound**, a fast molten dog with a snapping jaw (realm 2 and later).
- **New weapon type: Demon Claws**, three hooked blades on a gauntlet (uses the Twin Blades moves).

## Added in v23
- **New boss: the Iron Juggernaut**, a chained warden in plate armor: swings a spiked ball on a chain in a full circle around himself, sends three quake lines rumbling at you, stomps out shockwave rings you have to jump, charges and slams. Full 3D model with a glowing T-visor, curled horns and a spiked ball on a real chain.
- **New weapon type: the War Hammer**, the slowest and hardest hitting weapon (uses the Greatsword moves), with an iron-banded haft and a rune-lit hammer head.
- **Fix: Vesper actually hits now.** His rift circles, slashes and dashes used to vanish the moment they appeared, so he could never hurt you.
- **Fix: in the Gauntlet, Sol stays in the arena** instead of walking to the locked doors between waves.

## Added in v22: GAUNTLET
- **New mode: GAUNTLET** (title menu). One arena, endless waves. Every wave brings more and tougher demons, every 5th wave a boss, and the arena changes realm after each boss. Clearing a wave heals 2 hearts and revives a downed brother. Each boss drops a weapon chest. Your best wave is saved, and dying puts you straight back in for another run.
- **Bosses ENRAGE** below a third of their health: a roar, a shockwave, a burning red aura, faster movement and shorter rests between attacks.
- **Every boss is 3D now.** The **Watcher** is a floating eyeball with an iris that turns to follow you, veins, a spinning ring of runes, orbiting eyelets and hanging tendrils. The **Hollow Duelist** is an armored knight with a horned helm, glowing visor, pauldrons, a torn cape and a long glowing sword he raises to strike.
- The title menu spaces its rows tighter on PC, where EXIT makes eight.

## Added in v21: OVERDRIVE
- **Kill-cam.** The final blow on a boss freezes the frame, flashes an anime impact frame, zooms in, drops cinema bars and slams **DEMON SLAIN** while time crawls. Finishing a room with a kill gets a short slow-motion beat and **CLEARED**.
- **Perfect Dodge → WITCH TIME.** Dash through a bullet, a telegraphed boss attack or a lunging demon at the last moment: the world turns cold and grey, a clock ring appears, and enemies, their bullets and hazards slow to about a fifth of their speed for over two seconds while you keep full speed. It recharges after a few seconds.
- **Inferno Surge.** Triggering Demon Surge now sets your hero on fire: a shockwave throws nearby demons back, a roar and a burning aura with rising embers stay for the whole Surge.
- **Soul shatter.** Demons burst into glowing shards that fly, spin and bounce on the floor (bosses explode into dozens).
- **Battle drums.** An adaptive drum layer (kick, snare, hats, boss toms) plays under the music in fights and gets heavier as your style rank climbs. Rank-ups to A, S, SS and SSS play a power chord.
- **Atmosphere.** Lightning storms with thunder in the Violet Crypt and Hellfire Hollow, drifting embers, a film vignette, and a heartbeat with a red pulse when your health is low.
- **New 3D model: the Ember Drake** is now a full dragon: beating membrane wings with glowing veins, an S-curved neck, horned head with a hinged jaw, a belly that glows before it breathes, a roaring fire cone, and a swaying spiked tail.
- If your system asks for reduced motion, the impact frames, zooms and lightning flashes are turned off.

## Added in v20
- **Vesper fix.** He now waits behind exactly one tune door, and only in the last realm (realm 3); Ryn senses him when that realm starts. Other tune doors give normal hidden guardians. His room always holds him, never a different boss, until you beat him once. His health bar and speech can no longer get stuck on screen.
- **New 3D model: the Horned Tyrant** is now a full demon lord (hooves, armored chest, wings, tail, claws, curved horns, glowing eyes) instead of round blobs.
- **New boss: the Hex Matriarch**, a floating witch with a staff: curse-circle rings, lance fans, skull storms, a big curse zone, teleports and summons.
- **New weapon type: the Katana** (fast, long reach, built-in critical hits) with its own curved blade, round guard, wrapped handle and red tassel. It drops from chests and the statue like other weapons.
- Sol's floor pathfinding fix: he no longer gets stuck next to some switchback stairs.

## Added in v19
- **Sol explores on his own.** Every so often he heads off through the doors to rooms nobody has cleared, fights there alone (split screen shows him), grabs chests, then comes back to find you.
- **He comes running when you need help**: if you're low on health, fighting a boss, or down, he walks to your room through the doors.
- **He climbs.** Sol checks every block in a room, works out which ones he can reach with a jump or a double jump, and plans a route up stairs, ziggurats, switchbacks, floating slabs, pillars, bridges and moving lifts. He follows you up there and climbs to the prizes on top.
- **Real pathfinding on the floor**, so he walks around blocks instead of getting caught between them.

## Added in v18
- **Sol plays on his own.** With no second controller, your brother Sol joins as an AI partner (title menu: SOL ◀ AI PARTNER / OFF ▶). He notices nobody is holding his controller and enjoys his freedom.
- He picks targets (protecting Ryn first), combos, uses skills, lands perfect Rift Cuts, shoots flyers, and dodges telegraphed attacks and bullets.
- He steers around walls and blocks instead of walking into them, gets unstuck by himself, and follows you from room to room.
- He equips his best weapon, opens chests you walk past, and buys his own heart containers and gold orbs at the statue with his own red orbs.
- If he goes down he gets back up after a few seconds. Plug in a real second controller and a person takes over; unplug it and Sol is free again.
- Enemies no longer walk into walls and blocks either.

## Added in v17

- **The story**: three brothers fell into the Hollow. **Ryn** (player 1, blue) and **Sol** (player 2, orange) woke up. **Vesper**, the dark-haired eldest, never did. The figure in the intro is Vesper.
- **Find Vesper**: he waits behind a tune door, in a secret guardian room. Duel him (teleports, dashing slashes, rift circles, parries, spirit swords in phase 2). Win and he talks, leaves you the legendary blade **Duskfang**, and disappears... "Find me at the bottom of the Hollow."
- **The brothers react to the game** (getting hit, low health, triple kills, S rank, bosses, chests, secrets, new realms, healing, a brother going down) and, with two players in the same room, **talk to each other** between fights.
- **D-pad answers the hero's questions**: left = first answer, down = middle, right = last. The D-pad no longer moves the hero (up still opens the menu).
- **Sharper look**: every coat, body and limb part is now shaded with light and shadow instead of flat colour.
- Fixed: hero speech bubbles were replacing the floating damage numbers.

## Added in v16

- **New main menu**: after the intro the title shot itself is the menu (like Devil May Cry 5): NEW GAME, CONTINUE, TUTORIAL, DIFFICULTY, SETTINGS (and EXIT on PC). The demo still starts after 20 seconds of no input.
- **The hero notices when you stop playing.** After about 20 quiet seconds he turns to you and talks. Answer with X / A, Circle / B, Square / X (1 2 3 on a keyboard, or tap): "I'm here!", "Taking a break." (he sits down too) or "Tell me something." (he talks about your run, the realm, your weapon, the time where you are). Ignore him and he wanders, practises, whistles and eventually sits. Move and he gets back to work.

## Added in v15

- **Intro cinematic** when the game opens (any button skips it).
- **Demo play**: leave the title screen alone for 20 seconds and the game plays itself. Any button stops it.

## Added in v13

- **Menu (D-pad UP on a controller, Tab on a keyboard, MENU button on touch).** Four pages on a box that turns in 3D like Ocarina of Time's pause screen. Turn it with L1 / R1 or left / right (Q / E on a keyboard), choose with X / A (Enter), back with Circle / B (Shift), close with Options / Start or Tab.
  - EQUIPMENT: pick the weapon you hold.
  - SKILLS: the three skill inputs (R1 + Triangle + back, R1 + Triangle + forward, R1 + Circle) can each hold any skill you own, or nothing.
  - SHOP: spend red orbs while standing next to the golden Divinity Statue in each realm's first room. Skills you buy, and extra hearts, are kept between runs.
  - STATUS: your run.
- **New skills to buy**: Stinger (lightning lunge, 150 orbs), Helm Breaker (leap and smash, 250), Million Stab (rapid stabs, 350), Spirit Swords (phantom swords rain down, 600). The shop also sells extra hearts, healing, Demon Surge refills, a rare weapon (220) and a legendary weapon (1500).
- **Lock-on with no enemy**: holding the lock button keeps the hero facing the same way while you move, so back / forward skill inputs work anywhere.
- **3D demons**: imps, brutes, wraith archers and wisps are now lit 3D models that turn, walk and wind up their attacks.
- **Glitch handling**: one broken drawing never stops the game or sends you to the title any more; only that one thing is skipped. The last glitch is shown, readable, in the pause menu and on the title screen.

## Added in v12

- **Ocarina lessons in the tutorial**: switch to the Spirit Ocarina, play notes, open a tune door by playing the 5 notes shown above its stone tablet, then walk into the portal it opens. In the realms, tune tablets sit on top of platforms, so climb up first. You can't walk while playing, so switch back to a weapon to move.
- **3D bosses**: the Hollow Wyrm, Web Weaver and Stone Colossus are now built from lit 3D parts that turn to face you.
- **Wyrm fixed**: its body is a real chain that can no longer come apart. After it burrows or lunges, the body forms again behind its head, and the body is solid, so it pushes you away.

## Added in v11

- **Tutorial / practice room**: press `H` on the title screen (keyboard), the top face button (`Triangle` / `Y` / `X` on Switch) on a controller, or tap the TUTORIAL box on the touch screen. It is also the last item in the pause menu. You get a room with monsters that cannot hurt you and 15 short lessons. The prompts show the real button names for what you are using right now: the on-screen buttons glow on touch, PlayStation or Xbox or Switch button names on a controller, and key names on a keyboard. Skip a lesson with `N`, the left-stick click, or the SKIP button.
- **Bullets and effects follow the hero's height.** Bullets leave the gun's real muzzle, and slams, rings, sparks and the Rift Cut wind-up now appear on the platform or pillar you are standing on instead of on the floor below.
- **Safety net.** If something ever goes wrong inside the game loop, the game recovers by itself instead of freezing on a dark screen. The Android app also restarts its web view if Android closes it for memory, and the game pauses by itself when the app goes to the background.

## Controls added in v10

- **Taunt**: `T` on the keyboard, `Select` (or the right-stick click) on a controller, or the yellow **TAUNT** button on the touch screen. It plays a showy pose and raises your style rank. Repeating it fast gives less each time, and you are not protected while you do it.
- **Every weapon has its own move set.** Sword: two quick cuts and a spin. Greatsword: overhead chop, wide sweep, ground slam. Twin Blades: fast flicks and a cross slash. Spear: long thrusts and a charging impale. Scythe: wide reaping arcs and a whirlwind.
- **Rift Cut**: tap for a small cut in your weapon's style. Press it again at the golden moment for the big one, where the hero streaks through every enemy and cuts them as he goes.

## Install and update

Every push to `main` builds a new APK automatically (about 2 minutes). When it finishes:

1. Open the repository's **Releases** page and tap **Hellfire Hollow (latest build)**.
2. Tap `Hellfire-Hollow.apk` to download it, then tap the download to install. Android treats it as an update of the app you already have, and your settings stay.

The same file is also on the run's page under **Artifacts** as a zip.

All builds are signed with the key stored in `app/hellfire.keystore`, which is what lets Android accept them as updates. Keep that file. This is a personal-use build, not a Play Store release.

## Updating the game later

Replace `app/src/main/assets/index.html` with the new game file, keep the extra layout lines at the end of its first `<style>` block (the ones starting with `html,body{margin:0;height:100%`), and run the workflow again.
