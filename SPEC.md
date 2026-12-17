# Oscilloscape — Game Specification

## 1. Vision & Design Pillars

**Oscilloscape** is a minimalist wireframe vector arcade space shooter.

- **Easy to pick up, escalating challenge:** Immediately intuitive to play without explanation, gradually ramping up in difficulty over time.
- **Action through density, not visual clutter:** Because the visuals are deliberately stripped back, the game thrives on having *a lot going on* — dense formations, projectiles, particles, chain reactions, and brisk pacing.
- **Crisp, minimalist animations:** Expressive visual feedback through clean, lightweight effects (expanding shockwave rings, decaying pixel debris, flickering rocket trails, spinning power-ups, parallax starfield, invincibility blink).
- **Minimalist CRT / vector aesthetic:** Pure black background, sharp white wireframe lines, and grayscale for depth and fading. Accent colors are used sparingly and intentionally (currently green for power-ups so they stand out immediately in the chaos).
- **Text is allowed:** While the current HUD is purely symbolic, text is not forbidden (e.g., for numeric scores, title screens, prompts, or menus) as long as it fits the minimalist aesthetic.
- **Technically lean:** Plain HTML5 2D Canvas with zero external libraries.

---

## 2. Tech & Architecture (Current State)

- **Structure:** Single file (`index.html`) containing HTML, CSS, and vanilla JavaScript.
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
- Starts with full health (5 HP) and Weapon Tier 1.
- Continuous firing with a fixed cooldown while fire is held.
- On collision with an enemy:
  - Loses 1 HP and drops 1 weapon tier (minimum Tier 1).
  - Brief invincibility window (ship blinks).
  - The colliding enemy is also destroyed (with explosion).
  - Reaching 0 HP triggers **Game Over**.

### Weapon Progression (4 Tiers)
1. **Tier 1:** Single center laser.
2. **Tier 2:** Twin parallel lasers.
3. **Tier 3:** Twin parallel lasers + two angled side lasers (spread).
4. **Tier 4:** Same as Tier 3, plus a **homing rocket** every 3rd shot (steers toward the nearest enemy ahead, deals higher damage, leaves a particle trail, and triggers a larger explosion).

### Power-Ups
- Guaranteed drop from destroyed *Heavy* enemies, and a small random chance from all other enemies.
- Drift slowly downward (spinning green square with core pixel).
- Collecting upgrades the weapon by +1 tier; at max tier, awards bonus score instead.

### Enemy Types
| Type | Shape | Behavior | Role |
|---|---|---|---|
| **Drone** | Small diamond | Descends with a quick, narrow sine weave | Basic enemy, 1 hit |
| **Sweeper** | Wide V | Descends with a wide, sweeping sine weave | Agile mid-tier enemy, higher HP |
| **Heavy** | Hexagon with center bar | Descends straight and steady | Tough enemy, guaranteed power-up drop |

*(Enemies do not fire projectiles yet; threat comes from collision and formation density.)*

### Wave Progression
- Once all enemies are cleared or have left the screen, the next wave spawns after a brief pause:
  - **Waves 1–2:** Simple horizontal line of Drones (gentle onboarding).
  - **Waves 3–5:** V-formation, mixing in Sweepers starting at Wave 4.
  - **Wave 6+:** Multi-row formations (up to 4 rows) combining Heavies, Sweepers, and Drones.

---

## 5. Visual Feedback, HUD & Game States (Current State)

- **Background:** 3-layer parallax starfield (speed and brightness scaled by depth).
- **Hits & Explosions:**
  - Hits emit small spark particles.
  - Kills spawn decaying pixel debris and an expanding, fading shockwave ring (rocket kills produce a double ring and larger debris cloud).
- **HUD (currently symbolic):**
  - Top-left: Health (triangles) and weapon tier below it (ascending ticks).
  - Top-center: Wave indicator (dots, currently capped at 12).
  - Top-right: Score (vertical bars, currently capped at 20 bars).
- **Overlays:**
  - **Pause:** Two vertical bars centered on screen.
  - **Game Over:** Scanline overlay, pulsing X mark, score/wave indicators, and blinking restart prompt.
