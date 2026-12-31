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
const { game, Enemy, Bullet, makeWave, waveSpec, ENEMY_TYPES, SHAPES, WAVES, RESCUE } =
  vm.runInNewContext(script + "\n;({ game, Enemy, Bullet, makeWave, waveSpec, ENEMY_TYPES, SHAPES, WAVES, RESCUE })", sandbox);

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
      for (const e of game.enemies) Object.assign(e, { wait: Infinity, vx: 0, vy: 0 });   // hold still, only the breaking counts here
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

// Extra lives: hits earn them, the more the fewer lives are left, and only in the first 30 waves
const ram = () => { game.playerInvincible = 0; game.enemies = [new Enemy(game.playerX, game.playerY, "drone")]; game.update(); };
const hearts = () => game.powerups.filter((p) => p.life).length;
game.reset();
game.wave = 3;
game.weapon = 3;
ram();
for (let i = 0; i < 5; i++) shoot();
assert.strictEqual(hearts(), 0, "one lost life is not enough");
ram();
for (let i = 0; i < 5; i++) shoot();
assert.strictEqual(hearts(), 1, "the second one brings a heart");
assert.strictEqual(game.powerups.length, 2, "and the lost upgrade comes back beside it");
Object.assign(game.powerups.find((p) => p.life), { x: game.playerX, y: game.playerY });
const { weapon } = game;
game.update();
assert(game.playerHp === 4 && hearts() === 0 && game.weapon === weapon, "a heart is a life, not an upgrade");
game.reset();
game.wave = 31;
for (let i = 0; i < 4; i++) ram();
for (let i = 0; i < 9; i++) shoot();
assert(game.playerHp === 1 && hearts() === 0, "no hearts after wave 30");
for (let wave = 1; wave < 35; wave++) {
  for (let lost = 1; lost < 5; lost++) {
    const share = RESCUE(wave, lost);
    assert(share >= 0 && share <= 1 && share <= RESCUE(wave, lost + 1) && share >= RESCUE(wave + 1, lost), "help grows with the losses and fades with the waves");
  }
}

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

// The fleet gets smarter with the waves. The player sits still, "wait" keeps the ship from attacking.
const fly = (wave, frames, e, x = 240) => {
  settle(0, e);
  Object.assign(game, { wave, playerX: x, targetX: x });
  const xs = [];
  for (let i = 0; i < frames; i++) { game.update(); xs.push(e.x); }
  return xs;
};
const calm = (x) => Object.assign(new Enemy(x, 60, "drone"), { wait: Infinity });
assert(fly(3, 300, calm(245)).every((x) => x === 245), "wave 3: straight down, no wobbling");
assert(fly(5, 300, calm(400)).every((x) => x === 400), "wave 5: no reason to dodge, no wobbling");
const path = fly(5, 300, calm(245));
assert(path.at(-1) > 275 && path.every((x, i) => !i || x >= path[i - 1] - 0.2), "wave 5: dodges once, to the near side");
const reactsAfter = (wave) => fly(wave, 200, Object.assign(calm(245), { nerve: 1 })).findIndex((x) => x > 246);
assert(reactsAfter(20) < reactsAfter(5) - 20, "reacts faster in later waves");
const smuggler = attack("drone", 440, 100);
fly(8, 1, smuggler, 60);
for (let i = 0; i < 700 && !game.escaped.length; i++) game.update();   // stops before the next wave brings it back
assert(game.playerHp === 5 && game.escaped.includes(smuggler), "wave 8: slips past far from the player");
const caught = attack("drone", 440, 100);
fly(8, 60, caught, 60);
assert(caught.sneaking);
game.playerX = game.targetX = 350;
game.update();
game.update();
assert(!caught.sneaking && caught.diving, "attacks when the player cuts it off");
// It learns the player's habit from a few attacks, and forgets it again
const habit = (side, n) => {
  for (let i = 0; i < n; i++) {
    const e = attack("drone", 240, 200);
    Object.assign(game, { enemies: [e], playerX: 240, targetX: 240, playerY: 600, targetY: 600, playerHp: 5 });
    for (let f = 0; f < 600 && game.enemies.includes(e); f++) { if (e.mark !== null) game.playerX = 240 + 70 * side; game.update(); }
  }
  return game.habit[1];
};
game.reset();
game.wave = 5;                         // watches from the start, uses it from SKILLS.learn on
assert(habit(1, 8) > 40 && habit(-1, 12) < -40, "learns to which side the player dodges");

