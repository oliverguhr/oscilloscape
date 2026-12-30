# Oscilloscape — Game Specification

## 1. Vision & Design Pillars

**Oscilloscape** is a minimalist wireframe vector arcade space shooter.

- **Easy to pick up, escalating challenge:** Immediately intuitive to play without explanation, gradually ramping up in difficulty over time.
- **Action through density, not visual clutter:** Because the visuals are deliberately stripped back, the game thrives on having *a lot going on* — dense formations, projectiles, particles, chain reactions, and brisk pacing.
- **Crisp, minimalist animations:** Expressive visual feedback through clean, lightweight effects (expanding shockwave rings, decaying pixel debris, flickering rocket trails, spinning power-ups, parallax starfield, invincibility blink).
- **Minimalist CRT / vector aesthetic:** Pure black background, sharp white wireframe lines, and grayscale for depth and fading. Accent colors are used sparingly and intentionally (currently green for power-ups so they stand out immediately in the chaos).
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
| Move mouse / touch | Directly position ship |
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

### Player
- Starts with full health (5 HP) and upgrade level 1.
- Continuous firing at a fixed rate while fire is held, twice as fast as long as there is energy in the buffer.
- On collision with an enemy:
  - Loses 1 HP and one upgrade, but never falls more than one upgrade behind the current wave's level.
  - Brief invincibility window (ship blinks).
  - A single enemy is also destroyed (with explosion); a cluster breaks into its pieces instead.
  - Reaching 0 HP triggers **Game Over**.

### Energy Buffer
Rewards pausing and firing in bursts instead of holding the trigger all the time.

- While the player is not firing, the buffer fills with up to 48 shots. It is full after about 2 seconds.
- When the player fires again, buffered shots leave at double rate until the buffer is empty (about 2.8 seconds), then the normal rate applies. Wingmen fire along.
- Charging starts a quarter of a second after the trigger is released, so rapid tapping does not fill the buffer.
- A pause pays off: the burst delivers more shots than were missed while charging.
- A small horizontal gauge right below the ship shows the charge.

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

### Enemy Types
| Type | Shape | Behavior | Role |
|---|---|---|---|
| **Drone** | Small diamond | Swarm: hops step by step to its own place around the player, hides, then darts straight out | Basic enemy, 1 hit |
| **Sweeper** | Triangle, nose towards the player | Hunter: closes in on wide curves, then swoops down in an arc | Agile mid-tier enemy, higher HP |
| **Heavy** | Hexagon with center bar | Descends steadily and slowly moves in front of the player | Shield ship: tough, leads the formation and covers the others |
| **Control ship** | Octagon with antennas and a turning radar beam, thick shield | Hovers at the top, on the side away from the player, behind two guards | From Wave 21: commands all other ships, see below |

*(Enemies do not fire projectiles yet; threat comes from targeted dives, collision and formation density.)*

### Enemy Behavior
Ships fly as if they had a plan. Drones and Sweepers up to level 3 do all of the following; larger ones only close in slowly. The numbers are in `PLANS` in `index.html`.

- **No overlapping:** ships steer around allies ahead and push apart when they touch; the smaller one gives way.
- **Taking cover:** ships near a Heavy that is large enough line up behind it and move along with it. They leave when the Heavy is destroyed, gets close to the player, or when it is their turn to attack.
- **Diving:** after a random wait, a ship dives at the player with a visible engine trail. The number of simultaneous divers grows from 1 to 6 (one more every 5 waves).
- **Fair attacks:** ships only start a dive from the front, with enough distance to be shot down. Anything level with the player flies straight on and never rams from the side.
- **Formation:** ships keep their formation until they enter the screen. Pieces of a broken ship tumble briefly before they act on their own.

### Control Ship
The enemies have learned that numbers alone do not work, so from Wave 21 on they try a better strategy.

- **Arrival under cover:** first comes a front line of the largest Drones and Sweepers plus a few small ones, which attack as usual. All Heavies follow side by side as a closed shield wall, and right behind them the control ship with the rest. It appears about 6 to 9 seconds into the wave and takes command only then, so a full energy buffer cannot destroy it before its first attack.
- **Under command**, while the control ship is alive:
  - The two strongest Heavies (up to level 4) guard it, the other Heavies lead a left and a right wing.
  - Drones and Sweepers up to level 3 stop attacking on their own. They look for cover behind the Heavies of their wing from twice as far away, or wait on their flank.
  - **Pincer attack:** on a signal (ring around the control ship, radio links light up), the same number of ships from both wings dives at once. The first of each wing goes for the player, the others cut off the way out. The first attack comes 2 seconds after its arrival, then about every 2.5 seconds, with 3 ships per wing at first and one more every 6 waves.
- **When it is destroyed**, all ships are confused for a moment and then follow their usual plans again.
- **Armor:** `CONTROL_HP` in `index.html`, 180 hits in Wave 21, growing with the player's firepower. Ramming costs it 20 hits but does not destroy it. It earns 50 points and never leaves the screen, so it has to be destroyed.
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
| **After breaking** | Hops twice as fast | Pieces curve out of step | Pieces keep shielding |

