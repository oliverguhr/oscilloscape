// Self-check for the enemy cluster and progression logic: node test.js
const assert = require("assert"), fs = require("fs"), vm = require("vm");

const noop = () => {};
const ctx = new Proxy({}, { get: () => noop, set: () => true });
const el = { getContext: () => ctx, addEventListener: noop, classList: { toggle: noop } };
const sandbox = {
  document: { getElementById: () => el, documentElement: el },
  window: { innerWidth: 480, innerHeight: 640, addEventListener: noop },
  performance, requestAnimationFrame: noop,
};
const script = fs.readFileSync(__dirname + "/index.html", "utf8").match(/<script>([\s\S]*)<\/script>/)[1];
const { game, Enemy, Bullet, makeWave, waveSpec, ENEMY_TYPES, SHAPES, WAVES } =
  vm.runInNewContext(script + "\n;({ game, Enemy, Bullet, makeWave, waveSpec, ENEMY_TYPES, SHAPES, WAVES })", sandbox);

// Clusters break up level by level: every level costs as many hits as the ship has cell hp left.
// One power-up at most, score per cell.
for (const [etype, { hp, score }] of Object.entries(ENEMY_TYPES)) {
  SHAPES[etype].forEach((cells, level) => {
    const name = `${etype} of ${cells.length}`;
    game.reset();
    game.wave = 1;
    const ship = new Enemy(240, 200, etype, level);
    ship.drop = true;
    ship.speed = 0;   // big ships take longer than one descent
    game.enemies = [ship];
    let hits = 0;
    while (game.enemies.length) {
      for (const e of game.enemies) e.wait = Infinity;   // no attacks, only the breaking counts here
      const e = game.enemies[0], [cx, cy] = e.cells[0];
      game.bullets = [new Bullet(e.x + cx, e.y + cy + 8)];
      game.update();
      game.draw();
      hits += 1;
      assert(hits < 2000, name + " never dies");
    }
    assert.strictEqual(hits, cells.length * hp * (level + 1), name + " hits");
    assert.strictEqual(game.powerups.length, 1, name + " drops");
    assert.strictEqual(game.score, cells.length * score, name + " score");
  });
}

// Ramming a cluster costs one health and breaks it; the weapon stays within one tier of the wave
game.reset();
game.wave = WAVES.length;
game.weapon = 4;
game.enemies = [new Enemy(game.playerX, game.playerY, "drone", 2)];
game.update();
assert.strictEqual(game.playerHp, 4);
assert.strictEqual(game.weapon, 4);
assert.deepStrictEqual([...game.enemies].map((e) => e.cells.length), [2, 2]);

// Catching up: after a hit, or a missed power-up, the next destroyed enemy drops a new one, but only one
game.reset();
game.wave = 12;
game.weapon = 6;
const shoot = () => {
  const e = new Enemy(100, 200, "drone");
  game.enemies = [e, new Enemy(400, 100, "drone")];
  game.bullets = [new Bullet(e.x, e.y + 8)];
  game.update();
};
shoot();
assert.strictEqual(game.powerups.length, 0, "no drop at full level");
game.enemies = [new Enemy(game.playerX, game.playerY, "drone")];
game.update();
assert.strictEqual(game.weapon, 5, "a hit costs one upgrade");
shoot(); shoot();
assert.strictEqual(game.powerups.length, 1, "one replacement on its way");
game.powerups[0].y = 700;   // missed
game.update();
shoot();
assert.strictEqual(game.powerups.length, 1, "missed replacement drops again");
Object.assign(game.powerups[0], { x: game.playerX, y: game.playerY });
game.update();
assert.strictEqual(game.weapon, 6, "caught up");
shoot();
assert.strictEqual(game.powerups.length, 0, "no more drops after catching up");

// Escaped enemies come back with the next wave, still linked and inside the playfield
game.reset();
game.enemies = [new Enemy(-50, 665.9, "sweeper", 2)];
for (let i = 0; i < 62; i++) game.update();
const back = game.enemies.find((e) => e.cells.length === 9);
assert(game.wave === 1 && back && back.y < 0 && back.x >= back.halfW, "escaped ship returns");
assert.strictEqual(game.enemies.length, makeWave(1).length + 1);

// Letting enemies through costs half their points, but never goes below zero
for (const [before, after] of [[20, 11], [5, 0]]) {
  game.reset();
  game.score = before;
  game.enemies = [new Enemy(240, 700, "sweeper", 2)];   // 9 cells, 18 points
  game.update();
  assert.strictEqual(game.score, after, "score after an escape");
}

// A heavy's shield stops shots between the cells, but not outside
const pair = new Enemy(240, 200, "heavy", 1);
assert(pair.hitBy({ x: 240, y: 200 }) && pair.hitBy({ x: 240, y: 213 }), "gap is shielded");
assert(!pair.hitBy({ x: 240, y: 215 }) && !pair.hitBy({ x: 267, y: 200 }), "outside the shield");

// Ships have a plan: hide behind heavies, attack from the front only, never overlap
const settle = (frames, ...enemies) => {
  game.reset();
  game.wave = 5;
  game.enemies = enemies;
  for (let i = 0; i < frames; i++) game.update();
  return enemies;
};
const [heavy, hiding] = settle(200, new Enemy(240, 150, "heavy", 1), new Enemy(330, 130, "drone"));
assert(hiding.cover === heavy && hiding.y < heavy.y - heavy.halfH && Math.abs(hiding.x - heavy.x) < heavy.halfW, "hides behind the heavy");
const attack = (etype, x, y) => { const e = new Enemy(x, y, etype); e.wait = 0; return e; };
for (const etype of ["drone", "sweeper"]) {
  settle(400, attack(etype, 330, 100));
  assert.strictEqual(game.playerHp, 4, etype + " attacks from the front");
  const [side] = settle(60, attack(etype, 290, 560));
  assert(!side.diving && game.playerHp === 5, etype + " does not ram from the side");
}

