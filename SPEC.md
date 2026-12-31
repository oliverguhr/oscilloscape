# Oscilloscape — Game Specification

## 1. Vision & Design Pillars

**Oscilloscape** is a minimalist wireframe vector arcade space shooter.

- **Easy to pick up, escalating challenge:** Immediately intuitive to play without explanation, gradually ramping up in difficulty over time.
- **Action through density, not visual clutter:** Because the visuals are deliberately stripped back, the game thrives on having *a lot going on* — dense formations, projectiles, particles, chain reactions, and brisk pacing.
- **Crisp, minimalist animations:** Expressive visual feedback through clean, lightweight effects (expanding shockwave rings, decaying pixel debris, flickering rocket trails, spinning power-ups, parallax starfield, invincibility blink).
- **Minimalist CRT / vector aesthetic:** Pure black background, sharp white wireframe lines, and grayscale for depth and fading. Accent colors are used sparingly and intentionally (green for upgrades, red for extra lives, so they stand out immediately in the chaos).
- **Text is allowed:** Used for the wave and score counters, and allowed elsewhere (e.g., title screens, prompts, or menus) as long as it fits the minimalist aesthetic.
- **Technically lean:** Plain HTML5 2D Canvas with zero external libraries.

---

## 2. Tech & Architecture (Current State)

- **Structure:** Single file (`index.html`) containing HTML, CSS, and vanilla JavaScript.
- **Self-check:** `node test.js` runs the enemy cluster and progression logic from `index.html` without a browser.
- **Simulation:** Fixed 60 Hz logic timestep (`requestAnimationFrame` with accumulator and delta clamp) so game speed is identical on 60/120/144 Hz displays.
- **Rendering & Scaling:**
  - Logical playfield starts from a `480×640` baseline and expands proportionally to fill the entire viewport (no letterboxing, no stretching).
  - Canvas backing store uses `devicePixelRatio` to keep vector lines crisp on HiDPI displays.
  - On window resize, active entities and starfield density adapt dynamically.

---

## 3. Controls (Current State)

| Input | Action |
|---|---|
| Move mouse / touch | Ship flies to the pointer (see Physics) |
| Hold mouse button / touch | Continuous fire |
| Arrow keys | Move / fine-tune ship position |
| `Space` | Continuous fire |
| `P` | Toggle pause |
| `R` (on Game Over) | Restart |
| Tap (touch, on Game Over) | Restart |
| `F` | Toggle fullscreen |

The mouse cursor is hidden during active gameplay and restored on pause or game over.

---

## 4. Core Mechanics (Current State)

### Physics
One idea explains all motion: everybody cruises forward through empty space at a constant speed. There is no gravity and no drag, so things keep moving the way they were pushed.

- **Debris flies away from the player** (`BLAST`): the shots that destroy a ship throw its remains in the direction they were flying, the lighter the ship, the faster. That outweighs most of the ship's own momentum, even of a diving attacker, so debris does not come at the player.
- **Thrusting forward is hard, dropping back is easy:** the player's ship accelerates about twice as fast backward as forward (`PLAYER_ACCEL`, `PLAYER_MAX`), and enemies climb more slowly than they come down.
- **Mass and inertia:** every ship has a mass (cells × mass of the type). Its engines can only change its velocity by a limited amount per frame. Big ships have bigger engines, but not in proportion: a cross of 100 needs about five times as long as a single Drone. Thrust builds up instead of switching on and off.
- **The player's ship has mass too:** it accelerates towards the pointer and brakes in time, almost without overshooting. Sideways it is quick. Forward and backward the thrust has to build up first: 300 px take a bit more than a second, and at full speed forward the ship slides on about 40 px before it drops back. Wingmen follow with a short delay.
- **Room in front:** the player cannot fly further forward than 190 px below the top edge (`PLAYER_TOP`), so enemies always have space to get in front.
- **Leaning:** ships lean into their turns, small ones clearly, large ones hardly. The rim of an enemy never moves more than about 5 px, so hits still match the picture.
- **Shots follow the nose:** the guns are fixed to the hull. While the player's ship leans to one side, all its shots (lasers, side lasers, the launch of rockets) and those of the wingmen fly in exactly that direction. Fast sideways flight tilts the ship up to 34° (`MAX_TILT`), so the player can shoot diagonally. Small corrections hardly tilt it, so aiming straight ahead stays precise.
- **Hits push:** every shot pushes a ship back and turns it, the lighter the more. The shots that break a ship also push its pieces back.
- **Fragments** fly apart from their common center, while that center drifts away from the player.
- **Contact:** ships push apart like springs and lose their closing speed; the lighter one gives way.

