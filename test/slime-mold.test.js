// Run with:  node --test test/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const SlimeMold = require('../slime-mold.js');

// advance `seconds` of simulated time in fixed sub-steps, then dispatch events
function run(sim, seconds) { for (let s = 0, n = Math.round(seconds / sim.p.dt); s < n; s++) sim._substep(); sim._dispatch(); }
function assertFinite(sim) {
  for (let k = 0; k < sim.nActive; k++) {
    const i = sim.active[k];
    assert.ok(Number.isFinite(sim.V[i]) && Number.isFinite(sim.P[i]) && Number.isFinite(sim.zx[i]) && Number.isFinite(sim.C[i]), `non-finite state at cell ${i}`);
  }
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// protoplasm + nutrients the simulation should hold, given what went in and out
const living = (sim) => sim.totalMass() + sim.totalNutrients();
const expectedLiving = (sim, start) => start + sim.params.foodYield * sim.stats.eaten - sim.stats.upkeep - sim.stats.burned - sim.stats.lost - sim.stats.hurt - sim.stats.removed;

test('exports work for CommonJS and globalThis', () => {
  assert.equal(typeof SlimeMold, 'function');
  assert.equal(SlimeMold.SlimeMold, SlimeMold);
  assert.equal(typeof SlimeMold.StreamParticles, 'function');
  assert.equal(globalThis.SlimeMold, SlimeMold);
});

test('world units map onto the grid', () => {
  const sim = new SlimeMold({ width: 400, height: 300, cellSize: 4 });
  assert.equal(sim.W, 100); assert.equal(sim.H, 75);
  assert.ok(sim.isWall(1, 1), 'border is solid');
  assert.ok(!sim.isWall(200, 150));
  const m = sim.spawn(200, 150, { radius: 20, mass: 100 });
  assert.equal(m, 100);
  assert.ok(sim.isOccupied(200, 150));
  assert.ok(sim.thicknessAt(200, 150) > 0.3);
  assert.ok(!sim.isOccupied(20, 20));
});

test('protoplasm and nutrients are conserved: only digestion, upkeep and starvation change them', () => {
  const sim = new SlimeMold({ width: 480, height: 360, seed: 2 });
  sim.spawn(240, 180, { radius: 40, mass: 400 });
  const start = living(sim);
  assert.ok(Math.abs(start - 400 * (1 + sim.params.nutrientReserve)) < 1e-3, 'spawned protoplasm comes with a full reserve');
  run(sim, 120);
  assert.ok(Math.abs(sim.totalMass() - 400) / 400 < 1e-3, `protoplasm changed while the reserve lasted (${sim.totalMass()})`);
  assert.ok(Math.abs(living(sim) - expectedLiving(sim, start)) < 1e-2, 'nutrient bookkeeping drifted');
  // without upkeep nothing changes at all
  const still = new SlimeMold({ width: 480, height: 360, seed: 2, upkeep: 0 });
  still.spawn(240, 180, { radius: 40, mass: 400 });
  run(still, 120);
  assert.ok(Math.abs(still.totalMass() - 400) / 400 < 1e-3, `mass drifted to ${still.totalMass()}`);
  assertFinite(sim);
});

test('a single body stays connected and keeps migrating', () => {
  const sim = new SlimeMold({ width: 640, height: 480, seed: 4 });
  sim.spawn(320, 240, { radius: 40, mass: 450 });
  const start = { x: 320, y: 240 };
  run(sim, 180);
  const bodies = sim.getBodies();
  assert.equal(bodies.length, 1, 'body split without being cut');
  assert.ok(dist(bodies[0], start) > 60, `body barely moved (${dist(bodies[0], start).toFixed(1)})`);
  assertFinite(sim);
});

test('the body pulsates (thickness oscillates with the contraction rhythm)', () => {
  const sim = new SlimeMold({ width: 480, height: 360, seed: 5 });
  sim.spawn(240, 180, { radius: 40, mass: 450 });
  run(sim, 60);
  const cells = Array.from(sim.active.subarray(0, sim.nActive));
  const min = new Map(), max = new Map();
  for (let s = 0; s < Math.round(2 * sim.params.period * 60); s++) {
    sim._substep();
    for (const i of cells) if (sim.occ[i]) { const v = sim.V[i]; min.set(i, Math.min(min.get(i) ?? v, v)); max.set(i, Math.max(max.get(i) ?? v, v)); }
  }
  const amps = [];
  for (const i of cells) if (sim.occ[i] && min.has(i)) amps.push((max.get(i) - min.get(i)) / (max.get(i) + min.get(i)));
  amps.sort((a, b) => a - b);
  const median = amps[amps.length >> 1];
  assert.ok(median > 0.05, `median relative pulsation too small: ${median}`);
  assert.ok(median < 0.6, `pulsation unrealistically large: ${median}`);
});

test('finds, reaches and eats food; mass grows; events fire', () => {
  const sim = new SlimeMold({ width: 640, height: 400, seed: 6 });
  sim.spawn(120, 200, { radius: 40, mass: 450 });
  const id = sim.addFood(420, 200, { radius: 20 });
  const seen = [];
  sim.on('foodReached', (e) => seen.push(['reached', e.id]));
  sim.on('foodEaten', (e) => seen.push(['eaten', e.id]));
  let t = 0;
  while (t < 600 && !seen.some((e) => e[0] === 'eaten')) { run(sim, 2); t += 2; } // run() dispatches events
  assert.ok(seen.some((e) => e[0] === 'reached' && e[1] === id), 'food never reached');
  assert.ok(seen.some((e) => e[0] === 'eaten' && e[1] === id), 'food never fully eaten');
  assert.equal(sim.getFood(id), null, 'eaten food is removed');
  assert.ok(sim.stats.grown > 0 && sim.totalMass() > 450, 'digested food did not become new protoplasm');
  assert.ok(Math.abs(living(sim) - expectedLiving(sim, 450 * (1 + sim.params.nutrientReserve))) < 0.05, 'digestion bookkeeping drifted');
  assertFinite(sim);
});

test('avoids a repellent zone (light)', () => {
  const sim = new SlimeMold({ width: 640, height: 400, seed: 7 });
  sim.spawn(160, 200, { radius: 40, mass: 450 });
  sim.addRepellent(400, 200, { radius: 120, strength: 1 });
  let inside = 0, samples = 0;
  for (let k = 0; k < 120; k++) {
    run(sim, 2);
    for (let j = 0; j < sim.nActive; j++) {
      const i = sim.active[j], x = ((i % sim.W) + 0.5) * 4, y = (((i / sim.W) | 0) + 0.5) * 4;
      samples++; if (Math.hypot(x - 400, y - 200) < 80) inside++;
    }
  }
  assert.ok(inside / samples < 0.03, `spent ${(100 * inside / samples).toFixed(1)}% of its area in the core of the light`);
});

test('walls block growth and displaced protoplasm is conserved', () => {
  const sim = new SlimeMold({ width: 480, height: 360, seed: 8 });
  sim.spawn(240, 180, { radius: 40, mass: 400 });
  run(sim, 10);
  const before = sim.totalMass();
  sim.addWallRect(230, 100, 20, 160); // drop a wall right through the body
  assert.ok(Math.abs(sim.totalMass() - before) < 1e-3, 'wall placement destroyed protoplasm');
  run(sim, 80);
  for (let k = 0; k < sim.nActive; k++) assert.equal(sim.wall[sim.active[k]], 0, 'organism inside a wall');
  assertFinite(sim);
});

test('cutting severs the body without killing it (or destroys protoplasm on request)', () => {
  const sim = new SlimeMold({ width: 480, height: 360, seed: 9 });
  sim.spawn(240, 180, { radius: 60, mass: 600 });
  run(sim, 4);
  const m0 = sim.totalMass();
  assert.equal(sim.cutLine(240, 0, 240, 360, 12), 0, 'an immortal slime loses nothing to the knife');
  assert.ok(Math.abs(sim.totalMass() - m0) < 1e-3, 'severed protoplasm must be pushed aside, not lost');
  run(sim, 2);
  assert.ok(sim.getBodies().length >= 2, 'cut did not split the body');
  const m1 = sim.totalMass();
  const removed = sim.cut(150, 180, 20, { destroy: true });
  assert.ok(removed > 0);
  assert.ok(Math.abs(sim.totalMass() - (m1 - removed)) < 1e-3);
  run(sim, 60);
  assertFinite(sim);
});

test('two bodies fuse when they meet', () => {
  const sim = new SlimeMold({ width: 480, height: 300, seed: 10 });
  sim.spawn(170, 150, { radius: 30, mass: 300 });
  sim.spawn(310, 150, { radius: 30, mass: 300 });
  sim.addFood(240, 150, { radius: 16 });
  run(sim, 2);
  assert.equal(sim.getBodies().length, 2);
  run(sim, 240);
  assert.equal(sim.getBodies().length, 1, 'bodies never fused');
});

test('deterministic for identical seeds and calls', () => {
  const make = () => { const s = new SlimeMold({ width: 400, height: 300, seed: 11 }); s.spawn(150, 150, { radius: 30 }); s.addFood(300, 120, { radius: 12 }); return s; };
  const a = make(), b = make();
  run(a, 40); run(b, 40);
  assert.deepEqual(Array.from(a.V), Array.from(b.V));
});

test('toJSON / fromJSON restores an exact, continuing simulation', () => {
  const a = new SlimeMold({ width: 400, height: 300, seed: 12 });
  a.spawn(120, 150, { radius: 30 }); a.addFood(300, 100, { radius: 12 }); a.addWallLine(200, 180, 260, 280, 10);
  a.addRepellent(250, 220, { radius: 30 }); a.poke(120, 150, { radius: 10 });
  run(a, 50);
  const b = SlimeMold.fromJSON(JSON.parse(JSON.stringify(a.toJSON())));
  run(a, 40); run(b, 40);
  assert.deepEqual(Array.from(b.V), Array.from(a.V));
  assert.deepEqual(b.getFoods(), a.getFoods());
});

test('speed never changes the simulation: 1x, 25x and budgeted stepping give identical states', () => {
  const make = (timeScale) => {
    const s = new SlimeMold({ width: 400, height: 300, seed: 21, timeScale });
    s.spawn(140, 150, { radius: 30 }); s.addFood(300, 110, { radius: 12 }); s.addRepellent(260, 230, { radius: 30 });
    return s;
  };
  const slow = make(1), fast = make(25), chunky = make(7);
  while (slow.stepCount < 900) slow.step(1 / 60);              // real time, 60 fps
  while (fast.stepCount < 900) fast.step(1 / 60);              // 25x, ~12 sub-steps per frame
  while (chunky.stepCount < 900) chunky.step(0.013 + 0.02 * ((chunky.stepCount * 7919) % 13) / 13, 0.5); // ragged frames + tiny budget
  // bring all three to the same sub-step count, then compare
  const target = Math.max(slow.stepCount, fast.stepCount, chunky.stepCount);
  for (const s of [slow, fast, chunky]) while (s.stepCount < target) s._substep();
  assert.equal(fast.stepCount, slow.stepCount);
  assert.deepEqual(Array.from(fast.V), Array.from(slow.V));
  assert.deepEqual(Array.from(chunky.V), Array.from(slow.V));
  assert.deepEqual(Array.from(chunky.zx), Array.from(slow.zx));
});

test('step() is frame-rate independent and clamps long frames', () => {
  const sim = new SlimeMold({ width: 320, height: 240 });
  sim.spawn(160, 120, { radius: 30 });
  let n = 0;
  for (let k = 0; k < 120; k++) n += sim.step(1 / 120); // 1 s at 120 fps
  const perSecond = Math.round(1 / sim.params.dt);
  assert.ok(Math.abs(n - perSecond) <= 1, `expected ~${perSecond} sub-steps, got ${n}`);
  assert.equal(sim.step(5), sim.params.maxSubsteps, 'a 5 s hitch must be clamped');
  sim.params.timeScale = 2;
  const t0 = sim.time; sim.step(0.5);
  assert.ok(sim.time - t0 <= sim.params.maxSubsteps * sim.params.dt + 1e-9);
});

test('rendering produces an image of the requested size', () => {
  const sim = new SlimeMold({ width: 320, height: 240 });
  sim.spawn(160, 120, { radius: 30 });
  sim.addFood(260, 60, { radius: 12 });
  run(sim, 6);
  const img = { width: 160, height: 120, data: new Uint8ClampedArray(160 * 120 * 4) };
  sim.renderToImageData(img);
  const c = ((60 * 160) + 80) * 4; // centre pixel lies inside the body
  assert.ok(img.data[c] > 150 && img.data[c + 1] > 100, 'body colour missing at the centre');
  const t = { width: 160, height: 120, data: new Uint8ClampedArray(160 * 120 * 4) };
  sim.renderToImageData(t, { transparent: true, showSlime: false, showWalls: false, showFood: false });
  assert.equal(t.data[(5 * 160 + 5) * 4 + 3], 0, 'empty pixels should be transparent');
});

test('queries: flow, pulse, stats, bounds, fields', () => {
  const sim = new SlimeMold({ width: 400, height: 300, seed: 13 });
  sim.spawn(200, 150, { radius: 40 });
  run(sim, 20);
  const f = sim.flowAt(200, 150);
  assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y));
  const p = sim.pulseAt(200, 150);
  assert.ok(p >= -1 && p <= 1);
  const st = sim.getStats();
  assert.ok(st.cells > 0 && st.mass > 0 && st.bodies === 1);
  const b = sim.getBounds();
  assert.ok(b && b.minX < b.maxX && b.minY < b.maxY);
  const fields = sim.getFields();
  assert.equal(fields.thickness.length, fields.width * fields.height);
});

