# slime-mold.js

A realistic, real-time simulation of the slime mold *Physarum polycephalum* for games. One
self-contained JavaScript file, no dependencies, runs in browsers and Node.js.

The organism is a single, mass-conserving plasmodium that:

- **pulsates**: the body contracts rhythmically (default period 2.4 s, about 15-30 % thickness
  change) and protoplasm sloshes back and forth through its veins (shuttle streaming), with
  contraction waves sweeping across the body from the fresh front and from food;
- **moves like the real thing**: a thick fan-shaped front advances into unexplored ground and
  tears behind itself into a network of veins that converge toward the rear; the rear contracts
  and drains forward, so the whole body migrates instead of just spreading;
- **builds an adaptive vein network**: veins that carry flow thicken, idle ones thin and retract
  from their tips (the body never snaps apart on its own; it splits only when you cut it);
- **forages**: smells food from a distance and turns toward it, engulfs it in a thick hub,
  digests it (growing), links food sources with tubes, and avoids its own slime trail, light and
  other repellents, and walls. Separate bodies fuse when they touch.

## Files

| File | What it is |
| --- | --- |
| `slime-mold.js` | **The library.** This is the file to hand to another project or session. Its header comment is the full documentation: quick start, API reference, events, rendering, performance and a description of the model. |
| `demo.html` | Interactive demo (open it in a browser next to `slime-mold.js`): place oat flakes, draw walls, shine light, poke, cut, inoculate. |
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

## Notes

- Everything public uses world coordinates. `cellSize` (default 4) is the size of one
  simulation cell in world units, which also sets the visual scale of the organism.
- Real Physarum pulses every 1-2 minutes and crawls about 1 cm per hour. The defaults keep the
  real ratio between pulse rate and crawling speed but compress time so it reads well on screen;
  change `params.period` and `params.timeScale` to taste.
- Cost scales with the size of the organism: roughly 1-2 ms per simulation step (60 steps per
  simulated second) for bodies of 1000-2000 cells. Raise `cellSize` for big worlds.
- `toJSON()` / `SlimeMold.fromJSON()` save and restore the exact state; the simulation is
  deterministic for a given seed and sequence of calls.