### Player
- Starts with full health (5 HP) and upgrade level 1.
- Continuous firing at a fixed rate while fire is held, 3.5 times as fast as long as there is energy in the buffer.
- On collision with an enemy:
  - Loses 1 HP and one upgrade, but never falls more than one upgrade behind the current wave's level.
  - Brief invincibility window (ship blinks).
  - A single enemy is also destroyed (with explosion); a cluster breaks into its pieces instead.
  - Reaching 0 HP triggers **Game Over**.

### Energy Buffer
Rewards pausing and firing in bursts instead of holding the trigger all the time.

- While the player is not firing, the buffer fills with up to 48 shots. It is full after about 3 seconds.
- When the player fires again, buffered shots leave at 3.5 times the normal rate (`BOOST`, 30 instead of 8.6 volleys per second) until the buffer is empty (1.6 seconds), then the normal rate applies. Wingmen fire along.
- Charging starts a quarter of a second after the trigger is released, so rapid tapping does not fill the buffer.
- A pause pays off a little: charging fully and emptying the buffer gives about 24 % more shots than firing all the time. The real gain is having them when they count. A faster boost with the same number of shots is stronger, because the next charge starts sooner, so the charging speed (`ENERGY_CHARGE`) has to be balanced along with it.
- A small gauge right below the ship shows the charge. It is fixed to the tail and leans with the ship.

### Weapon Progression (16 Upgrade Levels)
The ship has four guns. Each new gun starts at half fire rate and reaches the full rate with the next upgrade. The guns already on board always keep firing at full rate, so every upgrade adds firepower.

| Level | From wave | Upgrade |
|---|---|---|
| 1 | 1 | Single laser, half rate |
| 2 | 2 | Single laser, full rate |
| 3 / 4 | 4 / 6 | Twin parallel lasers, half / full rate |
| 5 / 6 | 8 / 10 | Two angled side lasers in addition, half / full rate |
| 7 / 8 | 13 / 15 | **Homing rockets** in addition, half / full rate: at full rate every 3rd shot; they steer toward the nearest enemy ahead, deal 3 damage and leave a particle trail |
| 9 / 10 | 20 / 22 | Left / right wingman with a single laser |
| 11 / 12 | 24 / 26 | Left / right wingman: twin lasers |
| 13 / 14 | 28 / 30 | Left / right wingman: side lasers |
| 15 / 16 | 32 / 34 | Left / right wingman: rockets |

### Wingmen
Two identical ships that fly in formation behind the player and copy every move and shot. They take turns getting upgrades, so the formation stays balanced. Their guns always fire at full rate.

- Any ship of the formation can collect power-ups.
- Wingmen cannot be hit themselves. If the player is hit, the ship that was upgraded last loses that upgrade; a wingman with only a single laser is lost and returns with the next upgrade.
- The HUD shows one weapon indicator per ship.

### Power-Ups
- When a wave offers a new upgrade, its strongest enemy carries it. There are no random drops.
- **Catching up:** while the player is missing upgrades for the current wave (after a hit, a missed power-up, or an escaped carrier), the next destroyed enemy drops one, until the player is back at the wave's level. Never more are on their way than are missing.
- If the carrier is a cluster, only one of its pieces keeps the upgrade when it breaks.
- Drift slowly downward (spinning green square with core pixel).
- Collecting one raises the upgrade level by 1; at the wave's level, it awards 5 bonus points instead.

### Extra Lives
Help in the first 30 waves, above all for beginners. The better the player, the less it changes.

- **Every hit gives back a share of a life** (`RESCUE` in `index.html`), depending on how many lives are lost by then. As soon as a whole life has added up, the next destroyed enemy that does not drop an upgrade drops a heart. Hearts are earned, never random, and a player without losses never sees one.
- The share fades evenly with the waves:

  | Wave | 1–5 | 8 | 10 | 12 | 15 | 20 | 25 | 30 | from 31 |
  |---|---|---|---|---|---|---|---|---|---|
  | first lost life | 50 % | 44 % | 40 % | 37 % | 31 % | 21 % | 12 % | 2 % | 0 % |
  | from the second on | 100 % | 88 % | 81 % | 73 % | 62 % | 42 % | 23 % | 4 % | 0 % |

