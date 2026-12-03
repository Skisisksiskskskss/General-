/*!
 * slime-mold.js — real-time Physarum polycephalum (slime mold) simulation for games
 * Single file, zero dependencies, runs in browsers and Node.js.
 *
 * ============================================================================================
 *  WHAT YOU GET
 * ============================================================================================
 *  A living, mass-conserving plasmodium that behaves like the real organism:
 *   - Shuttle streaming & pulsation: the body rhythmically contracts (default 2.4 s period,
 *     ~15-30 % thickness oscillation; bigger bodies pulse a little slower) and protoplasm
 *     sloshes back and forth through its veins. A peristaltic contraction wave runs from the
 *     advancing front (the pacemaker) back through the body, as in real plasmodia.
 *   - Spreading sheet + veins: it spreads as a sheet with a thick, fan-shaped leading edge; behind
 *     it the sheet perforates into a lacework and differentiates into a dense, branching vein
 *     network, so explored ground stays connected by veins. With food around, it manages its mass
 *     into efficient tubes between the food sources (Tero / Nakagaki networks).
 *   - Adaptive vein network (Tero-style): veins that carry flow thicken, idle ones thin and
 *     retract from their tips inward; dead loops open. A thin, starving bridge eventually gives
 *     way, so a body can split - and separate bodies fuse when they touch.
 *   - Migration states: 'crescent' (broad exploring fan), 'lightning' (narrow, fast run toward a
 *     strong food smell, or a spontaneous run) and 'stationary' (feeding). The rear contracts and
 *     drains forward; the body keeps a persistent heading, turns toward food (chemotaxis), avoids
 *     its own slime trail (spatial memory), repellents/light (strong light tears it apart) and walls.
 *   - Digestion & metabolism: covered food is digested into nutrients that ride the streaming
 *     through the whole body; a nutrient reserve pays the upkeep of living protoplasm and any
 *     surplus becomes new protoplasm (it grows). Food also releases a softening signal that rides
 *     the flow and thickens the tubes it passes through. Oat flakes and fast-digesting sugar.
 *   - Life cycle: a hungry body searches harder (focused, faster fans); a starving one pales and
 *     slowly shrinks, then forms a dormant sclerotium (orange-brown crust, no pulse) that wakes up
 *     when it touches or strongly smells food, or when nutrients are dripped onto it.
 *   - It never dies (params.immortal, default on): starvation stops at a floor, crumbs are taken
 *     up by a nearby body, severed pieces crawl back and fuse, and cut() severs instead of
 *     destroying. Set immortal: false for a mortal organism (starvation, withering fragments).
 *   - Dangers: fire and salt zones burn protoplasm, spilled poison spreads, burns and repels,
 *     and critters (a fast beetle, a slow slug) hunt the thickest slime and graze on it. An
 *     immortal body is hurt down to its floor at most, then it can only be driven away.
 *   - Rendering: a CPU renderer that works anywhere (Canvas2D, ImageData, Node) and a WebGL2
 *     renderer (SlimeMold.createRenderer) that shades every screen pixel: smooth outlines, glossy
 *     raised veins, a translucent net in the fans, poison stains and glowing fire, any zoom.
 *   - Speed never changes behaviour: fixed 1/30 s sub-steps at any timeScale (1x .. 25x and up),
 *     deterministic for a given seed and sequence of calls, bit-exact save/restore, and an
 *     optional Web Worker mode (SlimeMold.threaded) that runs the same simulation off the main
 *     thread.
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
 *     slime.step(dt);                 // fixed internal sub-steps (1/30 s), deterministic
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
 *   cut(x, y, radius, {destroy}?)  cut through the body in a disk. Immortal (default): severs - the
 *                                 protoplasm is pushed aside and the pieces live on. Mortal or
 *                                 {destroy: true}: destroys it (player attack). Returns mass destroyed.
 *                                 Severed parts become separate bodies (they re-fuse later).
 *   cutLine(x0, y0, x1, y1, width, {destroy}?)  same along a segment.
 *   feedAt(x, y, amount, radius=?)  drip nutrients straight into the protoplasm (wakes dormancy)
 *  Food. Food emits a diffusing attractant the slime can smell from far away.
 *   addFood(x, y, {radius, amount, roughness, kind}) -> id   amount = richness per cell (1 = normal);
 *                                 roughness (0..0.5, default 0.22) makes the flake outline ragged;
 *                                 kind 'oat' (default) or 'sugar' (glossy drop, digested 3x faster)
 *   removeFood(id)
 *   getFood(id) / getFoods()     {id, x, y, radius, kind, initial, remaining, fraction, reached}
 *   addScent(x, y, {radius, strength=3, duration=params.scentTime}) -> id   a lure: attracts like
 *                                 food but feeds nothing, fades away ('scentFaded' event)
 *   removeScent(id), getScents() [{id, x, y, radius, strength, fraction}]
 *  Obstacles & stimuli
 *   addWallRect(x, y, w, h), addWallCircle(x, y, r), addWallLine(x0, y0, x1, y1, thickness)
 *   removeWallRect(...), removeWallCircle(...), clearWalls(), isWall(x, y)
 *                                 protoplasm under new walls is pushed into the surrounding body.
 *   addRepellent(x, y, {radius, strength=1, harm=0, kind}) -> id   permanent aversive zone
 *                                 (light, salt, fire...). The slime retracts from it, avoids entering,
 *                                 and slows its rhythm there; harm > 0 also burns protoplasm in it
 *                                 (1 = fire, ~0.1 = salt). kind is a free label (e.g. for drawing).
 *   removeRepellent(id), getRepellents() [{id, x, y, radius, strength, harm, kind}]
 *   poke(x, y, {radius, strength=1.5})         transient repellent (decays at params.pokeDecay /s)
 *   clearRepellents()
 *  Dangers & clearing
 *   addPoison(x, y, {amount=3, radius}) spill poison: it spreads, burns and repels, then breaks down
 *   poisonAt(x, y), clearPoison()
 *   addCritter(x, y, {kind: 'beetle' | 'slug', angle}) -> id   a critter that hunts the slime
 *   removeCritter(id), clearCritters(), getCritters() [{id, kind, x, y, angle, resting, eaten}]
 *   removeSlime(x, y, radius)    wipe protoplasm away for good (ignores immortality: it's your hand)
 *   clearSlime(), clearFood(), clearScents()
 *  Simulation
 *   step(dt, budgetMs?)          advance dt seconds (x params.timeScale); returns sub-steps run.
 *                                 Pass budgetMs (e.g. 10) when running fast on the main thread.
 *                                 The sim always advances in fixed 1/30 s sub-steps, so the speed
 *                                 (timeScale) never changes behaviour, only how many sub-steps run.
 *                                 Work per call is capped by params.maxSubsteps and, if given, by a
 *                                 wall-clock budget in ms; time that doesn't fit is dropped.
 *  Queries
 *   thicknessAt(x, y)            protoplasm thickness (0 = none; ~0.3 thin sheet; 1-3 veins/front)
 *   isOccupied(x, y)             true if the cell under (x,y) is part of the organism
 *   slimeAt(x, y)                slime-trail density 0..1 (where it has been)
 *   flowAt(x, y)                 {x, y} streaming velocity of protoplasm, world units / s
 *   pulseAt(x, y)                contraction state -1 (relaxed) .. 1 (contracted), 0 if empty
 *   getBodies()                  [{x, y, mass, cells, area, heading:{x,y}, feeding 0..1, mode 0..1,
 *                                 period (s), nutrients, satiety 0..1 (1 = full reserve), hunger 0..1,
 *                                 dormant 0..1, state: 'crescent' | 'lightning' | 'stationary' |
 *                                 'dormant'}] per body
 *   getStats()                   {time, mass, cells, area, bodies, eaten (food digested), foods,
 *                                 nutrients, grown, burned (starvation), hurt (dangers), critters,
 *                                 stepMs (wall-clock cost per sub-step), threaded}
 *   totalMass()                  total protoplasm volume
 *   totalNutrients()             nutrients held by the protoplasm (same units as mass)
 *   rand()                       the simulation's seeded RNG in [0,1) (use it to stay deterministic)
 *   getBounds()                  {minX, minY, maxX, maxY} or null when there is no organism
 *   getFields()                  raw grid arrays for custom rendering / AI (see method doc)
 *  Events (dispatched at the end of step())
 *   on(name, fn) / off(name, fn)
 *     'foodReached' {id, x, y, kind}   first contact with a food item
 *     'foodEaten'   {id, x, y, kind}   food item fully digested (it is removed automatically)
 *     'dormant'     {x, y, mass} a starving body formed a sclerotium
 *     'awake'       {x, y, mass} it woke up again
 *     'scentFaded'  {id, x, y}   a scent lure is gone
 *     'bodies'      {count, previous, reason}   number of separate bodies changed. reason:
 *                                 'split' (torn apart, by itself or by a cut) | 'fused' |
 *                                 'spawned' | 'withered' (a starved fragment dried up) |
 *                                 'removed' (cut away / walled over)
 *     'extinct'     {}           no protoplasm left (only possible when mortal or after destroy-cuts)
 *  Rendering
 *   draw(ctx, {x, y, width, height, resolution, ...style})  (browser) Canvas2D: renders the world into an
 *                                 internal offscreen canvas (resolution = pixels per cell,
 *                                 default 2) and draws it scaled into the destination rectangle
 *                                 (default: 0, 0, world width, world height).
 *   renderToImageData(img, style) {width, height, data} target of any size (Canvas, WebGL upload,
 *                                 headless PNG...). Style options: see SlimeMold.RENDER_DEFAULTS.
 *   new SlimeMold.StreamParticles(slime, {count, speed, size, color}) -> .update(dt), .draw(ctx)
 *                                 tracer particles that ride the shuttle streaming.
 *   SlimeMold.createRenderer(canvas) -> renderer | null   WebGL2 renderer on a canvas of its own
 *     renderer.render(slime, {x, y, width, height, quality: 'high' | 'low', staticEvery, ...style})
 *                                 draws the world rectangle (default: the whole world, so x/y/width/
 *                                 height zoom and pan) into the whole canvas. 'low' drops lighting,
 *                                 lacework, smoothing and fine noise; staticEvery = frames between
 *                                 uploads of the slowly changing plate layer. Overlays (critters,
 *                                 particles, UI) go on a second canvas on top.
 *  Persistence
 *   toJSON() / SlimeMold.fromJSON(obj)   full snapshot (JSON-safe; typed arrays as base64).
 *   requestState() -> Promise    the same snapshot, also for a threaded simulation.
 *  Threads (browser)
 *   SlimeMold.threaded(options | savedState, {createWorker}?)
 *                                 like `new SlimeMold(options)`, but the sub-steps run in a Web
 *                                 Worker (built from this file's own source via a Blob URL - no
 *                                 extra file, works from file://). The returned object IS a
 *                                 SlimeMold: draw(), queries, StreamParticles and events work as
 *                                 usual on a per-frame snapshot; mutations are forwarded; params
 *                                 stay live. step(dt) sends the frame time and returns the
 *                                 sub-steps the worker completed. Differences: spawn/cut/addMass
 *                                 return undefined (addFood still returns the id), toJSON()
 *                                 throws (use requestState()), rand() is a separate generator.
 *                                 Falls back to a normal in-thread simulation when workers are
 *                                 unavailable or blocked (slime.threaded tells you which).
 *   dispose()                    stop the worker (no-op for a normal simulation).
 *   SlimeMold.workerSource() / SlimeMold.workerHost(self)   build your own worker (bundlers).
 *
 * ============================================================================================
 *  PERFORMANCE
 * ============================================================================================
 *  Cost scales with the number of OCCUPIED cells, not the world size (apart from a few cheap
 *  full-grid passes): roughly 1 microsecond per occupied cell per sub-step (measured on a
 *  2.3 GHz cloud CPU; a desktop is usually faster), i.e. ~1 ms for a 1000-cell body. Real time
 *  needs 30 sub-steps per simulated second, so 1x costs ~3 % of a core per 1000 cells, while
 *  25x needs 750 sub-steps/s (~0.75 s of CPU per second for 1000 cells). For high speeds use
 *  SlimeMold.threaded() (a whole core, drawing stays at 60 fps) or step(dt, budgetMs) on the
 *  main thread; if a machine can't keep up the organism just runs slower than requested - its
 *  behaviour never changes. Raise cellSize for big worlds/organisms. Rendering cost ~ grid
 *  cells x resolution^2 (draw() at resolution 2: a few ms for a 240x160 grid).
 *
 * ============================================================================================
 *  HOW THE MODEL WORKS (useful if you port it to another language/engine)
 * ============================================================================================
 *  Grid of cells, 8-neighbourhood. Per occupied cell: protoplasm volume V, tube-structure C,
 *  oscillator z = (zx, zy), age; per cell: slime S, food F, attractant A, repellent R, wall.
 *  Every sub-step (dt = 1/30 s; slower processes run on fixed intervals of SIMULATED time, so
 *  nothing depends on the frame rate or the speed):
 *   1. Oscillators: Stuart-Landau units, diffusively coupled to occupied neighbours, plus a
 *      pacemaker wave: a network-distance BFS from the body's fresh fan edges gives each cell a
 *      phase lag 2*pi*d / (waveLength x the body's front-to-rear extent); each body keeps a
 *      collective clock (demodulated from its oscillators) and every cell relaxes toward
 *      clock + lag -> a coherent peristaltic wave from front to rear. The period grows with
 *      log(body size); the rhythm is faster near food and slower on repellent.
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
 *   7. Slime trail is deposited under the body and decays slowly; attractant diffuses from food
 *      and scent lures (screened Poisson, solved by SOR on a coarse grid, blocked by walls) and is
 *      sensed on a log scale (Weber's law).
 *   8. Food saturates the protoplasm on it with a softening agent that is carried by the flow
 *      (conservative upwind transport) and decays; where it arrives, tubes dilate, grow faster
 *      and contract harder - so the tubes leading to food win the Tero competition.
 *   9. Digestion & metabolism: covered food is digested at eatRate x thickness into nutrients N
 *      (foodYield per unit food), which are carried by the flow like the agent. Each cell pays
 *      upkeep x V from N; with N empty it burns protoplasm (starveRate, never below minMass per
 *      body when immortal); N above nutrientReserve x V turns into new protoplasm (growthRate).
 *  10. Dangers: per cell, harm = harmZ (fire / salt zones) x harmRate + toxHarm x poison burns a
 *      fraction of V and N per second (only above the body's floor when immortal). Poison lives on
 *      the coarse grid (explicit diffusion, decay) and also lowers capacity (toxRepel), so the
 *      slime drains away from it. Critters steer toward the thickest slime they sense, bite it,
 *      rest when full, and stamp a transient repellent (fear) around themselves.
 *   Each connected body keeps a heading (polarity) updated from its own fan centroid,
 *   the attractant gradient and slow random turning; this breaks symmetry so a blob becomes a
 *   migrating fan + trailing network instead of an ever-growing ring. Its migration mode moves
 *   toward 'lightning' (narrow, fast front) on a strong smell gradient or a spontaneous run
 *   (run-and-tumble) - then a focused fan reaches for the food while the rest of the sheet drains
 *   into it; feeding relaxes polarity and damps the fans ('stationary'); hunger sharpens the
 *   search. After dormancyTime of starvation the body becomes dormant (no pulse, no growth, no
 *   upkeep) until food or nutrients wake it. Immortal: fragments crawl back to the main body and
 *   crumbs are taken up by it; mortal: fragments that cannot sustain themselves wither.
 * ============================================================================================
 */
