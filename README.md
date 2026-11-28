# slime-mold.js

A realistic, real-time simulation of the slime mold *Physarum polycephalum* for games. One
self-contained JavaScript file, no dependencies, runs in browsers and Node.js.

The organism is a single, mass-conserving plasmodium that:

- **pulsates**: the body contracts rhythmically (default period 2.4 s, about 15-30 % thickness
  change; bigger bodies pulse a little slower) and protoplasm sloshes back and forth through its
  veins (shuttle streaming). A peristaltic contraction wave runs from the advancing front back
  through the body;
- **moves like the real thing**: a thick fan-shaped front advances into unexplored ground; behind
  it the sheet perforates into a lacework and tears into veins that converge toward the rear. The
  rear contracts and drains forward, so the whole body migrates instead of just spreading. It
  switches between a broad exploring fan, fast narrow "lightning" runs toward a strong smell, and
  a stationary feeding mode;
- **builds an adaptive vein network**: veins that carry flow thicken, idle ones thin and retract
  from their tips; dead loops open. Food releases a signal that rides the flow and thickens the
  tubes leading to it, so food sources end up linked by thick tubes;
- **forages**: smells food from a distance and turns toward it, engulfs it in a thick hub, digests
  it (growing), avoids its own slime trail, light (strong light tears it apart) and walls. Thin
  starving bridges eventually break, and separate bodies fuse when they touch.

## Files

| File | What it is |
| --- | --- |
| `slime-mold.js` | **The library.** This is the file to hand to another project or session. Its header comment is the full documentation: quick start, API reference, events, rendering, threads, performance and a description of the model. |
| `demo.html` | Interactive demo (open it in a browser next to `slime-mold.js`): place oat flakes, draw walls, shine light, poke, cut, inoculate; run at 1x-25x. |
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
  slime.on('foodEaten', (e) => console.log('ate food', e.id));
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
  change `params.period` and `params.timeScale` to taste.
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