- Drift slowly downward (beating red heart; its shape differs from the upgrades, not only its color). Each one restores 1 HP. A missed heart is lost.
- **Measured with bots** in a wide window (16:9), 200 games each (72 for the last one), half of the games got at least to: beginner Wave 13 (5 without hearts), average player Wave 16 (7), good player Wave 17 (10), very good player who also saves energy Wave 22 (18). An earlier version faded out by Wave 16; playtests showed too few hearts from Wave 12 on. In a narrow window (480 px) everybody gets much further.

### Enemy Types
| Type | Shape | Behavior | Role |
|---|---|---|---|
| **Drone** | Small diamond | Swarm: keeps its lane, hides behind Heavies, then darts straight out | Basic enemy, 1 hit |
| **Sweeper** | Triangle, nose towards the player | Hunter: stalks the player from beside the line of fire, then swoops down in an arc | Agile mid-tier enemy, higher HP |
| **Heavy** | Hexagon with center bar | Descends steadily and slowly moves in front of the player | Shield ship: tough, leads the formation and covers the others |
| **Control ship** | Octagon with antennas and a turning radar beam, thick shield | Hovers at the top, on the side away from the player, behind two guards | From Wave 21: commands all other ships, see below |

*(Enemies do not fire projectiles yet; threat comes from targeted dives, collision and formation density.)*

### Enemy Behavior
Ships fly as if they had a plan. Drones and Sweepers up to level 3 do all of the following; larger ones only close in slowly. The numbers are in `PLANS` and `SKILLS` in `index.html`.

**The fleet gets smarter.** Every ship follows one goal at a time, and every turn has a reason. Nobody swings from side to side just to look busy.

| From wave | Trick | What a ship does |
|---|---|---|
| 1 | Headlong | Flies straight down, then rushes at the player |
| 5 | **Dodge** | Leaves the player's line of fire (the nose, not only the shots) to the nearer side. Reaction time (`REACTION`): 1 second at first, 1/3 second from Wave 19 on. A ship cornered at the edge attacks instead |
| 8 | **Sneak** | When it is its turn and the player is far away (22 % of the width, at least 170 px), it does not attack. It slips past along the edge at three times the speed and costs points. If the player gets within 150 px, it turns and rams. One ship at a time, one more every 8 waves |
| 12 | **Learn** | The fleet aims where the player usually dodges to, see below |
| 21 | **Command** | Pincer attacks, see Control Ship |

- **Learning from the player:** each time an attacker gets past, the fleet notes how far and to which side the player dodged, separately for the left, middle and right third of the screen (`game.habit`, a running average). Attackers then aim that far beside the player. Measured: against a player who always dodges to the right, 30 % of the first ten attacks hit and 60 % after that; against one who varies, 1 to 3 %. It starts from zero in every game. A neural network trained live was considered: a game yields far too few attacks to train one, and its difficulty could not be controlled.
- **Commitment:** 140 px before the player, an attacker stops following and goes for a fixed point (`COMMIT`), so dodging works and the side matters.

- **Everybody at their own pace:** eager ships fly and react up to 30 % faster than average, others are slower (`nerve`), so the fleet loosens up and never slides sideways as one block.
- **No overlapping:** ships steer around allies ahead and push apart when they come close.
- **Taking cover:** ships near a Heavy that is large enough line up behind it and move along with it. They leave when the Heavy is destroyed, gets close to the player, or when it is their turn to attack.
- **Diving:** after a random wait, a ship dives at the player with a visible engine trail. The number of simultaneous divers grows from 1 to 6 (one more every 5 waves).
- **Fair attacks:** ships only start a dive from the front, with enough distance to be shot down. Anything level with the player never rams from the side.
- **Falling behind and coming back:** when the player gets past a ship, it does not give up. It makes room to the side, passes the player at a distance, gets in front again and attacks after a few seconds. Only ships already near the bottom edge (last 140 px) fly on and leave the screen. When the player stays far up, small ships hold their height in front of them instead of sinking past.
- **Formation:** ships keep their formation until they enter the screen. Pieces of a broken ship tumble briefly before they act on their own.

### Control Ship
The enemies have learned that numbers alone do not work, so from Wave 21 on they try a better strategy.