// Mass: heavy ships take longer to get going, nobody changes speed abruptly, hits push light ships more
const speedUp = (etype, level) => {
  const [e] = settle(0, new Enemy(240, 100, etype, level));
  e.vx = e.vy = 0;
  e.plan = () => [2, 0];
  let most = 0;
  for (let i = 0; i < 20; i++) { const v = e.vx; game.update(); most = Math.max(most, Math.abs(e.vx - v)); }
  assert(most < 0.13 && e.vx > 0, etype + " accelerates smoothly");
  return e.vx;
};
const starts = [["drone", 0], ["sweeper", 0], ["heavy", 0], ["drone", 3], ["drone", 4]].map((ship) => speedUp(...ship));
assert(starts.every((v, i) => !i || v < starts[i - 1]), "the heavier, the slower: " + starts);

// The player's ship flies to the pointer: not at once, without overshooting, backward faster than forward
const flight = (dx, dy) => {
  game.reset();
  game.playerY = game.targetY = 400;
  const goal = [game.targetX = game.playerX + dx, game.targetY = game.playerY + dy];
  let frames = 0;
  while (Math.hypot(goal[0] - game.playerX, goal[1] - game.playerY) > 2) {
    game.handleInput();
    assert(++frames < 90, "arrives");
    assert(Math.sign(dx) * (goal[0] - game.playerX) > -5 && Math.sign(dy) * (goal[1] - game.playerY) > -5, "hardly overshoots");
  }
  return frames;
};
// Shots leave in the direction of the nose: straight at rest, to the right while flying right
const aim = (dx) => {
  game.reset();
  game.weapon = 8;
  game.targetX = game.playerX + dx;
  for (let i = 0; i < 8; i++) game.handleInput();
  game.bullets = [];
  game.shotCount = 2;   // the next one includes the rocket
  game.fire();
  const [left, right, sideLeft, sideRight, rocket] = game.bullets.map((b) => Math.atan2(b.vx, -b.vy));
  assert([left, right, (sideLeft + sideRight) / 2, rocket].every((a) => Math.abs(a - game.playerTilt) < 1e-9), "all guns follow the nose");
  return left;
};
assert(aim(0) === 0 && aim(200) > 0.2 && aim(-200) < -0.2 && Math.abs(aim(10)) < 0.06, "aims where the nose points");
assert(flight(150, 0) > 10 && flight(0, 150) < flight(0, -150), "mass and asymmetry");
// Reversing the thrust takes time: at full speed forward the ship slides on first
game.reset();
game.targetY = 0;
for (let i = 0; i < 25; i++) game.handleInput();
const turn = game.playerY;
game.targetY = 600;
for (let i = 0; i < 5; i++) game.handleInput();
assert(game.playerY < turn - 15, "slides on after reversing");

// Enemies the player got past fall back in front of them and attack again, near the bottom they leave
for (const etype of ["drone", "sweeper"]) {
  const [e] = settle(0, attack(etype, 290, 400));
  game.playerY = game.targetY = 300;
  let above = false, frames = 0;
  while (!e.diving && frames++ < 900) {
    game.update();
    above ||= e.y < 200;
    assert(above || game.playerHp === 5, etype + " does not ram on its way");
  }
  assert(above && e.diving, etype + " gets in front again and attacks");
}
const [leaving] = settle(0, attack("drone", 350, 560));
for (let i = 0; i < 300 && !game.escaped.length; i++) game.update();
assert(game.escaped.includes(leaving), "leaves at the bottom");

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