- Sweeper ships carry a reactor pulsing in their central hole.
- **Heavies are shield ships:** a visible shield wraps around the whole ship, however many hexagons it has. It is also the health display: drawn thinner than the hull, it disappears from the back in step with the remaining strength, so the last bit protects the front where the shots come in. When it is gone, the ship breaks and every piece raises its own shield. Shields stop shots everywhere, also between the hexagons.
- **Bond strength** = combined HP of the cells. Hits on any cell damage the bond.
- When the bond breaks, the pieces kick apart and carry their own full bond (or cell HP).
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
| 21 | **First control ship** | 4 / 4 / 3 / 1 | 0 / 2 / 1 | 0 / 1 / 2 | 382 + 180 | 9 |
| 22 | Upgrade: right wingman | 6 / 4 / 0 / 1 | 0 / 2 / 0 / 1 | 0 / 2 / 1 | 462 | 10 |
| 23 | Control ship | 6 / 4 / 0 / 1 | 0 / 2 / 0 / 1 | 0 / 2 / 1 | 462 + 220 | 10 |
| 24 | **Heavy level 4**; Upgrade: left twin laser | 4 / 6 / 3 / 2 | 0 / 0 / 2 | 0 / 2 / 0 / 1 | 572 | 11 |
| 25 | Control ship | 4 / 6 / 3 / 2 | 0 / 0 / 2 | 0 / 2 / 0 / 1 | 572 + 260 | 11 |
| 26 | **Drone level 5** (cross of crosses); Upgrade: right twin laser | 10 / 0 / 0 / 0 / 1 | 0 / 4 / 0 | 0 / 2 / 0 | 606 | 12 |
| 27 | Control ship | 10 / 0 / 0 / 0 / 1 | 0 / 4 / 0 | 0 / 2 / 0 | 606 + 300 | 12 |
| 28 | Upgrade: left side lasers | 4 / 4 / 2 / 4 | 0 / 2 / 1 | 0 / 2 / 0 / 1 | 682 | 13 |
| 29 | Control ship | 4 / 4 / 2 / 4 | 0 / 2 / 1 | 0 / 2 / 0 / 1 | 682 + 340 | 13 |
| 30 | **Heavy level 5**; Upgrade: right side lasers | 6 / 4 / 4 / 1 | 0 / 0 / 3 | 0 / 2 / 0 / 0 / 1 | 840 | 14 |
| 31 | Control ship | 6 / 4 / 4 / 1 | 0 / 0 / 3 | 0 / 2 / 0 / 0 / 1 | 840 + 380 | 14 |
| 32 | Upgrade: left rockets | 6 / 6 / 3 / 2 | 0 / 0 / 2 / 2 | 0 / 2 / 0 / 1 | 1006 | 15 |
| 33 | Control ship | 6 / 6 / 3 / 2 | 0 / 0 / 2 / 2 | 0 / 2 / 0 / 1 | 1006 + 420 | 15 |
| 34 | **Sweeper level 5**; Upgrade: right rockets | 8 / 8 / 4 | 0 / 0 / 0 / 0 / 1 | 0 / 2 / 2 | 1090 | 16 |
| 35 | Control ship | 8 / 8 / 4 | 0 / 0 / 0 / 0 / 1 | 0 / 2 / 2 | 1090 + 460 | 16 |

- **From Wave 36:** Waves 30–35 repeat endlessly, 25 % fuller every round, but never with more than one control ship. From Wave 42 on, each round is also 30 % of the base speed faster.
- **Formation:** a line (Waves 1–2), a V (up to 10 enemies) or a wedge of rows, strongest ships in front and in the middle of each row (waves with a control ship: see Control Ship). Rows make room for the size of their ships and spread across the full width of the window, so wide windows are harder than narrow ones.
- **Measured balance:** a bot with human-like aiming errors, starting at Wave 20 and splitting its fire between the control ship and its attackers, reached Wave 22 to 44 in a wide window (16:9), mostly 42 or more. A bot that only waits for the control ship and unloads a full energy buffer on it from close range has to survive at least two pincer attacks (before the change of formation: none or one). Not yet confirmed by playtests.

---

## 5. Visual Feedback, HUD & Game States (Current State)

- **Background:** 3-layer parallax starfield (speed and brightness scaled by depth).
- **Hits & Explosions:**
  - Hits emit small spark particles.
  - Damage opens a shaking crack between the pieces of a cluster (lightning whips and flickers, reactors pulse faster), which then breaks with sparks and a small ring.
  - Kills spawn decaying pixel debris and an expanding, fading shockwave ring (rocket kills produce a double ring and larger debris cloud).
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
- **Rewards beyond the wingmen:** +1 health or weapon perks (piercing shots, double damage to bonds, lightning that jumps through a cluster).
- **Visible progress:** a saved high score.