- **Arrival under cover:** the wave comes in tightly packed. In front fly two Heavies side by side with a few small ships on their flanks, right behind them the control ship with the rest of the fleet. The giants (level 5) come last, because they would hold up everything. The control ship appears after 2 to 3.5 seconds, while most of the fleet is still alive, and takes command from then on.
- **Under command**, while the control ship is alive:
  - The two strongest Heavies (up to level 4) guard it, the other Heavies lead a left and a right wing.
  - Drones and Sweepers up to level 3 stop attacking on their own. They look for cover behind the Heavies of their wing from twice as far away, or wait on their flank.
  - **Pincer attack:** on a signal (ring around the control ship, radio links light up), the same number of ships from both wings dives at once, swinging in from outside. The first of each wing goes for the player, the others cut off the way out. The first attack comes 2 seconds after its arrival, then about every 2.5 seconds, with 3 ships per wing at first and one more every 6 waves.
- **When it is destroyed**, all ships are confused for a moment and then follow their usual plans again.
- **Armor:** `CONTROL_HP` in `index.html`, 234 hits in Wave 21, growing with the player's firepower, so that a full energy buffer cannot destroy it before its first attacks. Ramming costs it 20 hits but does not destroy it. It earns 50 points and never leaves the screen, so it has to be destroyed.
- **Balance:** only one thing gets harder at a time. A wave with more ships is followed by the same fleet under command, then comes the next larger fleet.
- **The player's choice:** hunting the control ship ends the attacks early but leaves the flanks open; clearing the attackers first is safer but takes longer.

### Ships Made of Ships
Enemies build larger ships out of smaller ones. Each level is made of copies of the level below and breaks into exactly those copies, down to single cells. Every type follows its own geometric pattern:

| Level | Drone (squares) | Sweeper (triangles) | Heavy (hexagons) |
|---|---|---|---|
| 1 | 1 | 1 | 1 |
| 2 | 2, rectangle | 3, triangle with a hole | 2, linked by lightning |
| 3 | 4, square | 9 | 4, ring |
| 4 | 20, cross with four arms | 27 | 8, two rings |
| 5 | 100, cross of crosses | 81 | 16, ring of rings |
| **Pattern** | **Vicsek fractal** (from level 4) | **Sierpinski triangle** | Ring of rings |
| **Breaks into** | 2 halves, from level 4: center and 4 arms | 3 triangles | 2 halves |
| **After breaking** | Pieces tumble, then each follows its own goal | Same | Pieces keep shielding |

- Sweeper ships carry a reactor pulsing in their central hole.
- **Heavies are shield ships:** a visible shield wraps around the whole ship, however many hexagons it has. It is also the health display: drawn thinner than the hull, it disappears from the back in step with the remaining strength, so the last bit protects the front where the shots come in. When it is gone, the ship breaks and every piece raises its own shield. Shields stop shots everywhere, also between the hexagons.
- **Bond strength** = combined HP of the cells. Hits on any cell damage the bond.
- When the bond breaks, the pieces drift apart, tumble for a moment and carry their own full bond (or cell HP).
- Score is awarded per destroyed cell: Drone 1, Sweeper 2, Heavy 5. Breaking a bond gives none.
- Hits needed until everything is destroyed (cells × cell HP × level):

| Type | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| **Drone** | 1 | 4 | 12 | 80 | 500 |
| **Sweeper** | 2 | 12 | 54 | 216 | 810 |
| **Heavy** | 6 | 24 | 72 | 192 | 480 |

### Escaped Enemies
Enemies that leave the bottom of the screen return behind the next wave's formation, with their remaining HP and bonds intact. Each time one gets through, it costs half the points its cells would have earned; the score never drops below zero. The counter shows whole points, half points are kept internally. Without this rule, ignoring a cluster would be safer than breaking it.

### Wave Progression
Once all enemies are cleared or have left the screen, the next wave spawns after a brief pause. Rule of thumb: **first the new enemy, then the weapon that answers it.**

The table mirrors `WAVES` in `index.html`; balance changes belong there. Counts are ships per level, smallest first. The upgrade level is the highest one available (see Weapon Progression); the upgrade is carried by the strongest enemy of that wave. From Wave 21 on, every other wave is the same fleet as before plus a control ship, whose armor is the second number under Hits.