// Debris is thrown away from the player, also when the ship was diving at them from the side
for (const [etype, x] of [["drone", 240], ["sweeper", 60], ["heavy", 420]]) {
  const [e] = settle(0, new Enemy(x, 300, etype));
  e.vy = 2.4;
  let closer = 0, all = 0;
  for (let i = 0; i < 100; i++) {
    game.particles = [];
    game.destroy(e);
    for (const p of game.particles.filter((p) => p.pts || etype === "drone")) {   // squares leave dust
      all++;
      if (p.dx * (e.x - game.playerX) + p.dy * (e.y - game.playerY) < 0) closer++;
    }
  }
  assert(closer < 0.2 * all, `${etype} debris flies away from the player: ${closer} of ${all} do not`);
}

// Explosions: every type leaves its own fragments, they vary, and nothing stays behind
for (const etype of Object.keys(ENEMY_TYPES)) {
  const looks = new Set();
  for (let i = 0; i < 40; i++) {
    game.reset();
    game.wave = 1;
    const e = new Enemy(240, 200, etype), other = new Enemy(100, 60, "drone");
    game.enemies = [e, other];
    e.hp = 1;
    game.bullets = [200, 204, 208, 212].map((y) => new Bullet(240, y));
    game.update();
    assert(!game.enemies.includes(e) && game.score === ENEMY_TYPES[etype].score, etype + " is gone at once");
    looks.add(game.particles.filter((p) => p.pts).map((p) => p.pts.length).join());
    game.bullets = [];
    for (let k = 0; k < 220; k++) { game.enemies = [other]; other.y = 60; other.diving = false; game.draw(); game.update(); }
    assert(game.particles.every((p) => !p.pts && !p.to) && game.rings.length === 0 && !game.finale, etype + " leaves nothing behind");
  }
  if (etype !== "control") assert(looks.size >= 3, etype + " explosions vary");
}

// Squares crumble to pixel dust: all of it starts inside the hull, keeps the speed of the wreck, and nothing else is left
for (let i = 0; i < 40; i++) {
  const [e] = settle(0, new Enemy(240, 300, "drone"));
  game.particles = [];
  game.destroy(e);
  const [vx, vy] = game.drift(e), dust = [];
  for (let k = 0; k < 40; k++) {
    for (const p of game.particles.filter((p) => !p.pts && !dust.includes(p))) dust.push(p);
    if (k === 0) assert(dust.every((p) => Math.abs(p.x - e.x) + Math.abs(p.y - e.y) <= 4.01), "dust has the shape of the square");
    game.enemies = [new Enemy(20, 20, "heavy")];
    game.update();
  }
  assert.strictEqual(dust.length, 36, "every square turns into the same amount of dust");
  assert(game.particles.every((p) => !p.pts), "no lines left");
  const mean = (k) => dust.reduce((sum, p) => sum + p[k], 0) / dust.length;
  assert(Math.hypot(mean("dx") - vx, mean("dy") - vy) < 0.8, "dust keeps the speed of the wreck");
}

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
    // It arrives early, right behind two heavies side by side, and only then takes command
    const boss = game.enemies.find((e) => e.etype === "control");
    const wall = game.enemies.filter((e) => e.etype === "heavy" && e.y - e.halfH > boss.y + boss.halfH);
    assert(wall.length === 2 && Math.abs(wall[0].x - wall[1].x) < wall[0].halfW + wall[1].halfW + 7, "two guards in front in wave " + n);
    assert(boss.y > -130, "control ship arrives early in wave " + n);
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

// Energy buffer: pausing fills it, then shots come 3.5 times as fast until it is empty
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
assert.strictEqual(shots(84, hold), 42, "3.5 times the rate with energy");
shots(84, hold);
assert.strictEqual(shots(84, hold), 12, "back to the normal rate when empty");
shots(300, (i) => i % 6 < 3);
assert.strictEqual(game.energy, 0, "tapping does not charge");
const burst = shots(175, release) + shots(96, hold), steady = 271 / 7;
assert(burst > 1.1 * steady && burst < 1.35 * steady, `bursts pay off, but only a little: ${burst} instead of ${steady} shots`);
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
