/*!
 * slime-mold.js — real-time Physarum polycephalum (slime mold) simulation for games
 * Single file, zero dependencies, runs in browsers and Node.js.
 *
 * ============================================================================================
 *  WHAT YOU GET
 * ============================================================================================
 *  A single, mass-conserving plasmodium that behaves like the real organism:
 *   - Shuttle streaming & pulsation: the body rhythmically contracts (default 2.4 s period,
 *     ~15-30 % thickness oscillation) and protoplasm sloshes back and forth through its veins.
 *     Contraction waves travel across the body (the fresh front and food act as pacemakers).
 *   - Foraging morphology: a thick, fan-shaped leading edge that advances into unexplored ground,
 *     tearing behind itself into a network of veins that converge toward the rear.
 *   - Adaptive vein network (Tero-style): veins that carry flow thicken, idle ones thin and
 *     retract (from their tips inward - the body never snaps apart on its own).
 *   - Migration: the rear contracts and is drained into the front; the body keeps a persistent
 *     heading, turns toward food (chemotaxis), avoids its own slime trail (spatial memory),
 *     repellents/light, and walls. Several separate bodies fuse when they touch.
 *   - Eating & growth: food is engulfed into a thick hub, consumed over ~30 s, and turned into
 *     new protoplasm; the network links food sources with thick tubes.
 *
 * ============================================================================================
 *  QUICK START
 * ============================================================================================
 *   Browser (classic script):            <script src="slime-mold.js"></script>  -> window.SlimeMold
 *   Node / CommonJS:                     const SlimeMold = require('./slime-mold.js');
 *   ES module (side-effect import):      import './slime-mold.js'; const SlimeMold = globalThis.SlimeMold;
 *
 *   const slime = new SlimeMold({ width: 800, height: 600 });  // world size in YOUR units (e.g. px)
 *   slime.spawn(200, 300);                                     // inoculate a blob of plasmodium
 *   const foodId = slime.addFood(620, 180);                    // an oat flake
 *   slime.on('foodEaten', (e) => console.log('ate food', e.id));
 *
 *   const particles = new SlimeMold.StreamParticles(slime);   // optional: visible shuttle streaming
 *   let last = performance.now();
 *   function frame(now) {
 *     const dt = Math.min(0.1, (now - last) / 1000); last = now;
 *     slime.step(dt);                 // fixed internal sub-steps (1/60 s), deterministic
 *     particles.update(dt);
 *     ctx.clearRect(0, 0, 800, 600);
 *     slime.draw(ctx);                // draws the whole world into ctx at (0,0)-(width,height)
 *     particles.draw(ctx);
 *     requestAnimationFrame(frame);
 *   }
 *   requestAnimationFrame(frame);
 *
 * ============================================================================================
 *  COORDINATES, UNITS, SCALE
 * ============================================================================================
 *  - All public methods take WORLD coordinates (x right, y down) in the units you passed as
 *    width/height (normally pixels). Radii are in world units too.
 *  - Internally the world is a grid of square cells of size `cellSize` (default 4 world units).
 *    The organism's natural feature sizes are defined in CELLS (fan depth 20 cells, veins
 *    1-3 cells wide, ...), so `cellSize` is effectively the visual SCALE of the organism:
 *    bigger cellSize = chunkier slime and cheaper simulation; smaller = finer and costlier.
 *  - "mass" is protoplasm volume in internal units: a spread-out body covers roughly
 *    mass / 0.45 cells. spawn() defaults to 1.3 * (area of the spawn disk in cells).
 *  - Time is in seconds. step(dt) is frame-rate independent; set params.timeScale to speed
 *    the whole organism up or down (e.g. 3 = time-lapse feel).
 *
 * ============================================================================================
 *  API REFERENCE (all coordinates/radii in world units)
 * ============================================================================================
 *  new SlimeMold(options)        options: { width, height, cellSize, seed, ...any parameter in
 *                                 SlimeMold.DEFAULTS }. `slime.params` is live: change values any
 *                                 time (e.g. slime.params.period = 3).
 *  Organism
 *   spawn(x, y, {radius, mass})  add a blob of plasmodium; returns mass placed. Spawning next to
 *                                 an existing body makes them fuse.
 *   addMass(x, y, amount, radius=?)  inject protoplasm into occupied cells near (x,y) (power-ups);
 *                                 returns amount added (0 if nothing occupied there).
 *   cut(x, y, radius)            destroy protoplasm in a disk (player attack). Returns mass removed.
 *                                 Severed parts become separate bodies (they may re-fuse later).
 *   cutLine(x0, y0, x1, y1, width)  same along a segment.
 *  Food (oat flakes). Food emits a diffusing attractant the slime can smell from far away.
 *   addFood(x, y, {radius, amount}) -> id   amount = richness per cell (1 = normal)
 *   removeFood(id)
 *   getFood(id) / getFoods()     {id, x, y, radius, initial, remaining, fraction, reached}
 *  Obstacles & stimuli
 *   addWallRect(x, y, w, h), addWallCircle(x, y, r), addWallLine(x0, y0, x1, y1, thickness)
 *   removeWallRect(...), removeWallCircle(...), clearWalls(), isWall(x, y)
 *                                 protoplasm under new walls is pushed into the surrounding body.
 *   addRepellent(x, y, {radius, strength=1})   permanent aversive zone (light, salt). The slime
 *                                 retracts from it, avoids entering, and slows its rhythm there.
 *   poke(x, y, {radius, strength=1.5})         transient repellent (decays at params.pokeDecay /s)
 *   clearRepellents()
 *  Simulation
 *   step(dt)                     advance dt seconds (x params.timeScale); returns sub-steps run.
 *                                 Long frames are clamped to params.maxSubsteps sub-steps.
 *  Queries
 *   thicknessAt(x, y)            protoplasm thickness (0 = none; ~0.3 thin sheet; 1-3 veins/front)
 *   isOccupied(x, y)             true if the cell under (x,y) is part of the organism
 *   slimeAt(x, y)                slime-trail density 0..1 (where it has been)
 *   flowAt(x, y)                 {x, y} streaming velocity of protoplasm, world units / s
 *   pulseAt(x, y)                contraction state -1 (relaxed) .. 1 (contracted), 0 if empty
 *   getBodies()                  [{x, y, mass, cells, area, heading:{x,y}, feeding 0..1}] per body
 *   getStats()                   {time, mass, cells, area, bodies, eaten, foods}
 *   totalMass()                  total protoplasm volume
 *   rand()                       the simulation's seeded RNG in [0,1) (use it to stay deterministic)
 *   getBounds()                  {minX, minY, maxX, maxY} or null when there is no organism
 *   getFields()                  raw grid arrays for custom rendering / AI (see method doc)
 *  Events (dispatched at the end of step())
 *   on(name, fn) / off(name, fn)
 *     'foodReached' {id, x, y}   first contact with a food item
 *     'foodEaten'   {id, x, y}   food item consumed (it is removed automatically)
 *     'bodies'      {count, previous}   number of separate bodies changed (split / fusion)
 *     'extinct'     {}           no protoplasm left
 *  Rendering
 *   draw(ctx, {x, y, width, height, resolution, ...style})  (browser) Canvas2D: renders the world into an
 *                                 internal offscreen canvas (resolution = pixels per cell,
 *                                 default 2) and draws it scaled into the destination rectangle
 *                                 (default: 0, 0, world width, world height).
 *   renderToImageData(img, style) {width, height, data} target of any size (Canvas, WebGL upload,
 *                                 headless PNG...). Style options: see SlimeMold.RENDER_DEFAULTS.
 *   new SlimeMold.StreamParticles(slime, {count, speed, size, color}) -> .update(dt), .draw(ctx)
 *                                 tracer particles that ride the shuttle streaming.
 *  Persistence
 *   toJSON() / SlimeMold.fromJSON(obj)   full snapshot (JSON-safe; typed arrays as base64).
 *
 * ============================================================================================
 *  PERFORMANCE
 * ============================================================================================
 *  Cost scales with the number of OCCUPIED cells, not the world size (apart from a few cheap
 *  full-grid passes). Typical: ~1 ms per sub-step for a 1000-cell body, ~2 ms for 2000 cells
 *  (desktop JS). At 60 sub-steps/s budget accordingly: raise cellSize for big worlds/organisms,
 *  or lower params.timeScale. Rendering cost ~ (grid cells x resolution^2).
 *
 * ============================================================================================
 *  HOW THE MODEL WORKS (useful if you port it to another language/engine)
 * ============================================================================================
 *  Grid of cells, 8-neighbourhood. Per occupied cell: protoplasm volume V, tube-structure C,
 *  oscillator z = (zx, zy), age; per cell: slime S, food F, attractant A, repellent R, wall.
 *  Every sub-step (dt = 1/60 s):
 *   1. Oscillators: complex Ginzburg-Landau / Stuart-Landau units, diffusively coupled to
 *      occupied neighbours. Natural frequency is higher in the fresh fan and near food
 *      (pacemakers, as in real Physarum) and lower on repellent -> travelling contraction waves.
 *   2. Capacity (inverse stiffness) of each cell:
 *        kappa = [sheet + tube + food] * exp(env) * (1 - oscAmplitude * zx)
 *      sheet = unstructured ectoplasm: large in the fresh frontal fan (strong, aligned fans win:
 *      front competition + body heading), withers on own slime (staleness) and on the rear side;
 *      tube = vein structure C; food = swelling on food; env = log-sensed attractant (Weber's law)
 *      minus repellent plus quenched substrate noise.
 *   3. Hydraulics: protoplasm is incompressible and walls are elastic, so pressure p = V/kappa.
 *      Volume moves between neighbours with Poiseuille-like conductance ~ V^2 (x tube factor).
 *      Solved implicitly each step ((K + dt L) p = V, preconditioned conjugate gradients), then
 *      applied as exactly mass-conserving edge fluxes. Because kappa oscillates with phase
 *      differences across the body, volume sloshes = shuttle streaming + visible pulsation.
 *   4. Vein adaptation: per cell, time-averaged flux tensor -> RMS flux q along the main flow
 *      axis (net through-flow + a share of oscillatory flow). Cells that are a RIDGE of q across
 *      the flow direction grow tube structure toward a target ~ q (capped), others decay. A
 *      Tero-like conserved tube budget (total C ~ tubeBudget x body size) makes veins compete,
 *      giving a sparse hierarchical network.
 *   5. Frontier: an empty neighbour is claimed when, at the cell's period-averaged pressure, it
 *      would hold entryMargin x minThickness (slime trail, repellent raise the bar; food lowers
 *      it); claiming speed is limited (frontSpeed) and favours concave spots (surface tension).
 *   6. Retraction: cells whose time-averaged thickness falls below minThickness dissolve into
 *      their neighbours - unless that would disconnect the body (Yokoi connectivity + bounded
 *      BFS + Tarjan articulation points), so veins retract from their tips and dead loops open.
 *   7. Slime trail is deposited under the body and decays slowly; food is eaten in proportion
 *      to local volume and converted into protoplasm; attractant diffuses from food (screened
 *      Poisson, solved by SOR on a coarse grid, blocked by walls).
 *   Each connected body keeps a heading (polarity) updated from its own fan centroid,
 *   the attractant gradient and slow random turning; this breaks symmetry so a blob becomes a
 *   migrating fan + trailing network instead of an ever-growing ring.
 * ============================================================================================
 */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = lib.SlimeMold;
    module.exports.SlimeMold = lib.SlimeMold;
    module.exports.StreamParticles = lib.StreamParticles;
  }
  if (root) root.SlimeMold = lib.SlimeMold;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------------------------------------
  // Parameters. Lengths are in CELLS, times in seconds, rates per second. Everything can be
  // overridden in the constructor options or changed live through slime.params.
  // ------------------------------------------------------------------------------------------
  const DEFAULTS = {
    // world / integration
    width: 800, height: 600,  // world size in world units
    cellSize: 4,              // world units per grid cell (visual scale of the organism)
    seed: 1,                  // RNG seed (deterministic given identical calls)
    dt: 1 / 60,               // internal fixed sub-step, s
    maxSubsteps: 4,           // max sub-steps per step() call (prevents spiral of death)
    timeScale: 1,             // multiplies the dt given to step()

    // rhythm (contraction / shuttle streaming)
    period: 2.4,              // s, base contraction period (real Physarum: 60-120 s)
    oscAmplitude: 0.3,        // relative capacity change during a contraction
    oscRelax: 1.2,            // 1/s, attraction to the limit cycle
    oscCoupling: 4.0,         // cells^2/s, coupling between neighbouring oscillators (< 5 at dt=1/60)
    freqFront: 0.25,          // relative frequency boost in the fresh fan (pacemaker)
    freqAttract: 0.3,         // relative frequency boost near food
    freqRepel: 0.3,           // relative frequency drop on repellent
    freqNoise: 0.03,          // quenched frequency heterogeneity
    oscAdvection: 0.15,       // how much the oscillator state is carried along by the flow

    // hydraulics
    conductance: 500,         // base hydraulic conductance (higher = more coordinated sloshing)
    cgTol: 5e-4, cgMaxIter: 14,

    // sheet / frontal fan
    sheetCapacity: 1.0,       // capacity of unstructured sheet
    frontBonus: 2.0,          // extra capacity at a fresh edge (thick leading rim)
    fanDepth: 20,             // cells, depth of the fan zone behind an edge facing unexplored ground
    freshSlime: 0.1,          // ground with less slime than this counts as unexplored
    frontTime: 6.0,           // s, how long new protoplasm counts as fresh (grace, maturation)
    frontCompetition: 0.8,    // 0..1, strong fans out-compete weak ones
    frontStrengthRadius: 8,   // cells, range of fan competition
    frontStrengthExp: 2.0,    // sharpness of fan competition

    // polarity (persistent heading of each body)
    polarity: 0.85,           // 0..1, how much the fan bonus favours the heading direction
    rearContraction: 0.6,     // 0..1, how much stiffer the trailing side is (drains the rear)
    polarityTime: 8.0,        // s, persistence of the heading
    polarityNoise: 0.25,      // rad/sqrt(s), random turning while exploring
    polarityChemotaxis: 3.0,  // weight of the attractant gradient on the heading
    feedingSpread: 0.75,      // 0..1: while a body is eating it relaxes its polarity and spreads
                              // out toward other food (feeding = network mode, starving = migration)
    feedingCells: 40,         // cells in contact with food for a body to count as fully feeding

    // environment response
    slimeStaleness: 1.3,      // sheet capacity * exp(-k * slime): withers on explored ground
    tubeStaleness: 0.6,       // veins wither less than sheet
    attractStrength: 0.3,     // capacity * exp(k * sensedAttractant)
    repelStrength: 3.0,       // capacity * exp(-k * repellent)
    substrateNoise: 0.35,     // quenched heterogeneity of the substrate (organic, irregular edges)

    // veins (tubes)
    tubeGrowth: 0.5,          // 1/s, growth rate toward target tube size
    tubeDecay: 0.06,          // 1/s, decay rate when unused
    tubeBudget: 0.15,         // total tube structure ~ tubeBudget x occupied cells (Tero volume)
    tubeFluxFloor: 0.05,      // minimum flux reference (tiny bodies don't grow veins from noise)
    tubeOscWeight: 0.3,       // share of oscillatory (shuttle) flux that maintains veins
    tubeRidgeGain: 3.0,       // sharpness of the flux-ridge criterion
    tubeRidgeDist: 2,         // cells, flank distance for the ridge test (vein spacing)
    tubeMax: 4.0,             // max tube structure per cell
    tubeCapacity: 1.2,        // capacity per unit tube structure
    tubeConductance: 3.0,     // conductance multiplier per unit tube structure
    tubeMatureTime: 5.0,      // s, fresh sheet needs this long before veins differentiate
    tubeSizeExp: 1.0,         // tube size ~ flux^exp
    fluxAvgTime: 2.4,         // s, averaging window of the flux statistics

    // frontier (growth) and retraction
    minThickness: 0.3,        // cells thinner than this (time-averaged) retract
    seedThickness: 0.2,       // volume moved into a newly claimed cell
    entryMargin: 1.5,         // a cell is claimed only if it would hold entryMargin x minThickness
    frontSpeed: 2.0,          // cells/s, max claiming rate of a fully driven edge
    frontDriveSat: 0.15,      // drive at which claiming reaches full speed
    slimeAvoid: 1.0,          // extra aversion to entering own slime trail
    loopChecksPerStep: 8, loopCheckBudget: 160,

    // slime trail
    slimeDeposit: 0.1,        // 1/s, deposition under the body (saturates at 1)
    slimeDecay: 0.01,         // 1/s, decay everywhere (memory ~ 100 s)

    // food & attractant
    eatRate: 0.03,            // 1/s per unit thickness
    foodYield: 1.0,           // protoplasm gained per unit food eaten
    foodHalf: 0.5,            // saturation of eating/swelling vs food density
    foodCapacity: 4.0,        // extra capacity on food (the body swells into a hub there)
    attractRange: 40,         // cells, decay length of the diffusing attractant
    attractCoarse: 4,         // attractant grid is coarser by this factor
    attractThreshold: 0.1,    // sensed = ln(1 + A/threshold): smaller = smells from further
    attractCap: 8,
    attractSweeps: 4,

    // misc
    metabolism: 0.0,          // 1/s, protoplasm burned (0 = immortal; e.g. 0.002 = slow starvation)
    pokeDecay: 0.5,           // 1/s, decay of transient repellent from poke()
  };

  const RENDER_DEFAULTS = {
    background: [22, 19, 15],      // RGB; set transparent: true to leave non-organism pixels clear
    transparent: false,
    showSlime: true, slimeColor: [96, 82, 42], slimeAlpha: 0.38,
    showFood: true, foodColor: [222, 199, 150],
    showWalls: true, wallColor: [66, 64, 60],
    thinColor: [255, 236, 128],    // thin sheet
    thickColor: [250, 176, 10],    // thick veins / front
    thicknessRef: 0.8,             // thickness at which colour is ~2/3 toward thickColor
    edgeLow: 0.06, edgeHigh: 0.22, // soft iso-edge of the body outline (thickness units)
    smooth: 1,                     // binomial pre-filter passes (anti-aliases 1-cell veins)
    pulseShading: 0.45,            // brightness modulation by the current swelling/contraction (0 = off)
    bodyAlpha: 1.0,
  };

  // ------------------------------------------------------------------------------------------
  // utilities
  // ------------------------------------------------------------------------------------------
  function rngNext(st) { // mulberry32 with explicit (serialisable) state
    st.s = (st.s + 0x6d2b79f5) | 0;
    let t = Math.imul(st.s ^ (st.s >>> 15), 1 | st.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Smooth multi-octave value noise in [-1, 1].
  function valueNoise(W, H, rand, baseScale, octaves) {
    const out = new Float32Array(W * H);
    let amp = 1, total = 0, scale = baseScale;
    for (let o = 0; o < octaves; o++) {
      const gw = Math.ceil(W / scale) + 2, gh = Math.ceil(H / scale) + 2;
      const g = new Float32Array(gw * gh);
      for (let k = 0; k < g.length; k++) g[k] = rand() * 2 - 1;
      for (let y = 0; y < H; y++) {
        const fy = y / scale, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
        for (let x = 0; x < W; x++) {
          const fx = x / scale, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
          const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
          out[y * W + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
        }
      }
      total += amp; amp *= 0.5; scale = Math.max(1, scale / 2);
    }
    let m = 0;
    for (let k = 0; k < out.length; k++) { out[k] /= total; m = Math.max(m, Math.abs(out[k])); }
    if (m > 0) for (let k = 0; k < out.length; k++) out[k] /= m;
    return out;
  }

  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function bytesToB64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 3) {
      const a = u8[i], b = i + 1 < u8.length ? u8[i + 1] : 0, c = i + 2 < u8.length ? u8[i + 2] : 0;
      s += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < u8.length ? B64[((b & 15) << 2) | (c >> 6)] : '=') + (i + 2 < u8.length ? B64[c & 63] : '=');
    }
    return s;
  }
  function b64ToBytes(s) {
    const lut = new Int16Array(128).fill(-1); for (let i = 0; i < 64; i++) lut[B64.charCodeAt(i)] = i;
    const len = s.length, pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0, out = new Uint8Array((len / 4) * 3 - pad);
    let o = 0;
    for (let i = 0; i < len; i += 4) {
      const a = lut[s.charCodeAt(i)], b = lut[s.charCodeAt(i + 1)], c = lut[s.charCodeAt(i + 2)], d = lut[s.charCodeAt(i + 3)];
      const n = (a << 18) | (b << 12) | ((c < 0 ? 0 : c) << 6) | (d < 0 ? 0 : d);
      if (o < out.length) out[o++] = (n >> 16) & 255;
      if (o < out.length) out[o++] = (n >> 8) & 255;
      if (o < out.length) out[o++] = n & 255;
    }
    return out;
  }
  function encodeArray(a) { return { t: a.constructor.name, d: bytesToB64(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)) }; }
  function decodeInto(dst, enc) {
    const bytes = b64ToBytes(enc.d);
    new Uint8Array(dst.buffer, dst.byteOffset, dst.byteLength).set(bytes.subarray(0, dst.byteLength));
  }

  const SQRT2 = Math.SQRT2;
  const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  // 8-neighbourhood
  const NB_DX = [1, -1, 0, 0, 1, -1, -1, 1];
  const NB_DY = [0, 0, 1, -1, 1, -1, 1, -1];
  const NB_W = [1, 1, 1, 1, 0.5, 0.5, 0.5, 0.5];           // coupling / conductance weights
  const NB_IL = [1, 1, 1, 1, 1 / SQRT2, 1 / SQRT2, 1 / SQRT2, 1 / SQRT2];
  // 8-ring in circular order (topology test)
  const RING_DX = [1, 1, 0, -1, -1, -1, 0, 1];
  const RING_DY = [0, 1, 1, 1, 0, -1, -1, -1];
  // forward half-neighbourhood (each undirected edge once)
  const FW_DX = [1, 0, 1, -1];
  const FW_DY = [0, 1, 1, 1];
  const FW_W = [1, 1, 0.5, 0.5];

  // ==========================================================================================
  class SlimeMold {
    constructor(options) {
      const o = Object.assign({}, DEFAULTS, options || {});
      this.params = o;
      this.p = o; // short alias used internally
      const cs = (this.cellSize = +o.cellSize || 4);
      const W = (this.W = Math.max(8, Math.ceil(o.width / cs)));
      const H = (this.H = Math.max(8, Math.ceil(o.height / cs)));
      const N = (this.N = W * H);
      this.width = o.width; this.height = o.height;
      this._rng = { s: (o.seed >>> 0) || 1 };
      this.time = 0; this.stepCount = 0; this._acc = 0;

      this.off8 = NB_DX.map((dx, k) => dx + NB_DY[k] * W);
      this.offRing = RING_DX.map((dx, k) => dx + RING_DY[k] * W);
      this.offF = FW_DX.map((dx, k) => dx + FW_DY[k] * W);

      const F32 = () => new Float32Array(N);
      // organism state
      this.occ = new Uint8Array(N);   // 1 = part of the organism
      this.V = F32();                 // protoplasm volume (thickness)
      this.Vs = F32();                // smoothed volume (half a period)
      this.C = F32();                 // tube (vein) structure
      this.age = F32();               // s since the cell was claimed
      this.zx = F32(); this.zy = F32(); this.nzx = F32(); this.nzy = F32(); // oscillator
      this.P = F32(); this.Ps = F32(); // pressure and its period average
      this.kappa = F32();             // capacity
      this.envF = F32(); this.staleS = F32(); this.staleT = F32(); // cached slowly varying factors
      this.jx = F32(); this.jy = F32(); // instantaneous flux vector
      this.jxA = F32(); this.jyA = F32(); // time-averaged flux vector
      this.txx = F32(); this.tyy = F32(); this.txy = F32(); // time-averaged flux tensor
      this.nx = F32(); this.ny = F32(); // unit normal to the main flow axis
      this.qf = F32();                // effective flux used for vein adaptation
      this.prog = F32();              // frontier claiming progress (empty cells)
      this.Df = new Uint8Array(N);    // distance (cells) from a fresh edge, 255 = far
      this.Fb = F32();                // front strength (blurred fan mass)
      this.polX = F32(); this.polY = F32(); this.align = F32(); this.rear = F32().fill(1);
      this.comp = new Int32Array(N);  // body id
      // environment
      this.wall = new Uint8Array(N);
      this.S = F32();                 // slime trail
      this.food = F32();
      this.Rp = F32(); this.Rt = F32(); this.R = F32(); // permanent, transient, total repellent
      this.At = F32();                // sensed (log) attractant at fine resolution
      // scratch
      this.tmpA = F32(); this.tmpB = F32(); this.tmpC = F32(); this.tmpD = F32(); this.tmpE = F32(); this.row = F32();
      this.stamp = new Int32Array(N); this.src = new Int32Array(N); this.touchedList = new Int32Array(N);
      this.fanQ = new Int32Array(N);
      this.lastTouch = new Int32Array(N).fill(-1000);
      this.nextLoopCheck = new Int32Array(N);
      this.active = new Int32Array(N); this.nActive = 0;
      this.cmap = new Int32Array(N);
      this._edgeCap = 0; this.nEdges = 0; this._ensureEdgeCap(1024);
      this._vecCap = 0; this._ensureVecCap(1024);

      const rand = () => this.rand();
      this.noise = valueNoise(W, H, rand, 24, 4);
      this.noise2 = valueNoise(W, H, rand, 40, 3);

      // solid border
      for (let x = 0; x < W; x++) { this.wall[x] = 1; this.wall[(H - 1) * W + x] = 1; }
      for (let y = 0; y < H; y++) { this.wall[y * W] = 1; this.wall[y * W + W - 1] = 1; }

      // attractant on a coarse grid
      const cf = (this.cf = Math.max(1, o.attractCoarse | 0));
      const cw = (this.cw = Math.ceil(W / cf)), ch = (this.ch = Math.ceil(H / cf));
      this.Ac = new Float32Array(cw * ch); this.Asrc = new Float32Array(cw * ch); this.Ablock = new Uint8Array(cw * ch);
      this.coarseIdx = new Int32Array(N);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) this.coarseIdx[y * W + x] = ((y / cf) | 0) * cw + ((x / cf) | 0);

      this.bodies = [];
      this.stats = { cgIters: 0, cgRes: 0, lost: 0, eaten: 0, born: 0, died: 0 };
      this._bfsTag = 0; this._fbRef = 0; this._fbRefInv = 0;
      this._foodTotal = 0; this._attrDirty = 0; this._attrNonZero = false; this._wallsDirty = true;
      this._hasTransient = false;
      this._foods = new Map(); this._nextFoodId = 1;
      this._events = Object.create(null); this._queue = [];
      this._lastBodyCount = 0; this._wasAlive = false;
    }

    rand() { return rngNext(this._rng); }

    // ==========================================================================================
    // Public API — organism
    // ==========================================================================================

    /** Add a blob of plasmodium. Returns the mass placed. */
    spawn(x, y, opts) {
      opts = opts || {};
      const rc = Math.max(1, (opts.radius != null ? opts.radius : 10 * this.cellSize) / this.cellSize);
      const mass = opts.mass != null ? opts.mass : 1.3 * Math.PI * rc * rc;
      const cells = this._diskCells(x, y, rc, true);
      if (!cells.length || !(mass > 0)) return 0;
      const v = mass / cells.length;
      const ph0 = this.rand() * Math.PI * 2;
      // inherit rhythm/heading from a body it touches, so spawning next to a body looks like fusion
      for (const i of cells) {
        if (!this.occ[i]) {
          this.occ[i] = 1; this.age[i] = 0; this.Df[i] = 0; this.C[i] = 0;
          const ph = ph0 + (this.rand() - 0.5) * 0.6; this.zx[i] = Math.cos(ph); this.zy[i] = Math.sin(ph);
          this.V[i] = 0;
        }
        this.V[i] += v; this.Vs[i] = this.V[i]; this.P[i] = this.V[i]; this.Ps[i] = this.V[i];
      }
      this._rebuildActive();
      return mass;
    }

    /** Inject protoplasm into occupied cells within `radius` of (x,y). Returns the amount added. */
    addMass(x, y, amount, radius) {
      const rc = Math.max(1, (radius != null ? radius : 6 * this.cellSize) / this.cellSize);
      const cells = this._diskCells(x, y, rc, true).filter((i) => this.occ[i]);
      if (!cells.length || !(amount > 0)) return 0;
      const v = amount / cells.length;
      for (const i of cells) this.V[i] += v;
      return amount;
    }

    /** Destroy protoplasm inside a disk. Returns the mass removed. */
    cut(x, y, radius) {
      const rc = Math.max(0.5, radius / this.cellSize);
      let removed = 0;
      for (const i of this._diskCells(x, y, rc, false)) if (this.occ[i]) { removed += this.V[i]; this._clearNode(i); }
      if (removed > 0) this._rebuildActive();
      return removed;
    }

    /** Destroy protoplasm along a segment. Returns the mass removed. */
    cutLine(x0, y0, x1, y1, width) {
      let removed = 0;
      for (const i of this._segmentCells(x0, y0, x1, y1, (width || this.cellSize) / this.cellSize)) if (this.occ[i]) { removed += this.V[i]; this._clearNode(i); }
      if (removed > 0) this._rebuildActive();
      return removed;
    }

    // ==========================================================================================
    // Public API — food
    // ==========================================================================================

    /** Place a food item (oat flake). Returns its id. opts: {radius, amount (richness, 1 = normal)} */
    addFood(x, y, opts) {
      opts = opts || {};
      const radius = opts.radius != null ? opts.radius : 5 * this.cellSize;
      const rc = Math.max(0.75, radius / this.cellSize), amount = opts.amount != null ? opts.amount : 1;
      const cells = this._diskCells(x, y, rc, true);
      if (!cells.length) return -1;
      const gx = x / this.cellSize - 0.5, gy = y / this.cellSize - 0.5, W = this.W;
      let total = 0;
      for (const i of cells) {
        const d2 = ((i % W) - gx) ** 2 + (((i / W) | 0) - gy) ** 2;
        const a = amount * Math.max(0.4, 1 - 0.3 * d2 / (rc * rc));
        this.food[i] += a; this.Asrc[this.coarseIdx[i]] += a; this._foodTotal += a; total += a;
      }
      const id = this._nextFoodId++;
      this._foods.set(id, { id, x, y, radius, cells: Int32Array.from(cells), initial: total, remaining: total, reached: false });
      this._attrDirty = 30;
      return id;
    }

    /** Remove a food item (its cells are cleared). */
    removeFood(id) {
      const f = this._foods.get(id);
      if (!f) return false;
      for (const i of f.cells) this._clearFoodCell(i);
      this._foods.delete(id);
      this._attrDirty = 30;
      return true;
    }

    getFood(id) { const f = this._foods.get(id); return f ? this._foodInfo(f) : null; }
    getFoods() { return Array.from(this._foods.values(), (f) => this._foodInfo(f)); }

    // ==========================================================================================
    // Public API — walls, repellents
    // ==========================================================================================
    addWallRect(x, y, w, h) { this._setWalls(this._rectCells(x, y, w, h), true); }
    removeWallRect(x, y, w, h) { this._setWalls(this._rectCells(x, y, w, h), false); }
    addWallCircle(x, y, r) { this._setWalls(this._diskCells(x, y, Math.max(0.5, r / this.cellSize), false), true); }
    removeWallCircle(x, y, r) { this._setWalls(this._diskCells(x, y, Math.max(0.5, r / this.cellSize), false), false); }
    addWallLine(x0, y0, x1, y1, thickness) { this._setWalls(this._segmentCells(x0, y0, x1, y1, (thickness || this.cellSize) / this.cellSize), true); }
    clearWalls() {
      const all = [];
      for (let i = 0; i < this.N; i++) if (this.wall[i]) all.push(i);
      this._setWalls(all, false);
    }
    isWall(x, y) { const i = this._cellAt(x, y); return i < 0 || this.wall[i] === 1; }

    /** Permanent aversive zone (light, salt...). strength ~1 = strongly avoided. */
    addRepellent(x, y, opts) {
      opts = opts || {};
      const rc = Math.max(0.5, (opts.radius != null ? opts.radius : 30 * this.cellSize) / this.cellSize);
      const st = opts.strength != null ? opts.strength : 1;
      const gx = x / this.cellSize - 0.5, gy = y / this.cellSize - 0.5, W = this.W;
      for (const i of this._diskCells(x, y, rc, false)) {
        const d2 = ((i % W) - gx) ** 2 + (((i / W) | 0) - gy) ** 2;
        this.Rp[i] += st * (1 - 0.5 * d2 / (rc * rc));
        this.R[i] = this.Rp[i] + this.Rt[i];
      }
    }

    /** Transient repellent (a poke / flash): the slime flinches away, then it fades. */
    poke(x, y, opts) {
      opts = opts || {};
      const rc = Math.max(0.5, (opts.radius != null ? opts.radius : 8 * this.cellSize) / this.cellSize);
      const st = opts.strength != null ? opts.strength : 1.5;
      const gx = x / this.cellSize - 0.5, gy = y / this.cellSize - 0.5, W = this.W;
      for (const i of this._diskCells(x, y, rc, false)) {
        const d2 = ((i % W) - gx) ** 2 + (((i / W) | 0) - gy) ** 2;
        this.Rt[i] += st * (1 - d2 / (rc * rc));
        this.R[i] = this.Rp[i] + this.Rt[i];
      }
      this._hasTransient = true;
    }

    clearRepellents() { this.Rp.fill(0); this.Rt.fill(0); this.R.fill(0); this._hasTransient = false; }

    // ==========================================================================================
    // Public API — stepping & events
    // ==========================================================================================

    /** Advance the simulation by dt seconds (scaled by params.timeScale). Returns sub-steps run. */
    step(dt) {
      const p = this.p;
      this._acc += Math.max(0, dt || 0) * p.timeScale;
      let n = 0;
      while (this._acc >= p.dt && n < p.maxSubsteps) { this._substep(); this._acc -= p.dt; n++; }
      if (n === p.maxSubsteps && this._acc > p.dt) this._acc = p.dt; // drop backlog instead of spiralling
      this._dispatch();
      return n;
    }

    on(name, fn) { (this._events[name] || (this._events[name] = [])).push(fn); return this; }
    off(name, fn) { const l = this._events[name]; if (l) { const k = l.indexOf(fn); if (k >= 0) l.splice(k, 1); } return this; }

    // ==========================================================================================
    // Public API — queries
    // ==========================================================================================
    thicknessAt(x, y) { return this._sampleBilinear(this.V, x, y); }
    slimeAt(x, y) { return this._sampleBilinear(this.S, x, y); }
    isOccupied(x, y) { const i = this._cellAt(x, y); return i >= 0 && this.occ[i] === 1; }
    pulseAt(x, y) { const i = this._cellAt(x, y); return i >= 0 && this.occ[i] ? Math.max(-1, Math.min(1, this.zx[i])) : 0; }

    /** Streaming velocity {x, y} in world units per second (shuttle flow; reverses every half period). */
    flowAt(x, y) {
      const cs = this.cellSize, W = this.W;
      const gx = x / cs - 0.5, gy = y / cs - 0.5;
      let ix = Math.floor(gx), iy = Math.floor(gy);
      if (ix < 0 || iy < 0 || ix >= W - 1 || iy >= this.H - 1) return { x: 0, y: 0 };
      const fx = gx - ix, fy = gy - iy, i = iy * W + ix;
      const w = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy], c = [i, i + 1, i + W, i + W + 1];
      let jx = 0, jy = 0, v = 0;
      for (let k = 0; k < 4; k++) { const j = c[k]; if (this.occ[j]) { jx += w[k] * this.jx[j]; jy += w[k] * this.jy[j]; v += w[k] * this.V[j]; } }
      if (v < 0.05) return { x: 0, y: 0 };
      return { x: (jx / v) * cs, y: (jy / v) * cs };
    }

    totalMass() { let m = 0; for (let k = 0; k < this.nActive; k++) m += this.V[this.active[k]]; return m; }

    getStats() {
      return {
        time: this.time, mass: this.totalMass(), cells: this.nActive, area: this.nActive * this.cellSize * this.cellSize,
        bodies: this.bodies.length, eaten: this.stats.eaten, foods: this._foods.size,
      };
    }

    /** One entry per connected body (updated every 6 sub-steps). */
    getBodies() {
      const cs = this.cellSize;
      return this.bodies.map((b) => ({ x: (b.cx + 0.5) * cs, y: (b.cy + 0.5) * cs, mass: b.mass, cells: b.cells, area: b.cells * cs * cs, heading: { x: b.hx, y: b.hy }, feeding: b.feeding }));
    }

    getBounds() {
      if (!this.nActive) return null;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let k = 0; k < this.nActive; k++) {
        const i = this.active[k], x = i % this.W, y = (i / this.W) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      const cs = this.cellSize;
      return { minX: x0 * cs, minY: y0 * cs, maxX: (x1 + 1) * cs, maxY: (y1 + 1) * cs };
    }

    /**
     * Raw grid fields (row-major, index = gy * width + gx, cell (gx,gy) covers world
     * [gx*cellSize, (gx+1)*cellSize) x [gy*cellSize, ...)). Treat as read-only.
     *  thickness: protoplasm volume; occupied: 0/1; tube: vein structure; pulse: contraction
     *  (oscillator x, -1..1); slime: trail 0..1; food: food density; wall: 0/1; repellent; flowX/Y:
     *  instantaneous flux vector (cells x thickness / s).
     */
    getFields() {
      return {
        width: this.W, height: this.H, cellSize: this.cellSize,
        thickness: this.V, occupied: this.occ, tube: this.C, pulse: this.zx, slime: this.S, food: this.food,
        wall: this.wall, repellent: this.R, flowX: this.jx, flowY: this.jy,
      };
    }

    // ==========================================================================================
    // Public API — rendering
    // ==========================================================================================

    /** Draw the world into a CanvasRenderingContext2D. opts: {x, y, width, height, resolution, ...style} */
    draw(ctx, opts) {
      opts = opts || {};
      const res = Math.max(1, Math.min(8, (opts.resolution || 2) | 0));
      const w = this.W * res, h = this.H * res;
      if (!this._canvas || this._canvas.width !== w || this._canvas.height !== h) {
        this._canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
        this._ctx2 = this._canvas.getContext('2d');
        this._img = this._ctx2.createImageData(w, h);
      }
      this.renderToImageData(this._img, opts);
      this._ctx2.putImageData(this._img, 0, 0);
      const dx = opts.x || 0, dy = opts.y || 0;
      const dw = opts.width != null ? opts.width : this.W * this.cellSize, dh = opts.height != null ? opts.height : this.H * this.cellSize;
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this._canvas, dx, dy, dw, dh);
      ctx.imageSmoothingEnabled = prev;
    }

    /**
     * Render the whole grid into an ImageData-like target {width, height, data(RGBA bytes)} of
     * any size. The thickness field is pre-filtered, bilinearly interpolated and passed through
     * a soft iso-edge, so the body has smooth organic outlines at any resolution.
     */
    renderToImageData(target, opts) {
      const o = Object.assign({}, RENDER_DEFAULTS, opts || {});
      const tw = target.width, th = target.height, d = target.data;
      const W = this.W, H = this.H, N = this.N, S = this.S, wall = this.wall;
      const V = o.smooth ? this._blurred(this.V, o.smooth | 0, 'v') : this.V;
      const food = o.showFood ? this._blurred(this.food, 1, 'f') : this.food;
      const pulse = this._pulseField(o.pulseShading);
      const sx = W / tw, sy = H / th;
      const bg = o.background, sl = o.slimeColor, fc = o.foodColor, wc = o.wallColor;
      const e0 = o.edgeLow, e1 = o.edgeHigh, slA = o.showSlime ? o.slimeAlpha : 0, bodyA = o.bodyAlpha;
      const showFood = o.showFood, showWalls = o.showWalls, transparent = o.transparent, ps = o.pulseShading;
      // per-cell layer mask: pixels whose 4 source cells are all empty are plain background
      if (!this._rmask) this._rmask = new Uint8Array(N);
      const mask = this._rmask;
      for (let i = 0; i < N; i++) {
        mask[i] = (showWalls && wall[i] ? 1 : 0) | (slA > 0 && S[i] > 0.01 ? 2 : 0) | (showFood && food[i] > 0.05 ? 4 : 0) | (V[i] > 0.5 * e0 ? 8 : 0);
      }
      // thickness -> colour lookup table (avoids exp per pixel)
      const lut = this._colorLut(o), lutScale = 255 / (4 * o.thicknessRef);
      const bgA = transparent ? 0 : 255;
      const d32 = d.byteOffset % 4 === 0 ? new Uint32Array(d.buffer, d.byteOffset, (tw * th) | 0) : null;
      const bg32 = LITTLE_ENDIAN ? ((bgA << 24) | (bg[2] << 16) | (bg[1] << 8) | bg[0]) >>> 0 : ((bg[0] << 24) | (bg[1] << 16) | (bg[2] << 8) | bgA) >>> 0;
      for (let py = 0; py < th; py++) {
        let gy = (py + 0.5) * sy - 0.5, iy = Math.floor(gy), fy = gy - iy;
        if (iy < 0) { iy = 0; fy = 0; } else if (iy > H - 2) { iy = H - 2; fy = 1; }
        let k = py * tw * 4;
        for (let px = 0; px < tw; px++, k += 4) {
          let gx = (px + 0.5) * sx - 0.5, ix = Math.floor(gx), fx = gx - ix;
          if (ix < 0) { ix = 0; fx = 0; } else if (ix > W - 2) { ix = W - 2; fx = 1; }
          const i00 = iy * W + ix, i10 = i00 + 1, i01 = i00 + W, i11 = i01 + 1;
          const m = mask[i00] | mask[i10] | mask[i01] | mask[i11];
          if (m === 0) { if (d32) d32[k >> 2] = bg32; else { d[k] = bg[0]; d[k + 1] = bg[1]; d[k + 2] = bg[2]; d[k + 3] = bgA; } continue; }
          const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
          let r = bg[0], g = bg[1], b = bg[2], alpha = transparent ? 0 : 1;
          if (m & 1) {
            const wl = wall[i00] * w00 + wall[i10] * w10 + wall[i01] * w01 + wall[i11] * w11;
            if (wl > 0.5) { const t = Math.min(1, (wl - 0.5) * 4); r += (wc[0] - r) * t; g += (wc[1] - g) * t; b += (wc[2] - b) * t; if (t > alpha) alpha = t; }
          }
          if (m & 2) {
            const s = S[i00] * w00 + S[i10] * w10 + S[i01] * w01 + S[i11] * w11;
            if (s > 0.001) { const t = Math.min(1, s) * slA; r += (sl[0] - r) * t; g += (sl[1] - g) * t; b += (sl[2] - b) * t; alpha += (1 - alpha) * t; }
          }
          if (m & 4) {
            const f = food[i00] * w00 + food[i10] * w10 + food[i01] * w01 + food[i11] * w11;
            if (f > 0.12) { let t = (f - 0.12) * 3; t = t >= 1 ? 1 : t * t * (3 - 2 * t); r += (fc[0] - r) * t; g += (fc[1] - g) * t; b += (fc[2] - b) * t; alpha += (1 - alpha) * t; }
          }
          if (m & 8) {
            const v = V[i00] * w00 + V[i10] * w10 + V[i01] * w01 + V[i11] * w11;
            if (v > e0) {
              let a = (v - e0) / (e1 - e0); a = a >= 1 ? 1 : a * a * (3 - 2 * a);
              let li = (v * lutScale) | 0; if (li > 255) li = 255;
              const l4 = li * 4;
              let cr = lut[l4], cg = lut[l4 + 1], cb = lut[l4 + 2];
              if (pulse) {
                const pm = 1 + ps * (pulse[i00] * w00 + pulse[i10] * w10 + pulse[i01] * w01 + pulse[i11] * w11);
                cr *= pm; cg *= pm; cb *= pm;
              }
              a *= bodyA * lut[l4 + 3];
              r += (cr - r) * a; g += (cg - g) * a; b += (cb - b) * a; alpha += (1 - alpha) * a;
            }
          }
          if (transparent && alpha < 1) { const ia = alpha > 1e-3 ? 1 / alpha : 0; r = (r - bg[0] * (1 - alpha)) * ia; g = (g - bg[1] * (1 - alpha)) * ia; b = (b - bg[2] * (1 - alpha)) * ia; }
          d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = transparent ? alpha * 255 : 255;
        }
      }
      return target;
    }

    // 256-entry thickness -> [r, g, b, alphaFactor] ramp, cached per style
    _colorLut(o) {
      const key = o.thinColor.join() + '|' + o.thickColor.join() + '|' + o.thicknessRef;
      if (this._lutKey === key) return this._lut;
      const lut = new Float32Array(256 * 4), vmax = 4 * o.thicknessRef;
      for (let l = 0; l < 256; l++) {
        const v = (l / 255) * vmax, t = 1 - Math.exp(-v / o.thicknessRef);
        lut[l * 4] = o.thinColor[0] + (o.thickColor[0] - o.thinColor[0]) * t;
        lut[l * 4 + 1] = o.thinColor[1] + (o.thickColor[1] - o.thinColor[1]) * t;
        lut[l * 4 + 2] = o.thinColor[2] + (o.thickColor[2] - o.thinColor[2]) * t;
        lut[l * 4 + 3] = 0.55 + 0.45 * t;
      }
      this._lut = lut; this._lutKey = key;
      return lut;
    }

    // ==========================================================================================
    // Public API — persistence
    // ==========================================================================================
    toJSON() {
      const arrays = {};
      for (const k of SlimeMold._STATE_ARRAYS) arrays[k] = encodeArray(this[k]);
      return {
        format: 'slime-mold', version: 1, params: Object.assign({}, this.params),
        time: this.time, stepCount: this.stepCount, acc: this._acc, rng: this._rng.s,
        fbRef: this._fbRef, foodTotal: this._foodTotal, stats: Object.assign({}, this.stats),
        nextFoodId: this._nextFoodId, hasTransient: this._hasTransient, attrDirty: this._attrDirty, attrNonZero: this._attrNonZero,
        bfsTag: this._bfsTag, bodies: this.bodies.map((b) => Object.assign({}, b)), lastBodyCount: this._lastBodyCount, wasAlive: this._wasAlive,
        foods: Array.from(this._foods.values(), (f) => ({ id: f.id, x: f.x, y: f.y, radius: f.radius, cells: encodeArray(f.cells), n: f.cells.length, initial: f.initial, remaining: f.remaining, reached: f.reached })),
        arrays,
      };
    }

    static fromJSON(obj) {
      if (typeof obj === 'string') obj = JSON.parse(obj);
      const sim = new SlimeMold(obj.params);
      for (const k of SlimeMold._STATE_ARRAYS) if (obj.arrays[k]) decodeInto(sim[k], obj.arrays[k]);
      sim.time = obj.time; sim.stepCount = obj.stepCount; sim._acc = obj.acc || 0; sim._rng.s = obj.rng;
      sim._fbRef = obj.fbRef; sim._fbRefInv = obj.fbRef > 1e-6 ? 1 / obj.fbRef : 0;
      sim._foodTotal = obj.foodTotal; sim.stats = Object.assign(sim.stats, obj.stats);
      sim._nextFoodId = obj.nextFoodId; sim._hasTransient = obj.hasTransient;
      sim._attrDirty = obj.attrDirty || 0; sim._attrNonZero = !!obj.attrNonZero; sim._bfsTag = obj.bfsTag || 0;
      sim.bodies = (obj.bodies || []).map((b) => Object.assign({}, b));
      for (const f of obj.foods) {
        const cells = new Int32Array(f.n); decodeInto(cells, f.cells);
        sim._foods.set(f.id, { id: f.id, x: f.x, y: f.y, radius: f.radius, cells, initial: f.initial, remaining: f.remaining, reached: f.reached });
      }
      sim._wallsDirty = true;
      sim._rebuildActive();
      sim._lastBodyCount = obj.lastBodyCount != null ? obj.lastBodyCount : sim.bodies.length;
      sim._wasAlive = obj.wasAlive != null ? obj.wasAlive : sim.nActive > 0;
      return sim;
    }

    // ==========================================================================================
    // internals — geometry helpers
    // ==========================================================================================
    _cellAt(x, y) {
      const ix = Math.floor(x / this.cellSize), iy = Math.floor(y / this.cellSize);
      return ix < 0 || iy < 0 || ix >= this.W || iy >= this.H ? -1 : iy * this.W + ix;
    }

    _sampleBilinear(arr, x, y) {
      const gx = x / this.cellSize - 0.5, gy = y / this.cellSize - 0.5, W = this.W;
      const ix = Math.floor(gx), iy = Math.floor(gy);
      if (ix < 0 || iy < 0 || ix >= W - 1 || iy >= this.H - 1) return 0;
      const fx = gx - ix, fy = gy - iy, i = iy * W + ix;
      return arr[i] * (1 - fx) * (1 - fy) + arr[i + 1] * fx * (1 - fy) + arr[i + W] * (1 - fx) * fy + arr[i + W + 1] * fx * fy;
    }

    // cells whose centres lie within rc cells of world point (x,y); skipWalls excludes wall cells
    _diskCells(x, y, rc, skipWalls) {
      const gx = x / this.cellSize - 0.5, gy = y / this.cellSize - 0.5, W = this.W, out = [];
      const r2 = rc * rc;
      for (let cy = Math.max(1, Math.floor(gy - rc)); cy <= Math.min(this.H - 2, Math.ceil(gy + rc)); cy++)
        for (let cx = Math.max(1, Math.floor(gx - rc)); cx <= Math.min(W - 2, Math.ceil(gx + rc)); cx++) {
          if ((cx - gx) ** 2 + (cy - gy) ** 2 > r2) continue;
          const i = cy * W + cx;
          if (skipWalls && this.wall[i]) continue;
          out.push(i);
        }
      if (!out.length) { const i = this._cellAt(x, y); if (i >= 0 && !(skipWalls && this.wall[i])) out.push(i); }
      return out;
    }

    _rectCells(x, y, w, h) {
      const cs = this.cellSize, out = [];
      const x0 = Math.max(1, Math.floor(Math.min(x, x + w) / cs)), x1 = Math.min(this.W - 2, Math.ceil(Math.max(x, x + w) / cs) - 1);
      const y0 = Math.max(1, Math.floor(Math.min(y, y + h) / cs)), y1 = Math.min(this.H - 2, Math.ceil(Math.max(y, y + h) / cs) - 1);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) out.push(cy * this.W + cx);
      return out;
    }

    _segmentCells(x0, y0, x1, y1, wc) {
      const cs = this.cellSize, W = this.W, out = [];
      const ax = x0 / cs - 0.5, ay = y0 / cs - 0.5, bx = x1 / cs - 0.5, by = y1 / cs - 0.5;
      const hw = Math.max(0.5, wc / 2), dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
      const gx0 = Math.max(1, Math.floor(Math.min(ax, bx) - hw)), gx1 = Math.min(W - 2, Math.ceil(Math.max(ax, bx) + hw));
      const gy0 = Math.max(1, Math.floor(Math.min(ay, by) - hw)), gy1 = Math.min(this.H - 2, Math.ceil(Math.max(ay, by) + hw));
      for (let cy = gy0; cy <= gy1; cy++) for (let cx = gx0; cx <= gx1; cx++) {
        let t = ((cx - ax) * dx + (cy - ay) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + t * dx - cx, ey = ay + t * dy - cy;
        if (ex * ex + ey * ey <= hw * hw) out.push(cy * W + cx);
      }
      return out;
    }

    _setWalls(cells, on) {
      const W = this.W, H = this.H, off = this.off8;
      let changed = false;
      for (const i of cells) {
        const x = i % W, y = (i / W) | 0;
        if (x === 0 || y === 0 || x === W - 1 || y === H - 1) continue; // keep the border
        if (on) {
          if (this.wall[i]) continue;
          this.wall[i] = 1; changed = true;
          this._clearFoodCell(i);
          if (this.occ[i]) {
            // push the protoplasm into the surrounding body (mass conserved when possible)
            const v = this.V[i]; let wsum = 0;
            this._clearNode(i);
            for (let m = 0; m < 8; m++) { const j = i + off[m]; if (this.occ[j] && !this.wall[j]) wsum += NB_W[m]; }
            if (wsum > 0) { for (let m = 0; m < 8; m++) { const j = i + off[m]; if (this.occ[j] && !this.wall[j]) this.V[j] += v * NB_W[m] / wsum; } }
            else { const t = this._nearestOccupied(i, 4); if (t >= 0) this.V[t] += v; else this.stats.lost += v; }
          }
        } else if (this.wall[i]) { this.wall[i] = 0; changed = true; }
      }
      if (changed) { this._wallsDirty = true; this._attrDirty = 30; this._rebuildActive(); }
    }

    _clearFoodCell(i) {
      const f = this.food[i];
      if (f > 0) { this.food[i] = 0; this.Asrc[this.coarseIdx[i]] -= f; this._foodTotal -= f; }
    }

    _foodInfo(f) {
      return { id: f.id, x: f.x, y: f.y, radius: f.radius, initial: f.initial, remaining: f.remaining, fraction: f.initial > 0 ? f.remaining / f.initial : 0, reached: f.reached };
    }

    _emit(name, data) { this._queue.push(name, data); }

    _dispatch() {
      // body count changes / extinction
      const bc = this.bodies.length;
      if (bc !== this._lastBodyCount) { this._emit('bodies', { count: bc, previous: this._lastBodyCount }); this._lastBodyCount = bc; }
      const alive = this.nActive > 0;
      if (this._wasAlive && !alive) this._emit('extinct', {});
      this._wasAlive = alive;
      const q = this._queue;
      if (!q.length) return;
      this._queue = [];
      for (let k = 0; k < q.length; k += 2) {
        const l = this._events[q[k]];
        if (l) for (const fn of l.slice()) fn(q[k + 1]);
      }
    }

    _updateFoodItems() {
      if (!this._foods.size) return;
      const food = this.food, occ = this.occ;
      for (const f of this._foods.values()) {
        let rem = 0, touched = false;
        const cells = f.cells;
        for (let k = 0; k < cells.length; k++) { const i = cells[k]; rem += food[i]; if (occ[i]) touched = true; }
        f.remaining = rem;
        if (touched && !f.reached) { f.reached = true; this._emit('foodReached', { id: f.id, x: f.x, y: f.y }); }
        if (rem <= 0.02 * f.initial) {
          for (let k = 0; k < cells.length; k++) this._clearFoodCell(cells[k]);
          this._foods.delete(f.id); this._attrDirty = 30;
          this._emit('foodEaten', { id: f.id, x: f.x, y: f.y });
        }
      }
    }

    // ==========================================================================================
    // internals — simulation step
    // ==========================================================================================
    _substep() {
      const dt = this.p.dt;
      if (this._hasTransient && (this.stepCount & 7) === 0) this._decayTransient(8 * dt);
      this._updateAttractant();
      if (this.nActive) {
        this._updateOscillators(dt);
        if ((this.stepCount & 1) === 0) { this._frontierDistance(); this._frontStrength(); }
        if (this.stepCount % 6 === 0) this._updatePolarity(6 * dt);
        this._computeCapacity();
        this._computeConductance(dt);
        this._solvePressure();
        this._applyFluxes(dt);
        this._feed(dt);
        if ((this.stepCount & 1) === 1) this._adapt(2 * dt);
        this._slime(dt);
        this._dissolve();
        this._expand(dt);
        this._rebuildActive();
      } else if (this.stepCount % 6 === 0) {
        this._slime(dt); this.bodies = [];
      }
      if (this.stepCount % 10 === 0) this._updateFoodItems();
      this.time += dt; this.stepCount++;
    }

    _decayTransient(dt) {
      const f = Math.exp(-this.p.pokeDecay * dt), Rt = this.Rt, Rp = this.Rp, R = this.R;
      let any = false;
      for (let i = 0; i < this.N; i++) {
        if (Rt[i] === 0) continue;
        let v = Rt[i] * f; if (v < 1e-3) v = 0; else any = true;
        Rt[i] = v; R[i] = Rp[i] + v;
      }
      this._hasTransient = any;
    }

    _rebuildActive() {
      const occ = this.occ, act = this.active; let n = 0;
      for (let i = 0; i < this.N; i++) if (occ[i]) act[n++] = i;
      this.nActive = n;
    }

    _clearNode(i) {
      this.occ[i] = 0; this.V[i] = 0; this.Vs[i] = 0; this.C[i] = 0; this.zx[i] = 0; this.zy[i] = 0; this.age[i] = 0;
      this.envF[i] = 0; this.P[i] = 0; this.Ps[i] = 0; this.prog[i] = 0; this.jx[i] = 0; this.jy[i] = 0; this.jxA[i] = 0; this.jyA[i] = 0; this.qf[i] = 0;
      this.txx[i] = 0; this.tyy[i] = 0; this.txy[i] = 0;
    }

    // -------------------------------------------------------- attractant (screened Poisson, SOR)
    _updateAttractant() {
      const cw = this.cw, ch = this.ch, A = this.Ac, src = this.Asrc, blk = this.Ablock, cf = this.cf;
      if (this._wallsDirty) {
        blk.fill(0);
        const cnt = new Float32Array(cw * ch), tot = new Float32Array(cw * ch);
        for (let i = 0; i < this.N; i++) { const c = this.coarseIdx[i]; tot[c]++; if (this.wall[i]) cnt[c]++; }
        for (let c = 0; c < cw * ch; c++) blk[c] = cnt[c] > 0.5 * tot[c] ? 1 : 0;
        this._wallsDirty = false;
      }
      if (this._foodTotal <= 1e-6 && !this._attrNonZero) return;
      let sweeps = this.p.attractSweeps;
      if (this._attrDirty > 0) { sweeps *= 4; this._attrDirty--; } else if (this.stepCount & 1) return;
      const lam = this.p.attractRange / cf, k = 1 / (lam * lam), om = 1.7;
      let anyA = false;
      for (let s = 0; s < sweeps; s++)
        for (let color = 0; color < 2; color++)
          for (let y = 0; y < ch; y++)
            for (let x = (y + color) & 1; x < cw; x += 2) {
              const c = y * cw + x;
              if (blk[c]) { A[c] = 0; continue; }
              let sum = 0, n = 0;
              if (x > 0 && !blk[c - 1]) { sum += A[c - 1]; n++; }
              if (x < cw - 1 && !blk[c + 1]) { sum += A[c + 1]; n++; }
              if (y > 0 && !blk[c - cw]) { sum += A[c - cw]; n++; }
              if (y < ch - 1 && !blk[c + cw]) { sum += A[c + cw]; n++; }
              const sc = src[c] > 0 ? src[c] : 0;
              const t = (sc + sum) / (k + n);
              A[c] += om * (t - A[c]);
              if (A[c] < 1e-6) A[c] = 0; else anyA = true;
            }
      this._attrNonZero = anyA;
      if (!this._attrDirty && (this.stepCount & 7) !== 0) return;
      const W = this.W, H = this.H, At = this.At, ia0 = 1 / this.p.attractThreshold, cap = this.p.attractCap;
      for (let y = 0; y < H; y++) {
        const fy = Math.min(ch - 1.001, Math.max(0, (y + 0.5) / cf - 0.5)), iy = fy | 0, ty = fy - iy;
        for (let x = 0; x < W; x++) {
          const fx = Math.min(cw - 1.001, Math.max(0, (x + 0.5) / cf - 0.5)), ix = fx | 0, tx = fx - ix;
          const c = iy * cw + ix;
          const a = A[c] * (1 - tx) * (1 - ty) + A[c + 1] * tx * (1 - ty) + A[c + cw] * (1 - tx) * ty + A[c + cw + 1] * tx * ty;
          const l = Math.log(1 + a * ia0);
          At[y * W + x] = l < cap ? l : cap;
        }
      }
    }

    // -------------------------------------------------------- oscillators (rhythm)
    _updateOscillators(dt) {
      const p = this.p, act = this.active, n = this.nActive, occ = this.occ, off = this.off8;
      const zx = this.zx, zy = this.zy, nzx = this.nzx, nzy = this.nzy;
      const At = this.At, R = this.R, nz2 = this.noise2, age = this.age;
      const w0 = (2 * Math.PI) / p.period, lam = p.oscRelax, D = p.oscCoupling, icap = 1 / p.attractCap;
      for (let k = 0; k < n; k++) {
        const i = act[k];
        const x = zx[i], y = zy[i];
        let lx = 0, ly = 0;
        for (let m = 0; m < 8; m++) {
          const j = i + off[m];
          if (occ[j]) { const w = NB_W[m]; lx += w * (zx[j] - x); ly += w * (zy[j] - y); }
        }
        const w = w0 * (1 + p.freqFront * this._fan(i) + p.freqAttract * At[i] * icap - p.freqRepel * Math.min(1, R[i]) + p.freqNoise * nz2[i]);
        const th = w * dt, th2 = th * th;
        const ca = 1 - th2 * (0.5 - th2 * 0.041666667), sa = th * (1 - th2 * 0.166666667);
        const r2 = x * x + y * y, g = lam * (1 - r2) * dt;
        nzx[i] = x * ca - y * sa + g * x + D * dt * lx;
        nzy[i] = x * sa + y * ca + g * y + D * dt * ly;
      }
      for (let k = 0; k < n; k++) { const i = act[k]; zx[i] = nzx[i]; zy[i] = nzy[i]; age[i] += dt; }
    }

    // environmental quality (log-scale multiplier on capacity)
    _quality(i) {
      const p = this.p;
      const q = p.attractStrength * this.At[i] - p.repelStrength * this.R[i] + p.substrateNoise * this.noise[i];
      return q < -6 ? -6 : q > 6 ? 6 : q;
    }

    // -------------------------------------------------------- fan zone & front competition
    // Chessboard distance (cells) from the nearest edge that faces unexplored ground.
    _frontierDistance() {
      const act = this.active, n = this.nActive, occ = this.occ, wall = this.wall, S = this.S, off = this.off8;
      const D = this.Df, Q = this.fanQ, dmax = Math.min(254, this.p.fanDepth | 0), sf = this.p.freshSlime;
      let head = 0, tail = 0;
      for (let k = 0; k < n; k++) D[act[k]] = 255;
      // seeds: sheet-like edge cells (>= 4 occupied neighbours, not the flank of a thin vein)
      // touching unexplored ground
      for (let k = 0; k < n; k++) {
        const i = act[k];
        let no = 0, fresh = false;
        for (let m = 0; m < 8; m++) { const j = i + off[m]; if (occ[j]) no++; else if (!wall[j] && S[j] < sf) fresh = true; }
        if (fresh && no >= 4) { D[i] = 0; Q[tail++] = i; }
      }
      while (head < tail) {
        const i = Q[head++], d = D[i] + 1;
        if (d > dmax) continue;
        for (let m = 0; m < 8; m++) { const j = i + off[m]; if (occ[j] && D[j] > d) { D[j] = d; Q[tail++] = j; } }
      }
    }

    // 1 at a fresh edge, falling linearly to 0 at fanDepth cells inside
    _fan(i) { const d = this.Df[i]; return d >= this.p.fanDepth ? 0 : 1 - d / this.p.fanDepth; }

    // Box-blurred density of fan protoplasm: big, thick fans score high, small isolated tips low.
    _frontStrength() {
      const W = this.W, H = this.H, act = this.active, n = this.nActive, Vs = this.Vs;
      const src = this.tmpE, out = this.Fb, row = this.row, r = this.p.frontStrengthRadius | 0;
      src.fill(0);
      for (let k = 0; k < n; k++) { const i = act[k]; src[i] = Vs[i] * this._fan(i); }
      const norm = 1 / ((2 * r + 1) * (2 * r + 1));
      for (let y = 0; y < H; y++) {
        let acc = 0; const o = y * W;
        for (let x = -r; x < W; x++) {
          if (x + r < W) acc += src[o + x + r];
          if (x - r - 1 >= 0) acc -= src[o + x - r - 1];
          if (x >= 0) row[o + x] = acc;
        }
      }
      for (let x = 0; x < W; x++) {
        let acc = 0;
        for (let y = -r; y < H; y++) {
          if (y + r < H) acc += row[(y + r) * W + x];
          if (y - r - 1 >= 0) acc -= row[(y - r - 1) * W + x];
          if (y >= 0) out[y * W + x] = acc * norm;
        }
      }
      // reference = (smoothed) strongest front, so strength is relative and scale-free
      let mx = 0;
      for (let k = 0; k < n; k++) { const v = out[act[k]]; if (v > mx) mx = v; }
      this._fbRef = this._fbRef ? this._fbRef + (mx - this._fbRef) * 0.05 : mx;
      this._fbRefInv = this._fbRef > 1e-6 ? 1 / this._fbRef : 0;
    }

    // -------------------------------------------------------- polarity (per body heading)
    _updatePolarity(dtp) {
      const p = this.p, act = this.active, n = this.nActive, occ = this.occ, off = this.off8, W = this.W;
      const comp = this.comp, Q = this.fanQ, V = this.V, polX = this.polX, polY = this.polY, At = this.At, food = this.food;
      for (let k = 0; k < n; k++) comp[act[k]] = -1;
      const bodies = [];
      for (let k = 0; k < n; k++) {
        const s0 = act[k]; if (comp[s0] >= 0) continue;
        const id = bodies.length; let head = 0, tail = 0; Q[tail++] = s0; comp[s0] = id;
        let m = 0, mx = 0, my = 0, fm = 0, fx = 0, fy = 0, ux = 0, uy = 0, gx = 0, gy = 0, cnt = 0, onFood = 0;
        while (head < tail) {
          const i = Q[head++], x = i % W, y = (i / W) | 0, v = V[i], f = this._fan(i) * v;
          m += v; mx += v * x; my += v * y; fm += f; fx += f * x; fy += f * y; ux += polX[i]; uy += polY[i]; cnt++;
          if (food[i] > 0.02) onFood++;
          if (f > 0) { gx += f * (At[i + 1] - At[i - 1]); gy += f * (At[i + W] - At[i - W]); }
          for (let q = 0; q < 8; q++) { const j = i + off[q]; if (occ[j] && comp[j] < 0) { comp[j] = id; Q[tail++] = j; } }
        }
        const b = { mass: m, cx: mx / (m || 1), cy: my / (m || 1), cells: cnt, hx: 0, hy: 0, feeding: Math.min(1, onFood / p.feedingCells) };
        let hx = ux, hy = uy, hl = Math.hypot(hx, hy);
        if (hl < 1e-6) { const a = this.rand() * 6.283185; hx = Math.cos(a); hy = Math.sin(a); } else { hx /= hl; hy /= hl; }
        if (dtp > 0) {
          // targets: the body's own fan centroid (self-reinforcing) and the attractant gradient
          let tx = 0, ty = 0;
          if (fm > 1e-6) {
            const dx = fx / fm - b.cx, dy = fy / fm - b.cy, dl = Math.hypot(dx, dy);
            if (dl > 1e-6) { tx += dx / dl; ty += dy / dl; }
            const gl = Math.hypot(gx, gy) / fm;
            if (gl > 1e-9) { const w = p.polarityChemotaxis * Math.min(1, gl * 20); tx += (w * gx) / (gl * fm); ty += (w * gy) / (gl * fm); }
          }
          const rate = Math.min(1, dtp / p.polarityTime);
          hx += rate * tx; hy += rate * ty;
          const ang = (this.rand() + this.rand() + this.rand() - 1.5) * 2 * p.polarityNoise * Math.sqrt(dtp);
          const ca = Math.cos(ang), sa = Math.sin(ang), rx = hx * ca - hy * sa, ry = hx * sa + hy * ca;
          hx = rx; hy = ry;
        }
        hl = Math.hypot(hx, hy) || 1; b.hx = hx / hl; b.hy = hy / hl;
        bodies.push(b);
      }
      const align = this.align, rear = this.rear;
      for (const b of bodies) { const relax = 1 - p.feedingSpread * b.feeding; b.P = p.polarity * relax; b.R = p.rearContraction * relax; }
      for (let k = 0; k < n; k++) {
        const i = act[k], b = bodies[comp[i]];
        polX[i] = b.hx; polY[i] = b.hy;
        const dx = (i % W) - b.cx, dy = ((i / W) | 0) - b.cy, dl = Math.hypot(dx, dy);
        const c = dl > 1e-6 ? (dx * b.hx + dy * b.hy) / dl : 0;
        const h = 0.5 + 0.5 * c;
        align[i] = 1 - b.P + b.P * h * h;
        rear[i] = c < 0 ? 1 + b.R * c : 1;
      }
      this.bodies = bodies;
    }

    // -------------------------------------------------------- capacity (inverse stiffness)
    // Static sheet capacity of cell i at a given freshness (1 = edge of a fan).
    _sheetCapacity(i, fresh, extraSlime) {
      const p = this.p, fc = p.frontCompetition;
      let sig = this.Fb[i] * this._fbRefInv; sig = sig >= 1 ? 1 : Math.pow(sig, p.frontStrengthExp);
      return p.sheetCapacity * (this.rear[i] + p.frontBonus * fresh * this.align[i] * (1 - fc + fc * sig)) * Math.exp(-(p.slimeStaleness + extraSlime) * this.S[i]);
    }

    _computeCapacity() {
      const p = this.p, act = this.active, n = this.nActive, kap = this.kappa, zx = this.zx, S = this.S, C = this.C, food = this.food;
      const a = p.oscAmplitude, Fb = this.Fb, fbi = this._fbRefInv, fc = p.frontCompetition, sexp = p.frontStrengthExp;
      // slowly varying factors (environment, staleness) are refreshed every 4th step
      const env = this.envF, stS = this.staleS, stT = this.staleT, refresh = (this.stepCount & 3) === 0;
      for (let k = 0; k < n; k++) {
        const i = act[k];
        let c = zx[i]; if (c > 1.2) c = 1.2; else if (c < -1.2) c = -1.2;
        if (refresh || env[i] === 0) {
          const s = S[i];
          env[i] = Math.exp(this._quality(i)); stS[i] = Math.exp(-p.slimeStaleness * s); stT[i] = Math.exp(-p.tubeStaleness * s);
        }
        let sig = Fb[i] * fbi; sig = sig >= 1 ? 1 : sexp === 2 ? sig * sig : Math.pow(sig, sexp);
        const sheet = p.sheetCapacity * (this.rear[i] + p.frontBonus * this._fan(i) * this.align[i] * (1 - fc + fc * sig)) * stS[i];
        const tube = p.tubeCapacity * C[i] * stT[i] * (0.5 + 0.5 * this.rear[i]);
        const f = food[i], fd = f > 0 ? (p.foodCapacity * f) / (f + p.foodHalf) : 0;
        kap[i] = (sheet + tube + fd) * env[i] * (1 - a * c);
      }
    }

    // -------------------------------------------------------- hydraulics
    _ensureEdgeCap(m) {
      if (m <= this._edgeCap) return;
      const cap = Math.max(m, (this._edgeCap * 1.5) | 0);
      this.eA = new Int32Array(cap); this.eB = new Int32Array(cap); this.eKA = new Int32Array(cap); this.eKB = new Int32Array(cap);
      this.eDir = new Uint8Array(cap); this.eG = new Float64Array(cap); this.eQ = new Float64Array(cap);
      this._edgeCap = cap;
    }

    _ensureVecCap(m) {
      if (m <= this._vecCap) return;
      const cap = Math.max(m, (this._vecCap * 1.5) | 0);
      const F = () => new Float64Array(cap);
      this.cx = F(); this.cb = F(); this.ck = F(); this.cdiag = F(); this.cr = F(); this.cz = F(); this.cd = F(); this.cq = F();
      this.cout = F(); this.clim = F(); this.cin = F(); this.cinx = F(); this.ciny = F();
      this._vecCap = cap;
    }

    // Edge list between occupied neighbours with conductance x dt: Poiseuille-like ~ V^2, times
    // the tube factor.
    _computeConductance(dt) {
      const p = this.p, act = this.active, n = this.nActive, occ = this.occ, Vs = this.Vs, offF = this.offF, cmap = this.cmap, C = this.C;
      this._ensureVecCap(n + 1);
      this._ensureEdgeCap(4 * n + 4);
      for (let k = 0; k < n; k++) cmap[act[k]] = k;
      const eA = this.eA, eB = this.eB, eKA = this.eKA, eKB = this.eKB, eDir = this.eDir, eG = this.eG;
      const g0 = p.conductance * dt, kd = 0.5 * p.tubeConductance;
      let ne = 0;
      for (let k = 0; k < n; k++) {
        const i = act[k], vi = Vs[i], ci = C[i];
        for (let f = 0; f < 4; f++) {
          const j = i + offF[f];
          if (!occ[j]) continue;
          const vm = 0.5 * (vi + Vs[j]);
          eA[ne] = i; eB[ne] = j; eKA[ne] = k; eKB[ne] = cmap[j]; eDir[ne] = f;
          eG[ne] = FW_W[f] * g0 * vm * vm * (1 + kd * (ci + C[j]));
          ne++;
        }
      }
      this.nEdges = ne;
    }

    _matvec(x, y) {
      const n = this.nActive, kap = this.ck, ne = this.nEdges, eKA = this.eKA, eKB = this.eKB, eG = this.eG;
      for (let k = 0; k < n; k++) y[k] = kap[k] * x[k];
      for (let e = 0; e < ne; e++) {
        const a = eKA[e], b = eKB[e], t = eG[e] * (x[a] - x[b]);
        y[a] += t; y[b] -= t;
      }
    }

    // Implicit (backward-Euler) volume update: (K + dt L) p = V, Jacobi-preconditioned CG,
    // warm-started from the previous pressure. K = diag(capacity), L = conductance Laplacian.
    _solvePressure() {
      const n = this.nActive;
      if (n === 0) return;
      const act = this.active, P = this.P, V = this.V, kappa = this.kappa;
      const x = this.cx, bv = this.cb, kap = this.ck, diag = this.cdiag, r = this.cr, z = this.cz, d = this.cd, q = this.cq;
      const ne = this.nEdges, eKA = this.eKA, eKB = this.eKB, eG = this.eG;
      for (let k = 0; k < n; k++) { const i = act[k]; x[k] = P[i]; bv[k] = V[i]; kap[k] = kappa[i]; diag[k] = kappa[i]; }
      for (let e = 0; e < ne; e++) { const g = eG[e]; diag[eKA[e]] += g; diag[eKB[e]] += g; }
      this._matvec(x, q);
      let bb = 0, rz = 0, rr = 0;
      for (let k = 0; k < n; k++) {
        const ri = bv[k] - q[k], zi = ri / diag[k];
        r[k] = ri; z[k] = zi; d[k] = zi; rz += ri * zi; bb += bv[k] * bv[k]; rr += ri * ri;
      }
      const tol2 = this.p.cgTol * this.p.cgTol * bb;
      let it = 0;
      while (rr > tol2 && it < this.p.cgMaxIter) {
        this._matvec(d, q);
        let dq = 0;
        for (let k = 0; k < n; k++) dq += d[k] * q[k];
        if (!(dq > 0)) break;
        const alpha = rz / dq; rr = 0; let rzn = 0;
        for (let k = 0; k < n; k++) {
          x[k] += alpha * d[k];
          const ri = r[k] - alpha * q[k];
          r[k] = ri; rr += ri * ri;
          const zi = ri / diag[k]; z[k] = zi; rzn += ri * zi;
        }
        const beta = rzn / rz; rz = rzn;
        for (let k = 0; k < n; k++) d[k] = z[k] + beta * d[k];
        it++;
      }
      const tp = this.p.dt / this.p.period, Ps = this.Ps;
      for (let k = 0; k < n; k++) { const i = act[k]; P[i] = x[k]; Ps[i] += (x[k] - Ps[i]) * tp; }
      this.stats.cgIters = it; this.stats.cgRes = Math.sqrt(rr / (bb || 1));
    }

    // Move volume along edges with the solved pressures (exactly conservative, positivity
    // limited); accumulate the flux vector J per cell and carry the oscillator state with the flow.
    _applyFluxes(dt) {
      const p = this.p, act = this.active, n = this.nActive, V = this.V, zx = this.zx, zy = this.zy;
      const x = this.cx, out = this.cout, lim = this.clim, inV = this.cin, inZx = this.cinx, inZy = this.ciny;
      const ne = this.nEdges, eA = this.eA, eB = this.eB, eKA = this.eKA, eKB = this.eKB, eG = this.eG, eQ = this.eQ, eDir = this.eDir;
      const jx = this.jx, jy = this.jy;
      for (let k = 0; k < n; k++) { out[k] = 0; inV[k] = 0; inZx[k] = 0; inZy[k] = 0; const i = act[k]; jx[i] = 0; jy[i] = 0; }
      for (let e = 0; e < ne; e++) {
        const fl = eG[e] * (x[eKA[e]] - x[eKB[e]]);
        eQ[e] = fl;
        if (fl > 0) out[eKA[e]] += fl; else out[eKB[e]] -= fl;
      }
      for (let k = 0; k < n; k++) { const v = V[act[k]]; lim[k] = out[k] > v ? v / out[k] : 1; }
      const hdt = 0.5 / dt;
      for (let e = 0; e < ne; e++) {
        let fl = eQ[e];
        if (fl === 0) continue;
        const a = eKA[e], b = eKB[e], i = eA[e], j = eB[e];
        if (fl > 0) { fl *= lim[a]; inV[b] += fl; inZx[b] += fl * zx[i]; inZy[b] += fl * zy[i]; }
        else { fl *= lim[b]; inV[a] -= fl; inZx[a] -= fl * zx[j]; inZy[a] -= fl * zy[j]; }
        eQ[e] = fl;
        V[i] -= fl; V[j] += fl;
        const f = eDir[e], h = fl * hdt, hx = h * FW_DX[f], hy = h * FW_DY[f];
        jx[i] += hx; jy[i] += hy; jx[j] += hx; jy[j] += hy;
      }
      const adv = p.oscAdvection, tauS = dt / (0.5 * p.period), tauJ = dt / p.fluxAvgTime;
      const jxA = this.jxA, jyA = this.jyA, txx = this.txx, tyy = this.tyy, txy = this.txy, Vs = this.Vs;
      for (let k = 0; k < n; k++) {
        const i = act[k];
        if (V[i] < 0) V[i] = 0;
        const inv = inV[k];
        if (inv > 0 && adv > 0) {
          const m = (adv * inv) / (V[i] + 1e-6), mm = m > 1 ? 1 : m;
          zx[i] += mm * (inZx[k] / inv - zx[i]); zy[i] += mm * (inZy[k] / inv - zy[i]);
        }
        Vs[i] += (V[i] - Vs[i]) * tauS;
        const ax = jx[i], ay = jy[i];
        jxA[i] += (ax - jxA[i]) * tauJ; jyA[i] += (ay - jyA[i]) * tauJ;
        txx[i] += (ax * ax - txx[i]) * tauJ; tyy[i] += (ay * ay - tyy[i]) * tauJ; txy[i] += (ax * ay - txy[i]) * tauJ;
      }
    }

    // -------------------------------------------------------- eating / metabolism
    _feed(dt) {
      const p = this.p, act = this.active, n = this.nActive, V = this.V, food = this.food;
      const met = p.metabolism > 0 ? 1 - p.metabolism * dt : 1;
      for (let k = 0; k < n; k++) {
        const i = act[k];
        const f = food[i];
        if (f > 0) {
          let e = (dt * p.eatRate * V[i] * f) / (f + p.foodHalf);
          if (e > f) e = f;
          food[i] = f - e; this.Asrc[this.coarseIdx[i]] -= e; V[i] += p.foodYield * e; this.stats.eaten += e; this._foodTotal -= e;
        }
        if (met !== 1) V[i] *= met;
      }
    }

    // -------------------------------------------------------- vein adaptation
    // q = net through-flow + a share of the oscillatory (shuttle) flow. A cell becomes vein where q
    // is a ridge across the flow direction (more flux than its flanks); the target size ~ q, with
    // a conserved total tube budget so veins compete globally (Tero-like). Others decay.
    _adapt(dt) {
      const p = this.p, act = this.active, n = this.nActive, C = this.C, qe = this.qf, occ = this.occ, W = this.W, H = this.H;
      const txx = this.txx, tyy = this.tyy, txy = this.txy, nx = this.nx, ny = this.ny, jxA = this.jxA, jyA = this.jyA, wo = p.tubeOscWeight;
      for (let k = 0; k < n; k++) {
        const i = act[k];
        const a = txx[i], b = tyy[i], c = txy[i];
        const h = 0.5 * (a - b), lmax = 0.5 * (a + b) + Math.sqrt(h * h + c * c);
        const net2 = jxA[i] * jxA[i] + jyA[i] * jyA[i], osc2 = a + b - net2;
        qe[i] = Math.sqrt(net2) + wo * Math.sqrt(osc2 > 0 ? osc2 : 0);
        // principal flow axis e = (c, lmax - a); normal = (-e_y, e_x)
        let ex = c, ey = lmax - a;
        if (Math.abs(ex) + Math.abs(ey) < 1e-12) { ex = a >= b ? 1 : 0; ey = a >= b ? 0 : 1; }
        const il = 1 / Math.sqrt(ex * ex + ey * ey);
        nx[i] = -ey * il; ny[i] = ex * il;
      }
      const gain = p.tubeRidgeGain, itm = 1 / p.tubeMatureTime, rdist = p.tubeRidgeDist | 0, sexp = p.tubeSizeExp;
      const age = this.age, wgt = this.tmpB;
      let sumW = 0;
      for (let k = 0; k < n; k++) {
        const i = act[k], q = qe[i];
        const x = i % W, y = (i / W) | 0;
        let side = 0, ns = 0;
        for (let sd = -rdist; sd <= rdist; sd++) {
          if (sd === 0) continue;
          const sx = x + sd * nx[i], sy = y + sd * ny[i];
          if (sx < 1 || sy < 1 || sx >= W - 2 || sy >= H - 2) continue;
          const ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
          const j = iy * W + ix;
          let wsum = 0, v = 0, w;
          w = (1 - fx) * (1 - fy); if (occ[j]) { wsum += w; v += w * qe[j]; }
          w = fx * (1 - fy); if (occ[j + 1]) { wsum += w; v += w * qe[j + 1]; }
          w = (1 - fx) * fy; if (occ[j + W]) { wsum += w; v += w * qe[j + W]; }
          w = fx * fy; if (occ[j + W + 1]) { wsum += w; v += w * qe[j + W + 1]; }
          if (wsum > 0.35) { const sv = v / wsum; if (sv > side) side = sv; ns++; }
        }
        let r = 1;
        if (ns > 0) { const rho = q / (side + 1e-9); r = (rho - 1) * gain + 0.5; r = r < 0 ? 0 : r > 1 ? 1 : r; }
        const wv = r * (1 - Math.exp(-age[i] * itm)); // fresh sheet is still fluid
        wgt[i] = wv;
        sumW += wv * Math.pow(q, sexp);
      }
      const budget = Math.max(1, p.tubeBudget * n);
      let qrefS = sumW / budget;
      const floorS = Math.pow(p.tubeFluxFloor, sexp);
      if (qrefS < floorS) qrefS = floorS;
      const iqs = 1 / qrefS, ga = p.tubeGrowth, gb = p.tubeDecay, cmax = p.tubeMax;
      for (let k = 0; k < n; k++) {
        const i = act[k];
        let target = wgt[i] * Math.pow(qe[i], sexp) * iqs;
        if (target > cmax) target = cmax;
        const c0 = C[i];
        const cc = c0 + dt * (target > c0 ? ga : gb) * (target - c0);
        C[i] = cc < 0 ? 0 : cc;
      }
    }

    // -------------------------------------------------------- slime trail
    _slime(dt) {
      const p = this.p, act = this.active, n = this.nActive, S = this.S;
      for (let k = 0; k < n; k++) { const i = act[k]; S[i] += dt * p.slimeDeposit * (1 - S[i]); }
      if (this.stepCount % 16 === 0) {
        const d = 1 - 16 * dt * p.slimeDecay;
        for (let i = 0; i < this.N; i++) if (S[i] !== 0) S[i] = S[i] > 1e-4 ? S[i] * d : 0;
      }
    }

    // -------------------------------------------------------- retraction (topology preserving)
    _dissolve() {
      const p = this.p, act = this.active, n = this.nActive, V = this.V, occ = this.occ, off = this.off8, vmin = p.minThickness;
      let loopChecks = p.loopChecksPerStep, bigN = 0;
      const bigLoop = this._bigLoop || (this._bigLoop = new Int32Array(64));
      const k0 = n ? (this.stepCount * 7919) % n : 0; // rotate start so loop opening is spread out
      for (let kk = 0; kk < n; kk++) {
        const k = kk + k0 < n ? kk + k0 : kk + k0 - n;
        const i = act[k];
        if (!occ[i]) continue;
        let wsum = 0;
        for (let m = 0; m < 8; m++) { const j = i + off[m]; if (occ[j]) wsum += NB_W[m]; }
        const young = this.age[i] < p.period;
        const thin = young ? V[i] < 0.4 * vmin : this.Vs[i] < vmin || V[i] < 0.4 * vmin;
        if (!thin && wsum >= 1.0) continue;
        // a cell whose removal would split the body is kept: veins retract from their tips.
        // Strands that are part of a loop may break (small loops: bounded BFS; big loops: Tarjan).
        if (wsum >= 1.0 && this._isBridge(i)) {
          if (loopChecks <= 0 || !this._removalKeepsConnected(i, p.loopCheckBudget)) {
            if (bigN < 64) bigLoop[bigN++] = i;
            continue;
          }
          loopChecks--;
        }
        const v = V[i];
        if (wsum > 0) { for (let m = 0; m < 8; m++) { const j = i + off[m]; if (occ[j]) V[j] += (v * NB_W[m]) / wsum; } }
        else { const t = this._nearestOccupied(i, 3); if (t >= 0) V[t] += v; else this.stats.lost += v; }
        this._clearNode(i); this.stats.died++;
      }
      this._openBigLoop(bigLoop, bigN);
    }

    // -------------------------------------------------------- growth at the frontier
    _expand(dt) {
      const p = this.p, act = this.active, n = this.nActive, occ = this.occ, wall = this.wall, off = this.off8, P = this.P;
      const stamp = this.stamp, src = this.src, list = this.touchedList, drive = this.tmpD, prog = this.prog, lastT = this.lastTouch;
      const sid = this.stepCount + 1; let nt = 0;
      const base = p.entryMargin * p.minThickness; // claimed only if it would hold this much
      const barrier = this.tmpC;
      for (let k = 0; k < n; k++) {
        const i = act[k], pi = this.Ps[i];
        if (this.V[i] < 0.8 * p.minThickness) continue;
        let nw = 0;
        for (let m = 0; m < 8; m++) if (occ[i + off[m]]) nw += NB_W[m];
        if (nw < 2.5) continue;
        for (let m = 0; m < 8; m++) {
          const j = i + off[m];
          if (occ[j] || wall[j]) continue;
          if (stamp[j] !== sid) {
            stamp[j] = sid; drive[j] = -1e9; src[j] = -1; list[nt++] = j;
            this.align[j] = this.align[i]; this.rear[j] = this.rear[i]; if (this.Fb[i] > this.Fb[j]) this.Fb[j] = this.Fb[i];
            const fj = this.food[j], fdj = fj > 0 ? (p.foodCapacity * fj) / (fj + p.foodHalf) : 0;
            barrier[j] = base / ((this._sheetCapacity(j, 1, p.slimeAvoid) + fdj) * Math.exp(this._quality(j)));
            if (sid - lastT[j] > 30) prog[j] = 0;
            lastT[j] = sid;
          }
          const dr = (NB_IL[m] * (pi - barrier[j])) / barrier[j];
          if (dr > drive[j]) { drive[j] = dr; src[j] = i; }
        }
      }
      const sat = p.frontDriveSat;
      for (let t = 0; t < nt; t++) {
        const j = list[t], dr = drive[j];
        let nw = 0;
        for (let m = 0; m < 8; m++) if (occ[j + off[m]]) nw += NB_W[m];
        const shape = nw * nw * 0.25; // flat edge -> 1, notch -> >1, spike tip -> <1 (surface tension)
        let sg = this.Fb[src[j]] * this._fbRefInv; sg = sg >= 1 ? 1 : Math.pow(sg, p.frontStrengthExp);
        if (dr > 0) prog[j] += dt * p.frontSpeed * (dr > sat ? 1 : dr / sat) * shape * (0.25 + 0.75 * sg) * this.align[src[j]] * (0.7 + 0.6 * this.rand());
        else { prog[j] -= dt; if (prog[j] < 0) prog[j] = 0; }
        if (prog[j] >= 1) {
          const s = src[j], V = this.V;
          const v = Math.min(p.seedThickness, V[s] - 0.6 * p.minThickness);
          if (v <= 0) { prog[j] = 0.9; continue; }
          V[s] -= v; V[j] = v; this.Vs[j] = v; occ[j] = 1; this.C[j] = 0; this.age[j] = 0;
          this.zx[j] = this.zx[s]; this.zy[j] = this.zy[s]; P[j] = P[s]; this.Ps[j] = this.Ps[s]; this.Df[j] = 0; prog[j] = 0;
          this.polX[j] = this.polX[s]; this.polY[j] = this.polY[s]; this.align[j] = this.align[s]; this.rear[j] = this.rear[s];
          this.stats.born++;
        }
      }
    }

    // -------------------------------------------------------- topology helpers
    // Yokoi 8-connectivity number: >= 2 means removing i disconnects its neighbourhood.
    _isBridge(i) {
      const occ = this.occ, o = this.offRing;
      let c = 0;
      for (let k = 0; k < 8; k += 2) {
        const a = occ[i + o[k]] ? 0 : 1, b = occ[i + o[(k + 1) & 7]] ? 0 : 1, d = occ[i + o[(k + 2) & 7]] ? 0 : 1;
        c += a - a * b * d;
      }
      return c >= 2;
    }

    // Bounded BFS: do the occupied neighbours of i stay connected without i? Conservative.
    _removalKeepsConnected(i, budget) {
      if (this.nextLoopCheck[i] > this.stepCount) return false;
      const occ = this.occ, off = this.off8, mark = this.stamp, queue = this.touchedList;
      const tag = -(this._bfsTag += 2), ttag = tag + 1;
      if (this._bfsTag > 1e9) this._bfsTag = 0;
      let need = 0, first = -1;
      for (let m = 0; m < 8; m++) { const j = i + off[m]; if (occ[j]) { if (first < 0) first = j; else { mark[j] = ttag; need++; } } }
      if (need === 0) return true;
      let head = 0, tail = 0;
      mark[i] = tag; mark[first] = tag; queue[tail++] = first;
      while (head < tail && tail < budget) {
        const u = queue[head++];
        for (let m = 0; m < 8; m++) {
          const j = u + off[m];
          if (!occ[j]) continue;
          const mj = mark[j];
          if (mj === tag) continue;
          mark[j] = tag; queue[tail++] = j;
          if (mj === ttag && --need === 0) return true;
        }
      }
      this.nextLoopCheck[i] = this.stepCount + 20 + ((this.rand() * 40) | 0);
      return false;
    }

    // Big dead loops: open at most one non-articulation thin cell per step.
    _openBigLoop(cands, nc) {
      if (nc === 0) return;
      const V = this.V, occ = this.occ, vmin = this.p.minThickness;
      this._articulationPoints();
      let best = -1, bv = 1e9;
      for (let c = 0; c < nc; c++) {
        const i = cands[c];
        if (!occ[i] || this.isAP[i]) continue;
        const thin = this.Vs[i] < vmin || V[i] < 0.4 * vmin;
        if (thin && V[i] < bv) { bv = V[i]; best = i; }
      }
      if (best < 0) return;
      const off = this.off8; let wsum = 0;
      for (let m = 0; m < 8; m++) { const j = best + off[m]; if (occ[j]) wsum += NB_W[m]; }
      if (wsum <= 0) return;
      const v = V[best];
      for (let m = 0; m < 8; m++) { const j = best + off[m]; if (occ[j]) V[j] += (v * NB_W[m]) / wsum; }
      this._clearNode(best); this.stats.died++;
    }

    // Iterative Tarjan: isAP[i] = 1 if removing occupied cell i would disconnect its body.
    _articulationPoints() {
      const act = this.active, n = this.nActive, occ = this.occ, off = this.off8, N = this.N;
      if (!this.tDisc) {
        this.tDisc = new Int32Array(N); this.tLow = new Int32Array(N); this.tPar = new Int32Array(N);
        this.tNext = new Uint8Array(N); this.tKids = new Int32Array(N); this.isAP = new Uint8Array(N); this.tStack = new Int32Array(N);
      }
      const disc = this.tDisc, low = this.tLow, par = this.tPar, nxt = this.tNext, kids = this.tKids, ap = this.isAP, st = this.tStack;
      for (let k = 0; k < n; k++) { const i = act[k]; disc[i] = 0; ap[i] = 0; }
      let time = 0;
      for (let k = 0; k < n; k++) {
        const root = act[k];
        if (!occ[root] || disc[root]) continue;
        let sp = 0; st[sp++] = root; disc[root] = low[root] = ++time; par[root] = -1; nxt[root] = 0; kids[root] = 0;
        while (sp) {
          const u = st[sp - 1];
          if (nxt[u] < 8) {
            const v = u + off[nxt[u]++];
            if (!occ[v]) continue;
            if (!disc[v]) { par[v] = u; disc[v] = low[v] = ++time; nxt[v] = 0; kids[v] = 0; kids[u]++; st[sp++] = v; }
            else if (v !== par[u] && disc[v] < low[u]) low[u] = disc[v];
          } else {
            sp--;
            const pu = par[u];
            if (pu >= 0) {
              if (low[u] < low[pu]) low[pu] = low[u];
              if (par[pu] >= 0 && low[u] >= disc[pu]) ap[pu] = 1;
            }
          }
        }
        if (kids[root] > 1) ap[root] = 1;
      }
    }

    _nearestOccupied(i, r) {
      const W = this.W, x0 = i % W, y0 = (i / W) | 0; let best = -1, bd = 1e9;
      for (let dy = -r; dy <= r; dy++) {
        const y = y0 + dy; if (y < 0 || y >= this.H) continue;
        for (let dx = -r; dx <= r; dx++) {
          const x = x0 + dx; if (x < 0 || x >= W || (dx === 0 && dy === 0)) continue;
          const j = y * W + x; if (!this.occ[j]) continue;
          const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = j; }
        }
      }
      return best;
    }

    // -------------------------------------------------------- render helpers
    // Field pre-filtered with a separable binomial kernel (anti-aliases 1-cell veins, rounds food).
    _blurred(src, passes, key) {
      const W = this.W, H = this.H, N = this.N;
      this._rbuf = this._rbuf || {};
      if (!this._rbuf[key]) this._rbuf[key] = new Float32Array(N);
      if (!this._rtmp) this._rtmp = new Float32Array(N);
      const a = this._rbuf[key], b = this._rtmp;
      a.set(src);
      for (let pass = 0; pass < passes; pass++) {
        for (let y = 0; y < H; y++) {
          const o = y * W;
          b[o] = a[o]; b[o + W - 1] = a[o + W - 1];
          for (let x = 1; x < W - 1; x++) b[o + x] = 0.25 * (a[o + x - 1] + 2 * a[o + x] + a[o + x + 1]);
        }
        for (let x = 0; x < W; x++) { a[x] = b[x]; a[(H - 1) * W + x] = b[(H - 1) * W + x]; }
        for (let y = 1; y < H - 1; y++) {
          const o = y * W;
          for (let x = 0; x < W; x++) a[o + x] = 0.25 * (b[o + x - W] + 2 * b[o + x] + b[o + x + W]);
        }
      }
      return a;
    }

    // Relative deviation of thickness from its half-period average: + while swelling, - while
    // contracting. Shading by it makes the travelling contraction waves readable at any zoom.
    _pulseField(strength) {
      if (!strength) return null;
      if (!this._pbuf) { this._pbuf = new Float32Array(this.N); this._pbuf2 = new Float32Array(this.N); }
      const raw = this._pbuf2, out = this._pbuf, act = this.active, n = this.nActive, V = this.V, Vs = this.Vs, age = this.age;
      const W = this.W, half = 0.5 * this.p.period;
      raw.fill(0);
      for (let k = 0; k < n; k++) {
        const i = act[k];
        if (age[i] < half) continue; // freshly claimed cells are still filling, not pulsing
        const d = ((V[i] - Vs[i]) / (Vs[i] + 0.1)) * 1.6;
        raw[i] = d > 1 ? 1 : d < -1 ? -1 : d;
      }
      // one 3x3 binomial pass so the shading follows the smooth travelling waves
      out.fill(0);
      for (let k = 0; k < n; k++) {
        const i = act[k];
        out[i] = 0.25 * raw[i] + 0.125 * (raw[i - 1] + raw[i + 1] + raw[i - W] + raw[i + W]) +
          0.0625 * (raw[i - W - 1] + raw[i - W + 1] + raw[i + W - 1] + raw[i + W + 1]);
      }
      return out;
    }
  }

  // arrays that make up the full simulation state (for toJSON / fromJSON)
  SlimeMold._STATE_ARRAYS = ['occ', 'V', 'Vs', 'C', 'age', 'zx', 'zy', 'P', 'Ps', 'jx', 'jy', 'jxA', 'jyA', 'txx', 'tyy', 'txy',
    'prog', 'Df', 'Fb', 'polX', 'polY', 'align', 'rear', 'comp', 'wall', 'S', 'food', 'Rp', 'Rt', 'R', 'At', 'Ac', 'Asrc',
    'envF', 'staleS', 'staleT', 'lastTouch', 'nextLoopCheck'];
  SlimeMold.DEFAULTS = DEFAULTS;
  SlimeMold.RENDER_DEFAULTS = RENDER_DEFAULTS;

  // ==========================================================================================
  // StreamParticles: tracer particles carried by the protoplasmic flow. They make the shuttle
  // streaming visible (rushing one way, stopping, rushing back each half period), which is
  // the most recognisable micro-scale motion of a living plasmodium.
  // ==========================================================================================
  class StreamParticles {
    constructor(sim, opts) {
      opts = opts || {};
      this.sim = sim;
      this.count = opts.count != null ? opts.count : 900;
      this.speed = opts.speed != null ? opts.speed : 1;          // visual speed multiplier
      this.size = opts.size != null ? opts.size : Math.max(1, sim.cellSize * 0.3);
      this.streak = opts.streak != null ? opts.streak : 0.12;    // streak length in seconds of travel
      this.color = opts.color || 'rgba(255, 249, 222, 0.55)';
      this.minThickness = opts.minThickness != null ? opts.minThickness : 0.35;
      this.x = new Float32Array(this.count); this.y = new Float32Array(this.count);
      this.vx = new Float32Array(this.count); this.vy = new Float32Array(this.count); this.life = new Float32Array(this.count);
      for (let k = 0; k < this.count; k++) this._respawn(k);
    }

    _respawn(k) {
      const sim = this.sim, n = sim.nActive, cs = sim.cellSize;
      this.life[k] = 0.8 + Math.random() * 2.5; this.vx[k] = 0; this.vy[k] = 0;
      if (!n) { this.x[k] = -1e9; this.y[k] = -1e9; return; }
      for (let tries = 0; tries < 12; tries++) {
        const i = sim.active[(Math.random() * n) | 0];
        if (sim.V[i] < this.minThickness) continue;
        // veins carry the visible shuttle streaming; the sheet gets only a sprinkle
        const pv = sim.C[i] > 0.25 ? 1 : 0.08 * Math.min(1, sim.V[i]);
        if (Math.random() > pv) continue;
        this.x[k] = ((i % sim.W) + Math.random()) * cs; this.y[k] = (((i / sim.W) | 0) + Math.random()) * cs;
        return;
      }
      this.x[k] = -1e9; this.y[k] = -1e9;
    }

    update(dt) {
      const sim = this.sim, maxStep = sim.cellSize * 0.75, sp = this.speed * (sim.params.timeScale || 1);
      for (let k = 0; k < this.count; k++) {
        this.life[k] -= dt;
        if (this.life[k] <= 0 || sim.thicknessAt(this.x[k], this.y[k]) < this.minThickness) { this._respawn(k); continue; }
        const f = sim.flowAt(this.x[k], this.y[k]);
        let dx = f.x * dt * sp, dy = f.y * dt * sp;
        const l = Math.hypot(dx, dy);
        if (l > maxStep) { dx *= maxStep / l; dy *= maxStep / l; }
        this.x[k] += dx; this.y[k] += dy;
        const idt = dt > 0 ? 1 / dt : 0;
        this.vx[k] = dx * idt; this.vy[k] = dy * idt;
      }
    }

    /** Draw into a Canvas2D context as short streaks; opts {scale, offsetX, offsetY} map world -> canvas. */
    draw(ctx, opts) {
      opts = opts || {};
      const s = opts.scale || 1, ox = opts.offsetX || 0, oy = opts.offsetY || 0, st = this.streak;
      ctx.save();
      ctx.strokeStyle = opts.color || this.color;
      ctx.lineWidth = Math.max(1, this.size * s);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let k = 0; k < this.count; k++) {
        if (this.x[k] < -1e8) continue;
        const x = ox + this.x[k] * s, y = oy + this.y[k] * s;
        ctx.moveTo(x - this.vx[k] * st * s, y - this.vy[k] * st * s);
        ctx.lineTo(x + 0.01, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  SlimeMold.StreamParticles = StreamParticles;
  return { SlimeMold, StreamParticles };
});