// A control ship holds the small ships back, then sends both wings at once; without it they are on their own again
const control = new Enemy(240, 100, "control");
const wings = settle(100, control, ...[60, 120, 180, 300, 360, 420].map((x) => new Enemy(x, 60, "drone"))).slice(1);
assert(wings.every((e) => !e.diving), "wings wait for the signal");
game.wave = 21;
let volley = [];
for (let i = 0; i < 400 && !volley.length; i++) { game.playerHp = 5; game.update(); volley = wings.filter((e) => e.diving); }
assert.deepStrictEqual(volley.map((e) => e.wing).sort(), [-1, -1, -1, 1, 1, 1], "pincer from both sides");
game.enemies = [...game.enemies].filter((e) => e !== control);
game.update();
assert(game.order === null && wings.every((e) => e.wing === 0), "command ends with the control ship");

// Every wave matches its table line, upgrades only drop below the wave's tier, endless waves grow
const count = (n) => waveSpec(n).slice(1).flat().reduce((a, b) => a + b);
for (let n = 1; n <= 55; n++) {
  game.reset();
  game.wave = n - 1;
  game.spawnWave();
  assert.strictEqual(game.enemies.length, count(n), "wave " + n);
  assert.strictEqual(game.enemies.filter((e) => e.drop).length, waveSpec(n)[0] > 1 ? 1 : 0, "drop in wave " + n);
  assert(game.enemies.every((e) => e.x >= e.halfW && e.x <= 480 - e.halfW), "wave " + n + " on screen");
  if (n > WAVES.length) assert(count(n) > count(n - 6), "endless wave " + n);
  // From wave 21 every other wave is the fleet of the wave before plus one control ship
  const commanded = n > 20 && n % 2 === 1;
  assert.strictEqual(game.enemies.filter((e) => e.etype === "control" && e.hp > 100).length, commanded ? 1 : 0, "control ship in wave " + n);
  if (commanded) {
    assert.strictEqual(count(n), count(n - 1) + 1, "same fleet in wave " + n);
    // It arrives behind a first line and all heavies, and only then takes command
    const boss = game.enemies.find((e) => e.etype === "control"), heavies = game.enemies.filter((e) => e.etype === "heavy");
    assert(heavies.every((h) => h.y - h.halfH > boss.y + boss.halfH), "control ship behind the heavies in wave " + n);
    assert(game.enemies.some((e) => heavies.every((h) => e.y > h.y + h.halfH)), "first line in wave " + n);
    game.update();
    assert(game.order === null, "no command before it arrives");
  }
}

// Upgrades: 8 levels for the player, then the two wingmen take turns getting guns (2 levels each)
for (const [weapon, levels] of [[1, [1]], [8, [8]], [9, [8, 2]], [10, [8, 2, 2]], [11, [8, 4, 2]], [16, [8, 8, 8]]]) {
  game.reset();
  game.weapon = weapon;
  assert.deepStrictEqual([...game.ships()].map((s) => s.level), levels, "weapon " + weapon);
}
assert.deepStrictEqual([1, 2, 4, 15, 20, 22, 34, 50].map((n) => waveSpec(n)[0]), [1, 2, 3, 8, 9, 10, 16, 16]);

// Every upgrade has to add firepower: damage fired in 84 frames
const power = [];
for (let level = 1; level <= 16; level++) {
  game.reset();
  game.weapon = level;
  game.pointerDown = true;
  for (let i = 0; i < 84; i++) game.handleInput();
  power.push(game.bullets.reduce((sum, b) => sum + (b.kind === "rocket" ? 3 : 1), 0));
}
game.pointerDown = false;
assert.strictEqual(power[1], 2 * power[0], "level 1 fires at half rate");
power.forEach((p, i) => assert(i === 0 || p > power[i - 1], `level ${i + 1} is no upgrade: ${power}`));

// Energy buffer: pausing fills it, then shots come twice as fast until it is empty
const shots = (frames, trigger) => {
  const before = game.shotCount;
  for (let i = 0; i < frames; i++) { game.pointerDown = trigger(i); game.handleInput(); }
  return game.shotCount - before;
};
const hold = () => true, release = () => false;
game.reset();
game.weapon = 2;
assert.strictEqual(shots(84, hold), 12, "normal rate without energy");
shots(300, release);
assert.strictEqual(game.energy, 48, "buffer is full and capped");
assert.strictEqual(shots(84, hold), 24, "double rate with energy");
shots(84, hold);
assert.strictEqual(shots(84, hold), 12, "back to the normal rate when empty");
shots(300, (i) => i % 6 < 3);
assert.strictEqual(game.energy, 0, "tapping does not charge");
game.pointerDown = false;

// A collected upgrade beyond level 8 brings the first wingman
game.reset();
game.wave = 20;
game.weapon = 8;
game.enemies = makeWave(1);
game.powerups = [{ x: game.playerX, y: game.playerY, update() {}, alive: () => true }];
game.update();
assert.strictEqual(game.ships().length, 2);

console.log("ok, firepower per level:", power.join(" "));