| Wave | New | Drones | Sweepers | Heavies | Hits | Upgrade level |
|---|---|---|---|---|---|---|
| 1 | Drones | 4 / 0 / 0 | – | – | 4 | 1 |
| 2 | Upgrade: full fire rate | 6 / 0 / 0 | – | – | 6 | 2 |
| 3 | **Drone level 2** | 4 / 2 / 0 | – | – | 12 | 2 |
| 4 | Upgrade: twin laser | 3 / 4 / 0 | – | – | 19 | 3 |
| 5 | **Drone level 3** | 6 / 2 / 1 | – | – | 26 | 3 |
| 6 | **Sweeper**; Upgrade: twin laser, full rate | 0 / 4 / 0 | 5 / 0 / 0 | – | 26 | 4 |
| 7 |  | 4 / 2 / 2 | 4 / 0 / 0 | – | 44 | 4 |
| 8 | **Sweeper level 2**; Upgrade: side lasers | 4 / 4 / 0 | 2 / 2 / 0 | – | 48 | 5 |
| 9 |  | 4 / 2 / 3 | 0 / 2 / 0 | – | 72 | 5 |
| 10 | **Sweeper level 3**; Upgrade: side lasers, full rate | 6 / 3 / 2 | 0 / 0 / 1 | – | 96 | 6 |
| 11 | **Heavy** | 4 / 6 / 0 | 4 / 1 / 0 | 2 / 0 / 0 | 60 | 6 |
| 12 |  | 4 / 4 / 3 | 2 / 2 / 0 | 3 / 0 / 0 | 102 | 6 |
| 13 | **Heavy level 2**; Upgrade: rockets | 6 / 4 / 2 | 2 / 3 / 0 | 1 / 2 / 0 | 140 | 7 |
| 14 |  | 4 / 4 / 4 | 1 / 0 / 1 | 1 / 2 / 0 | 178 | 7 |
| 15 | **Heavy level 3**; Upgrade: rockets, full rate | 8 / 4 / 3 | 2 / 1 / 1 | 0 / 2 / 1 | 250 | 8 |
| 16 | **Drone level 4** (cross) | 8 / 6 / 2 / 1 | 4 / 2 / 0 | 3 / 1 / 0 | 210 | 8 |
| 17 |  | 6 / 6 / 2 / 1 | 2 / 2 / 1 | 0 / 1 / 0 | 240 | 8 |
| 18 | **Sweeper level 4** | 6 / 4 / 1 | 2 / 0 / 0 / 1 | 1 / 2 / 0 | 308 | 8 |
| 19 |  | 6 / 6 / 3 / 1 | 0 / 2 / 1 | 0 / 2 / 1 | 344 | 8 |
| 20 | Upgrade: left wingman | 4 / 4 / 3 / 1 | 0 / 2 / 1 | 0 / 1 / 2 | 382 | 9 |
| 21 | **First control ship** | 4 / 4 / 3 / 1 | 0 / 2 / 1 | 0 / 1 / 2 | 382 + 234 | 9 |
| 22 | Upgrade: right wingman | 6 / 4 / 0 / 1 | 0 / 2 / 0 / 1 | 0 / 1 / 2 | 510 | 10 |
| 23 | Control ship | 6 / 4 / 0 / 1 | 0 / 2 / 0 / 1 | 0 / 1 / 2 | 510 + 286 | 10 |
| 24 | **Heavy level 4**; Upgrade: left twin laser | 4 / 6 / 3 / 2 | 0 / 0 / 2 | 0 / 2 / 0 / 1 | 572 | 11 |
| 25 | Control ship | 4 / 6 / 3 / 2 | 0 / 0 / 2 | 0 / 2 / 0 / 1 | 572 + 338 | 11 |
| 26 | **Drone level 5** (cross of crosses); Upgrade: right twin laser | 10 / 0 / 0 / 0 / 1 | 0 / 4 / 0 | 0 / 0 / 2 | 702 | 12 |
| 27 | Control ship | 10 / 0 / 0 / 0 / 1 | 0 / 4 / 0 | 0 / 0 / 2 | 702 + 390 | 12 |
| 28 | Upgrade: left side lasers | 4 / 4 / 2 / 4 | 0 / 2 / 1 | 0 / 0 / 1 / 1 | 706 | 13 |
| 29 | Control ship | 4 / 4 / 2 / 4 | 0 / 2 / 1 | 0 / 0 / 1 / 1 | 706 + 442 | 13 |
| 30 | **Heavy level 5**; Upgrade: right side lasers | 6 / 4 / 4 / 1 | 0 / 0 / 3 | 0 / 0 / 2 / 0 / 1 | 936 | 14 |
| 31 | Control ship | 6 / 4 / 4 / 1 | 0 / 0 / 3 | 0 / 0 / 2 / 0 / 1 | 936 + 494 | 14 |
| 32 | Upgrade: left rockets | 6 / 6 / 3 / 2 | 0 / 0 / 2 / 2 | 0 / 2 / 0 / 1 | 1006 | 15 |
| 33 | Control ship | 6 / 6 / 3 / 2 | 0 / 0 / 2 / 2 | 0 / 2 / 0 / 1 | 1006 + 546 | 15 |
| 34 | **Sweeper level 5**; Upgrade: right rockets | 8 / 8 / 4 | 0 / 0 / 0 / 0 / 1 | 0 / 2 / 2 | 1090 | 16 |
| 35 | Control ship | 8 / 8 / 4 | 0 / 0 / 0 / 0 / 1 | 0 / 2 / 2 | 1090 + 598 | 16 |

