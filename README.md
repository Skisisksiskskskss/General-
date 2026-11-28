# slime-mold.js

A realistic, real-time simulation of the slime mold *Physarum polycephalum* for games. One
self-contained JavaScript file, no dependencies, runs in browsers and Node.js.

The organism is a living, mass-conserving plasmodium that:

- **spreads as a sheet and builds veins**: a thick fan-shaped front advances into unexplored
  ground; behind it the sheet perforates into a lacework and differentiates into a dense,
  branching vein network. With food around, it organizes its mass into efficient tubes between
  the food sources, the way real plasmodia rebuild the Tokyo rail network;
- **pulsates**: the body contracts rhythmically (default period 2.4 s, about 15-30 % thickness
  change; bigger bodies pulse a little slower) and protoplasm sloshes back and forth through its
  veins (shuttle streaming). A peristaltic contraction wave runs from the advancing front back
  through the body;
- **forages**: it smells food from a distance. When it detects food, a focused fan reaches for it
  (a fast "lightning" run) while the rest drains into it. It engulfs the food in a hub and avoids
  its own slime trail, salt, light (strong light tears it apart) and walls;
- **digests and lives**: covered food is digested into nutrients that the streaming carries
  through the whole body. A nutrient reserve pays the upkeep of living protoplasm, and any surplus
  becomes new protoplasm, so it grows. A hungry body searches harder. A starving one turns pale,
  shrinks a little, then forms a dormant sclerotium (an orange-brown crust that stops pulsing).
  The sclerotium wakes up when it touches or smells food, or when nutrients are dripped onto it;
- **never dies** (default): starvation stops at a floor, severed pieces crawl back and fuse, and
  crumbs are taken up by a nearby body. Set `immortal: false` for a mortal organism.

## Files

| File | What it is |
| --- | --- |
| `slime-mold.js` | **The library.** This is the file to hand to another project or session. Its header comment is the full documentation: quick start, API reference, events, rendering, threads, performance and a description of the model. |
| `demo.html` | Sandbox (open it in a browser next to `slime-mold.js`). Feed it oat flakes, sugar, a feast or scent lures, or drip nutrients onto it. Draw walls, sprinkle salt, shine light, erase, poke it, sever it with a knife or inoculate more slime. Choose the slime size and the plate size, and run at 1x-25x. |
| `test/slime-mold.test.js` | Behavioural tests (`npm test`, Node 18+). |

## Quick start

```html
<canvas id="c" width="800" height="600"></canvas>
<script src="slime-mold.js"></script>
<script>
  const ctx = document.getElementById('c').getContext('2d');
  const slime = new SlimeMold({ width: 800, height: 600 }); // world size in your units (px)
  slime.spawn(200, 300);                                     // a blob of plasmodium
  slime.addFood(620, 180);                                   // an oat flake
  slime.on('foodEaten', (e) => console.log('digested food', e.id));
  slime.on('dormant', () => console.log('starving: it formed a sclerotium'));
  const particles = new SlimeMold.StreamParticles(slime);   // optional: visible streaming

  let last = performance.now();
  requestAnimationFrame(function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    slime.step(dt);
    particles.update(dt);
    slime.draw(ctx);
    particles.draw(ctx);
    requestAnimationFrame(frame);
  });
</script>
```

Node / bundlers: `const SlimeMold = require('./slime-mold.js');`

To run the simulation off the main thread, create it with `SlimeMold.threaded({...})` instead of
`new SlimeMold({...})`. The rest of the code stays the same. It uses a Web Worker built from the
library's own source, so there is no extra file, and it falls back to a normal simulation where
workers are unavailable.

## Notes

- Everything public uses world coordinates. `cellSize` (default 4) is the size of one
  simulation cell in world units, which also sets the visual scale of the organism.
- Real Physarum pulses every 1-2 minutes and crawls about 1 cm per hour. The defaults keep the
  real ratio between pulse rate and crawling speed but compress time so it reads well on screen;
  change `params.period` and `params.timeScale` to taste. Hunger and digestion use the same
  compressed clock: a full reserve lasts about 3 minutes, and a flake is digested in about one.
- **Speed never changes behaviour.** The simulation always advances in fixed 1/30 s sub-steps;
  `params.timeScale` (1x, 5x, 25x...) only changes how many run per frame. A test checks that
  1x, 25x and budget-limited stepping produce bit-identical states. If a machine can't keep up,
  the organism runs slower than requested, never differently.
- Cost scales with the size of the organism: roughly 1 microsecond per occupied cell per
  sub-step (~1 ms for a 1000-cell body). At 25x that is 750 sub-steps per second, so use
  `SlimeMold.threaded()` or `step(dt, budgetMs)` for fast-forward. Raise `cellSize` for big
  worlds.
- `toJSON()` / `SlimeMold.fromJSON()` save and restore the exact state; the simulation is
  deterministic for a given seed and sequence of calls.