test('stress: random interactions never produce NaN or lose protoplasm silently', () => {
  const sim = new SlimeMold({ width: 480, height: 360, seed: 14 });
  sim.spawn(240, 180, { radius: 50, mass: 600 });
  let removed = 0, added = 600;
  for (let k = 0; k < 60; k++) {
    const x = 40 + sim.rand() * 400, y = 40 + sim.rand() * 280;
    switch (k % 6) {
      case 0: sim.addFood(x, y, { radius: 10 }); break;
      case 1: sim.addWallCircle(x, y, 12); break;
      case 2: removed += sim.cut(x, y, 10); break;
      case 3: sim.poke(x, y, { radius: 20 }); break;
      case 4: added += sim.spawn(x, y, { radius: 12, mass: 20 }); break;
      case 5: sim.removeWallCircle(x, y, 20); break;
    }
    run(sim, 2);
    assertFinite(sim);
  }
  const expected = expectedLiving(sim, added * (1 + sim.params.nutrientReserve) - removed);
  assert.equal(removed, 0, 'the knife severs, it does not destroy');
  assert.ok(Math.abs(living(sim) - expected) / expected < 2e-3, `protoplasm + nutrients ${living(sim)} vs expected ${expected}`);
});

test("'bodies' events say why the number of bodies changed", () => {
  const sim = new SlimeMold({ width: 480, height: 300, seed: 3 });
  const ev = [];
  sim.on('bodies', (e) => ev.push(e.reason));
  sim.spawn(240, 150, { radius: 48, mass: 600 });
  run(sim, 1);
  sim.cutLine(240, 20, 240, 280, 24); // sever it into two halves
  run(sim, 1);
  sim.spawn(60, 60, { radius: 24, mass: 120 }); // a separate new blob
  run(sim, 1);
  assert.deepEqual(ev.slice(0, 3), ['spawned', 'split', 'spawned']);
});