- **From Wave 36:** Waves 30–35 repeat endlessly, 25 % fuller every round, but never with more than one control ship. From Wave 42 on, each round is also 30 % of the base speed faster.
- **Formation:** a line (Waves 1–2), a V (up to 10 enemies) or a wedge of rows, strongest ships in front and in the middle of each row (waves with a control ship: see Control Ship). Rows make room for the size of their ships and spread across the full width of the window, so wide windows are harder than narrow ones.
- **Measured balance:** a bot with human-like aiming errors that aims ahead of moving targets and splits its fire between the control ship and its attackers, starting at Wave 20, reached Wave 21 to 46 in a wide window (16:9), half of the runs at least Wave 32. Starting at Wave 1, half of the runs reached Wave 22 or more. When the control ship arrives, about 90 % of the fleet is still there. A bot that only waits for the control ship and unloads a full energy buffer on it from close range has to survive three to four pincer attacks. Not yet confirmed by playtests.

---

## 5. Visual Feedback, HUD & Game States (Current State)

- **Background:** 3-layer parallax starfield (speed and brightness scaled by depth).
- **Hits & Explosions:**
  - Hits emit small spark particles.
  - Damage opens a shaking crack between the pieces of a cluster (lightning whips and flickers, reactors pulse faster), which then breaks with sparks and a small ring.
  - **Destroyed ships break into their own lines**, and every type does it in its own way (`WRECKS` in `index.html`): Sweepers splinter, Heavies drift apart slowly while their shield rips and discharges in lightning.
  - **Squares crumble to pixel dust:** ships are built from smaller copies of themselves, and the smallest copy of a square is a pixel. A destroyed Drone turns into 36 grains, coarse and fine, that keep its shape for a moment, then the loose ones are blown ahead, away from the player, and the rest thins out behind them. It crumbles at once, after breaking into four smaller squares, or after tumbling on for a moment.
  - **No two explosions are the same:** all the other ships either shatter into their edges, break into two halves at a random corner, or tumble on (flickering) and burst a moment later. Force, spin, sparks and the shockwave ring vary as well. Rocket kills are stronger, with a double ring and larger debris.
  - **Finale of the control ship:** it trembles and burns with small explosions for almost a second while its radio links to all ships tear and shrink back, then it blows up with large shockwaves. It is harmless from the moment it is destroyed.
- **HUD:**
  - Top-left: Health (triangles) and weapon level of each ship below it (one tick per gun, lit halfway at half fire rate).
  - Top-center: Wave counter (`WAVE 12`).
  - Top-right: Score counter (`SCORE 123`).
  - Below the ship: Energy gauge.
- **Overlays:**
  - **Pause:** Two vertical bars centered on screen.
  - **Game Over:** Scanline overlay, pulsing X mark, final wave and score, and blinking restart prompt.

---

## 6. Next Progression Steps (Planned)

**Nothing below is implemented yet.**

- **Mixed clusters:** a Heavy core with a Drone shell.
- **Relinking:** loose cells join up again if left alone.
- **Rewards beyond the wingmen:** weapon perks (piercing shots, double damage to bonds, lightning that jumps through a cluster).
- **Visible progress:** a saved high score.