(function (root, factory) {
  const lib = factory();
  // the factory's own source lets SlimeMold.threaded() start a Web Worker from a Blob, so it works
  // from file:// pages and inside bundles without shipping a separate worker file
  try { lib.SlimeMold._factorySource = String(factory); } catch (e) { /* source not available */ }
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
    dt: 1 / 30,               // internal fixed sub-step, s (the same at every speed: speed never
                              // changes behaviour, it only changes how many sub-steps run per frame)
    maxSubsteps: 30,          // max sub-steps per step() call; extra time is dropped (no spiral of death)
    timeScale: 1,             // multiplies the dt given to step() (1 = real time, 25 = 25x)

    // rhythm (contraction / shuttle streaming)
    period: 2.4,              // s, base contraction period (real Physarum: 60-120 s)
    oscAmplitude: 0.3,        // relative capacity change during a contraction
    oscRelax: 1.2,            // 1/s, attraction to the limit cycle
    oscCoupling: 1.5,         // cells^2/s, local diffusive coupling between oscillators (< 2.5 at dt=1/30)
    freqFront: 0.0,           // extra relative frequency in the fan (the pacemaker wave already leads there)
    // pacemaker wave: contraction signals start at the fan edge and at food and travel back through
    // the network, so each body pulses as one peristaltic wave with wavelength ~ its own size
    waveCoupling: 1.5,        // 1/s, pull of each oscillator toward the body's travelling wave
    waveLength: 1.2,          // wavelength in units of the body's front-to-rear network distance
    waveMinLength: 25,        // cells, shortest wavelength (small bodies pulse nearly in unison)
    periodSizeLog: 0.15,      // period grows logarithmically with body size (as in real plasmodia)
    periodRefCells: 800,      // body size (cells) that pulses with exactly 'period'
    freqAttract: 0.3,         // relative frequency boost near food
    freqRepel: 0.3,           // relative frequency drop on repellent
    freqNoise: 0.03,          // quenched frequency heterogeneity
    oscAdvection: 0.15,       // how much the oscillator state is carried along by the flow

    // hydraulics
    conductance: 500,         // base hydraulic conductance (higher = more coordinated sloshing)
    streamFraction: 0.4,      // fraction of a vein's volume that streams (endoplasm); sets flowAt speed
    conductanceCap: 1500,     // 1/s: max edge conductance relative to the smaller cell capacity
                              // (bounds the stiffness of the implicit solve; independent of dt)
    cgTol: 5e-4, cgMaxIter: 14,

    // sheet / frontal fan
    sheetCapacity: 1.0,       // capacity of unstructured sheet
    frontBonus: 1.5,          // extra capacity at a fresh edge (thick leading rim)
    fanDepth: 20,             // cells, depth of the fan zone behind an edge facing unexplored ground
    freshSlime: 0.1,          // ground with less slime than this counts as unexplored
    frontTime: 6.0,           // s, how long new protoplasm counts as fresh (grace, maturation)
    frontCompetition: 0.8,    // 0..1, strong fans out-compete weak ones
    frontStrengthRadius: 8,   // cells, range of fan competition
    frontStrengthExp: 2.0,    // sharpness of fan competition

    // polarity (persistent heading of each body)
    polarity: 0.3,            // 0..1, how much the fan bonus favours the heading direction (low:
                              // the body spreads as a sheet instead of marching as a mass)
    rearContraction: 0.15,    // 0..1, how much stiffer the trailing side is (drains the rear)
    polarityTime: 8.0,        // s, persistence of the heading
    polarityNoise: 0.2,       // rad/sqrt(s), random turning while exploring
    polarityChemotaxis: 3.0,  // weight of the attractant gradient on the heading
    // migration states (Schick, Kramar & Alim 2024): 'crescent' = broad, slow, scanning front with a
    // reticulated network; 'lightning' = narrow, fast, directed front with few thick tubes. A body
    // drifts toward lightning on a strong food gradient and during spontaneous runs, else crescent.
    lightningGradient: 0.015, // sensed-attractant gradient (per cell) that triggers a directed run
    lightningRunRate: 0.02,   // 1/s chance of a spontaneous run while exploring (run-and-tumble)
    lightningRunTime: 20.0,   // s, typical length of a spontaneous run
    lightningSpeed: 0.8,      // extra front speed in full lightning mode (0.8 = 1.8x)
    lightningFocus: 0.6,      // extra polarity in full lightning mode: a focused fan reaches for the food
    lightningRear: 0.6,       // extra rear contraction in lightning mode (drains the sheet into the run)
    modeTime: 3.0,            // s, how quickly a body changes mode
    lightFragment: 0.6,       // repellent level above which a trapped body may tear apart
    feedingSpread: 0.5,       // 0..1: while a body is eating it relaxes its polarity and spreads
                              // out toward other food (feeding = network mode, starving = migration)
    feedingCells: 40,         // cells in contact with food for a body to count as fully feeding

    // environment response
    slimeStaleness: 0.5,      // sheet capacity * exp(-k * slime): withers on explored ground
    tubeStaleness: 0.15,      // veins hardly wither: explored ground keeps its vein network
    attractStrength: 0.3,     // capacity * exp(k * sensedAttractant)
    repelStrength: 3.0,       // capacity * exp(-k * repellent)
    substrateNoise: 0.35,     // quenched heterogeneity of the substrate (organic, irregular edges)

    // veins (tubes)
    tubeGrowth: 0.5,          // 1/s, growth rate toward target tube size
    tubeDecay: 0.1,           // 1/s, decay rate when unused (idle threads fade, no cobweb)
    tubeBudget: 0.4,          // total tube structure ~ tubeBudget x occupied cells (Tero volume)
    tubeFluxFloor: 0.05,      // minimum flux reference (tiny bodies don't grow veins from noise)
    tubeOscWeight: 0.3,       // share of oscillatory (shuttle) flux that maintains veins
    tubeRidgeGain: 3.0,       // sharpness of the flux-ridge criterion
    tubeRidgeDist: 2,         // cells, flank distance for the ridge test (vein spacing)
    tubeMax: 4.0,             // max tube structure per cell
    tubeCapacity: 1.2,        // capacity per unit tube structure
    tubeConductance: 3.0,     // conductance multiplier per unit tube structure
    tubeMatureTime: 5.0,      // s, fresh sheet needs this long before veins differentiate
    tubeSizeExp: 0.85,        // tube size ~ flux^exp (< 1: more medium veins, > 1: a few trunks)
    fluxAvgTime: 2.4,         // s, averaging window of the flux statistics

    // frontier (growth) and retraction
    minThickness: 0.25,       // cells thinner than this (time-averaged) retract
    seedThickness: 0.2,       // volume moved into a newly claimed cell
    entryMargin: 1.5,         // a cell is claimed only if it would hold entryMargin x minThickness
    frontSpeed: 2.0,          // cells/s, max claiming rate of a fully driven edge
    frontDriveSat: 0.15,      // drive at which claiming reaches full speed
    slimeAvoid: 1.0,          // extra aversion to entering own slime trail
    loopChecksPerStep: 8, loopCheckBudget: 160,
    bridgeHold: 60.0,         // s a thin, tube-less bridge must starve before it may snap (body splits)
    minBodyCells: 12,         // crumbs smaller than this are taken up by a nearby body (mortal: dry up)

    // slime trail
    slimeDeposit: 0.1,        // 1/s, deposition under the body (saturates at 1)
    slimeDecay: 0.01,         // 1/s, decay everywhere (memory ~ 100 s)

    // food, digestion & metabolism. Covered food is digested (faster under thick protoplasm) into
    // nutrients that ride the streaming through the body; a reserve of nutrients pays the upkeep of
    // living protoplasm, any surplus becomes new protoplasm, and an empty reserve means hunger.
    eatRate: 0.035,           // 1/s per unit thickness: digestion speed (a standard flake: ~1 min)
    foodYield: 4.0,           // protoplasm eventually grown per unit of food digested
    foodHalf: 0.5,            // saturation of digestion/swelling vs food density
    foodCapacity: 4.0,        // extra capacity on food (the body swells into a hub there)
    feedingFanDamp: 0.25,     // 0..1: a feeding body's fans grow less (it keeps reaching for more food)
    nutrientReserve: 0.25,    // nutrients kept per unit protoplasm before any surplus is grown
    growthRate: 0.08,         // 1/s, how fast surplus nutrients become new protoplasm
    upkeep: 0.0015,           // 1/s, nutrients burned per unit protoplasm (a full reserve: ~3 min)
    starveRate: 0.002,        // 1/s, protoplasm burned where the reserve is empty
    minMass: 150,             // immortal: a starving body never shrinks below this
    dormancyTime: 60,         // s of starvation before a body forms a dormant sclerotium
    wakeSmell: 1.5,           // sensed food smell (log units) that wakes a dormant body
    hungerFocus: 0.3,         // extra heading focus when hungry (directed search)
    hungerSpeed: 0.5,         // extra front speed when hungry
    immortal: true,           // never dies: starvation stops at minMass and turns into dormancy,
                              // crumbs are taken up and pieces crawl back instead of drying up,
                              // cut() severs (pushes protoplasm aside) instead of destroying it
    // food releases a wall-softening agent that the flow carries downstream (Kramar & Alim 2021):
    // tubes it reaches dilate and contract harder, so thick veins grow from food into the network
    agentRate: 1.5,           // 1/s, how fast protoplasm on food saturates with the agent
    agentTime: 20.0,          // s, lifetime of the agent
    agentSoft: 0.8,           // capacity gain at full concentration (softer walls hold more)
    agentTube: 1.5,           // tube-growth gain at full concentration
    agentPulse: 0.5,          // contraction-amplitude gain at full concentration
    attractRange: 40,         // cells, decay length of the diffusing attractant
    attractCoarse: 4,         // attractant grid is coarser by this factor
    attractThreshold: 0.1,    // sensed = ln(1 + A/threshold): smaller = smells from further
    attractCap: 8,
    attractSweeps: 4,
    scentTime: 60,            // s, decay time of a scent lure (addScent)

    // dangers. Harmful zones (fire, salt: addRepellent with a harm level) and spilled poison burn
    // protoplasm; critters (addCritter) hunt and graze on it. An immortal body is hurt down to
    // minMass at most - after that dangers can only drive it away.
    harmRate: 0.6,            // 1/s, fraction of protoplasm burned per second at harm 1 (fire)
    toxDiffusion: 0.6,        // coarse cells^2/s, how fast spilled poison spreads
    toxDecay: 0.03,           // 1/s, poison breakdown (half-life ~25 s)
    toxHarm: 0.06,            // 1/s, burn rate per unit of poison concentration
    toxRepel: 1.5,            // capacity * exp(-k * poison): the slime pulls back from poison

    // misc
    pokeDecay: 0.5,           // 1/s, decay of transient repellent from poke()
  };

  const RENDER_DEFAULTS = {
    background: [22, 19, 15],      // RGB; set transparent: true to leave non-organism pixels clear
    transparent: false,
    showSlime: true, slimeColor: [118, 106, 74], slimeAlpha: 0.3,
    showFood: true, foodColor: [226, 206, 160], foodShadow: [150, 128, 88],
    showWalls: true, wallColor: [66, 64, 60],
    thinColor: [255, 240, 140],    // thin, translucent sheet
    thickColor: [252, 186, 14],    // thick veins / leading rim
    thicknessRef: 0.8,             // thickness at which colour is ~2/3 toward thickColor
    edgeLow: 0.06, edgeHigh: 0.22, // soft iso-edge of the body outline (thickness units)
    edgeNoise: 0.35,               // irregularity of the margin (finger-like undulations)
    smooth: 1,                     // binomial pre-filter passes (anti-aliases 1-cell veins)
    pulseShading: 0.45,            // brightness modulation by the current swelling/contraction (0 = off)
    lighting: 0.55,                // 0..1 wet, glossy height-field shading of veins and rim
    specular: 0.45,                // highlight strength
    lacework: 0.85,                // 0..1 perforation of the maturing sheet behind the front
    laceScale: 3.2,                // cells between perforations
    veinColor: [234, 146, 10],     // tint of vein structure (deeper orange-yellow)
    veinTint: 0.5,                 // 0..1 how strongly veins stand out from the sheet
    veinRelief: 0.6,               // height of veins in the lighting (tubular sheen inside the sheet)
    hungryColor: [218, 214, 158],  // a starving body turns pale
    crustColor: [176, 102, 34],    // a dormant sclerotium: orange-brown crust
    sugarColor: [250, 247, 236],   // sugar drops
    digestColor: [168, 122, 64],   // food darkens while it is being digested
    poisonColor: [124, 186, 52],   // spilled poison stains the agar
    bodyAlpha: 1.0,
  };

  // ------------------------------------------------------------------------------------------
  // utilities
  // ------------------------------------------------------------------------------------------
  const now = typeof performance !== 'undefined' && performance && typeof performance.now === 'function' ? () => performance.now() : () => Date.now();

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
  const FOOD_RATE = [1, 3]; // digestion speed by food kind: oat flake, sugar
  // critters, sizes in CELLS: speed /s, sense range, bite radius, protoplasm eaten /s, meal size
  // before resting, rest time (s), fear (transient repellent strength) and its radius
  const CRITTER_KINDS = {
    beetle: { speed: 6.5, sense: 22, bite: 2, eat: 12, appetite: 60, rest: 18, fear: 0.5, fearR: 4 },
    slug: { speed: 3, sense: 30, bite: 3.2, eat: 16, appetite: 110, rest: 26, fear: 0.6, fearR: 6 },
  };

  // ------------------------------------------------------------------------------------------
  // Procedural textures for rendering (tileable, generated once)
  // ------------------------------------------------------------------------------------------
  const TEX = 64;
  const TEXTURES = (() => {
    const st = { s: 0x5eed1e };
    const r = () => rngNext(st);
    // Worley F1 noise: distance to the nearest jittered feature point, ~0 at a feature, ~1 between
    const cells = 8, sp = TEX / cells, fx = new Float32Array(cells * cells), fy = new Float32Array(cells * cells);
    for (let k = 0; k < cells * cells; k++) { fx[k] = (0.05 + 0.9 * r()) * sp; fy[k] = (0.05 + 0.9 * r()) * sp; }
    // Voronoi edge distance (F2 - F1): ~0 on the cell walls, large in cell interiors. Material is kept
    // near the walls, so increasing perforation opens polygonal holes separated by a net of strands.
    const worley = new Float32Array(TEX * TEX);
    for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
      const cx = Math.floor(x / sp), cy = Math.floor(y / sp);
      let f1 = 1e9, f2 = 1e9;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const gx = (cx + dx + cells) % cells, gy = (cy + dy + cells) % cells;
        const px = (cx + dx) * sp + fx[gy * cells + gx], py = (cy + dy) * sp + fy[gy * cells + gx];
        const dd = Math.hypot(px - x, py - y);
        if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
      }
      worley[y * TEX + x] = Math.min(1, (f2 - f1) / (sp * 0.9));
    }
    // smooth value noise (two octaves) in [0,1]
    const fine = new Float32Array(TEX * TEX), g = new Float32Array(16 * 16), g2 = new Float32Array(32 * 32);
    for (let k = 0; k < g.length; k++) g[k] = r();
    for (let k = 0; k < g2.length; k++) g2[k] = r();
    const vn = (grid, n, x, y) => {
      const s2 = TEX / n, X = x / s2, Y = y / s2, ix = Math.floor(X), iy = Math.floor(Y), tx = X - ix, ty = Y - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = grid[(iy % n) * n + (ix % n)], b = grid[(iy % n) * n + ((ix + 1) % n)], c = grid[((iy + 1) % n) * n + (ix % n)], d = grid[((iy + 1) % n) * n + ((ix + 1) % n)];
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
    for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) fine[y * TEX + x] = 0.65 * vn(g, 16, x, y) + 0.35 * vn(g2, 32, x, y);
    return { worley, fine };
  })();

  function texSample(tex, u, v) { // bilinear, wrapping, u/v in texels
    const x = u - Math.floor(u / TEX) * TEX, y = v - Math.floor(v / TEX) * TEX;
    const ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, ix1 = (ix + 1) & (TEX - 1), iy1 = (iy + 1) & (TEX - 1);
    const a = tex[iy * TEX + ix], b = tex[iy * TEX + ix1], c = tex[iy1 * TEX + ix], d = tex[iy1 * TEX + ix1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }

  // 256-entry thickness -> [r, g, b, alphaFactor] ramp
  const _lutCache = { key: '', lut: null };
  function colorLut(o) {
    const key = o.thinColor.join() + '|' + o.thickColor.join() + '|' + o.thicknessRef;
    if (_lutCache.key === key) return _lutCache.lut;
    const lut = new Float32Array(256 * 4), vmax = 4 * o.thicknessRef;
    for (let l = 0; l < 256; l++) {
      const v = (l / 255) * vmax, t = 1 - Math.exp(-v / o.thicknessRef);
      lut[l * 4] = o.thinColor[0] + (o.thickColor[0] - o.thinColor[0]) * t;
      lut[l * 4 + 1] = o.thinColor[1] + (o.thickColor[1] - o.thinColor[1]) * t;
      lut[l * 4 + 2] = o.thinColor[2] + (o.thickColor[2] - o.thinColor[2]) * t;
      lut[l * 4 + 3] = 0.5 + 0.5 * t; // thin sheet is translucent
    }
    _lutCache.key = key; _lutCache.lut = lut;
    return lut;
  }

  // The pixel shader. F holds grid-resolution fields prepared by SlimeMold#_renderPrep (or taken
  // from a snapshot): W, H, V (smoothed thickness), gX/gY (its gradient), pulse, perf (perforation),
  // food, S (slime), wall, mask (per-cell layer bits).
  function renderFields(F, target, o) {
    const tw = target.width, th = target.height, d = target.data;
    const W = F.W, H = F.H, V = F.V, gX = F.gX, gY = F.gY, pulse = F.pulse, perf = F.perf, food = F.food, S = F.S, wall = F.wall, mask = F.mask;
    const tube = F.tube, sat = F.sat, dz = F.dz, fkind = F.foodKind;
    const vc = o.veinColor || [234, 146, 10], vTint = tube ? o.veinTint || 0 : 0, hc = o.hungryColor || [218, 214, 158], cc = o.crustColor || [176, 102, 34];
    const sgc = o.sugarColor || [250, 247, 236], dgc = o.digestColor || [168, 122, 64];
    const sx = W / tw, sy = H / th;
    const bg = o.background, sl = o.slimeColor, fc = o.foodColor, fsh = o.foodShadow, wc = o.wallColor;
    const e0 = o.edgeLow, e1 = o.edgeHigh, slA = o.showSlime ? o.slimeAlpha : 0, bodyA = o.bodyAlpha;
    const transparent = o.transparent, ps = pulse ? o.pulseShading : 0, edgeN = o.edgeNoise;
    const lut = colorLut(o), lutScale = 255 / (4 * o.thicknessRef);
    const lit = o.lighting, spec = o.specular, lace = o.lacework, laceTex = TEX / (8 * o.laceScale), fineTex = TEX / 24;
    const WOR = TEXTURES.worley, FINE = TEXTURES.fine;
    // light from the upper left; flat surfaces keep their base colour
    const Lx = -0.45, Ly = -0.6, Lz = 0.66, Ll = Math.hypot(Lx, Ly, Lz), lx = Lx / Ll, ly = Ly / Ll, lz = Lz / Ll;
    let hx = lx, hy = ly, hz = lz + 1; const hl = Math.hypot(hx, hy, hz); hx /= hl; hy /= hl; hz /= hl;
    const flatSpec = Math.pow(hz, 32), nScale = 1.3;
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
        if (m & 4) { // oat flake: irregular outline, grainy surface, darker rim
          const f = food[i00] * w00 + food[i10] * w10 + food[i01] * w01 + food[i11] * w11;
          if (f > 0.05) {
            const nz = texSample(FINE, gx * fineTex * 3, gy * fineTex * 3);
            let t = (f - 0.1 - 0.12 * (nz - 0.5)) * 4; t = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
            if (t > 0) {
              const rim = Math.max(0, 1 - (f - 0.1) * 2.2), sugar = fkind && fkind[i00] === 1;
              const grain = sugar ? 0.97 + 0.06 * nz : 0.86 + 0.28 * nz;
              const c0 = sugar ? sgc : fc;
              let cr = (c0[0] + (fsh[0] - c0[0]) * rim * (sugar ? 0.4 : 1)) * grain, cg = (c0[1] + (fsh[1] - c0[1]) * rim * (sugar ? 0.4 : 1)) * grain, cb = (c0[2] + (fsh[2] - c0[2]) * rim * (sugar ? 0.4 : 1)) * grain;
              // covered food darkens as it is digested
              const vv = V[i00] * w00 + V[i10] * w10 + V[i01] * w01 + V[i11] * w11;
              if (vv > 0.05) { const dg = Math.min(1, vv * 1.4) * 0.65; cr += (dgc[0] - cr) * dg; cg += (dgc[1] - cg) * dg; cb += (dgc[2] - cb) * dg; }
              r += (cr - r) * t; g += (cg - g) * t; b += (cb - b) * t; alpha += (1 - alpha) * t;
            }
          }
        }
        if (m & 8) {
          const v = V[i00] * w00 + V[i10] * w10 + V[i01] * w01 + V[i11] * w11;
          // margin irregularity (fine undulations of the advancing edge)
          const en = edgeN ? 1 + edgeN * (texSample(FINE, gx * fineTex * 2, gy * fineTex * 2) - 0.5) : 1;
          const a0 = e0 * en, a1 = e1 * en;
          if (v > a0) {
            let a = (v - a0) / (a1 - a0); a = a >= 1 ? 1 : a * a * (3 - 2 * a);
            const dorm = dz ? dz[i00] * w00 + dz[i10] * w10 + dz[i01] * w01 + dz[i11] * w11 : 0;
            // lacework: the maturing sheet behind the rim is perforated (holes fixed to the ground)
            if (lace > 0 && dorm < 0.9) {
              const pf = (perf[i00] * w00 + perf[i10] * w10 + perf[i01] * w01 + perf[i11] * w11) * (1 - dorm);
              if (pf > 0.02) {
                // wobble the lookup a little so strands are not perfectly straight
                const wob = texSample(FINE, gx * fineTex * 4, gy * fineTex * 4) - 0.5;
                const wv = texSample(WOR, gx * laceTex + 6 * wob, gy * laceTex - 6 * wob);
                const open = 1 - pf * lace;                    // 1 = solid sheet, 0 = fully opened
                let hole = (wv - (0.08 + 0.9 * open)) * 8;     // strands survive near the cell walls
                hole = hole <= 0 ? 0 : hole >= 1 ? 1 : hole;
                a *= 1 - 0.92 * hole;
              }
            }
            let li = (v * lutScale) | 0; if (li > 255) li = 255;
            const l4 = li * 4;
            let cr = lut[l4], cg = lut[l4 + 1], cb = lut[l4 + 2];
            // veins: deeper orange cords running through the sheet
            if (vTint > 0) {
              const tb = tube[i00] * w00 + tube[i10] * w10 + tube[i01] * w01 + tube[i11] * w11;
              if (tb > 0.04) { const t = Math.min(1, tb * 0.55) * vTint; cr += (vc[0] - cr) * t; cg += (vc[1] - cg) * t; cb += (vc[2] - cb) * t; }
            }
            // nutrition: a starving body pales; a dormant one turns into an orange-brown crust
            if (sat) {
              const sv = sat[i00] * w00 + sat[i10] * w10 + sat[i01] * w01 + sat[i11] * w11;
              const hu = (sv >= 1 ? 0 : 1 - sv) * 0.55 * (1 - dorm);
              if (hu > 0.01) { cr += (hc[0] - cr) * hu; cg += (hc[1] - cg) * hu; cb += (hc[2] - cb) * hu; }
            }
            if (dorm > 0.01) {
              const wv = texSample(WOR, gx * laceTex * 1.6, gy * laceTex * 1.6);
              const crack = (wv < 0.12 ? (0.12 - wv) * 8 : 0) * 0.45;
              const t = dorm * 0.85;
              cr += (cc[0] - cr) * t; cg += (cc[1] - cg) * t; cb += (cc[2] - cb) * t;
              const k2 = 1 - crack * dorm; cr *= k2; cg *= k2; cb *= k2;
            }
            let shade = 1, hi = 0;
            if (lit > 0) {
              const nxv = -nScale * (gX[i00] * w00 + gX[i10] * w10 + gX[i01] * w01 + gX[i11] * w11);
              const nyv = -nScale * (gY[i00] * w00 + gY[i10] * w10 + gY[i01] * w01 + gY[i11] * w11);
              const il = 1 / Math.sqrt(nxv * nxv + nyv * nyv + 1);
              const ndl = (nxv * lx + nyv * ly + lz) * il, ndh = (nxv * hx + nyv * hy + hz) * il;
              let dl = (ndl > 0 ? ndl : 0) / lz; if (dl < 0.6) dl = 0.6 + (dl - 0.6) * 0.4; // soft shadow side
              shade = 1 + lit * (dl - 1);
              if (ndh > 0) { let sp = ndh * ndh; sp *= sp; sp *= sp; sp *= sp; sp *= sp; hi = spec * (1 - 0.85 * dorm) * (sp > flatSpec ? sp - flatSpec : 0); } // ndh^32
            }
            if (ps) shade *= 1 + ps * (pulse[i00] * w00 + pulse[i10] * w10 + pulse[i01] * w01 + pulse[i11] * w11);
            cr = cr * shade + 255 * hi; cg = cg * shade + 255 * hi; cb = cb * shade + 240 * hi;
            a *= bodyA * lut[l4 + 3];
            if (m & 4) { // food being digested shows through the translucent protoplasm
              const ff = food[i00] * w00 + food[i10] * w10 + food[i01] * w01 + food[i11] * w11;
              if (ff > 0.1) a *= 1 - 0.38 * Math.min(1, ff);
            }
            r += (cr - r) * a; g += (cg - g) * a; b += (cb - b) * a; alpha += (1 - alpha) * a;
          }
        }
        if (transparent && alpha < 1) { const ia = alpha > 1e-3 ? 1 / alpha : 0; r = (r - bg[0] * (1 - alpha)) * ia; g = (g - bg[1] * (1 - alpha)) * ia; b = (b - bg[2] * (1 - alpha)) * ia; }
        d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = transparent ? alpha * 255 : 255;
      }
    }
    return target;
  }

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
      this.P = F32(); this.Ps = F32(); this.Pprev = F32(); // pressure, its period average, previous step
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
      this.comp = new Int32Array(N).fill(-1); // body id
      this.wd = new Int32Array(N);    // network distance from the nearest pacemaker (fan edge / food)
      this.wc = F32(); this.ws = F32(); // cos/sin of each cell's phase offset in its body's wave
      this.omega = F32();             // intrinsic angular frequency of each cell's oscillator
      this.thinT = F32();             // how long a cell has been thinner than minThickness, s
      this.mode = F32();              // per-cell copy of its body's migration mode (0 crescent .. 1 lightning)
      this.pace = F32().fill(1);      // front-speed multiplier from the body's mode
      this.runF = F32();              // per-cell copy of its body's spontaneous-run flag
      this.X = F32();                 // amount of food-released softening agent (carried by the flow)
      this.nut = F32();               // nutrients carried by the protoplasm (protoplasm-equivalent units)
      this.dorm = F32();              // per-cell copy of its body's dormancy (0 active .. 1 sclerotium)
      this.starveT = F32();           // per-cell copy of its body's starvation time, s
      this.burn = new Uint8Array(N);  // 1 = may burn protoplasm when out of nutrients (above minMass)
      this.waveQ = new Int32Array(N);
      // environment
      this.wall = new Uint8Array(N);
      this.S = F32();                 // slime trail
      this.food = F32();
      this.foodKind = new Uint8Array(N); // 0 = oat flake, 1 = sugar (digests fast)
      this.Rp = F32(); this.Rt = F32(); this.R = F32(); // permanent, transient, total repellent
      this.harmZ = F32();             // permanent harm of fire / salt zones (x params.harmRate)
      this._harmVer = 0;
      // scratch
      this.tmpA = F32(); this.tmpB = F32(); this.tmpC = F32(); this.tmpD = F32(); this.tmpE = F32(); this.row = F32();
      this.stamp = new Int32Array(N); this.src = new Int32Array(N); this.touchedList = new Int32Array(N);
      this.fanQ = new Int32Array(N);
      this.lastTouch = new Int32Array(N).fill(-1000);
      this.nextLoopCheck = new Int32Array(N);
      this.isAP = new Uint8Array(N); this._apStep = -1e9; // articulation points (cached, see _openBigLoop)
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
      this.Ascent = new Float32Array(cw * ch); // attractant sources of scent lures
      this.Tx = new Float32Array(cw * ch); this.Tx2 = new Float32Array(cw * ch); // spilled poison
      this.txMemo = new Float32Array(N); this.txMemoV = new Int32Array(N); this._toxVer = 1; this._toxOn = false;
      this.coarseIdx = new Int32Array(N);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) this.coarseIdx[y * W + x] = ((y / cf) | 0) * cw + ((x / cf) | 0);
      // bilinear sampling of the coarse field at each fine cell, and a memo of the sensed value
      // that stays valid until the coarse field changes (see _attr)
      this.aBase = new Int32Array(N); this.aTx = new Float64Array(N); this.aTy = new Float64Array(N);
      for (let y = 0; y < H; y++) {
        const fy = Math.min(ch - 1.001, Math.max(0, (y + 0.5) / cf - 0.5)), iy = fy | 0;
        for (let x = 0; x < W; x++) {
          const fx = Math.min(cw - 1.001, Math.max(0, (x + 0.5) / cf - 0.5)), ix = fx | 0, i = y * W + x;
          this.aBase[i] = iy * cw + ix; this.aTx[i] = fx - ix; this.aTy[i] = fy - iy;
        }
      }
      this.aMemo = new Float32Array(N); this.aMemoV = new Int32Array(N); this._attrVer = 1;

      // update intervals in sub-steps, derived from simulated time so they don't depend on dt
      const iv = (sec) => Math.max(1, Math.round(sec / o.dt));
      this._iv = { fan: iv(1 / 15), expand: iv(1 / 15), polarity: iv(0.1), adapt: iv(0.1), env: iv(1 / 15), food: iv(1 / 6),
        transient: iv(2 / 15), slimeDecay: iv(4 / 15), attr: iv(1 / 15), tox: iv(1 / 15), critter: iv(1 / 15), touch: iv(0.5), loop: iv(1 / 3) };
      this.bodies = [];
      this.stats = { cgIters: 0, cgRes: 0, lost: 0, eaten: 0, born: 0, died: 0, grown: 0, burned: 0, upkeep: 0, hurt: 0, removed: 0 };
      this._bfsTag = 0; this._fbRef = 0; this._fbRefInv = 0;
      this._foodTotal = 0; this._attrDirty = 0; this._attrNonZero = false; this._wallsDirty = true;
      this._hasTransient = false;
      this._foods = new Map(); this._nextFoodId = 1;
      this._scents = new Map(); this._nextScentId = 1;
      this._repels = new Map(); this._nextRepId = 1;
      this._critters = new Map(); this._nextCritterId = 1;
      this._events = Object.create(null); this._queue = [];
      this._lastBodyCount = 0; this._wasAlive = false; this._bodyCause = null;
      this._perf = { stepMs: 0 }; // wall-clock cost per sub-step (not part of the simulation state)
      this.threaded = false;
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
          this.comp[i] = -1; this.wc[i] = 0; this.ws[i] = 0; this.omega[i] = 0;
          const ph = ph0 + (this.rand() - 0.5) * 0.6; this.zx[i] = Math.cos(ph); this.zy[i] = Math.sin(ph);
          this.V[i] = 0;
        }
        this.V[i] += v; this.Vs[i] = this.V[i]; this.P[i] = this.V[i]; this.Pprev[i] = this.V[i]; this.Ps[i] = this.V[i];
        this.nut[i] += v * this.p.nutrientReserve; // fresh protoplasm arrives well fed
      }
      this._rebuildActive();
      this._bodyCause = 'spawn';
      return mass;
    }

    /** Inject protoplasm into occupied cells within `radius` of (x,y). Returns the amount added. */
    addMass(x, y, amount, radius) {
      const rc = Math.max(1, (radius != null ? radius : 6 * this.cellSize) / this.cellSize);
      const cells = this._diskCells(x, y, rc, true).filter((i) => this.occ[i]);
      if (!cells.length || !(amount > 0)) return 0;
      const v = amount / cells.length;
      for (const i of cells) { this.V[i] += v; this.nut[i] += v * this.p.nutrientReserve; }
      return amount;
    }

    /**
     * Cut through the body inside a disk. Immortal (default): the blade severs - protoplasm is
     * pushed aside out of the cut, so every piece lives on. Mortal, or with {destroy: true}: the
     * protoplasm is destroyed. Returns the mass destroyed.
     */
    cut(x, y, radius, opts) {
      return this._cutCells(this._diskCells(x, y, Math.max(0.5, radius / this.cellSize), false), opts);
    }

    /** Same as cut() along a segment of the given width. */
    cutLine(x0, y0, x1, y1, width, opts) {
      return this._cutCells(this._segmentCells(x0, y0, x1, y1, (width || this.cellSize) / this.cellSize), opts);
    }

    _cutCells(cells, opts) {
      const destroy = opts && opts.destroy != null ? !!opts.destroy : !this.p.immortal;
      const occ = this.occ, mark = this._cutMark || (this._cutMark = new Uint8Array(this.N));
      let removed = 0, changed = false;
      for (const i of cells) mark[i] = 1;
      for (const i of cells) {
        if (!occ[i]) continue;
        if (destroy) { removed += this.V[i]; this.stats.removed += this.V[i]; this._clearNode(i); changed = true; continue; }
        const t = this._nearestOccupied(i, 6, mark); // push the protoplasm aside, out of the cut
        if (t < 0) continue;                          // nowhere to push it: the blade slides past
        this.V[t] += this.V[i]; this.nut[t] += this.nut[i]; this.X[t] += this.X[i];
        this._clearNode(i); changed = true;
      }
      for (const i of cells) mark[i] = 0;
      if (changed) { this._rebuildActive(); this._bodyCause = 'cut'; }
      return removed;
    }

    // ==========================================================================================
    // Public API — food
    // ==========================================================================================

    /**
     * Place a food item. Returns its id. opts: {radius, amount (richness, 1 = normal), roughness,
     * kind: 'oat' (default, a flat ragged flake) | 'sugar' (a glossy drop, digested 3x faster)}
     */
    addFood(x, y, opts) {
      opts = opts || {};
      const kind = opts.kind === 'sugar' ? 1 : 0;
      const radius = opts.radius != null ? opts.radius : 5 * this.cellSize;
      const rc = Math.max(0.75, radius / this.cellSize), amount = opts.amount != null ? opts.amount : 1;
      // an oat flake is flat and ragged: the outline radius wanders with angle (seeded harmonics)
      const ph = [this.rand() * 6.283, this.rand() * 6.283, this.rand() * 6.283, this.rand() * 6.283];
      const rough = opts.roughness != null ? opts.roughness : 0.22;
      const rOf = (a) => 1 + rough * (0.45 * Math.sin(2 * a + ph[0]) + 0.3 * Math.sin(3 * a + ph[1]) + 0.18 * Math.sin(5 * a + ph[2]) + 0.1 * Math.sin(7 * a + ph[3]));
      const cells0 = this._diskCells(x, y, rc * (1 + rough), true);
      const gx = x / this.cellSize - 0.5, gy = y / this.cellSize - 0.5, W = this.W;
      const cells = [];
      let total = 0;
      for (const i of cells0) {
        const dx = (i % W) - gx, dy = ((i / W) | 0) - gy, rr = rc * rOf(Math.atan2(dy, dx));
        const d2 = (dx * dx + dy * dy) / (rr * rr);
        if (d2 > 1 && cells0.length > 1) continue;
        const a = amount * Math.max(0.4, 1 - 0.3 * d2);
        this.food[i] += a; this.Asrc[this.coarseIdx[i]] += a; this._foodTotal += a; total += a;
        this.foodKind[i] = kind;
        cells.push(i);
      }
      if (!cells.length) return -1;
      const id = this._nextFoodId++;
      this._foods.set(id, { id, x, y, radius, kind, cells: Int32Array.from(cells), initial: total, remaining: total, reached: false });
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

    /** Permanent aversive zone (light, salt...). strength ~1 = strongly avoided. Returns its id. */
    addRepellent(x, y, opts) {
      opts = opts || {};
      const radius = opts.radius != null ? opts.radius : 30 * this.cellSize;
      const rc = Math.max(0.5, radius / this.cellSize);
      const st = opts.strength != null ? opts.strength : 1, hm = opts.harm > 0 ? opts.harm : 0;
      const gx = x / this.cellSize - 0.5, gy = y / this.cellSize - 0.5, W = this.W;
      const cells = this._diskCells(x, y, rc, false), vals = new Float32Array(cells.length), hvals = hm ? new Float32Array(cells.length) : null;
      for (let k = 0; k < cells.length; k++) {
        const i = cells[k], d2 = ((i % W) - gx) ** 2 + (((i / W) | 0) - gy) ** 2, fall = 1 - 0.5 * d2 / (rc * rc);
        const v = Math.fround(st * fall);
        vals[k] = v; this.Rp[i] += v; this.R[i] = this.Rp[i] + this.Rt[i];
        if (hvals) { const h = Math.fround(hm * fall); hvals[k] = h; this.harmZ[i] += h; }
      }
      const id = this._nextRepId++;
      this._repels.set(id, { id, x, y, radius, strength: st, harm: hm, kind: opts.kind || null, cells: Int32Array.from(cells), vals, hvals });
      if (hvals) this._harmVer++;
      return id;
    }

    /** Remove one permanent repellent zone. */
    removeRepellent(id) {
      const r = this._repels.get(id);
      if (!r) return false;
      for (let k = 0; k < r.cells.length; k++) {
        const i = r.cells[k];
        let v = this.Rp[i] - r.vals[k]; if (v < 1e-5) v = 0;
        this.Rp[i] = v; this.R[i] = v + this.Rt[i];
        if (r.hvals) { let h = this.harmZ[i] - r.hvals[k]; if (h < 1e-5) h = 0; this.harmZ[i] = h; }
      }
      if (r.hvals) this._harmVer++;
      this._repels.delete(id);
      return true;
    }

    getRepellents() { return Array.from(this._repels.values(), (r) => ({ id: r.id, x: r.x, y: r.y, radius: r.radius, strength: r.strength, harm: r.harm || 0, kind: r.kind || null })); }

    /** A scent lure: attracts like food but feeds nothing, and fades (params.scentTime). Returns its id. */
    addScent(x, y, opts) {
      opts = opts || {};
      const id = this._nextScentId++, st = opts.strength != null ? opts.strength : 3;
      this._scents.set(id, { id, x, y, radius: opts.radius != null ? opts.radius : 6 * this.cellSize, strength: st, s0: st, duration: opts.duration != null ? opts.duration : this.p.scentTime });
      this._paintScents(); this._attrDirty = 30;
      return id;
    }

    removeScent(id) {
      if (!this._scents.delete(id)) return false;
      this._paintScents(); this._attrDirty = 30;
      return true;
    }

    getScents() { return Array.from(this._scents.values(), (sc) => ({ id: sc.id, x: sc.x, y: sc.y, radius: sc.radius, strength: sc.strength, fraction: sc.strength / sc.s0 })); }

    // scents fade; their sources live on the coarse attractant grid
    _decayScents(dt) {
      if (!this._scents.size) return;
      for (const sc of this._scents.values()) {
        sc.strength *= Math.exp(-dt / sc.duration);
        if (sc.strength < 0.03 * sc.s0) { this._scents.delete(sc.id); this._emit('scentFaded', { id: sc.id, x: sc.x, y: sc.y }); }
      }
      this._paintScents();
    }

    _paintScents() {
      const A = this.Ascent, cw = this.cw, ch = this.ch, cf = this.cf, cs = this.cellSize;
      A.fill(0);
      for (const sc of this._scents.values()) {
        const cx = sc.x / (cs * cf) - 0.5, cy = sc.y / (cs * cf) - 0.5, r = Math.max(1, sc.radius / (cs * cf)), r2 = r * r;
        for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(ch - 1, Math.ceil(cy + r)); y++) {
          for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(cw - 1, Math.ceil(cx + r)); x++) {
            const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
            if (d2 <= r2) A[y * cw + x] += sc.strength * (1 - d2 / r2);
          }
        }
      }
    }

    /** Pipette nutrients straight into the protoplasm near (x, y) (wakes a dormant body). Returns the amount given. */
    feedAt(x, y, amount, radius) {
      const rc = Math.max(1, (radius != null ? radius : 5 * this.cellSize) / this.cellSize);
      const cells = this._diskCells(x, y, rc, true).filter((i) => this.occ[i]);
      if (!cells.length || !(amount > 0)) return 0;
      const a = amount / cells.length;
      for (const i of cells) this.nut[i] += a;
      return amount;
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

    clearRepellents() { this.Rp.fill(0); this.Rt.fill(0); this.R.fill(0); this.harmZ.fill(0); this._harmVer++; this._hasTransient = false; this._repels.clear(); }

    // ==========================================================================================
    // Public API — dangers & clearing
    // ==========================================================================================

    /** Spill poison: it spreads, breaks down (params.toxDecay), burns protoplasm and repels it. */
    addPoison(x, y, opts) {
      opts = opts || {};
      const amount = opts.amount != null ? opts.amount : 3, radius = opts.radius != null ? opts.radius : 6 * this.cellSize;
      const cw = this.cw, ch = this.ch, k = this.cellSize * this.cf, T = this.Tx, blk = this.Ablock;
      const cx = x / k - 0.5, cy = y / k - 0.5, r = Math.max(1, radius / k), r2 = r * r;
      for (let yy = Math.max(0, Math.floor(cy - r)); yy <= Math.min(ch - 1, Math.ceil(cy + r)); yy++) {
        for (let xx = Math.max(0, Math.floor(cx - r)); xx <= Math.min(cw - 1, Math.ceil(cx + r)); xx++) {
          const d2 = (xx - cx) * (xx - cx) + (yy - cy) * (yy - cy), c = yy * cw + xx;
          if (d2 <= r2 && !blk[c]) T[c] += amount * (1 - 0.6 * d2 / r2);
        }
      }
      this._toxOn = true; this._toxVer++;
    }

    clearPoison() { this.Tx.fill(0); this._toxOn = false; this._toxVer++; }

    /** Poison concentration at a world point (0 = none, ~1 = dangerous). */
    poisonAt(x, y) { const i = this._cellAt(x, y); return i >= 0 ? this._tox(i) : 0; }

    /** A critter that hunts and grazes on the slime: kind 'beetle' (fast, small bites) or 'slug'. Returns its id. */
    addCritter(x, y, opts) {
      opts = opts || {};
      const kind = CRITTER_KINDS[opts.kind] ? opts.kind : 'beetle', id = this._nextCritterId++;
      this._critters.set(id, { id, kind, x, y, dir: opts.angle != null ? opts.angle : this.rand() * Math.PI * 2, rest: 0, belly: 0, eaten: 0 });
      return id;
    }

    removeCritter(id) { return this._critters.delete(id); }
    clearCritters() { this._critters.clear(); }
    getCritters() { return Array.from(this._critters.values(), (c) => ({ id: c.id, kind: c.kind, x: c.x, y: c.y, angle: c.dir, resting: c.rest > 0, eaten: c.eaten })); }

    /** Remove protoplasm in a disk for good (ignores immortality - it's your hand). Returns mass removed. */
    removeSlime(x, y, radius) { return this.cut(x, y, radius, { destroy: true }); }

    /** Remove every bit of protoplasm. Returns mass removed. */
    clearSlime() {
      let removed = 0;
      for (let k = this.nActive - 1; k >= 0; k--) { const i = this.active[k]; if (this.occ[i]) { removed += this.V[i]; this._clearNode(i); } }
      this.stats.removed += removed;
      this._rebuildActive(); this.bodies = []; this._bodyCause = 'cut';
      return removed;
    }

    clearFood() { for (const id of Array.from(this._foods.keys())) this.removeFood(id); }
    clearScents() { if (!this._scents.size) return; this._scents.clear(); this._paintScents(); this._attrDirty = 30; }

    // ==========================================================================================
    // Public API — stepping & events
    // ==========================================================================================

    /** Advance the simulation by dt seconds (scaled by params.timeScale). Returns sub-steps run. */
    step(dt, budgetMs) {
      const p = this.p;
      this._acc += Math.max(0, dt || 0) * p.timeScale;
      let n = 0;
      // optional wall-clock budget (ms): run as many fixed sub-steps as fit, drop the rest. Speed
      // never changes the simulation itself, only how much of it gets computed per call.
      const budget = budgetMs > 0 ? budgetMs : 0, t0 = now();
      while (this._acc >= p.dt && n < p.maxSubsteps) {
        this._substep(); this._acc -= p.dt; n++;
        if (budget && now() - t0 > budget) break;
      }
      if (this._acc > p.dt) this._acc = p.dt; // drop backlog instead of spiralling
      if (n) { const ms = (now() - t0) / n, pf = this._perf; pf.stepMs = pf.stepMs ? 0.9 * pf.stepMs + 0.1 * ms : ms; }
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
      const k = cs / (v * this.p.streamFraction); // only the endoplasm core of a vein streams
      return { x: jx * k, y: jy * k };
    }

    totalMass() { let m = 0; for (let k = 0; k < this.nActive; k++) m += this.V[this.active[k]]; return m; }

    /** Nutrients currently held by the protoplasm (same units as mass). */
    totalNutrients() { let m = 0; for (let k = 0; k < this.nActive; k++) m += this.nut[this.active[k]]; return m; }

    getStats() {
      return {
        time: this.time, mass: this.totalMass(), cells: this.nActive, area: this.nActive * this.cellSize * this.cellSize,
        bodies: this.bodies.length, eaten: this.stats.eaten, foods: this._foods.size,
        nutrients: this.totalNutrients(), grown: this.stats.grown, burned: this.stats.burned, hurt: this.stats.hurt,
        critters: this._critters.size,
        stepMs: this._perf.stepMs, threaded: this.threaded,
      };
    }

    /** One entry per connected body (updated every 6 sub-steps). */
    getBodies() {
      const cs = this.cellSize;
      return this.bodies.map((b) => ({
        x: (b.cx + 0.5) * cs, y: (b.cy + 0.5) * cs, mass: b.mass, cells: b.cells, area: b.cells * cs * cs, heading: { x: b.hx, y: b.hy },
        feeding: b.feeding, mode: b.mode, period: b.omega ? (2 * Math.PI) / b.omega : this.p.period,
        nutrients: b.nutrients || 0, satiety: Math.min(1, b.satiety || 0), hunger: b.hunger || 0, dormant: b.dorm || 0,
        state: b.dorm > 0.5 ? 'dormant' : b.feeding > 0.3 ? 'stationary' : b.mode > 0.5 ? 'lightning' : 'crescent',
      }));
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
      return renderFields(this._renderPrep(o), target, o);
    }

    // Grid-resolution inputs of the pixel shader (also what a worker snapshot carries).
    _renderPrep(o) {
      const W = this.W, H = this.H, N = this.N;
      const V = o.smooth ? this._blurred(this.V, o.smooth | 0, 'v') : this.V;
      const food = o.showFood ? this._blurred(this.food, 1, 'f') : this.food;
      const R = this._rb || (this._rb = { gX: new Float32Array(N), gY: new Float32Array(N), perf: new Float32Array(N), mask: new Uint8Array(N) });
      const gX = R.gX, gY = R.gY, perf = R.perf, mask = R.mask, S = this.S, wall = this.wall;
      const slA = o.showSlime ? o.slimeAlpha : 0, e0 = o.edgeLow * (1 - 0.5 * (o.edgeNoise || 0));
      for (let i = 0; i < N; i++) {
        mask[i] = (o.showWalls && wall[i] ? 1 : 0) | (slA > 0 && S[i] > 0.01 ? 2 : 0) | (o.showFood && food[i] > 0.04 ? 4 : 0) | (V[i] > 0.5 * e0 ? 8 : 0);
      }
      // vein structure, nutrition and dormancy (averaged over occupied neighbours, so the margin
      // keeps the body's own values), then the height-field gradient and sheet perforation
      const bb = this._bbox(3);
      const tube = R.tube || (R.tube = new Float32Array(N)), sat = R.sat || (R.sat = new Float32Array(N)), dz = R.dz || (R.dz = new Float32Array(N));
      gX.fill(0); gY.fill(0); perf.fill(0); tube.fill(0); sat.fill(1); dz.fill(0);
      if (bb) {
        const C = this.C, Df = this.Df, occ = this.occ, fanD = this.p.fanDepth, Vr = this.V, nut = this.nut, dorm = this.dorm, ires = 1 / this.p.nutrientReserve;
        const relief = o.veinRelief || 0, yA = Math.max(1, bb.y0), yB = Math.min(H - 2, bb.y1), xA = Math.max(1, bb.x0), xB = Math.min(W - 2, bb.x1);
        for (let y = yA; y <= yB; y++) {
          const row = y * W;
          for (let x = xA; x <= xB; x++) {
            const i = row + x;
            let sw = 0, ss = 0, sd = 0, sc = 0;
            for (let dy = -W; dy <= W; dy += W) {
              for (let dx = -1; dx <= 1; dx++) {
                const j = i + dy + dx, c = C[j];
                sc += c;
                if (occ[j]) { const v = Vr[j]; let q = nut[j] * ires / (v > 0.05 ? v : 0.05); if (q > 1.5) q = 1.5; ss += q; sd += dorm[j]; sw++; }
              }
            }
            tube[i] = sc * (1 / 9);
            if (sw) { sat[i] = ss / sw; dz[i] = sd / sw; }
          }
        }
        for (let y = yA; y <= yB; y++) {
          const row = y * W;
          for (let x = xA; x <= xB; x++) {
            const i = row + x;
            gX[i] = 0.5 * (V[i + 1] - V[i - 1] + relief * (tube[i + 1] - tube[i - 1]));
            gY[i] = 0.5 * (V[i + W] - V[i - W] + relief * (tube[i + W] - tube[i - W]));
            if (occ[i]) {
              // sheet (not vein), away from the rim, not too thick -> perforated
              const sheet = 1 - Math.min(1, C[i] / 0.6), dd = Df[i], depth = dd >= fanD ? 1 : dd / fanD;
              const thin = Vr[i] < 0.5 ? 1 : Vr[i] > 1.6 ? 0 : (1.6 - Vr[i]) / 1.1;
              perf[i] = sheet * Math.sqrt(depth) * thin;
            }
          }
        }
      }
      return { W, H, cellSize: this.cellSize, V, gX, gY, perf, mask, food, S, wall, tube, sat, dz, foodKind: this.foodKind, pulse: this._pulseField(o.pulseShading) };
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
        bfsTag: this._bfsTag, apStep: this._apStep, bodies: this.bodies.map((b) => Object.assign({}, b)), lastBodyCount: this._lastBodyCount, wasAlive: this._wasAlive,
        foods: Array.from(this._foods.values(), (f) => ({ id: f.id, x: f.x, y: f.y, radius: f.radius, kind: f.kind, cells: encodeArray(f.cells), n: f.cells.length, initial: f.initial, remaining: f.remaining, reached: f.reached })),
        nextScentId: this._nextScentId, nextRepId: this._nextRepId, nextCritterId: this._nextCritterId, toxOn: this._toxOn,
        critters: Array.from(this._critters.values(), (c) => Object.assign({}, c)),
        scents: Array.from(this._scents.values(), (sc) => Object.assign({}, sc)),
        repels: Array.from(this._repels.values(), (r) => ({ id: r.id, x: r.x, y: r.y, radius: r.radius, strength: r.strength, harm: r.harm || 0, kind: r.kind || null, n: r.cells.length, cells: encodeArray(r.cells), vals: encodeArray(r.vals), hvals: r.hvals ? encodeArray(r.hvals) : null })),
        arrays,
      };
    }

    static fromJSON(obj) {
      if (typeof obj === 'string') obj = JSON.parse(obj);
      const sim = new SlimeMold(obj.params);
      sim._load(obj);
      return sim;
    }

    /** Same as toJSON(), as a Promise (also works for a threaded simulation). */
    requestState() { return Promise.resolve(this.toJSON()); }

    /** Release resources (stops the worker of a threaded simulation; no-op otherwise). */
    dispose() {}

    _load(obj) {
      const sim = this;
      for (const k of SlimeMold._STATE_ARRAYS) if (obj.arrays[k]) decodeInto(sim[k], obj.arrays[k]);
      sim.time = obj.time; sim.stepCount = obj.stepCount; sim._acc = obj.acc || 0; sim._rng.s = obj.rng;
      sim._fbRef = obj.fbRef; sim._fbRefInv = obj.fbRef > 1e-6 ? 1 / obj.fbRef : 0;
      sim._foodTotal = obj.foodTotal; sim.stats = Object.assign(sim.stats, obj.stats);
      sim._nextFoodId = obj.nextFoodId; sim._hasTransient = obj.hasTransient;
      sim._attrDirty = obj.attrDirty || 0; sim._attrNonZero = !!obj.attrNonZero; sim._bfsTag = obj.bfsTag || 0; sim._apStep = obj.apStep != null ? obj.apStep : -1e9;
      sim.bodies = (obj.bodies || []).map((b) => Object.assign({}, b));
      for (const f of obj.foods) {
        const cells = new Int32Array(f.n); decodeInto(cells, f.cells);
        sim._foods.set(f.id, { id: f.id, x: f.x, y: f.y, radius: f.radius, kind: f.kind || 0, cells, initial: f.initial, remaining: f.remaining, reached: f.reached });
      }
      sim._nextScentId = obj.nextScentId || 1; sim._nextRepId = obj.nextRepId || 1;
      for (const sc of obj.scents || []) sim._scents.set(sc.id, Object.assign({}, sc));
      for (const r of obj.repels || []) {
        const cells = new Int32Array(r.n), vals = new Float32Array(r.n); decodeInto(cells, r.cells); decodeInto(vals, r.vals);
        let hvals = null; if (r.hvals) { hvals = new Float32Array(r.n); decodeInto(hvals, r.hvals); }
        sim._repels.set(r.id, { id: r.id, x: r.x, y: r.y, radius: r.radius, strength: r.strength, harm: r.harm || 0, kind: r.kind || null, cells, vals, hvals });
      }
      sim._nextCritterId = obj.nextCritterId || 1; sim._toxOn = !!obj.toxOn; sim._toxVer++;
      for (const c of obj.critters || []) sim._critters.set(c.id, Object.assign({}, c));
      sim._wallsDirty = true;
      sim._rebuildActive();
      sim._lastBodyCount = obj.lastBodyCount != null ? obj.lastBodyCount : sim.bodies.length;
      sim._wasAlive = obj.wasAlive != null ? obj.wasAlive : sim.nActive > 0;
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
            const v = this.V[i], nu = this.nut[i]; let wsum = 0;
            this._bodyCause = 'cut';
            this._clearNode(i);
            for (let m = 0; m < 8; m++) { const j = i + off[m]; if (this.occ[j] && !this.wall[j]) wsum += NB_W[m]; }
            if (wsum > 0) { for (let m = 0; m < 8; m++) { const j = i + off[m]; if (this.occ[j] && !this.wall[j]) { const w = NB_W[m] / wsum; this.V[j] += v * w; this.nut[j] += nu * w; } } }
            else { const t = this._nearestOccupied(i, this.p.immortal ? 12 : 4); if (t >= 0) { this.V[t] += v; this.nut[t] += nu; } else this.stats.lost += v; }
          }
        } else if (this.wall[i]) { this.wall[i] = 0; changed = true; }
      }
      if (changed) { this._wallsDirty = true; this._attrDirty = 30; this._rebuildActive(); }
    }

    _clearFoodCell(i) {
      const f = this.food[i];
      if (f > 0) { this.food[i] = 0; this.Asrc[this.coarseIdx[i]] -= f; this._foodTotal -= f; }
      this.foodKind[i] = 0;
    }

    _foodInfo(f) {
      return { id: f.id, x: f.x, y: f.y, radius: f.radius, kind: f.kind === 1 ? 'sugar' : 'oat', initial: f.initial, remaining: f.remaining, fraction: f.initial > 0 ? f.remaining / f.initial : 0, reached: f.reached };
    }

    _emit(name, data) { this._queue.push(name, data); }

    _dispatch() {
      // body count changes / extinction
      if (this.bodies.length !== this._lastBodyCount) this._bodyEvent(false);
      const alive = this.nActive > 0;
      if (this._wasAlive && !alive) this._emit('extinct', {});
      this._wasAlive = alive;
      this._flushEvents();
    }

    // 'bodies' event when the number of separate bodies changed since the last body update
    _bodyEvent(withered) {
      const bc = this.bodies.length, prev = this._lastBodyCount, c = this._bodyCause;
      this._bodyCause = null;
      if (bc === prev) return;
      const reason = bc > prev ? (prev === 0 || c === 'spawn' ? 'spawned' : 'split') : withered || bc === 0 && c !== 'cut' ? 'withered' : c === 'cut' ? 'removed' : 'fused';
      this._emit('bodies', { count: bc, previous: prev, reason });
      this._lastBodyCount = bc;
    }

    _flushEvents() {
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
        if (touched && !f.reached) { f.reached = true; this._emit('foodReached', { id: f.id, x: f.x, y: f.y, kind: f.kind === 1 ? 'sugar' : 'oat' }); }
        if (rem <= 0.02 * f.initial) {
          for (let k = 0; k < cells.length; k++) this._clearFoodCell(cells[k]);
          this._foods.delete(f.id); this._attrDirty = 30;
          this._emit('foodEaten', { id: f.id, x: f.x, y: f.y, kind: f.kind === 1 ? 'sugar' : 'oat' });
        }
      }
    }

    // ==========================================================================================
    // internals — simulation step
    // ==========================================================================================
    _substep() {
      const dt = this.p.dt, sc = this.stepCount, iv = this._iv;
      if (this._hasTransient && sc % iv.transient === 0) this._decayTransient(iv.transient * dt);
      if (this._scents.size && sc % iv.attr === 0) this._decayScents(iv.attr * dt);
      if (this._toxOn && sc % iv.tox === 0) this._updateToxin(iv.tox * dt);
      if (this._critters.size && sc % iv.critter === 1) this._updateCritters(iv.critter * dt);
      this._updateAttractant();
      if (this.nActive) {
        this._updateOscillators(dt);
        if (sc % iv.fan === 0) { this._frontierDistance(); this._frontStrength(); }
        if (sc % iv.polarity === 0) { this._updatePolarity(iv.polarity * dt); this._updateWave(); }
        this._computeCapacity();
        this._computeConductance(dt);
        this._solvePressure();
        this._applyFluxes(dt);
        this._feed(dt);
        if (sc % iv.adapt === iv.adapt - 1) this._adapt(iv.adapt * dt);
        this._slime(dt);
        this._dissolve();
        if (sc % iv.expand === 0) this._expand(iv.expand * dt);
        this._rebuildActive(true);
      } else if (sc % iv.polarity === 0) {
        this._slime(dt); this.bodies = [];
      }
      if (sc % iv.food === 0) this._updateFoodItems();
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

    // local = true during stepping: the body can only have grown by one cell since the last scan
    _rebuildActive(local) {
      const occ = this.occ, act = this.active, W = this.W, H = this.H;
      const sb = local && this._bb ? this._bbox(2) : { x0: 0, y0: 0, x1: W - 1, y1: H - 1 };
      let n = 0, y0 = H, y1 = -1, x0 = W, x1 = -1;
      for (let y = sb.y0; y <= sb.y1; y++) {
        const o = y * W; let any = false;
        for (let x = sb.x0; x <= sb.x1; x++) if (occ[o + x]) { act[n++] = o + x; any = true; if (x < x0) x0 = x; if (x > x1) x1 = x; }
        if (any) { if (y < y0) y0 = y; y1 = y; }
      }
      this.nActive = n;
      this._bb = n ? { x0, y0, x1, y1 } : null;
    }

    // bounding box of the organism grown by m cells, clamped to the grid
    _bbox(m) {
      const b = this._bb;
      if (!b) return null;
      return { x0: Math.max(0, b.x0 - m), y0: Math.max(0, b.y0 - m), x1: Math.min(this.W - 1, b.x1 + m), y1: Math.min(this.H - 1, b.y1 + m) };
    }

    _clearNode(i) {
      this.occ[i] = 0; this.V[i] = 0; this.Vs[i] = 0; this.C[i] = 0; this.zx[i] = 0; this.zy[i] = 0; this.age[i] = 0;
      this.envF[i] = 0; this.P[i] = 0; this.Ps[i] = 0; this.Pprev[i] = 0; this.prog[i] = 0; this.jx[i] = 0; this.jy[i] = 0; this.jxA[i] = 0; this.jyA[i] = 0; this.qf[i] = 0;
      this.txx[i] = 0; this.tyy[i] = 0; this.txy[i] = 0;
      this.comp[i] = -1; this.wc[i] = 0; this.ws[i] = 0; this.omega[i] = 0; this.thinT[i] = 0; this.X[i] = 0;
      this.nut[i] = 0; this.dorm[i] = 0; this.starveT[i] = 0; this.burn[i] = 0;
    }

    // -------------------------------------------------------- attractant (screened Poisson, SOR)
    _updateAttractant() {
      const cw = this.cw, ch = this.ch, A = this.Ac, src = this.Asrc, blk = this.Ablock, cf = this.cf, asc = this.Ascent;
      if (this._wallsDirty) {
        blk.fill(0);
        const cnt = new Float32Array(cw * ch), tot = new Float32Array(cw * ch);
        for (let i = 0; i < this.N; i++) { const c = this.coarseIdx[i]; tot[c]++; if (this.wall[i]) cnt[c]++; }
        for (let c = 0; c < cw * ch; c++) blk[c] = cnt[c] > 0.5 * tot[c] ? 1 : 0;
        this._wallsDirty = false;
      }
      if (this._foodTotal <= 1e-6 && !this._attrNonZero && !this._scents.size) return;
      let sweeps = this.p.attractSweeps;
      if (this._attrDirty > 0) { sweeps *= 4; this._attrDirty--; } else if (this.stepCount % this._iv.attr) return;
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
              const sc = (src[c] > 0 ? src[c] : 0) + asc[c];
              const t = (sc + sum) / (k + n);
              A[c] += om * (t - A[c]);
              if (A[c] < 1e-6) A[c] = 0; else anyA = true;
            }
      this._attrNonZero = anyA;
      this._attrVer++; // the coarse field changed: memoised sensed values are stale
    }

    // Poison on the coarse grid: explicit diffusion (blocked by walls) and first-order breakdown.
    _updateToxin(dt) {
      const cw = this.cw, ch = this.ch, T = this.Tx, T2 = this.Tx2, blk = this.Ablock;
      const a = Math.min(0.24, this.p.toxDiffusion * dt), dec = Math.exp(-this.p.toxDecay * dt);
      let any = false;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const c = y * cw + x;
          if (blk[c]) { T2[c] = 0; continue; }
          const t = T[c];
          let lap = 0;
          if (x > 0 && !blk[c - 1]) lap += T[c - 1] - t;
          if (x < cw - 1 && !blk[c + 1]) lap += T[c + 1] - t;
          if (y > 0 && !blk[c - cw]) lap += T[c - cw] - t;
          if (y < ch - 1 && !blk[c + cw]) lap += T[c + cw] - t;
          let v = (t + a * lap) * dec;
          if (v < 2e-4) v = 0; else any = true;
          T2[c] = v;
        }
      }
      this.Tx = T2; this.Tx2 = T;
      this._toxOn = any; this._toxVer++;
    }

    // poison concentration at cell i (bilinear from the coarse grid, memoised per update)
    _tox(i) {
      if (!this._toxOn) return 0;
      const ver = this._toxVer;
      if (this.txMemoV[i] === ver) return this.txMemo[i];
      const T = this.Tx, c = this.aBase[i], tx = this.aTx[i], ty = this.aTy[i], cw = this.cw;
      const v = T[c] * (1 - tx) * (1 - ty) + T[c + 1] * tx * (1 - ty) + T[c + cw] * (1 - tx) * ty + T[c + cw + 1] * tx * ty;
      this.txMemo[i] = v; this.txMemoV[i] = ver;
      return v;
    }

    // Sensed attractant at cell i: ln(1 + A / threshold) of the coarse field, bilinearly
    // interpolated. Computed on demand (it is only ever read in and right around the organism)
    // and memoised until the next attractant sweep.
    _attr(i) {
      if (!this._attrNonZero) return 0;
      const ver = this._attrVer;
      if (this.aMemoV[i] === ver) return this.aMemo[i];
      const A = this.Ac, c = this.aBase[i], tx = this.aTx[i], ty = this.aTy[i], cw = this.cw;
      const a = A[c] * (1 - tx) * (1 - ty) + A[c + 1] * tx * (1 - ty) + A[c + cw] * (1 - tx) * ty + A[c + cw + 1] * tx * ty;
      let l = 0;
      if (a > 0) { l = Math.log(1 + a / this.p.attractThreshold); const cap = this.p.attractCap; if (l > cap) l = cap; }
      this.aMemo[i] = l; this.aMemoV[i] = ver;
      return this.aMemo[i];
    }

    // -------------------------------------------------------- oscillators (rhythm)
    _updateOscillators(dt) {
      const p = this.p, act = this.active, n = this.nActive, occ = this.occ, off = this.off8;
      const zx = this.zx, zy = this.zy, nzx = this.nzx, nzy = this.nzy, age = this.age, omega = this.omega;
      const comp = this.comp, wc = this.wc, ws = this.ws, bodies = this.bodies, nb = bodies.length;
      const lam = p.oscRelax, D = p.oscCoupling, K = p.waveCoupling * dt, w0 = (2 * Math.PI) / p.period;
      // each body's wave clock now
      if (!this._bcos || this._bcos.length < nb) { this._bcos = new Float64Array(Math.max(8, nb * 2)); this._bsin = new Float64Array(Math.max(8, nb * 2)); }
      const bc = this._bcos, bs = this._bsin;
      for (let b = 0; b < nb; b++) {
        const B = bodies[b];
        if (B.wave) { const a = B.phase + B.omega * (this.time - B.t); bc[b] = Math.cos(a); bs[b] = Math.sin(a); } else { bc[b] = 0; bs[b] = 0; }
      }
      for (let k = 0; k < n; k++) {
        const i = act[k];
        const x = zx[i], y = zy[i];
        let lx = 0, ly = 0;
        for (let m = 0; m < 8; m++) {
          const j = i + off[m];
          if (occ[j]) { const w = NB_W[m]; lx += w * (zx[j] - x); ly += w * (zy[j] - y); }
        }
        const w = omega[i] || w0; // newly spawned cells run at the base rhythm until the next wave update
        const th = w * dt, th2 = th * th;
        const ca = 1 - th2 * (0.5 - th2 * 0.041666667), sa = th * (1 - th2 * 0.166666667);
        const r2 = x * x + y * y, g = lam * (1 - r2) * dt;
        let ax = x * ca - y * sa + g * x + D * dt * lx;
        let ay = x * sa + y * ca + g * y + D * dt * ly;
        const b = comp[i];
        if (b >= 0 && b < nb && (wc[i] !== 0 || ws[i] !== 0)) {
          // pull toward the body's travelling wave: target = e^{i (clock + offset_i)}
          const tx = bc[b] * wc[i] - bs[b] * ws[i], ty = bs[b] * wc[i] + bc[b] * ws[i];
          ax += K * (tx - x); ay += K * (ty - y);
        }
        nzx[i] = ax; nzy[i] = ay;
      }
      for (let k = 0; k < n; k++) { const i = act[k]; zx[i] = nzx[i]; zy[i] = nzy[i]; age[i] += dt; }
    }

    // environmental quality (log-scale multiplier on capacity)
    _quality(i) {
      const p = this.p;
      let q = p.attractStrength * this._attr(i) - p.repelStrength * this.R[i] + p.substrateNoise * this.noise[i];
      if (this._toxOn) { const t = this._tox(i); if (t > 0) q -= p.toxRepel * (t < 2 ? t : 2); }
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

    // Pacemaker wave. Multi-source BFS from pacemakers (cells on a fresh fan edge, and food) gives
    // each cell its network distance d; a body's wave has wavelength lambda ~ its own front-to-rear
    // extent, so cell i should lag the pacemaker by 2*pi*d/lambda. Each body keeps a collective clock,
    // estimated by demodulating its oscillators, so the wave never jumps when the shape changes.
    _updateWave() {
      const p = this.p, act = this.active, n = this.nActive, occ = this.occ, off = this.off8;
      const wd = this.wd, Q = this.waveQ, Df = this.Df, food = this.food, comp = this.comp, bodies = this.bodies;
      const V = this.V, zx = this.zx, zy = this.zy, wc = this.wc, ws = this.ws, omega = this.omega;
      const R = this.R, nz2 = this.noise2, icap = 1 / p.attractCap;
      // seeds: fresh fan edges. Food is NOT a seed while a body has a fan: distant food hubs must keep
      // different phases, because the shuttle flow between them is what maintains their tubes.
      let head = 0, tail = 0;
      const nb = bodies.length;
      for (let b = 0; b < nb; b++) bodies[b].hasFan = false;
      for (let k = 0; k < n; k++) {
        const i = act[k];
        if (Df[i] === 0) { wd[i] = 0; Q[tail++] = i; bodies[comp[i]].hasFan = true; } else wd[i] = -1;
      }
      for (let k = 0; k < n; k++) { const i = act[k]; if (food[i] > 0.05 && !bodies[comp[i]].hasFan) { wd[i] = 0; Q[tail++] = i; } }
      while (head < tail) {
        const i = Q[head++], d = wd[i] + 1;
        for (let m = 0; m < 8; m++) { const j = i + off[m]; if (occ[j] && wd[j] < 0) { wd[j] = d; Q[tail++] = j; } }
      }
      for (let b = 0; b < nb; b++) { const B = bodies[b]; B.maxd = -1; B.sx = 0; B.sy = 0; }
      for (let k = 0; k < n; k++) { const i = act[k], B = bodies[comp[i]]; if (wd[i] > B.maxd) B.maxd = wd[i]; }
      const twoPi = 2 * Math.PI;
      // the phase offset depends only on (body, distance): tabulate cos/sin once per body
      let tsize = 0;
      for (let b = 0; b < nb; b++) { const B = bodies[b]; B.toff = tsize; if (B.maxd >= 0) tsize += B.maxd + 1; }
      if (!this._wtab || this._wtab.length < 2 * tsize) this._wtab = new Float64Array(Math.max(512, 3 * tsize));
      const tab = this._wtab;
      for (let b = 0; b < nb; b++) {
        const B = bodies[b];
        if (B.maxd < 0) continue;
        const den = p.waveLength * Math.max(p.waveMinLength, B.maxd);
        for (let d = 0; d <= B.maxd; d++) { const ph = (-twoPi * d) / den, t = 2 * (B.toff + d); tab[t] = Math.cos(ph); tab[t + 1] = Math.sin(ph); }
      }
      for (let k = 0; k < n; k++) {
        const i = act[k], B = bodies[comp[i]];
        if (B.maxd < 0) { wc[i] = 0; ws[i] = 0; continue; } // no pacemaker in this body: free running
        const d = wd[i];
        let c, sn;
        if (d >= 0) { const t = 2 * (B.toff + d); c = tab[t]; sn = tab[t + 1]; }
        else { const ph = (-twoPi * d) / (p.waveLength * Math.max(p.waveMinLength, B.maxd)); c = Math.cos(ph); sn = Math.sin(ph); }
        wc[i] = c; ws[i] = sn;
        const v = V[i];
        B.sx += v * (zx[i] * c + zy[i] * sn); B.sy += v * (zy[i] * c - zx[i] * sn); // z * e^{-i ph}
      }
      for (let b = 0; b < nb; b++) {
        const B = bodies[b];
        let f = 1 + p.periodSizeLog * Math.log(Math.max(1, B.cells) / p.periodRefCells);
        f = f < 0.6 ? 0.6 : f > 1.8 ? 1.8 : f;
        B.omega = twoPi / (p.period * f);
        B.phase = Math.atan2(B.sy, B.sx); B.t = this.time; B.wave = B.maxd >= 0 ? 1 : 0;
      }
      // intrinsic frequency per cell: body rhythm, faster near food, slower on repellent
      for (let k = 0; k < n; k++) {
        const i = act[k];
        omega[i] = bodies[comp[i]].omega * (1 + p.freqFront * this._fan(i) + p.freqAttract * this._attr(i) * icap - p.freqRepel * Math.min(1, R[i]) + p.freqNoise * nz2[i]);
      }
    }

    // 1 at a fresh edge, falling linearly to 0 at fanDepth cells inside
    _fan(i) { const d = this.Df[i]; return d >= this.p.fanDepth ? 0 : 1 - d / this.p.fanDepth; }

    // Box-blurred density of fan protoplasm: big, thick fans score high, small isolated tips low.
    _frontStrength() {
      const W = this.W, act = this.active, n = this.nActive, Vs = this.Vs;
      const src = this.tmpE, out = this.Fb, row = this.row, r = this.p.frontStrengthRadius | 0;
      const bb = this._bbox(r + 2);
      if (!bb) return;
      const { x0, y0, x1, y1 } = bb;
      // clear the previous footprint, then write fan mass of active cells
      const pb = this._fbBox || bb;
      for (let y = Math.min(pb.y0, y0); y <= Math.max(pb.y1, y1); y++) {
        const o = y * W, xa = Math.min(pb.x0, x0), xb = Math.max(pb.x1, x1);
        for (let x = xa; x <= xb; x++) { src[o + x] = 0; out[o + x] = 0; }
      }
      this._fbBox = bb;
      for (let k = 0; k < n; k++) { const i = act[k]; src[i] = Vs[i] * this._fan(i); }
      const norm = 1 / ((2 * r + 1) * (2 * r + 1));
      for (let y = y0; y <= y1; y++) {
        let acc = 0; const o = y * W;
        for (let x = x0 - r; x <= x1; x++) {
          if (x + r <= x1) acc += src[o + x + r];
          if (x - r - 1 >= x0) acc -= src[o + x - r - 1];
          if (x >= x0) row[o + x] = acc;
        }
      }
      for (let x = x0; x <= x1; x++) {
        let acc = 0;
        for (let y = y0 - r; y <= y1; y++) {
          if (y + r <= y1) acc += row[(y + r) * W + x];
          if (y - r - 1 >= y0) acc -= row[(y - r - 1) * W + x];
          if (y >= y0) out[y * W + x] = acc * norm;
        }
      }
      // reference = (smoothed) strongest front, so strength is relative and scale-free
      let mx = 0;
      for (let k = 0; k < n; k++) { const v = out[act[k]]; if (v > mx) mx = v; }
      this._fbRef = this._fbRef ? this._fbRef + (mx - this._fbRef) * 0.05 * this._iv.fan : mx;
      this._fbRefInv = this._fbRef > 1e-6 ? 1 / this._fbRef : 0;
    }

    // -------------------------------------------------------- polarity (per body heading)
    _updatePolarity(dtp) {
      const p = this.p, act = this.active, n = this.nActive, occ = this.occ, off = this.off8, W = this.W;
      const comp = this.comp, Q = this.fanQ, V = this.V, polX = this.polX, polY = this.polY, food = this.food, modeA = this.mode, runA = this.runF;
      const Nn = this.nut, dormA = this.dorm, starveA = this.starveT, burnA = this.burn, cs = this.cellSize;
      for (let k = 0; k < n; k++) comp[act[k]] = -1;
      const bodies = [];
      for (let k = 0; k < n; k++) {
        const s0 = act[k]; if (comp[s0] >= 0) continue;
        const id = bodies.length; let head = 0, tail = 0; Q[tail++] = s0; comp[s0] = id;
        let m = 0, mx = 0, my = 0, fm = 0, fx = 0, fy = 0, ux = 0, uy = 0, gx = 0, gy = 0, cnt = 0, onFood = 0, md = 0, rn = 0, edge = 0;
        let ns = 0, dsum = 0, tsum = 0;
        while (head < tail) {
          const i = Q[head++], x = i % W, y = (i / W) | 0, v = V[i], f = this._fan(i) * v;
          m += v; mx += v * x; my += v * y; fm += f; fx += f * x; fy += f * y; ux += polX[i]; uy += polY[i]; cnt++; md += modeA[i]; rn += runA[i]; if (this.Df[i] === 0) edge++;
          ns += Nn[i]; dsum += dormA[i]; tsum += starveA[i];
          if (food[i] > 0.02) onFood++;
          if (f > 0) { gx += f * (this._attr(i + 1) - this._attr(i - 1)); gy += f * (this._attr(i + W) - this._attr(i - W)); }
          for (let q = 0; q < 8; q++) { const j = i + off[q]; if (occ[j] && comp[j] < 0) { comp[j] = id; Q[tail++] = j; } }
        }
        const b = { mass: m, cx: mx / (m || 1), cy: my / (m || 1), cells: cnt, hx: 0, hy: 0, feeding: Math.min(1, onFood / p.feedingCells), mode: md / cnt, run: 0, edge,
          nutrients: ns, satiety: m > 0 ? ns / (p.nutrientReserve * m) : 0, hunger: 0, dorm: dsum / cnt, starveT: tsum / cnt, burn: 1 };
        b.hunger = b.satiety >= 1 ? 0 : 1 - b.satiety;
        // life cycle: a body whose reserve stays empty forms a dormant sclerotium; food (touched,
        // pipetted, or smelled strongly enough) wakes it up again
        if (dtp > 0) {
          const d0 = b.dorm;
          b.starveT = b.satiety < 0.02 ? b.starveT + dtp : Math.max(0, b.starveT - 4 * dtp);
          let wake = b.feeding > 0 || b.satiety > 0.08;
          if (!wake && d0 > 0) { let sm = 0; for (let q = 0; q < tail; q++) { const a = this._attr(Q[q]); if (a > sm) sm = a; } wake = sm > p.wakeSmell; }
          const target = wake ? 0 : b.starveT > p.dormancyTime || d0 > 0.5 ? 1 : 0;
          let d1 = d0 + (target - d0) * Math.min(1, dtp / (target > d0 ? 10 : 4));
          if (d1 < 0.005) d1 = 0; else if (d1 > 0.995) d1 = 1;
          b.dorm = d1;
          const ex = (b.cx + 0.5) * cs, ey = (b.cy + 0.5) * cs;
          if (d0 < 0.5 && d1 >= 0.5) this._emit('dormant', { x: ex, y: ey, mass: m });
          else if (d0 >= 0.5 && d1 < 0.5) this._emit('awake', { x: ex, y: ey, mass: m });
        }
        b.burn = !p.immortal || m > p.minMass ? 1 : 0;
        // migration mode: a strong food gradient or a spontaneous run pushes toward 'lightning'
        let grad = 0;
        if (fm > 1e-6) grad = Math.hypot(gx, gy) / fm;
        b.run = rn / cnt >= 0.5 ? 1 : 0;
        if (dtp > 0) {
          // spontaneous runs (run-and-tumble): start at lightningRunRate, last ~lightningRunTime
          if (b.feeding > 0.2) b.run = 0;
          else if (b.run) { if (this.rand() < dtp / p.lightningRunTime) b.run = 0; }
          else if (this.rand() < p.lightningRunRate * dtp) b.run = 1;
          const target = b.feeding > 0.2 ? 0 : grad > p.lightningGradient || b.run ? 1 : 0;
          b.mode += (target - b.mode) * Math.min(1, dtp / p.modeTime);
        }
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
      for (const b of bodies) {
        const relax = 1 - p.feedingSpread * b.feeding;
        // hunger focuses and speeds up the search; dormancy stops growth altogether
        b.P = Math.min(0.98, (p.polarity + p.lightningFocus * b.mode + p.hungerFocus * b.hunger) * relax);
        b.R = Math.min(0.9, (p.rearContraction + p.lightningRear * b.mode) * relax);
        b.pace = (1 + p.lightningSpeed * b.mode + p.hungerSpeed * b.hunger) * (1 - b.dorm);
      }
      // Fragments. Mortal: remnants that cannot sustain themselves (no food, no growing edge, small)
      // dry up. Immortal: nothing dies - crumbs are taken up by the nearest body and small pieces
      // crawl back toward the main body and fuse with it.
      let withered = false;
      if (bodies.length > 1) {
        let big = bodies[0];
        for (const b of bodies) if (b.cells > big.cells) big = b;
        let removed = false;
        if (p.immortal) {
          for (const b of bodies) {
            b.doomed = false;
            if (b === big || b.feeding > 0) continue;
            if (b.cells < p.minBodyCells) b.doomed = true;
            else if (b.cells < 0.3 * big.cells && b.dorm < 0.5) {
              const dx = big.cx - b.cx, dy = big.cy - b.cy, dl = Math.hypot(dx, dy) || 1;
              b.hx = dx / dl; b.hy = dy / dl; b.P = 0.95; b.R = 0.6; b.pace = Math.max(b.pace, 1.5); b.homing = true;
            }
          }
          for (let k = 0; k < n; k++) {
            const i = act[k];
            if (!occ[i] || !bodies[comp[i]].doomed) continue;
            const t = this._nearestOccupied(i, 16, null, comp[i]);
            if (t < 0) continue; // nobody near: the crumb stays (and may go dormant)
            V[t] += V[i]; Nn[t] += Nn[i]; this._clearNode(i); removed = true;
          }
        } else {
          const lim = Math.max(p.minBodyCells, 0.06 * big.cells);
          for (const b of bodies) b.doomed = b.feeding === 0 && b.cells < lim && (b.cells < p.minBodyCells || b.edge === 0);
          for (let k = 0; k < n; k++) {
            const i = act[k], b = bodies[comp[i]];
            if (!b.doomed) continue;
            const v = V[i], keep = b.cells < p.minBodyCells ? 0 : 0.8;  // tiny bits vanish at once
            const loss = v * (1 - keep);
            V[i] = v * keep; this.Vs[i] *= keep; Nn[i] *= keep;
            this.stats.lost += loss; this.stats.dried = (this.stats.dried || 0) + loss;
            if (V[i] < 0.5 * p.minThickness) { this.stats.lost += V[i]; this.stats.dried += V[i]; this._clearNode(i); removed = true; }
          }
          if (removed) withered = true;
        }
        if (removed) {
          let w = 0; const remap = new Int32Array(bodies.length);
          for (let b = 0; b < bodies.length; b++) {
            const B = bodies[b];
            let alive = false;
            if (B.doomed) for (let k = 0; k < n && !alive; k++) { const i = act[k]; if (occ[i] && comp[i] === b) alive = true; }
            else alive = true;
            if (alive) { remap[b] = w; bodies[w++] = B; } else remap[b] = -1;
          }
          bodies.length = w;
          for (let k = 0; k < n; k++) { const i = act[k]; if (occ[i]) comp[i] = remap[comp[i]]; }
          this._rebuildActive();
        }
      }
      const n2 = this.nActive;
      for (let k = 0; k < n2; k++) {
        const i = act[k], b = bodies[comp[i]];
        polX[i] = b.hx; polY[i] = b.hy;
        const dx = (i % W) - b.cx, dy = ((i / W) | 0) - b.cy, dl = Math.sqrt(dx * dx + dy * dy);
        const c = dl > 1e-6 ? (dx * b.hx + dy * b.hy) / dl : 0;
        const h = 0.5 + 0.5 * c;
        align[i] = (1 - b.P + b.P * h * h) * (1 - p.feedingFanDamp * b.feeding);
        rear[i] = c < 0 ? 1 + b.R * c : 1;
        modeA[i] = b.mode; this.pace[i] = b.pace; runA[i] = b.run;
        dormA[i] = b.dorm; starveA[i] = b.starveT; burnA[i] = b.burn;
      }
      this.bodies = bodies;
      this._bodyEvent(withered);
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
      const V = this.V, X = this.X, rear = this.rear, align = this.align, Df = this.Df;
      const a = p.oscAmplitude, Fb = this.Fb, fbi = this._fbRefInv, fc = p.frontCompetition, sexp = p.frontStrengthExp;
      const sc = p.sheetCapacity, fbon = p.frontBonus, tcap = p.tubeCapacity, fcap = p.foodCapacity, fhalf = p.foodHalf;
      const aSoft = p.agentSoft, aPulse = p.agentPulse, fanD = p.fanDepth, ifanD = 1 / fanD, dorm = this.dorm;
      // slowly varying factors (environment, staleness) are refreshed every 1/15 s
      const env = this.envF, stS = this.staleS, stT = this.staleT, refresh = this.stepCount % this._iv.env === 0;
      for (let k = 0; k < n; k++) {
        const i = act[k];
        let c = zx[i]; if (c > 1.2) c = 1.2; else if (c < -1.2) c = -1.2;
        if (refresh || env[i] === 0) {
          const s = S[i];
          env[i] = Math.exp(this._quality(i)); stS[i] = Math.exp(-p.slimeStaleness * s); stT[i] = Math.exp(-p.tubeStaleness * s);
        }
        let sig = Fb[i] * fbi; sig = sig >= 1 ? 1 : sexp === 2 ? sig * sig : Math.pow(sig, sexp);
        const d = Df[i], fan = d >= fanD ? 0 : 1 - d * ifanD;
        const ri = rear[i];
        const sheet = sc * (ri + fbon * fan * align[i] * (1 - fc + fc * sig)) * stS[i];
        let tube = tcap * C[i] * stT[i] * (0.5 + 0.5 * ri);
        const f = food[i], fd = f > 0 ? (fcap * f) / (f + fhalf) : 0;
        let amp = a * (1 - dorm[i]); // a dormant sclerotium stops pulsing
        const x = X[i];
        if (x > 0) { let ag = x / (V[i] + 1e-6); if (ag > 1) ag = 1; tube *= 1 + aSoft * ag; amp *= 1 + aPulse * ag; }
        kap[i] = (sheet + tube + fd) * env[i] * (1 - amp * c);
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
      this.cout = F(); this.clim = F(); this.cin = F(); this.cinx = F(); this.ciny = F(); this.cconc = F(); this.cnconc = F();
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
      const g0 = p.conductance * dt, kd = 0.5 * p.tubeConductance, gcap = p.conductanceCap * dt, kap = this.kappa;
      let ne = 0;
      for (let k = 0; k < n; k++) {
        const i = act[k], vi = Vs[i], ci = C[i], ki = kap[i];
        for (let f = 0; f < 4; f++) {
          const j = i + offF[f];
          if (!occ[j]) continue;
          const vm = 0.5 * (vi + Vs[j]);
          eA[ne] = i; eB[ne] = j; eKA[ne] = k; eKB[ne] = cmap[j]; eDir[ne] = f;
          let g = FW_W[f] * g0 * vm * vm * (1 + kd * (ci + C[j]));
          const lim = gcap * (ki < kap[j] ? ki : kap[j]);
          eG[ne] = g < lim ? g : lim;
          ne++;
        }
      }
      this.nEdges = ne;
    }

    _matvec(x, y) {
      const n = this.nActive, kap = this.ck, ne = this.nEdges, eKA = this.eKA, eKB = this.eKB, eG = this.eG;
      for (let k = 0; k < n; k++) y[k] = kap[k] * x[k];
      this._edgeApply(x, y, ne, eKA, eKB, eG);
    }

    _edgeApply(x, y, ne, eKA, eKB, eG) {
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
      const Pp = this.Pprev;
      for (let k = 0; k < n; k++) {
        const i = act[k], pi = P[i];
        x[k] = pi + (pi - Pp[i]); Pp[i] = pi; // extrapolate the smooth pressure oscillation
        bv[k] = V[i]; kap[k] = kappa[i]; diag[k] = kappa[i];
      }
      for (let e = 0; e < ne; e++) { const g = eG[e]; diag[eKA[e]] += g; diag[eKB[e]] += g; }
      for (let k = 0; k < n; k++) diag[k] = 1 / diag[k]; // Jacobi preconditioner (inverse diagonal)
      this._matvec(x, q);
      let bb = 0, rz = 0, rr = 0;
      for (let k = 0; k < n; k++) {
        const ri = bv[k] - q[k], zi = ri * diag[k];
        r[k] = ri; z[k] = zi; d[k] = 0; rz += ri * zi; bb += bv[k] * bv[k]; rr += ri * ri;
      }
      const tol2 = this.p.cgTol * this.p.cgTol * bb;
      let it = 0, beta = 0;
      const maxIt = this.p.cgMaxIter;
      while (rr > tol2 && it < maxIt) {
        // d = z + beta d, q = A d (node pass + edge pass) and d.Ad = sum kap d^2 + sum g (da - db)^2
        let dq = 0;
        for (let k = 0; k < n; k++) { const dk = z[k] + beta * d[k]; d[k] = dk; const qk = kap[k] * dk; q[k] = qk; dq += qk * dk; }
        for (let e = 0; e < ne; e++) {
          const a = eKA[e], b = eKB[e], dd = d[a] - d[b], t = eG[e] * dd;
          q[a] += t; q[b] -= t; dq += t * dd;
        }
        if (!(dq > 0)) break;
        const alpha = rz / dq; rr = 0; let rzn = 0;
        for (let k = 0; k < n; k++) {
          x[k] += alpha * d[k];
          const ri = r[k] - alpha * q[k];
          r[k] = ri; rr += ri * ri;
          const zi = ri * diag[k]; z[k] = zi; rzn += ri * zi;
        }
        beta = rzn / rz; rz = rzn;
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
      const X = this.X, conc = this.cconc, Nn = this.nut, cn = this.cnconc;
      for (let k = 0; k < n; k++) {
        const i = act[k], v = V[i];
        lim[k] = out[k] > v ? v / out[k] : 1;
        if (v > 1e-6) { const iv = 1 / v; conc[k] = X[i] * iv; cn[k] = Nn[i] * iv; } else { conc[k] = 0; cn[k] = 0; }
      }
      const hdt = 0.5 / dt;
      for (let e = 0; e < ne; e++) {
        let fl = eQ[e];
        if (fl === 0) continue;
        const a = eKA[e], b = eKB[e], i = eA[e], j = eB[e];
        let dx, dn;
        if (fl > 0) { fl *= lim[a]; inV[b] += fl; inZx[b] += fl * zx[i]; inZy[b] += fl * zy[i]; dx = fl * conc[a]; dn = fl * cn[a]; }
        else { fl *= lim[b]; inV[a] -= fl; inZx[a] -= fl * zx[j]; inZy[a] -= fl * zy[j]; dx = fl * conc[b]; dn = fl * cn[b]; }
        eQ[e] = fl;
        V[i] -= fl; V[j] += fl;
        X[i] -= dx; X[j] += dx;   // the agent and the nutrients ride with the protoplasm
        Nn[i] -= dn; Nn[j] += dn; // (upwind, conservative)
        const f = eDir[e], h = fl * hdt, hx = h * FW_DX[f], hy = h * FW_DY[f];
        jx[i] += hx; jy[i] += hy; jx[j] += hx; jy[j] += hy;
      }
      const adv = p.oscAdvection, tauS = dt / (0.5 * p.period), tauJ = dt / p.fluxAvgTime, xdec = Math.exp(-dt / p.agentTime);
      const jxA = this.jxA, jyA = this.jyA, txx = this.txx, tyy = this.tyy, txy = this.txy, Vs = this.Vs;
      for (let k = 0; k < n; k++) {
        const i = act[k];
        if (V[i] < 0) V[i] = 0;
        if (X[i] !== 0) { X[i] *= xdec; if (X[i] < 1e-5) X[i] = 0; }
        if (Nn[i] < 0) Nn[i] = 0;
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
    // Digestion & metabolism. Covered food is digested in proportion to the protoplasm on it and
    // becomes nutrients N (they then ride the streaming, see _applyFluxes). Every cell pays its
    // upkeep from N; with an empty reserve it burns protoplasm instead (never below the body's
    // floor when immortal); nutrients above the reserve are turned into new protoplasm.
    _feed(dt) {
      const p = this.p, act = this.active, n = this.nActive, V = this.V, food = this.food, Nn = this.nut, X = this.X;
      const dorm = this.dorm, burn = this.burn, kind = this.foodKind, st = this.stats;
      const res = p.nutrientReserve, gr = p.growthRate * dt, up = p.upkeep * dt, sr = p.starveRate * dt;
      const harmZ = this.harmZ, hr = p.harmRate * dt, toxOn = this._toxOn, th = p.toxHarm * dt;
      const half = p.foodHalf, eat = p.eatRate * dt, fy = p.foodYield, ag = p.agentRate * dt;
      for (let k = 0; k < n; k++) {
        const i = act[k];
        let v = V[i], nn = Nn[i];
        const f = food[i];
        if (f > 0) {
          const fs = f / (f + half);
          X[i] += ag * fs * (v - X[i]); // food saturates protoplasm with the softening agent
          let e = eat * FOOD_RATE[kind[i]] * v * fs;
          if (e >= f) { e = f; kind[i] = 0; }
          food[i] = f - e; this.Asrc[this.coarseIdx[i]] -= e; this._foodTotal -= e;
          nn += fy * e; st.eaten += e;
        }
        // dangers burn protoplasm (an immortal body only down to its floor; a sclerotium resists)
        if (burn[i]) {
          let h = harmZ[i] * hr;
          if (toxOn) { const t = this._tox(i); if (t > 0) h += th * (t < 1.5 ? t : 1.5); }
          if (h > 0) {
            h *= 1 - 0.8 * dorm[i]; if (h > 0.5) h = 0.5;
            const dv = v * h, dn = nn * h;
            v -= dv; nn -= dn; st.hurt += dv + dn;
          }
        }
        const a = 1 - dorm[i]; // a dormant sclerotium needs (almost) nothing
        if (a > 0) {
          const need = up * v * a;
          if (nn >= need) { nn -= need; st.upkeep += need; }
          else {
            st.upkeep += nn; nn = 0;
            if (burn[i]) { const b = sr * v * a; v -= b; st.burned += b; }
          }
          const sur = nn - res * v;
          if (sur > 0) { const g = sur * gr * a; nn -= g; v += g; st.grown += g; }
        }
        V[i] = v; Nn[i] = nn;
      }
    }

    // -------------------------------------------------------- critters
    // Each critter senses slime around it (12 directions x 3 ranges), heads for the thickest it can
    // find (or wanders), bites protoplasm under it, rests when full, and scares the slime: it
    // leaves a fading transient repellent around itself, so the plasmodium flinches away.
    _updateCritters(dt) {
      const cs = this.cellSize, V = this.V, occ = this.occ, burn = this.burn, wall = this.wall, Nn = this.nut, W = this.W, H = this.H;
      const Rt = this.Rt, Rp = this.Rp, R = this.R, st = this.stats;
      for (const c of this._critters.values()) {
        const K = CRITTER_KINDS[c.kind] || CRITTER_KINDS.beetle;
        if (c.rest > 0) c.rest -= dt;
        // steer
        let bestA = 0, bestS = 0;
        if (c.rest <= 0) {
          for (let k = 0; k < 12; k++) {
            const a = c.dir + (k / 12) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
            for (let r = 1; r <= 3; r++) {
              const d = (K.sense * r) / 3, i = this._cellAt(c.x + ca * d * cs, c.y + sa * d * cs);
              if (i < 0 || !occ[i]) continue;
              const sc = V[i] / (1 + 0.04 * d) * (k === 0 ? 1.15 : 1); // a slight preference for straight on
              if (sc > bestS) { bestS = sc; bestA = a; }
            }
          }
        }
        let turn = (this.rand() - 0.5) * 2.4 * Math.sqrt(dt);
        if (bestS > 0.05) { let dd = bestA - c.dir; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); turn = Math.max(-3 * dt, Math.min(3 * dt, dd)); }
        c.dir += turn;
        // move (slower while eating), turning away from walls and the plate edge
        const here = this._cellAt(c.x, c.y), onSlime = here >= 0 && occ[here] && c.rest <= 0;
        const step = K.speed * cs * dt * (onSlime ? 0.5 : 1);
        let moved = false;
        for (let tries = 0; tries < 5 && !moved; tries++) {
          const nx = c.x + Math.cos(c.dir) * step, ny = c.y + Math.sin(c.dir) * step, j = this._cellAt(nx, ny);
          if (j >= 0 && !wall[j] && nx > cs && ny > cs && nx < (W - 1) * cs && ny < (H - 1) * cs) { c.x = nx; c.y = ny; moved = true; }
          else c.dir += (this.rand() < 0.5 ? -1 : 1) * (0.8 + this.rand() * 1.6);
        }
        // bite: protoplasm under the mouth (never below an immortal body's floor)
        const gx = c.x / cs - 0.5, gy = c.y / cs - 0.5, br = K.bite, br2 = br * br;
        if (c.rest <= 0) {
          let want = K.eat * dt, tot = 0;
          const x0 = Math.max(1, Math.floor(gx - br)), x1 = Math.min(W - 2, Math.ceil(gx + br)), y0 = Math.max(1, Math.floor(gy - br)), y1 = Math.min(H - 2, Math.ceil(gy + br));
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (occ[i] && burn[i] && (x - gx) ** 2 + (y - gy) ** 2 <= br2) tot += V[i]; }
          if (tot > 1e-6) {
            const f = Math.min(0.5, want / tot);
            let ate = 0;
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
              const i = y * W + x;
              if (!occ[i] || !burn[i] || (x - gx) ** 2 + (y - gy) ** 2 > br2) continue;
              const dv = V[i] * f, dn = Nn[i] * f;
              V[i] -= dv; Nn[i] -= dn; ate += dv; st.hurt += dv + dn;
            }
            c.eaten += ate; c.belly += ate;
            if (c.belly >= K.appetite) { c.belly = 0; c.rest = K.rest; c.dir += Math.PI; }
          }
        }
        // fear: the slime flinches from the critter (transient repellent, fades at params.pokeDecay)
        const fr = K.fearR, fr2 = fr * fr;
        const x0 = Math.max(0, Math.floor(gx - fr)), x1 = Math.min(W - 1, Math.ceil(gx + fr)), y0 = Math.max(0, Math.floor(gy - fr)), y1 = Math.min(H - 1, Math.ceil(gy + fr));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const d2 = (x - gx) ** 2 + (y - gy) ** 2;
          if (d2 > fr2) continue;
          const i = y * W + x, v = K.fear * (1 - d2 / fr2);
          if (Rt[i] < v) { Rt[i] = v; R[i] = Rp[i] + v; }
        }
        this._hasTransient = true;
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
        if (this.X[i] > 0) { const ag = Math.min(1, this.X[i] / (this.V[i] + 1e-6)); target *= 1 + p.agentTube * ag; }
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
      if (this.stepCount % this._iv.slimeDecay === 0) {
        const d = 1 - this._iv.slimeDecay * dt * p.slimeDecay;
        for (let i = 0; i < this.N; i++) if (S[i] !== 0) S[i] = S[i] > 1e-4 ? S[i] * d : 0;
      }
    }

    // -------------------------------------------------------- retraction (topology preserving)
    _dissolve() {
      const p = this.p, act = this.active, n = this.nActive, V = this.V, occ = this.occ, off = this.off8, vmin = p.minThickness;
      const age = this.age, Vs = this.Vs, thinT = this.thinT, per = p.period, vlo = 0.4 * vmin;
      let loopChecks = p.loopChecksPerStep, bigN = 0;
      const dtStep = p.dt, isoCheck = this.stepCount % this._iv.polarity === 0; // isolated thick cells are rare
      const bigLoop = this._bigLoop || (this._bigLoop = new Int32Array(64));
      const k0 = n ? (this.stepCount * 7919) % n : 0; // rotate start so loop opening is spread out
      for (let kk = 0; kk < n; kk++) {
        const k = kk + k0 < n ? kk + k0 : kk + k0 - n;
        const i = act[k];
        if (!occ[i]) continue;
        const vi = V[i];
        const thin = vi < vlo || (age[i] >= per && Vs[i] < vmin);
        if (thin) thinT[i] += dtStep; else { thinT[i] = 0; if (!isoCheck) continue; }
        let wsum = 0;
        for (let m = 0; m < 8; m++) { const j = i + off[m]; if (occ[j]) wsum += NB_W[m]; }
        if (!thin && wsum >= 1.0) continue;
        // a cell whose removal would split the body is kept: veins retract from their tips.
        // Strands that are part of a loop may break (small loops: bounded BFS; big loops: Tarjan).
        // A thin, tube-less bridge that has starved for bridgeHold seconds snaps: the body splits.
        const starved = (thinT[i] > p.bridgeHold && this.C[i] < 0.2) || this.Rp[i] > p.lightFragment; // strong light / fire tears it
        if (!starved && wsum >= 1.0 && this._isBridge(i)) {
          if (loopChecks <= 0 || !this._removalKeepsConnected(i, p.loopCheckBudget)) {
            if (bigN < 64) bigLoop[bigN++] = i;
            continue;
          }
          loopChecks--;
        }
        const v = V[i], nu = this.nut[i];
        if (wsum > 0) {
          for (let m = 0; m < 8; m++) { const j = i + off[m]; if (occ[j]) { const w = NB_W[m] / wsum; V[j] += v * w; this.nut[j] += nu * w; } }
        } else {
          const t = this._nearestOccupied(i, p.immortal ? 8 : 3);
          if (t >= 0) { V[t] += v; this.nut[t] += nu; }
          else if (p.immortal) continue; // a lone speck stays (it may be taken up later)
          else this.stats.lost += v;
        }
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
        if (nw < 2.5 || nw === 6) continue; // 6 = all eight neighbours occupied: no frontier here
        for (let m = 0; m < 8; m++) {
          const j = i + off[m];
          if (occ[j] || wall[j]) continue;
          if (stamp[j] !== sid) {
            stamp[j] = sid; drive[j] = -1e9; src[j] = -1; list[nt++] = j;
            this.align[j] = this.align[i]; this.rear[j] = this.rear[i]; if (this.Fb[i] > this.Fb[j]) this.Fb[j] = this.Fb[i];
            const fj = this.food[j], fdj = fj > 0 ? (p.foodCapacity * fj) / (fj + p.foodHalf) : 0;
            barrier[j] = base / ((this._sheetCapacity(j, 1, p.slimeAvoid) + fdj) * Math.exp(this._quality(j)));
            if (sid - lastT[j] > this._iv.touch) prog[j] = 0;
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
        if (dr > 0) prog[j] += dt * p.frontSpeed * this.pace[src[j]] * (dr > sat ? 1 : dr / sat) * shape * (0.25 + 0.75 * sg) * this.align[src[j]] * (0.7 + 0.6 * this.rand());
        else { prog[j] -= dt; if (prog[j] < 0) prog[j] = 0; }
        if (prog[j] >= 1) {
          const s = src[j], V = this.V;
          const v = Math.min(p.seedThickness, V[s] - 0.6 * p.minThickness);
          if (v <= 0) { prog[j] = 0.9; continue; }
          const vs = V[s], dn = vs > 0 ? this.nut[s] * (v / vs) : 0;
          V[s] -= v; V[j] = v; this.Vs[j] = v; occ[j] = 1; this.C[j] = 0; this.age[j] = 0;
          this.nut[s] -= dn; this.nut[j] = dn; this.dorm[j] = this.dorm[s]; this.starveT[j] = this.starveT[s]; this.burn[j] = this.burn[s];
          this.zx[j] = this.zx[s]; this.zy[j] = this.zy[s]; P[j] = P[s]; this.Pprev[j] = this.Pprev[s]; this.Ps[j] = this.Ps[s]; this.Df[j] = 0; prog[j] = 0;
          this.polX[j] = this.polX[s]; this.polY[j] = this.polY[s]; this.align[j] = this.align[s]; this.rear[j] = this.rear[s];
          this.comp[j] = this.comp[s]; this.wc[j] = this.wc[s]; this.ws[j] = this.ws[s]; this.omega[j] = this.omega[s]; this.wd[j] = this.wd[s];
          this.mode[j] = this.mode[s]; this.pace[j] = this.pace[s]; this.runF[j] = this.runF[s];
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
      this.nextLoopCheck[i] = this.stepCount + this._iv.loop * (1 + 2 * this.rand()) | 0;
      return false;
    }

    // Big dead loops: open at most one non-articulation thin cell per step. The articulation pass
    // is rerun only when a thin candidate might be removable (it was not an articulation point at
    // the last pass, or is newer than it) or the verdicts are older than _iv.loop. Reusing an
    // "articulation point" verdict is safe: new cells can only make a cell removable, never the
    // reverse, and a cell that has become removable is simply opened a little later.
    _openBigLoop(cands, nc) {
      if (nc === 0) return;
      const V = this.V, occ = this.occ, vmin = this.p.minThickness, ap = this.isAP, sc = this.stepCount;
      let need = sc - this._apStep >= this._iv.loop;
      if (!need) {
        const born = (sc - this._apStep + 0.5) * this.p.dt, age = this.age;
        for (let c = 0; c < nc && !need; c++) {
          const i = cands[c];
          if (occ[i] && (this.Vs[i] < vmin || V[i] < 0.4 * vmin) && (!ap[i] || age[i] < born)) need = true;
        }
      }
      if (!need) return;
      this._articulationPoints(); this._apStep = sc;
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
      const v = V[best], nu = this.nut[best];
      for (let m = 0; m < 8; m++) { const j = best + off[m]; if (occ[j]) { const w = NB_W[m] / wsum; V[j] += v * w; this.nut[j] += nu * w; } }
      this._clearNode(best); this.stats.died++;
    }

    // Iterative Tarjan: isAP[i] = 1 if removing occupied cell i would disconnect its body.
    _articulationPoints() {
      const act = this.active, n = this.nActive, occ = this.occ, off = this.off8, N = this.N;
      if (!this.tDisc) {
        this.tDisc = new Int32Array(N); this.tLow = new Int32Array(N); this.tPar = new Int32Array(N);
        this.tNext = new Uint8Array(N); this.tKids = new Int32Array(N); this.tStack = new Int32Array(N);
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

    // nearest occupied cell within r (skipping cells flagged in `exclude`, or of body `notComp`)
    _nearestOccupied(i, r, exclude, notComp) {
      const W = this.W, x0 = i % W, y0 = (i / W) | 0; let best = -1, bd = 1e9;
      const useComp = notComp != null;
      for (let dy = -r; dy <= r; dy++) {
        const y = y0 + dy; if (y < 0 || y >= this.H) continue;
        for (let dx = -r; dx <= r; dx++) {
          const x = x0 + dx; if (x < 0 || x >= W || (dx === 0 && dy === 0)) continue;
          const j = y * W + x; if (!this.occ[j] || (exclude && exclude[j]) || (useComp && (this.comp[j] === notComp || this.comp[j] < 0))) continue;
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
    // Grid-resolution inputs of the GPU renderer, packed RGBA per cell:
    //   A = thickness, vein structure, swelling (pulse), lace openness  (only around the organism)
    //   B = food, food kind, slime trail, wall                          (whole plate)
    //   C = satiety x occ, dormancy x occ, occ, harm                    (around the organism / zones)
    // Satiety and dormancy are pre-multiplied by occupancy so the shader can divide the filtered
    // values (normalised convolution) and keep the body's own values right up to its edge.
    _glPrep(P, full) {
      const W = this.W, H = this.H, N = this.N;
      if (!P.A || P.A.length !== N * 4) { P.A = new Float32Array(N * 4); P.B = new Float32Array(N * 4); P.C = new Float32Array(N * 4); P.bb = null; full = true; }
      const A = P.A, B = P.B, Cc = P.C;
      const V = this.V, Vs = this.Vs, C = this.C, occ = this.occ, Df = this.Df, age = this.age, nut = this.nut, dorm = this.dorm, harm = this.harmZ;
      const fanD = this.p.fanDepth, half = 0.5 * this.p.period, ires = 1 / this.p.nutrientReserve;
      // A and C: clear what was written last frame, then write the region around the organism
      const prev = P.bb, bb = this._bbox(2);
      if (prev) for (let y = prev.y0; y <= prev.y1; y++) { const a = (y * W + prev.x0) * 4, b = (y * W + prev.x1 + 1) * 4; A.fill(0, a, b); Cc.fill(0, a, b); }
      if (bb) {
        for (let y = bb.y0; y <= bb.y1; y++) {
          for (let x = bb.x0, i = y * W + bb.x0; x <= bb.x1; x++, i++) {
            if (!occ[i]) continue;
            const v = V[i], k = i * 4;
            let pz = 0;
            if (age[i] >= half) { pz = ((v - Vs[i]) / (Vs[i] + 0.1)) * 1.6; pz = pz > 1 ? 1 : pz < -1 ? -1 : pz; }
            const sheet = 1 - Math.min(1, C[i] / 0.6), dd = Df[i], depth = dd >= fanD ? 1 : dd / fanD;
            const thin = v < 0.5 ? 1 : v > 1.6 ? 0 : (1.6 - v) / 1.1;
            A[k] = v; A[k + 1] = C[i]; A[k + 2] = pz; A[k + 3] = sheet * Math.sqrt(depth) * thin;
            let q = nut[i] * ires / (v > 0.05 ? v : 0.05); if (q > 1.5) q = 1.5;
            Cc[k] = q; Cc[k + 1] = dorm[i]; Cc[k + 2] = 1;
          }
        }
      }
      P.bb = bb;
      // harm zones live outside the organism too
      if (full || P.harmVer !== this._harmVer) {
        for (let i = 0; i < N; i++) Cc[i * 4 + 3] = harm[i];
        P.harmVer = this._harmVer;
      } else if (bb) {
        for (let y = bb.y0; y <= bb.y1; y++) for (let i = y * W + bb.x0, e = y * W + bb.x1; i <= e; i++) Cc[i * 4 + 3] = harm[i];
        if (prev) for (let y = prev.y0; y <= prev.y1; y++) for (let i = y * W + prev.x0, e = y * W + prev.x1; i <= e; i++) Cc[i * 4 + 3] = harm[i];
      }
      if (full) {
        const food = this.food, kind = this.foodKind, S = this.S, wall = this.wall;
        for (let i = 0, k = 0; i < N; i++, k += 4) { B[k] = food[i]; B[k + 1] = kind[i]; B[k + 2] = S[i]; B[k + 3] = wall[i]; }
      }
      return P;
    }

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
    'prog', 'Df', 'Fb', 'polX', 'polY', 'align', 'rear', 'comp', 'wall', 'S', 'food', 'Rp', 'Rt', 'R', 'Ac', 'Asrc',
    'envF', 'staleS', 'staleT', 'lastTouch', 'nextLoopCheck', 'wd', 'wc', 'ws', 'omega', 'thinT', 'X', 'Pprev', 'mode', 'pace', 'runF', 'isAP',
    'nut', 'dorm', 'starveT', 'burn', 'foodKind', 'Ascent', 'harmZ', 'Tx'];
  SlimeMold.DEFAULTS = DEFAULTS;
  SlimeMold.RENDER_DEFAULTS = RENDER_DEFAULTS;

  // ==========================================================================================
  // Threaded mode. SlimeMold.threaded(options) runs the sub-steps in a Web Worker; the object you
  // get back is a MIRROR: a normal SlimeMold whose fields are refreshed from a snapshot the
  // worker sends once per frame. Drawing, queries, StreamParticles and events work unchanged on
  // the main thread while the simulation runs in parallel; mutations are forwarded to the worker.
  // The simulation itself is the same code with the same fixed sub-steps, so it behaves exactly
  // like a local one - it just gets a whole CPU core (that is what makes 25x speed possible).
  // ==========================================================================================
  const SNAP_F32 = ['V', 'Vs', 'C', 'age', 'zx', 'food', 'S', 'jx', 'jy', 'nut', 'dorm'];
  const SNAP_U8 = ['occ', 'Df', 'foodKind'];
  const FORWARDED = ['spawn', 'addMass', 'cut', 'cutLine', 'addFood', 'removeFood', 'addWallRect', 'removeWallRect',
    'addWallCircle', 'removeWallCircle', 'addWallLine', 'clearWalls', 'addRepellent', 'removeRepellent', 'poke', 'clearRepellents',
    'addScent', 'removeScent', 'feedAt', 'addPoison', 'clearPoison', 'addCritter', 'removeCritter', 'clearCritters',
    'clearSlime', 'removeSlime', 'clearFood', 'clearScents'];
  const WALL_CALLS = { addWallRect: 1, removeWallRect: 1, addWallCircle: 1, removeWallCircle: 1, addWallLine: 1, clearWalls: 1 };
  const REPEL_CALLS = { addRepellent: 1, removeRepellent: 1, poke: 1, clearRepellents: 1, addCritter: 1 };
  const ID_COUNTERS = { addFood: '_nextFoodId', addRepellent: '_nextRepId', addScent: '_nextScentId', addCritter: '_nextCritterId' }; // ids the mirror hands out
  const EVENT_NAMES = ['foodReached', 'foodEaten', 'bodies', 'extinct', 'dormant', 'awake', 'scentFaded'];
  const EMPTY_I32 = new Int32Array(0), EMPTY_F32 = new Float32Array(0);

  function snapBuffers(s) {
    const t = [s.active.buffer];
    for (const k of SNAP_F32) t.push(s[k].buffer);
    for (const k of SNAP_U8) t.push(s[k].buffer);
    return t;
  }

  // Runs inside the worker: hosts one simulation and serves the mirror protocol.
  function workerHost(scope) {
    let sim = null, debt = 0, want = false, dirty = true, scheduled = false, steps = 0, stepMs = 0;
    let wallVer = 0, sentWall = -1, repVer = 0, sentRep = -1, rTransient = false, toxSent = false;
    const events = [], pool = [];
    let kick;
    if (typeof MessageChannel !== 'undefined') {
      const ch = new MessageChannel(); // yields to incoming messages without setTimeout's 4 ms clamp
      ch.port1.onmessage = tick;
      if (ch.port1.unref) ch.port1.unref(); // Node: don't keep the process alive
      kick = () => ch.port2.postMessage(0);
    } else kick = () => setTimeout(tick, 0);
    const schedule = () => { if (!scheduled) { scheduled = true; kick(); } };

    scope.onmessage = (e) => {
      const m = e.data;
      if (m.t === 'init') {
        sim = m.state ? SlimeMold.fromJSON(m.state) : new SlimeMold(m.options);
        sim.p.timeScale = 1; // the mirror scales time; here one step(dt) call is one sub-step
        for (const name of EVENT_NAMES) sim.on(name, (d) => events.push(name, d));
        scope.postMessage({ t: 'ready' });
      } else if (!sim) {
        return;
      } else if (m.t === 'call') {
        if (m.id) sim[ID_COUNTERS[m.name]] = m.id; // ids are allocated by the mirror
        sim[m.name].apply(sim, m.args);
        dirty = true;
        if (WALL_CALLS[m.name]) wallVer++;
        if (REPEL_CALLS[m.name]) repVer++;
      } else if (m.t === 'param') {
        if (m.k !== 'timeScale') sim.p[m.k] = m.v;
      } else if (m.t === 'frame') {
        if (m.ret) pool.push(m.ret);
        // owe at most ~2 frames of simulated time: if this core can't keep up, the organism runs
        // slower than requested instead of lagging further and further behind the display
        debt = Math.min(debt + m.dt, Math.max(2 * m.dt, 2 * sim.p.dt));
        want = true;
      } else if (m.t === 'state') {
        scope.postMessage({ t: 'state', id: m.id, state: sim.toJSON() });
      }
      schedule();
    };

    function tick() {
      scheduled = false;
      if (!sim) return;
      const dt = sim.p.dt, t0 = now();
      let n = 0;
      while (debt >= dt) {
        sim.step(dt); debt -= dt; n++;
        if (now() - t0 > 8) break; // let new messages (and snapshot requests) in
      }
      if (n) { dirty = true; steps += n; const ms = (now() - t0) / n; stepMs = stepMs ? 0.9 * stepMs + 0.1 * ms : ms; }
      if (want && dirty) send();
      if (debt >= dt) schedule();
    }

    function send() {
      const N = sim.N, n = sim.nActive;
      let s = pool.pop();
      if (!s || s.V.length !== N) {
        s = { active: new Int32Array(N) };
        for (const k of SNAP_F32) s[k] = new Float32Array(N);
        for (const k of SNAP_U8) s[k] = new Uint8Array(N);
      }
      for (const k of SNAP_F32) s[k].set(sim[k]);
      for (const k of SNAP_U8) s[k].set(sim[k]);
      s.active.set(sim.active.subarray(0, n));
      const transfer = snapBuffers(s);
      let wall = null, R = null;
      if (wallVer !== sentWall) { wall = sim.wall.slice(); transfer.push(wall.buffer); sentWall = wallVer; }
      let harm = null;
      if (repVer !== sentRep) { harm = sim.harmZ.slice(); transfer.push(harm.buffer); }
      if (repVer !== sentRep || sim._hasTransient || rTransient) { R = sim.R.slice(); transfer.push(R.buffer); sentRep = repVer; rTransient = sim._hasTransient; }
      const foods = [];
      for (const f of sim._foods.values()) foods.push({ id: f.id, x: f.x, y: f.y, radius: f.radius, kind: f.kind, initial: f.initial, remaining: f.remaining, reached: f.reached });
      const scents = Array.from(sim._scents.values(), (sc) => Object.assign({}, sc));
      const repels = Array.from(sim._repels.values(), (r) => ({ id: r.id, x: r.x, y: r.y, radius: r.radius, strength: r.strength, harm: r.harm || 0, kind: r.kind || null }));
      const critters = Array.from(sim._critters.values(), (c) => Object.assign({}, c));
      let tox = null;
      if (sim._toxOn || toxSent) { tox = sim.Tx.slice(); transfer.push(tox.buffer); toxSent = sim._toxOn; }
      scope.postMessage({
        t: 'snap', s, nActive: n, bb: sim._bb, time: sim.time, stepCount: sim.stepCount, steps, stepMs,
        bodies: sim.bodies, stats: sim.stats, foods, scents, repels, critters, tox, toxOn: sim._toxOn, lastBodyCount: sim._lastBodyCount, wasAlive: sim._wasAlive,
        wall, R, harm, events: events.splice(0, events.length),
      }, transfer);
      steps = 0; want = false; dirty = false;
    }
  }

  class ThreadedSlimeMold extends SlimeMold {
    constructor(options, worker, state, url) {
      super(state ? state.params : options);
      const target = this.p;
      this._worker = worker; this._url = url || null;
      this.threaded = true; this._ready = false; this._local = false;
      this._log = []; this._state = state || null;
      this._snap = null; this._ret = null; this._asked = false; this._stepsSince = 0;
      this._reqs = new Map(); this._reqId = 0;
      // params stay live: writes are forwarded (timeScale is applied here, on the mirror)
      this.params = new Proxy(target, {
        set: (t, k, v) => { t[k] = v; if (k !== 'timeScale' && !this._local) this._send({ t: 'param', k, v }); return true; },
      });
      worker.onmessage = (e) => this._onMessage(e.data);
      worker.onerror = (e) => {
        if (this._ready) return;
        if (e && e.preventDefault) e.preventDefault();
        this._fallback();
      };
      // a worker that never answers (blocked by the page's security policy...) -> run locally
      this._timer = setTimeout(() => { if (!this._ready) this._fallback(); }, 4000);
      this._send({ t: 'init', options: state ? null : options, state: state || null });
    }

    _send(msg, transfer) {
      if (this._log) this._log.push(msg);
      try { this._worker.postMessage(msg, transfer || []); }
      catch (err) { if (!this._ready) this._fallback(); else throw err; }
    }

    _onMessage(m) {
      if (this._local) return;
      if (m.t === 'ready') {
        this._ready = true; this._log = null; this._state = null; clearTimeout(this._timer);
        if (this._url && typeof URL !== 'undefined') URL.revokeObjectURL(this._url);
      } else if (m.t === 'snap') {
        const old = this._snap;
        if (old) { // the previous one was never drawn: keep its events, step count and rare fields
          m.events = old.events.concat(m.events); m.steps += old.steps;
          if (!m.wall) m.wall = old.wall;
          if (!m.R) m.R = old.R;
          if (!m.tox) m.tox = old.tox;
          if (!m.harm) m.harm = old.harm;
          if (!this._ret) this._ret = old.s;
        }
        this._snap = m;
      } else if (m.t === 'state') {
        const r = this._reqs.get(m.id);
        if (r) { this._reqs.delete(m.id); r(m.state); }
      }
    }

    // apply the latest snapshot to the mirror's fields
    _pull() {
      const m = this._snap;
      if (!m) return;
      this._snap = null;
      const s = m.s;
      for (const k of SNAP_F32) this[k].set(s[k]);
      for (const k of SNAP_U8) this[k].set(s[k]);
      this.active.set(s.active.subarray(0, m.nActive));
      this.nActive = m.nActive; this._bb = m.bb;
      if (m.wall) this.wall.set(m.wall);
      if (m.R) this.R.set(m.R);
      if (m.harm) { this.harmZ.set(m.harm); this._harmVer++; }
      this.time = m.time; this.stepCount = m.stepCount; this.bodies = m.bodies;
      Object.assign(this.stats, m.stats);
      this._perf.stepMs = m.stepMs;
      this._foods = new Map(m.foods.map((f) => [f.id, Object.assign(f, { cells: EMPTY_I32 })]));
      this._scents = new Map(m.scents.map((sc) => [sc.id, sc]));
      this._repels = new Map(m.repels.map((r) => [r.id, Object.assign(r, { cells: EMPTY_I32, vals: EMPTY_F32 })]));
      this._critters = new Map(m.critters.map((c) => [c.id, c]));
      if (m.tox) { this.Tx.set(m.tox); this._toxVer++; }
      this._toxOn = m.toxOn;
      this._lastBodyCount = m.lastBodyCount; this._wasAlive = m.wasAlive;
      for (let k = 0; k < m.events.length; k++) this._queue.push(m.events[k]);
      this._stepsSince += m.steps;
      if (!this._ret) this._ret = s;
      this._asked = false;
    }

    // ask for the next snapshot, handing the last one's buffers back for reuse
    _frame(dt) {
      const ret = this._ret;
      this._ret = null;
      this._send({ t: 'frame', dt, ret }, ret ? snapBuffers(ret) : null);
      this._asked = true;
    }

    _fallback() {
      if (this._local) return;
      this._local = true; this.threaded = false; clearTimeout(this._timer);
      try { this._worker.terminate(); } catch (e) { /* already gone */ }
      if (this._url && typeof URL !== 'undefined') URL.revokeObjectURL(this._url);
      this.params = this.p;
      const log = this._log || [];
      this._log = null; this._snap = null; this._ret = null;
      if (this._state) this._load(this._state);
      this._state = null;
      // replay everything that was meant for the worker, in order
      for (const m of log) {
        if (m.t === 'call') { if (m.id) this[ID_COUNTERS[m.name]] = m.id; SlimeMold.prototype[m.name].apply(this, m.args); }
        else if (m.t === 'frame' && m.dt > 0) {
          const ts = this.p.timeScale; this.p.timeScale = 1;
          SlimeMold.prototype.step.call(this, m.dt);
          this.p.timeScale = ts;
        }
      }
    }

    step(dt, budgetMs) {
      if (this._local) return super.step(dt, budgetMs);
      this._pull();
      this._frame(Math.max(0, dt || 0) * this.p.timeScale);
      this._flushEvents();
      const n = this._stepsSince;
      this._stepsSince = 0;
      return n;
    }

    renderToImageData(target, opts) {
      if (!this._local) { this._pull(); if (!this._asked) this._frame(0); }
      return super.renderToImageData(target, opts);
    }

    toJSON() {
      if (this._local) return super.toJSON();
      throw new Error('SlimeMold: this simulation runs in a worker - use `await slime.requestState()` to save it');
    }

    requestState() {
      if (this._local) return Promise.resolve(super.toJSON());
      return new Promise((resolve) => {
        const id = ++this._reqId;
        this._reqs.set(id, resolve);
        this._send({ t: 'state', id });
      });
    }

    dispose() {
      clearTimeout(this._timer);
      if (!this._local) { try { this._worker.terminate(); } catch (e) { /* ignore */ } }
      this._local = true; this.threaded = false;
    }
  }
  for (const name of FORWARDED) {
    ThreadedSlimeMold.prototype[name] = function () {
      const args = Array.prototype.slice.call(arguments);
      if (this._local) return SlimeMold.prototype[name].apply(this, args);
      const msg = { t: 'call', name, args };
      let ret;
      const key = ID_COUNTERS[name];
      if (key) { msg.id = this[key]++; ret = msg.id; }
      else if (name === 'removeFood') ret = this._foods.has(args[0]);
      else if (name === 'removeRepellent') ret = this._repels.has(args[0]);
      else if (name === 'removeScent') ret = this._scents.has(args[0]);
      else if (name === 'removeCritter') ret = this._critters.has(args[0]);
      this._send(msg);
      return ret;
    };
  }

  /** Source code of a worker script that serves SlimeMold.threaded() (null if unavailable). */
  SlimeMold.workerSource = function () {
    const src = SlimeMold._factorySource;
    return src ? '(' + src + ')().SlimeMold.workerHost(self);\n' : null;
  };
  SlimeMold.workerHost = workerHost;
  SlimeMold.ThreadedSlimeMold = ThreadedSlimeMold;

  /**
   * Create a simulation that runs in a Web Worker when possible (browser), otherwise a normal
   * one. `options` may also be a saved state (toJSON object or string). opts.createWorker: your
   * own () => Worker (e.g. a bundler worker that calls SlimeMold.workerHost(self)).
   */
  SlimeMold.threaded = function (options, opts) {
    let state = null;
    if (typeof options === 'string') options = JSON.parse(options);
    if (options && options.format === 'slime-mold') state = options;
    let worker = null, url = null;
    try {
      if (opts && opts.createWorker) worker = opts.createWorker();
      else if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
        const src = SlimeMold.workerSource();
        if (src) { url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); worker = new Worker(url); }
      }
    } catch (e) { worker = null; }
    if (!worker) return state ? SlimeMold.fromJSON(state) : new SlimeMold(options);
    return new ThreadedSlimeMold(state ? null : options, worker, state, url);
  };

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


  // ==========================================================================================
  // GPU renderer (WebGL2). Same look as renderToImageData, but computed per SCREEN pixel: sharp
  // at any size or zoom, B-spline smooth outlines, per-pixel lighting, and almost free for the
  // CPU. SlimeMold.createRenderer(canvas) returns null where WebGL2 is not available.
  // ==========================================================================================
  const GL_VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

  const GL_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tA, tB, tC, tT;
uniform vec2 uGrid;
uniform vec4 uView;     // world x0, y0, width, height shown
uniform float uCell, uTime;
uniform vec4 uQ;        // lighting, lacework, bicubic, detail noise
uniform vec3 cBg, cSlime, cFood, cFoodSh, cSugar, cWall, cThin, cThick, cVein, cHungry, cCrust, cDigest, cTox;
uniform float uSlimeA, uThickRef, uEdge0, uEdge1, uEdgeN, uVeinTint, uRelief, uSpec, uLight, uLace, uLaceScale, uPulse, uBodyA;

float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), u.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int k = 0; k < 3; k++) { s += a * vn(p); p = p * 2.07 + 17.3; a *= 0.5; } return s / 0.875; }
float worley(vec2 p) { // F2 - F1: 0 on the cell walls, up to ~1 in the cell centres
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), r = g + h2(i + g) * 0.85 - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return clamp((sqrt(d2) - sqrt(d1)) / 0.7, 0.0, 1.0); }
vec4 cw(float v) { vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v, s = n * n * n;
  float x = s.x, y = s.y - 4.0 * s.x, z = s.z - 4.0 * s.y + 6.0 * s.x; return vec4(x, y, z, 6.0 - x - y - z) * (1.0 / 6.0); }
vec4 cubic(sampler2D t, vec2 uv) { // uniform cubic B-spline from 4 bilinear taps
  vec2 st = uv * uGrid - 0.5, f = fract(st); st -= f;
  vec4 xc = cw(f.x), yc = cw(f.y), c = st.xxyy + vec2(-0.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw), o = (c + vec4(xc.yw, yc.yw) / s) / uGrid.xxyy;
  vec4 s0 = texture(t, o.xz), s1 = texture(t, o.yz), s2 = texture(t, o.xw), s3 = texture(t, o.yw);
  float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
  return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy); }
vec4 smp(sampler2D t, vec2 uv) { return uQ.z > 0.5 ? cubic(t, uv) : texture(t, uv); }

void main() {
  vec2 wp = uView.xy + vec2(vUv.x, 1.0 - vUv.y) * uView.zw;   // world position (y down)
  vec2 uv = wp / uCell / uGrid;
  // agar
  vec3 col = cBg;
  if (uQ.w > 0.5) col *= 0.95 + 0.1 * fbm(wp * 0.018) + 0.04 * (vn(wp * 0.21) - 0.5);
  vec4 B = texture(tB, uv), Cs = texture(tC, uv);
  float tox = texture(tT, uv).r;
  if (tox > 0.002) {
    float ta = clamp(tox * 0.9, 0.0, 0.75) * (0.85 + 0.3 * vn(wp * 0.07));
    col = mix(col, cTox, ta);
    if (uQ.w > 0.5) col += vec3(0.5, 0.7, 0.3) * pow(max(0.0, vn(wp * 0.5 + vec2(uTime * 0.2, 0.0)) - 0.78) * 4.0, 2.0) * ta; // wet sheen
  }
  // fire zones: scorched, glowing ground
  float hz = smoothstep(0.35, 0.9, Cs.a);
  if (hz > 0.0) {
    float fl = 0.55 + 0.45 * vn(wp * 0.06 + vec2(0.0, uTime * 1.7)) * vn(wp * 0.13 - vec2(uTime * 0.9, 0.0));
    col = mix(col, vec3(0.06, 0.035, 0.02), 0.55 * hz) + vec3(1.0, 0.38, 0.06) * hz * fl * 0.5;
  }
  if (B.b > 0.004) col = mix(col, cSlime, min(B.b, 1.0) * uSlimeA);
  // walls with a bevel
  if (B.a > 0.02) {
    vec2 dx = vec2(1.0 / uGrid.x, 0.0), dy = vec2(0.0, 1.0 / uGrid.y);
    float wx = texture(tB, uv + dx).a - texture(tB, uv - dx).a, wy = texture(tB, uv + dy).a - texture(tB, uv - dy).a;
    float bev = clamp(0.5 + (wx * 0.45 + wy * 0.6) * 0.9, 0.0, 1.0);
    vec3 wc = cWall * (0.72 + 0.56 * bev) * (uQ.w > 0.5 ? 0.92 + 0.16 * vn(wp * 0.35) : 1.0);
    col = mix(col, wc, smoothstep(0.35, 0.65, B.a));
  }
  vec4 A = smp(tA, uv);
  float v = A.r;
  // food: ragged oat flakes (grainy) and glossy sugar drops; covered food darkens while digested
  float food = B.r > 0.0 || v > 0.0 ? smp(tB, uv).r : 0.0;
  if (food > 0.03) {
    float nz = uQ.w > 0.5 ? fbm(wp * 0.32) : 0.5;
    float t = smoothstep(0.0, 1.0, (food - 0.1 - 0.12 * (nz - 0.5)) * 4.0);
    if (t > 0.0) {
      bool sugar = B.g > 0.5;
      float rim = max(0.0, 1.0 - (food - 0.1) * 2.2);
      vec3 fc = mix(sugar ? cSugar : cFood, cFoodSh, rim * (sugar ? 0.35 : 1.0));
      fc *= sugar ? 0.97 + 0.06 * vn(wp * 0.9) : 0.8 + 0.34 * nz;
      if (sugar && uQ.w > 0.5) fc += pow(max(0.0, vn(wp * 1.6 + vec2(uTime * 0.25, 0.0)) - 0.74) * 3.8, 3.0);
      if (v > 0.05) fc = mix(fc, cDigest, min(1.0, v * 1.4) * 0.65);
      col = mix(col, fc, t);
    }
  }
  // the plasmodium
  float en = uQ.w > 0.5 ? 1.0 + uEdgeN * (vn(wp / (uCell * 2.2)) - 0.5) : 1.0;
  float e0 = uEdge0 * en, e1 = uEdge1 * en;
  if (v > e0) {
    float a = smoothstep(e0, e1, v);
    float occ = Cs.b, sat = occ > 0.02 ? Cs.r / occ : 1.0, dorm = occ > 0.02 ? Cs.g / occ : 0.0;
    float lace = 0.0;
    if (uQ.y > 0.5 && dorm < 0.9 && A.a > 0.02) {
      // the maturing sheet becomes a net: translucent thin film inside each mesh, strands around it
      float wob = vn(wp * 0.13) - 0.5;
      float wv = worley(wp / (uCell * uLaceScale) + 0.7 * wob);
      float open = 1.0 - A.a * (1.0 - dorm) * uLace;
      float th = 0.5 + 0.5 * open;
      lace = smoothstep(th, th + 0.3, wv);
      a *= 1.0 - 0.62 * lace;
    }
    float tt = 1.0 - exp(-v / uThickRef) * (1.0 + 0.6 * lace);
    tt = clamp(tt, 0.0, 1.0);
    vec3 c = mix(cThin, cThick, tt) * (1.0 - 0.12 * lace);
    float alpha = 0.55 + 0.45 * tt;
    if (A.g > 0.04) c = mix(c, cVein, min(1.0, A.g * 0.55) * uVeinTint);
    c = mix(c, cHungry, (sat >= 1.0 ? 0.0 : 1.0 - sat) * 0.55 * (1.0 - dorm));
    if (tox > 0.05) c = mix(c, c * vec3(0.72, 0.92, 0.5), clamp(tox * 0.4, 0.0, 0.5));
    if (dorm > 0.01) {
      float wv = worley(wp / (uCell * 1.9));
      c = mix(c, cCrust, dorm * 0.85) * (1.0 - (wv < 0.12 ? (0.12 - wv) * 8.0 : 0.0) * 0.45 * dorm);
    }
    float shade = 1.0, hi = 0.0;
    if (uQ.x > 0.5) {
      vec2 dx = vec2(1.0 / uGrid.x, 0.0), dy = vec2(0.0, 1.0 / uGrid.y);
      vec4 x1 = smp(tA, uv + dx), x0 = smp(tA, uv - dx), y1 = smp(tA, uv + dy), y0 = smp(tA, uv - dy);
      float gx = 0.5 * ((x1.r + uRelief * x1.g) - (x0.r + uRelief * x0.g)), gy = 0.5 * ((y1.r + uRelief * y1.g) - (y0.r + uRelief * y0.g));
      vec3 n = normalize(vec3(-1.3 * gx, -1.3 * gy, 1.0));
      vec3 L = normalize(vec3(-0.45, -0.6, 0.66)), Hh = normalize(L + vec3(0.0, 0.0, 1.0));
      float dl = max(dot(n, L), 0.0) / L.z;
      if (dl < 0.6) dl = 0.6 + (dl - 0.6) * 0.4;
      shade = 1.0 + uLight * (dl - 1.0);
      hi = uSpec * (1.0 - 0.85 * dorm) * max(0.0, pow(max(dot(n, Hh), 0.0), 40.0) - pow(Hh.z, 40.0));
      // thin sheet lets light through: a soft inner glow toward the margin
      c += vec3(0.06, 0.05, 0.0) * (1.0 - tt) * (1.0 - dorm);
    }
    shade *= 1.0 + uPulse * A.b;
    c = c * shade + vec3(1.0, 1.0, 0.94) * hi;
    alpha *= a * uBodyA;
    if (food > 0.1) alpha *= 1.0 - 0.38 * min(1.0, food);
    col = mix(col, c, alpha);
  }
  outColor = vec4(col, 1.0);
}`;

  function glShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('SlimeMold GL shader: ' + gl.getShaderInfoLog(sh));
    return sh;
  }
  const rgb = (c) => [c[0] / 255, c[1] / 255, c[2] / 255];

  class GLRenderer {
    constructor(canvas, gl) {
      this.canvas = canvas; this.gl = gl; this.lost = false;
      const prog = gl.createProgram();
      gl.attachShader(prog, glShader(gl, gl.VERTEX_SHADER, GL_VERT));
      gl.attachShader(prog, glShader(gl, gl.FRAGMENT_SHADER, GL_FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('SlimeMold GL link: ' + gl.getProgramInfoLog(prog));
      this.prog = prog;
      this.u = {};
      const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
      for (let k = 0; k < n; k++) { const info = gl.getActiveUniform(prog, k); this.u[info.name] = gl.getUniformLocation(prog, info.name); }
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      this.tex = [0, 1, 2, 3].map(() => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      });
      this.prep = {}; this.size = null; this.frame = 0; this.t0 = now();
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    }

    _upload(k, w, h, fmt, data, init) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0 + k);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[k]);
      if (init) gl.texImage2D(gl.TEXTURE_2D, 0, fmt === 1 ? gl.R16F : gl.RGBA16F, w, h, 0, fmt === 1 ? gl.RED : gl.RGBA, gl.FLOAT, data);
      else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, fmt === 1 ? gl.RED : gl.RGBA, gl.FLOAT, data);
    }

    /**
     * Draw the world (or the view rectangle {x, y, width, height} in world units) into the whole
     * canvas. opts: style keys of SlimeMold.RENDER_DEFAULTS plus quality: 'high' | 'low'
     * ('low' drops lighting, lacework, smoothing and fine noise) and staticEvery (frames between
     * uploads of the slowly changing plate layer, default 1).
     */
    render(sim, opts) {
      if (this.lost) return false;
      const gl = this.gl, o = Object.assign({}, RENDER_DEFAULTS, opts || {}), low = o.quality === 'low';
      if (sim._pull && !sim._local) { sim._pull(); if (!sim._asked) sim._frame(0); }
      const W = sim.W, H = sim.H, init = !this.size || this.size[0] !== W || this.size[1] !== H || this.size[2] !== sim.cw;
      const every = Math.max(1, o.staticEvery | 0 || 1);
      const full = init || this.frame % every === 0;
      const P = sim._glPrep(this.prep, full);
      this._upload(0, W, H, 4, P.A, init);
      if (full) this._upload(1, W, H, 4, P.B, init);
      this._upload(2, W, H, 4, P.C, init);
      this._upload(3, sim.cw, sim.ch, 1, sim.Tx, init);
      this.size = [W, H, sim.cw];
      this.frame++;
      const cw = this.canvas.width, ch = this.canvas.height;
      gl.viewport(0, 0, cw, ch);
      gl.useProgram(this.prog);
      gl.bindVertexArray(this.vao);
      const u = this.u, cs = sim.cellSize;
      ['tA', 'tB', 'tC', 'tT'].forEach((nm, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, this.tex[k]); gl.uniform1i(u[nm], k); });
      gl.uniform2f(u.uGrid, W, H);
      const vx = o.x != null ? o.x : 0, vy = o.y != null ? o.y : 0, vw = o.width != null ? o.width : W * cs, vh = o.height != null ? o.height : H * cs;
      gl.uniform4f(u.uView, vx, vy, vw, vh);
      gl.uniform1f(u.uCell, cs);
      gl.uniform1f(u.uTime, (now() - this.t0) / 1000);
      gl.uniform4f(u.uQ, low ? 0 : o.lighting > 0 ? 1 : 0, low ? 0 : o.lacework > 0 ? 1 : 0, low ? 0 : o.smooth ? 1 : 0, low ? 0 : 1);
      const col = (nm, c) => gl.uniform3fv(u[nm], rgb(c));
      col('cBg', o.background); col('cSlime', o.slimeColor); col('cFood', o.foodColor); col('cFoodSh', o.foodShadow); col('cSugar', o.sugarColor);
      col('cWall', o.wallColor); col('cThin', o.thinColor); col('cThick', o.thickColor); col('cVein', o.veinColor); col('cHungry', o.hungryColor);
      col('cCrust', o.crustColor); col('cDigest', o.digestColor); col('cTox', o.poisonColor || [96, 132, 44]);
      gl.uniform1f(u.uSlimeA, o.showSlime ? o.slimeAlpha : 0);
      gl.uniform1f(u.uThickRef, o.thicknessRef);
      gl.uniform1f(u.uEdge0, o.edgeLow); gl.uniform1f(u.uEdge1, o.edgeHigh); gl.uniform1f(u.uEdgeN, o.edgeNoise || 0);
      gl.uniform1f(u.uVeinTint, o.veinTint || 0); gl.uniform1f(u.uRelief, o.veinRelief || 0);
      gl.uniform1f(u.uSpec, o.specular); gl.uniform1f(u.uLight, o.lighting);
      gl.uniform1f(u.uLace, o.lacework); gl.uniform1f(u.uLaceScale, o.laceScale);
      gl.uniform1f(u.uPulse, o.pulseShading || 0); gl.uniform1f(u.uBodyA, o.bodyAlpha);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }

    dispose() {
      const gl = this.gl;
      for (const t of this.tex) gl.deleteTexture(t);
      gl.deleteProgram(this.prog);
      gl.deleteVertexArray(this.vao);
    }
  }

  /** WebGL2 renderer for a canvas of its own (null if unavailable). See GLRenderer#render. */
  SlimeMold.createRenderer = function (canvas) {
    let gl = null;
    try { gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: false }); } catch (e) { gl = null; }
    if (!gl) return null;
    try { return new GLRenderer(canvas, gl); } catch (e) { if (typeof console !== 'undefined') console.warn(String(e)); return null; }
  };

  SlimeMold.StreamParticles = StreamParticles;
  return { SlimeMold, StreamParticles };
});