// ------------------------------------------------------------------ threaded mode (worker mirror)
const { MessageChannel } = require('node:worker_threads');
// in-process stand-in for a Web Worker: the real worker host on the far end of a message channel
function fakeWorker() {
  const ch = new MessageChannel();
  SlimeMold.workerHost({ postMessage: (m, t) => ch.port2.postMessage(m, t), set onmessage(fn) { ch.port2.onmessage = fn; } });
  return {
    postMessage: (m, t) => ch.port1.postMessage(m, t),
    set onmessage(fn) { ch.port1.onmessage = fn; },
    set onerror(fn) { /* never fails */ },
    terminate() { ch.port1.close(); ch.port2.close(); },
  };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('threaded mode mirrors a local simulation exactly (fields, events, saved state)', async () => {
  const opts = { width: 400, height: 300, seed: 11 };
  const local = new SlimeMold(opts);
  const thr = SlimeMold.threaded(opts, { createWorker: fakeWorker });
  assert.equal(thr.threaded, true);
  const evL = [], evT = [];
  for (const [s, ev] of [[local, evL], [thr, evT]]) {
    s.spawn(150, 150, { radius: 30 });
    assert.equal(s.addFood(260, 110, { radius: 12 }), 1);
    s.addWallRect(220, 200, 60, 10);
    for (const n of ['foodReached', 'foodEaten', 'bodies', 'extinct']) s.on(n, (d) => ev.push([n, d]));
  }
  thr.params.timeScale = 10; // 10x: the worker runs ~5 sub-steps per 1/60 s frame
  while (thr.stepCount < 600) { thr.step(1 / 60); await sleep(1); }
  thr.params.timeScale = 1;
  for (let k = 0; k < 10; k++) { thr.step(0); await sleep(10); } // let the last snapshot arrive
  while (local.stepCount < thr.stepCount) local.step(local.p.dt);
  assert.equal(local.stepCount, thr.stepCount);
  for (const k of ['V', 'zx', 'C', 'S', 'food', 'occ', 'Df', 'jx', 'jy']) assert.deepEqual(thr[k], local[k], `field ${k} differs`);
  assert.deepEqual(evT, evL);
  assert.ok(evL.some((e) => e[0] === 'foodReached'), 'the scenario should reach the food');
  assert.equal(thr.getStats().mass, local.getStats().mass);
  assert.deepEqual(thr.getBodies(), local.getBodies());
  assert.equal(thr.isWall(230, 205), true);
  const saved = await thr.requestState();
  assert.deepEqual(SlimeMold.fromJSON(saved).V, local.V);
  assert.throws(() => thr.toJSON(), /requestState/);
  thr.dispose();
});

test('threaded mode falls back to a local simulation when the worker cannot start', async () => {
  const opts = { width: 320, height: 240, seed: 5 };
  const local = new SlimeMold(opts);
  const broken = { postMessage() {}, set onmessage(fn) {}, set onerror(fn) { setTimeout(() => fn({}), 0); }, terminate() {} };
  const thr = SlimeMold.threaded(opts, { createWorker: () => broken });
  for (const s of [local, thr]) { s.spawn(160, 120, { radius: 24 }); s.addFood(260, 60, { radius: 10 }); s.step(1 / 30); }
  await sleep(20);
  assert.equal(thr.threaded, false);
  for (let k = 0; k < 300; k++) { local.step(1 / 30); thr.step(1 / 30); }
  assert.equal(thr.stepCount, local.stepCount);
  assert.deepEqual(thr.V, local.V);
  thr.dispose();
  // without any Worker support (plain Node) threaded() is just a normal simulation
  const plain = SlimeMold.threaded(opts);
  assert.equal(plain.threaded, false);
  assert.ok(plain instanceof SlimeMold);
});

// ------------------------------------------------------------------ digestion & life cycle
test('a starving body shrinks to its floor, goes dormant, and nutrients wake it up', () => {
  const sim = new SlimeMold({ width: 480, height: 360, seed: 21, upkeep: 0.02, starveRate: 0.01, dormancyTime: 10, minMass: 300 });
  sim.spawn(240, 180, { radius: 40, mass: 450 });
  const ev = [];
  sim.on('dormant', (e) => ev.push(['dormant', sim.time])); sim.on('awake', (e) => ev.push(['awake', sim.time]));
  sim.on('extinct', () => ev.push(['extinct', sim.time]));
  let t = 0;
  while (t < 200 && !ev.some((e) => e[0] === 'dormant')) { run(sim, 2); t += 2; }
  assert.ok(ev.some((e) => e[0] === 'dormant'), 'never went dormant');
  const b = sim.getBodies()[0];
  assert.equal(b.state, 'dormant');
  assert.ok(b.hunger > 0.95);
  run(sim, 30);
  const m = sim.totalMass();
  assert.ok(m > 0.95 * 300 && m < 450, `starvation should stop near the floor (mass ${m})`);
  run(sim, 30);
  assert.ok(Math.abs(sim.totalMass() - m) < 1, 'a dormant sclerotium does not keep shrinking');
  const c = sim.getBodies()[0];
  sim.feedAt(c.x, c.y, 120, 60);
  run(sim, 10);
  assert.ok(ev.some((e) => e[0] === 'awake'), 'nutrients did not wake it');
  assert.notEqual(sim.getBodies()[0].state, 'dormant');
  assert.ok(!ev.some((e) => e[0] === 'extinct'), 'it must never die');
  assertFinite(sim);
});

test('sugar is digested faster than an oat flake', () => {
  const left = (kind) => {
    const sim = new SlimeMold({ width: 320, height: 240, seed: 3 });
    sim.spawn(160, 120, { radius: 36, mass: 400 });
    const id = sim.addFood(160, 120, { radius: 10, amount: 1, kind });
    run(sim, 20);
    const f = sim.getFood(id);
    return f ? f.fraction : 0;
  };
  const oat = left('oat'), sugar = left('sugar');
  assert.ok(sugar < oat - 0.1, `sugar ${sugar.toFixed(2)} vs oat ${oat.toFixed(2)} left`);
});

test('a scent lure attracts and then fades away', () => {
  const make = (withScent) => {
    const sim = new SlimeMold({ width: 640, height: 360, seed: 8 });
    sim.spawn(200, 180, { radius: 36, mass: 400 });
    if (withScent) sim.addScent(380, 180, { radius: 24, strength: 4, duration: 12 });
    return sim;
  };
  const lured = make(true), control = make(false);
  const faded = [];
  lured.on('scentFaded', (e) => faded.push(e.id));
  run(lured, 40); run(control, 40);
  const xl = lured.getBodies()[0].x, xc = control.getBodies()[0].x;
  assert.ok(xl > xc + 15, `the lure should pull the body toward it (${xl.toFixed(0)} vs ${xc.toFixed(0)})`);
  run(lured, 20);
  assert.equal(lured.getScents().length, 0, 'scent should have faded');
  assert.equal(faded.length, 1);
});

test('repellents can be removed exactly', () => {
  const sim = new SlimeMold({ width: 320, height: 240, seed: 1 });
  const a = sim.addRepellent(120, 120, { radius: 40, strength: 1 });
  const b = sim.addRepellent(150, 110, { radius: 30, strength: 0.8 });
  assert.equal(sim.getRepellents().length, 2);
  assert.ok(sim.R[sim._cellAt(130, 115)] > 0.5);
  assert.ok(sim.removeRepellent(a) && sim.removeRepellent(b));
  assert.equal(sim.removeRepellent(a), false);
  let mx = 0; for (let i = 0; i < sim.N; i++) mx = Math.max(mx, sim.R[i], sim.Rp[i]);
  assert.ok(mx < 1e-4, `residual repellent ${mx}`);
});

test('nothing dies: a severed piece is not lost and finds its way back', () => {
  const sim = new SlimeMold({ width: 480, height: 300, seed: 12 });
  sim.spawn(240, 150, { radius: 56, mass: 700 });
  run(sim, 6);
  const start = living(sim);
  const statsBefore = { eaten: sim.stats.eaten, upkeep: sim.stats.upkeep, burned: sim.stats.burned, lost: sim.stats.lost };
  const reasons = [];
  sim.on('bodies', (e) => reasons.push(e.reason));
  sim.cutLine(200, 0, 200, 300, 12); // sever the left part
  run(sim, 0.2);
  assert.ok(reasons.includes('split') && sim.getBodies().length >= 2, 'the cut should split it');
  let t = 0;
  while (t < 120 && sim.getBodies().length > 1) { run(sim, 4); t += 4; }
  assert.equal(sim.getBodies().length, 1, 'the pieces should rejoin');
  const used = sim.stats.upkeep - statsBefore.upkeep + sim.stats.burned - statsBefore.burned;
  assert.equal(sim.stats.lost, statsBefore.lost, 'no protoplasm may be lost');
  assert.ok(Math.abs(living(sim) - (start - used)) < 0.05, 'protoplasm + nutrients must balance');
});

// ------------------------------------------------------------------ dangers & clearing
test('fire hurts and drives the slime away, but never below its floor', () => {
  const sim = new SlimeMold({ width: 640, height: 400, seed: 3 });
  sim.spawn(320, 200, { radius: 50, mass: 600 });
  const start = living(sim);
  const id = sim.addRepellent(320, 200, { radius: 40, strength: 2.5, harm: 1, kind: 'fire' });
  assert.equal(sim.getRepellents()[0].kind, 'fire');
  run(sim, 20);
  assert.ok(sim.stats.hurt > 5, 'fire should burn protoplasm');
  assert.ok(sim.thicknessAt(320, 200) < 0.05, 'the slime should flee the fire');
  assert.ok(Math.abs(living(sim) - expectedLiving(sim, start)) < 0.05, 'damage bookkeeping drifted');
  sim.removeRepellent(id);
  let mx = 0; for (let i = 0; i < sim.N; i++) mx = Math.max(mx, sim.harmZ[i]);
  assert.ok(mx < 1e-4, 'removing the zone removes its harm');
  // engulfed in fire: shrinks to the floor and stops there
  const small = new SlimeMold({ width: 400, height: 300, seed: 6, minMass: 150 });
  small.spawn(200, 150, { radius: 40, mass: 300 });
  small.addRepellent(200, 150, { radius: 160, strength: 0.2, harm: 1 });
  run(small, 60);
  assert.ok(small.totalMass() > 140 && small.totalMass() < 160, `floor not respected (${small.totalMass()})`);
});

test('poison spreads, burns, repels and breaks down', () => {
  const sim = new SlimeMold({ width: 640, height: 400, seed: 4 });
  sim.spawn(320, 200, { radius: 50, mass: 600 });
  sim.addPoison(360, 200, { amount: 4, radius: 30 });
  assert.ok(sim.poisonAt(360, 200) > 1);
  run(sim, 20);
  assert.ok(sim.stats.hurt > 20 && sim.totalMass() > 400, `poison should hurt, not destroy (${sim.totalMass()})`);
  assert.ok(sim.poisonAt(420, 200) > 0.01, 'poison should spread');
  run(sim, 400);
  assert.equal(sim._toxOn, false, 'poison should break down completely');
  sim.addPoison(100, 100); sim.clearPoison();
  assert.equal(sim.poisonAt(100, 100), 0);
});

test('critters hunt and graze the slime, rest when full, and can be removed', () => {
  const sim = new SlimeMold({ width: 640, height: 400, seed: 5 });
  sim.spawn(320, 200, { radius: 50, mass: 600 });
  const start = living(sim);
  const b = sim.addCritter(100, 100, { kind: 'beetle' }), s = sim.addCritter(560, 320, { kind: 'slug' });
  run(sim, 60);
  const cs = sim.getCritters();
  assert.equal(cs.length, 2);
  assert.ok(cs.every((c) => c.eaten > 10), 'both critters should have found and eaten slime');
  assert.ok(cs.some((c) => c.resting), 'a full critter rests');
  assert.equal(sim.getBodies().length, 1, 'grazing should not shred the body');
  assert.ok(Math.abs(living(sim) - expectedLiving(sim, start)) < 0.05, 'grazing bookkeeping drifted');
  assert.ok(sim.removeCritter(b) && !sim.removeCritter(b));
  sim.clearCritters();
  assert.equal(sim.getCritters().length, 0);
  void s;
});

test('slime can be removed by hand even though it is immortal', () => {
  const sim = new SlimeMold({ width: 400, height: 300, seed: 7 });
  sim.spawn(200, 150, { radius: 40, mass: 300 });
  run(sim, 2);
  const m0 = sim.totalMass();
  const r = sim.removeSlime(200, 150, 20);
  assert.ok(r > 0 && Math.abs(sim.totalMass() - (m0 - r)) < 1e-3);
  const ev = []; sim.on('extinct', () => ev.push(1));
  sim.addFood(100, 100); sim.addScent(300, 200);
  sim.clearSlime(); sim.clearFood(); sim.clearScents();
  run(sim, 0.2);
  assert.equal(sim.nActive, 0);
  assert.equal(ev.length, 1);
  assert.equal(sim.getFoods().length, 0);
  assert.equal(sim.getScents().length, 0);
});
