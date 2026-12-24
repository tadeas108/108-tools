'use strict';
// Light inside the camera: lens flare (light bouncing between the glass surfaces) and halation (light bouncing off the back of the film).
// Both only add light, in linear values, so the picture's own detail is never touched.
{
  // Two real lens designs, front to back, in mm: [radius of curvature, distance to the next surface, refractive index behind it,
  // Abbe number, clear radius]. Radius 0 is the aperture. First: double Gauss f/1.7, US patent 2,784,643. Second: a 29 mm zoom.
  // Tracing them gives focal lengths of 100.21 and 28.90 mm and puts the image within 0.002 mm of where the tables say.
  const I = Infinity, DESIGN = {
    gauss: [[75.05, 9, 1.717, 47.9, 33], [270.7, .1, 1, 0, 33], [39.27, 16.51, 1.66672, 48.4, 27.5], [I, 2, 1.67271, 32.2, 24.5], [25.65, 10.99, 1, 0, 19.5], [0, 13, 1, 0, 18.6],
      [-31.87, 7.03, 1.67271, 32.2, 18.5], [I, 8.98, 1.717, 47.9, 21], [-43.51, .1, 1, 0, 21], [221.14, 7.98, 1.66672, 48.4, 23], [-88.79, 61.418, 1, 0, 23]],
    zoom: [[72.747, 2.3, 1.603, 65.5, 29], [37, 13, 1, 0, 29], [-172.809, 2.1, 1.58913, 61.2, 26.2], [39.894, 1, 1, 0, 26.2], [49.82, 4.4, 1.86074, 23, 20], [74.75, 53.142, 1, 0, 20],
      [63.402, 1.6, 1.86074, 23, 16.1], [37.53, 8.6, 1.5168, 64.1, 16.1], [-75.887, 1.6, 1.80458, 25.5, 16], [-97.792, 7.063, 1, 0, 16.5], [96.034, 3.6, 1.62041, 60.1, 18], [261.743, .1, 1, 0, 18],
      [54.262, 6, 1.6968, 55.6, 18], [-5995.277, 1.532, 1, 0, 18], [0, 2.8, 1, 0, 7], [-74.414, 2.2, 1.90265, 35.8, 13], [-62.929, 1.45, 1.5168, 64.1, 13], [121.38, 2.5, 1, 0, 13.1],
      [-85.723, 1.4, 1.49782, 82.5, 13], [31.093, 2.6, 1.80458, 25.5, 13.1], [84.758, 16.889, 1, 0, 13], [459.69, 1.4, 1.86074, 23, 15], [40.24, 7.3, 1.49782, 82.5, 15], [-49.771, .1, 1, 0, 15.2],
      [62.369, 7, 1.67025, 57.5, 16], [-76.454, 5.2, 1, 0, 16], [-32.524, 2, 1.80454, 39.6, 17], [-50.194, 39.683, 1, 0, 17]],
  };
  // coat: wavelength in µm each surface's anti-reflective layer is made for (0 = bare glass). What the layer lets through least gives a ghost its colour.
  const LOOK = DM.lensLooks = {
    anamorphic: { design: 'gauss', squeeze: 2, coat: k => [.7, .6, .76, .52, .66][k % 5], share: .75 },
    vintage: { design: 'gauss', squeeze: 1, coat: k => [0, .47, .52, .58, .44, .62][k % 6], share: 1.5 },
    modern: { design: 'zoom', squeeze: 1, coat: k => [.46, .66, .55, .44, .7, .5, .62][k % 7], share: 1.2 },
  };
  const WAVE = [.611, .549, .464];                                                            // red, green, blue in µm
  const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3]];
  const flat = R => !R || !Number.isFinite(R), go = d => [1, d, 0, 1], bend = (R, a, b) => [1, 0, flat(R) ? 0 : (a - b) / (b * R), a / b], bounce = R => [1, 0, flat(R) ? 0 : 2 / R, 1];
  const index = ([, , n, V], l) => V ? n + (n - 1) / V / (1 / .4861 ** 2 - 1 / .6563 ** 2) * (1 / l ** 2 - 1 / .5876 ** 2) : 1;
  /** Reflectance of a surface with a quarter-wave layer of magnesium fluoride made for wavelength c. */
  const shine = (a, b, l, c) => {
    if (!c) return ((a - b) / (a + b)) ** 2;
    const p = (a - 1.38) / (a + 1.38), q = (1.38 - b) / (1.38 + b), x = 2 * p * q * Math.cos(Math.PI * c / l); return (p * p + q * q + x) / (1 + p * p * q * q + x);
  };
  const cache = new Map();
  /**
   * Ghosts of a lens at one aperture. Light that is reflected twice reaches the film as an extra image of the aperture. Paraxial
   * matrices (Lee and Eisemann 2013) give its place along the line through the picture's centre (1 = on the light, -1 = opposite
   * side), its size in picture heights, and the light it carries, for red, green and blue separately.
   */
  DM.ghosts = (look, stop) => {
    const key = look + stop; if (cache.has(key)) return cache.get(key);
    const { design, coat, share } = LOOK[look], S = DESIGN[design], n = S.length, mid = S.findIndex(s => s[0] === 0), film = 18.66 / 50, all = new Map();
    WAVE.forEach((l, c) => {
      const after = S.map(s => index(s, l)), before = [1, ...after.slice(0, -1)], fwd = k => bend(S[k][0], before[k], after[k]), gap = k => go(S[k][1]);
      let M = [1, 0, 0, 1], open = null; for (let k = 0; k < n; k++) { if (k === mid) open = M; M = mul(fwd(k), M); if (k < n - 1) M = mul(gap(k), M); }
      const f = -1 / M[2], H = f * film, wide = S[mid][4] / open[0], full = f / 2 / wide, iris = S[mid][4] * Math.min(1, full / stop), pupil = iris / open[0];
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        if (i === mid || j === mid || i < mid && j > mid) continue;                          // crossing the aperture three times: too dim to matter
        let T = [1, 0, 0, 1], A = null; const at = k => { if (k === mid) A = T; };
        for (let k = 0; k < j; k++) { at(k); T = mul(gap(k), mul(fwd(k), T)); }
        T = mul(bounce(S[j][0]), T); for (let k = j - 1; k > i; k--) T = mul(bend(-S[k][0], after[k], before[k]), mul(gap(k), T)); T = mul(bounce(-S[i][0]), mul(gap(i), T));
        for (let k = i; k < n; k++) { if (k > j) at(k); if (k > i) T = mul(fwd(k), T); T = mul(gap(k), T); }
        const g = all.get(i * 99 + j) || all.set(i * 99 + j, { place: [], size: [], rim: [], rimSize: [], light: [] }).get(i * 99 + j), a = Math.abs(T[0]) < .02 ? .02 : T[0];
        g.place[c] = (T[1] - T[0] * A[1] / A[0]) / f; g.size[c] = a / A[0] * iris / H; g.rim[c] = T[1] / f; g.rimSize[c] = Math.abs(a) * S[0][4] / H;
        g.light[c] = shine(before[i], after[i], l, S[i][3] && before[i] > 1 ? 0 : coat(i)) * shine(before[j], after[j], l, S[j][3] && before[j] > 1 ? 0 : coat(j)) * (H / a) ** 2 / (Math.PI * pupil ** 2);
      }
    });
    const flux = g => g.light[1] * Math.PI * g.size[1] ** 2, big = g => Math.abs(g.size[1]);
    let list = [...all.values()].filter(g => big(g) > .002 && big(g) < 1.5 && Math.abs(g.place[1]) < 6).sort((a, b) => b.light[1] * Math.sqrt(big(b)) - a.light[1] * Math.sqrt(big(a))).slice(0, 24);
    // One focused ghost can outshine all others a hundred times; photos rarely show that much difference, so it is evened out. A little of the colour is neutral, as with real glass.
    for (const g of list) { const k = g.light[1] ** -.22, m = (g.light[0] + g.light[1] + g.light[2]) / 3; g.light = g.light.map(v => (v * .82 + m * .18) * k); }
    const sum = list.reduce((s, g) => s + flux(g), 0); for (const g of list) g.light = g.light.map(v => v * share / sum);
    cache.set(key, list); return list;
  };

  /** Small copy of a canvas as brightest-channel values. */
  const values = (canvas, long) => {
    const k = long / Math.max(canvas.width, canvas.height), w = Math.max(1, Math.round(canvas.width * k)), h = Math.max(1, Math.round(canvas.height * k)), x = DM.canvas(w, h).getContext('2d', { willReadFrequently: true }); x.drawImage(canvas, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, v = new Uint8Array(w * h); for (let i = 0; i < v.length; i++) v[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); return { v, w, h };
  };
  /** Does the picture itself hold a light: small white spots in darker surroundings, or a large blown-out area? Edges are left out, that is where logos sit. */
  DM.hasLight = canvas => {
    const { v, w, h } = values(canvas, 640), B = 16, bw = Math.ceil(w / B), sum = new Float64Array(bw * Math.ceil(h / B)), white = new Uint32Array(sum.length), all = new Uint32Array(sum.length); let lamps = 0, total = 0;
    for (let y = 0; y < h * .86 | 0; y++) for (let x = w * .07 | 0; x < w * .93; x++) { const b = (y / B | 0) * bw + (x / B | 0), q = v[y * w + x]; sum[b] += q; all[b]++; if (q > 244) white[b]++; }
    for (let b = 0; b < sum.length; b++) { total += white[b]; if (all[b] && sum[b] / all[b] < 150) lamps += white[b]; } return lamps > 5 || total > w * h * .004;
  };
  /** Halation starts at the brightest few percent of a picture, so it also shows on pictures without lamps. */
  DM.glowLimit = canvas => {
    const { v: d, w, h } = values(canvas, 200), n = new Uint32Array(256); for (const q of d) n[q]++;
    let v = 255; for (let s = 0; v > 0 && (s += n[v]) < w * h * .03;) v--; return Math.round(Math.min(82, Math.max(30, v / 2.55 - 8)));
  };

  const lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, rgb = h => [1, 3, 5].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255));
  Object.assign(DM.Renderer.prototype, {
    /** Flare or halation on tex.src into tex.out. The common uniforms are already written. */
    optics(s, phase) {
      const { W, H, dev } = this, halo = s.mode === 'halo', own = !halo && s.flareFrom === 'own', look = LOOK[s.lens] || LOOK.anamorphic, T = this.tex, U = GPUBufferUsage;
      const [pos, power] = DM.lamp(s, phase), way = own && s.wave ? DM.turn(s, phase) : 0, stop = +s.fstop, deep = own || s.wave, asp = W / H;
      const depth = own ? s.wave ? pos : 1 - s.lampDepth / 100 : 0, near = d => 1 / 5 + 4 / 5 * d, grown = own && s.wave ? near(depth) / near(1 - s.fromD / 100) : 1;
      // Halation: 65 µm core and the total reflection ring at 2 t tan(asin(1/n)) = 0.245 mm (base t = 0.135 mm, n = 1.49), on a 24.9 mm wide frame.
      const ring = .245 / 24.9 * W * s.haloSize / 100, div = Math.min(8, Math.max(2, Math.round(ring / 9)));
      // Flares are worked out at one fixed size, so the preview and an export of any size get the same light.
      const sh = halo ? Math.ceil(H / div) : Math.round(Math.sqrt(129600 / asp)), sw = halo ? Math.ceil(W / div) : Math.round(sh * asp);
      const gx = asp >= 1 ? 32 : Math.max(8, Math.round(32 * asp)), gy = asp >= 1 ? Math.max(8, Math.round(32 / asp)) : 32, ghosts = halo ? [] : DM.ghosts(s.lens in LOOK ? s.lens : 'anamorphic', stop);
      const round = Math.min(1, Math.max(0, 1 - (stop - 2) / 5)), lampR = (.003 + (s.lampSize / 100) ** 1.7 * .09) * grown, tint = rgb(s.lampColor), peak = Math.max(...tint, .01), v = (s.lampPower / 100) ** 2 * 90 * (own ? power ** 3 : 1);                // cubed: the eye sees a light fade by ratios
      this.opt ??= dev.createBuffer({ size: 176, usage: U.UNIFORM | U.COPY_DST }); this.gho ??= dev.createBuffer({ size: 24 * 80, usage: U.UNIFORM | U.COPY_DST });
      dev.queue.writeBuffer(this.opt, 0, new Float32Array([sw, sh, (halo ? s.haloLimit : s.flareLimit) / 100 * .985, halo ? 5 : 40, (s.lampX + (s.lampX2 - s.lampX) * way) / 100, (s.lampY + (s.lampY2 - s.lampY) * way) / 100, lampR, depth,
        ...tint.map(c => c / peak * v), +own, own ? 0 : pos, .03 + (1 - s.waveSharp / 100) * .5, !own && s.wave ? s.waveForce / 100 : 0, power,
        s.ghosts / 100, s.streak / 100, s.star / 100, s.haze / 100, ...rgb(s.streakColor), look.squeeze, s.blades, round, .26, ghosts.length, gx, gy, 1700 * Math.sqrt(16 / stop), s.flareGain / 100, ...rgb(s.haloColor), s.haloGain / 100, ring / div, +!halo, 0, 0, 0, 0, 0, 0]));
      const E = dev.createCommandEncoder(), F = 'rgba16float', half = (n, k) => Math.max(1, Math.ceil(n / k)), P = (entry, name, w, h, binds, swap) => this.pass(E, entry, this.make(name, w, h, F), F, binds, swap);
      if (deep) { this.make('guide', this.w, this.h, 'rgba8unorm'); this.make('d', W, H, 'r32float'); this.pass(E, 'guide', T.guide, 'rgba8unorm', [0, 1, 2], { 2: 'base' }); this.pass(E, 'refine', T.d, 'r32float', [0, 2, 3, 4], { 2: 'base' }); }
      const eye = [0, 2, ...(deep ? [5] : []), 16, 27], kind = deep ? 'Deep' : '', out = this.make('out', W, H, F);
      if (halo) {
        P('lights' + kind, 'h0', sw, sh, eye); P('softX', 'h1', sw, sh, [16, 22], { 22: 'h0' }); P('softY', 'h2', sw, sh, [16, 22], { 22: 'h1' });
        P('halving', 'h3', half(sw, 2), half(sh, 2), [1, 22], { 22: 'h2' }); P('halving', 'h4', half(sw, 4), half(sh, 4), [1, 22], { 22: 'h3' });
        P('ring', 'h5', sw, sh, [1, 16, 22, 23], { 22: 'h2', 23: 'h4' }); this.pass(E, 'finalHalo', out, F, [0, 1, 2, 16, 22, 23], { 22: 'h2', 23: 'h5' }); dev.queue.submit([E.finish()]); return;
      }
      const G = new Float32Array(24 * 20); ghosts.forEach((g, i) => ['place', 'size', 'rim', 'rimSize', 'light'].forEach((k, j) => G.set(g[k], i * 20 + j * 4))); dev.queue.writeBuffer(this.gho, 0, G);
      // Small lamps are far brighter than a clipped photo shows, large white areas are not: divide by the average around each spot.
      P('lights' + kind, 'a0', sw, sh, eye); for (let i = 1; i <= 4; i++) P('halving', 'a' + i, half(sw, 2 ** i), half(sh, 2 ** i), [1, 22], { 22: 'a' + (i - 1) }); P('tame', 'l0', sw, sh, [1, 16, 22, 23], { 22: 'a0', 23: 'a4' });
      // Haze: light scattered inside the lens. Blurs that double in size and carry equal light fall off with the square of the distance.
      const N = Math.max(3, Math.min(7, Math.floor(Math.log2(Math.min(sw, sh))) - 1)); for (let i = 1; i <= N; i++) P('halving', 'l' + i, half(sw, 2 ** i), half(sh, 2 ** i), [1, 22], { 22: 'l' + (i - 1) });
      for (let i = N - 1; i >= 0; i--) P('widen', 'm' + i, half(sw, 2 ** i), half(sh, 2 ** i), [1, 22, 23], { 22: i === N - 1 ? 'l' + N : 'm' + (i + 1), 23: 'l' + i });
      // Streak: the same idea in one direction only, from a copy that keeps more rows so the line stays thin.
      const rw = Math.round(sw / 2), rh = sh * 2, R = Math.max(3, Math.floor(Math.log2(rw)) - 1); P('rows' + kind, 'a5', rw, rh, eye); P('tameHard', 'r0', rw, rh, [1, 16, 22, 23], { 22: 'a5', 23: 'a4' });
      for (let i = 1; i <= R; i++) P('halvingX', 'r' + i, half(rw, 2 ** i), rh, [1, 22], { 22: 'r' + (i - 1) });
      for (let i = R - 1; i >= 0; i--) P('widenX', 'q' + i, half(rw, 2 ** i), rh, [1, 22, 23], { 22: i === R - 1 ? 'r' + R : 'q' + (i + 1), 23: 'r' + i });
      // Every tile of the picture that holds light becomes one light source with its own ghosts and star.
      const bx = Math.ceil(gx / 2), by = Math.ceil(gy / 2), full = 'rgba32float'; this.pass(E, 'tiles', [this.make('flux', gx, gy, full), this.make('spot', gx, gy, full)], [full, full], [16, 22], { 22: 'l0' }); this.pass(E, 'tilesBig', [this.make('flux2', bx, by, full), this.make('spot2', bx, by, full)], [full, full], [16, 22], { 22: 'l0' }); this.pass(E, 'total', this.make('sum', 1, 1, full), full, [19], { 19: 'flux' });
      // The star only depends on the aperture, so it is worked out once. The last four are kept for stacks with several flares.
      const star = this.star = `star ${s.blades}/${stop}`; if (!T[star]) { P('starMake', star, 2048, 160, [16]); const old = Object.keys(T).filter(k => k.startsWith('star ')); if (old.length > 4) { (this.gone ??= []).push(T[old[0]]); delete T[old[0]]; } }
      const fine = W * H > 1.7e6 ? 2 : 1; this.sprites(E, 'ghost', this.make('g0', half(W, fine), half(H, fine), F), gx * gy * ghosts.length, [16, 17, 19, 20, 26], 0, true); this.sprites(E, 'starry', T.g0, gx * gy, [16, 18, 19, 20, 21, 26], 0, false);
      this.sprites(E, 'ghost', this.make('g1', sw, sh, F), bx * by * ghosts.length, [16, 17, 19, 20, 26], 1, true);
      this.pass(E, deep ? 'finalFlareDeep' : 'finalFlare', out, F, [0, 1, 2, ...(deep ? [5] : []), 16, 22, 23, 24, 25, 26], { 22: 'g0', 23: 'g1', 24: 'm0', 25: 'q0', 26: 'sum' }); dev.queue.submit([E.finish()]); while (this.gone?.length) this.gone.pop().destroy();
    },
    /** Builds the shaders in the background, so the first click on an effect answers at once. */
    warm() {
      if (this.warmed) return; this.warmed = true; const F = 'rgba16float', full = 'rgba32float', add = (key, plan) => this.pipes[key] || this.dev.createRenderPipelineAsync(plan).then(p => { this.pipes[key] ??= p; }, () => { });
      for (const n of ['lights', 'lightsDeep', 'rows', 'rowsDeep', 'halving', 'halvingX', 'widen', 'widenX', 'tame', 'tameHard', 'starMake', 'finalFlare', 'finalFlareDeep', 'softX', 'softY', 'ring', 'finalHalo']) add(n + F, this.plan(n, F));
      for (const n of ['tiles', 'tilesBig']) add(n + [full, full], this.plan(n, [full, full])); add('total' + full, this.plan('total', full)); for (const [n, big] of [['ghost', 0], ['ghost', 1], ['starry', 0]]) add(n + big, this.spritePlan(n, big));
    },
    spritePlan(name, big) { const add = { srcFactor: 'one', dstFactor: 'one' }; return { layout: 'auto', vertex: { module: this.mod, entryPoint: name + 'V', constants: name === 'ghost' ? { BIG: big } : {} }, fragment: { module: this.mod, entryPoint: name, targets: [{ format: 'rgba16float', blend: { color: add, alpha: add } }] } }; },
    /** Adds many small pictures of light on top of each other. */
    sprites(enc, name, target, count, binds, big, clear) {
      const { dev } = this, p = this.pipes[name + big] ??= dev.createRenderPipeline(this.spritePlan(name, big));
      const res = { 16: { buffer: this.opt }, 17: { buffer: this.gho }, 18: this.wrap ??= dev.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat' }) }, tex = { 19: big ? 'flux2' : 'flux', 20: big ? 'spot2' : 'spot', 21: this.star, 26: 'sum' };
      const g = dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries: binds.map(b => ({ binding: b, resource: res[b] || this.tex[tex[b]].createView() })) });
      const q = enc.beginRenderPass({ colorAttachments: [{ view: target.createView(), loadOp: clear ? 'clear' : 'load', storeOp: 'store' }] }); q.setPipeline(p); q.setBindGroup(0, g); if (count) q.draw(6, count); q.end();
    },
  });

  DM.wgsl += `
struct Optic { small:vec2f, limit:f32, boost:f32, at:vec2f, radius:f32, depth:f32, lamp:vec3f, own:f32, waveAt:f32, waveWidth:f32, waveForce:f32, wavePower:f32,
  ghost:f32, streak:f32, star:f32, haze:f32, streakTint:vec3f, squeeze:f32, blades:f32, round:f32, turn:f32, count:f32, grid:vec2f, starQ:f32, gain:f32, haloTint:vec3f, halo:f32, ringR:f32, keep:f32, pad:vec2f, pad2:vec4f };
struct Ghost { place:vec4f, size:vec4f, rim:vec4f, rimSize:vec4f, light:vec4f };
@group(0) @binding(16) var<uniform> op:Optic;
@group(0) @binding(17) var<uniform> gh:array<Ghost,24>;
@group(0) @binding(18) var wrap:sampler;
@group(0) @binding(19) var fluxT:texture_2d<f32>;
@group(0) @binding(20) var spotT:texture_2d<f32>;
@group(0) @binding(21) var starT:texture_2d<f32>;
@group(0) @binding(22) var aT:texture_2d<f32>;
@group(0) @binding(23) var bT:texture_2d<f32>;
@group(0) @binding(24) var cT:texture_2d<f32>;
@group(0) @binding(25) var eT:texture_2d<f32>;
@group(0) @binding(26) var sumT:texture_2d<f32>;
@group(0) @binding(27) var baseT:texture_2d<f32>;
override BIG:f32=0.;

// Light of a highlight in linear values. Cameras clip lamps and the sun, so what is close to white counts for much more than its pixel value.
fn bright(v:vec3f)->vec3f { let m=max(v.r,max(v.g,v.b)); let k=smoothstep(.72,1.,m); return toLin(v)*smoothstep(op.limit,op.limit+.012+.13*(1.-op.limit),m)*(1.+op.boost*k*k*k); }
// A lamp in the picture stays a light source for the lens, even when a layer below has darkened the scene.
fn seen(i:vec2i)->vec3f { return max(textureLoad(src,i,0).rgb,textureLoad(baseT,i,0).rgb*op.keep); }
fn passing(d:f32)->f32 { let a=(d-op.waveAt)/op.waveWidth; return mix(1.,exp(-a*a)*op.wavePower,op.waveForce); }
// The placed light: a small disc at one depth. Things nearer than that hide it.
fn disc(q:vec2f,d:f32,soft:f32)->f32 { let r=length(q-op.at*p.size)/p.size.y; let R=max(op.radius,soft/p.size.y); let k=op.radius/R; return k*k*exp(-2.2*r*r/(R*R))*(1.-smoothstep(op.depth+.006,op.depth+.03,d)); }   // k: a light smaller than a pixel keeps its total
fn samples(to:vec2f)->vec2i { return vec2i(clamp(ceil(p.size/to-.05),vec2f(1.),vec2f(16.))); }
fn gatherLight(q:vec2f,to:vec2f)->vec4f {
  let k=p.size/to; let n=samples(to); var c=vec3f(0.); let top=vec2i(p.size)-1;
  for(var y=0;y<n.y;y++){for(var x=0;x<n.x;x++){
    let u=(q-.5+(vec2f(f32(x),f32(y))+.5)/vec2f(n))*k; let i=min(vec2i(u),top);
    c+=bright(seen(i));
  }}
  return vec4f(c/f32(n.x*n.y),1.);
}
fn gatherDeep(q:vec2f,to:vec2f)->vec4f {
  let k=p.size/to; let n=samples(to); var c=vec3f(0.); let top=vec2i(p.size)-1;
  for(var y=0;y<n.y;y++){for(var x=0;x<n.x;x++){
    let u=(q-.5+(vec2f(f32(x),f32(y))+.5)/vec2f(n))*k; let i=min(vec2i(u),top); let d=textureLoad(dT,i,0).r;
    if(op.own>.5){ c+=op.lamp*disc(vec2f(i)+.5,d,max(k.x,k.y)*.75); } else { c+=bright(seen(i))*passing(d); }
  }}
  return vec4f(c/f32(n.x*n.y),1.);
}
@fragment fn lights(@builtin(position) q:vec4f)->@location(0) vec4f { return gatherLight(q.xy,op.small); }
@fragment fn lightsDeep(@builtin(position) q:vec4f)->@location(0) vec4f { return gatherDeep(q.xy,op.small); }
@fragment fn rows(@builtin(position) q:vec4f)->@location(0) vec4f { return gatherLight(q.xy,vec2f(round(op.small.x*.5),op.small.y*2.)); }
@fragment fn rowsDeep(@builtin(position) q:vec4f)->@location(0) vec4f { return gatherDeep(q.xy,vec2f(round(op.small.x*.5),op.small.y*2.)); }

fn tap(t:texture_2d<f32>,uv:vec2f)->vec4f { return textureSampleLevel(t,smp,uv,0.); }
@fragment fn halving(@builtin(position) q:vec4f)->@location(0) vec4f {
  let e=1./vec2f(textureDimensions(aT)); let uv=q.xy*2.*e; var c=vec4f(0.);                       // 4 x 4 samples, weights 1 3 3 1
  for(var y=-1;y<=1;y+=2){for(var x=-1;x<=1;x+=2){ c+=tap(aT,uv+vec2f(f32(x),f32(y))*.75*e); }}
  return c*.25;
}
fn tamed(q:vec2f)->vec3f { let a=dot(tent(bT,q/vec2f(textureDimensions(aT))).rgb,K); return textureLoad(aT,vec2i(q),0).rgb/(1.+a*(1.-op.own)); }
@fragment fn tame(@builtin(position) q:vec4f)->@location(0) vec4f { return vec4f(tamed(q.xy),1.); }
// Streaks, ghosts and stars belong to small, intense lights. Large bright areas mostly add haze.
fn punch(c:vec3f)->vec3f { return c*mix(.1,1.,smoothstep(1.5,9.,dot(c,K))); }
@fragment fn tameHard(@builtin(position) q:vec4f)->@location(0) vec4f { return vec4f(punch(tamed(q.xy)),1.); }
@fragment fn widen(@builtin(position) q:vec4f)->@location(0) vec4f { return tent(aT,q.xy*.5/vec2f(textureDimensions(aT)))+textureLoad(bT,vec2i(q.xy),0); }
@fragment fn halvingX(@builtin(position) q:vec4f)->@location(0) vec4f { let e=1./vec2f(textureDimensions(aT)); let uv=vec2f(q.x*2.,q.y)*e; let o=vec2f(.75*e.x,0.); return (tap(aT,uv-o)+tap(aT,uv+o))*.5; }
@fragment fn widenX(@builtin(position) q:vec4f)->@location(0) vec4f {
  let e=1./vec2f(textureDimensions(aT)); let uv=vec2f(q.x*.5,q.y)*e; let o=vec2f(e.x,0.);
  return (tap(aT,uv-o)+2.*tap(aT,uv)+tap(aT,uv+o))*.25*.8+textureLoad(bT,vec2i(q.xy),0);
}

// One light per tile: how much light, where its centre is, how large it is.
struct Tile { @location(0) flux:vec4f, @location(1) spot:vec4f };
@fragment fn tiles(@builtin(position) q:vec4f)->Tile { return tileOf(q.xy,op.grid); }
@fragment fn tilesBig(@builtin(position) q:vec4f)->Tile { return tileOf(q.xy,ceil(op.grid*.5)); }
fn tileOf(q:vec2f,grid:vec2f)->Tile {
  let dim=vec2f(textureDimensions(aT)); let a=floor((q-.5)/grid*dim); let b=min(floor((q+.5)/grid*dim),dim); var f=vec3f(0.); var s=1e-9; var m=vec2f(0.); var mm=0.; var top=0.;
  for(var y=a.y;y<b.y;y+=1.){for(var x=a.x;x<b.x;x+=1.){ let c=punch(textureLoad(aT,vec2i(vec2f(x,y)),0).rgb); let l=dot(c,K); let u=vec2f(x,y)-a; top=max(top,l); f+=c; s+=l; m+=u*l; mm+=dot(u,u)*l; }}
  let o=m/s; return Tile(vec4f(f/(dim.y*dim.y),s/(dim.y*dim.y)),vec4f((a+o+.5)/dim,sqrt(max(0.,mm/s-dot(o,o))*.5)/dim.y,top));
}
@fragment fn total(@builtin(position) q:vec4f)->@location(0) vec4f { let d=vec2i(textureDimensions(fluxT)); var s=0.; for(var y=0;y<d.y;y++){for(var x=0;x<d.x;x++){ s+=textureLoad(fluxT,vec2i(x,y),0).a; }} return vec4f(s); }
// Many lights together do not flare without end: a camera is exposed for the whole scene.
fn exposure()->f32 { return pow(1.+textureLoad(sumT,vec2i(0),0).r/.05,-1.25); }
struct Sprite { @builtin(position) pos:vec4f, @location(0) x:vec2f, @location(1) @interpolate(flat) id:u32, @location(2) @interpolate(flat) light:vec2f, @location(3) @interpolate(flat) color:vec3f, @location(4) @interpolate(flat) soft:f32 };
fn corner(v:u32)->vec2f { return vec2f(select(-1.,1.,v==1u||v==2u||v==4u),select(-1.,1.,v==2u||v==4u||v==5u)); }
fn place(c:vec2f,h:vec2f,v:u32,asp:f32)->vec4f { let x=(c+corner(v)*h)*2.; return vec4f(x.x/asp,-x.y,0.,1.); }
@vertex fn ghostV(@builtin(vertex_index) v:u32, @builtin(instance_index) n:u32)->Sprite {
  let N=u32(op.count); let g=n%N; let w=textureDimensions(fluxT).x; let t=vec2i(i32((n/N)%w),i32((n/N)/w)); let f=textureLoad(fluxT,t,0); var o:Sprite; o.pos=vec4f(9.,9.,9.,1.);
  if(f.a<1e-7){ return o; }
  let q=gh[g]; let sp=textureLoad(spotT,t,0); let asp=op.small.x/op.small.y; let L=(sp.xy-.5)*vec2f(asp,1.); let far=length(L);
  o.soft=abs(q.place.y)*sp.z*1.7+.002; let r=max(abs(q.size.x),max(abs(q.size.y),abs(q.size.z)))/cos(3.14159265/op.blades)+o.soft; let spread=max(abs(q.place.x-q.place.y),abs(q.place.z-q.place.y))*far;
  if((r+spread>.22)!=(BIG>.5)){ return o; }
  let h=vec2f((r+spread)*op.squeeze,r+spread); o.pos=place(q.place.y*L,h,v,asp); o.x=q.place.y*L+corner(v)*h; o.id=g; o.light=L; o.color=f.rgb*q.light.rgb*op.ghost*pow(exposure(),.8); return o;
}
fn blade(a:vec2f)->f32 { let r=length(a); let s=6.2831853/op.blades; let f=(fract((atan2(a.y,a.x)-op.turn)/s+.5)-.5)*s; return r*mix(cos(f),1.,op.round); }
@fragment fn ghost(i:Sprite)->@location(0) vec4f {
  let g=gh[i.id]; let k=vec2f(1./op.squeeze,1.); let x=i.x*k; let L=i.light*k; var c=vec3f(0.);
  for(var j=0;j<3;j++){
    let R=g.size[j]; let r=blade((x-g.place[j]*L)/R); let s=clamp(i.soft/abs(R),.012,1.); let e=length(x-g.rim[j]*L)/g.rimSize[j];
    let rim=exp(-(1.-r)*(1.-r)*60.); c[j]=(1.-smoothstep(1.-s,1.+s,r))*(1.-smoothstep(.94,1.02,e))*(.8+.35*r*r+.5*rim*(1.-s));   // brighter towards the edge, as through real glass
  }
  return vec4f(c*i.color,1.);
}
// Star: diffraction at the aperture blades. Far field of the polygon (sum over its edges), added up over the visible wavelengths; longer waves spread wider.
// Stored by angle and log of the distance, times distance squared.
const NEAR=.0015; const SPAN=6.7;
@fragment fn starMake(@builtin(position) q:vec4f)->@location(0) vec4f {
  var c=vec3f(0.); var w=vec3f(1e-6); let n=i32(op.blades); let h=tan(3.14159265/op.blades); let area=op.blades*h;
  for(var j=0;j<56;j++){
    let u=(q.xy-.5+vec2f(fract(f32(j)*.7548777+.3),fract(f32(j)*.5698403+.7)))/vec2f(2048.,160.); let a=u.x*6.2831853; let l=.4+.3*(f32(j)+.5)/56.;
    let k=op.starQ*NEAR*exp(u.y*SPAN)*.55/l; let v=vec2f(cos(a),sin(a))*k; var F=vec2f(0.);
    for(var e=0;e<n;e++){for(var b=-1;b<=1;b++){                                                   // each blade slightly bent, none perfectly placed
      let g=f32(e)*6.2831853/op.blades+f32(b)*.016+.009*sin(f32(e)*7.3+1.); let o=vec2f(cos(g),sin(g)); let t=vec2f(-o.y,o.x); let hh=h/3.;
      let s=dot(v,t)*hh; let z=select(sin(s)/s,1.,abs(s)<1e-3); let y=dot(v,o)*(1.+.012*sin(f32(e)*3.1))+dot(v,t)*f32(b)*2.*hh; F+=dot(v,o)*2.*hh*z/(k*k)*vec2f(sin(y),cos(y));
    }}
    let m=vec3f(exp(-(l-.605)*(l-.605)/.0036),exp(-(l-.545)*(l-.545)/.0036),exp(-(l-.455)*(l-.455)/.0017)); c+=m*dot(F,F)*k*k/(39.478*area); w+=m;
  }
  return vec4f(c/w,1.);
}
@vertex fn starryV(@builtin(vertex_index) v:u32, @builtin(instance_index) n:u32)->Sprite {
  let w=textureDimensions(fluxT).x; let t=vec2i(i32(n%w),i32(n/w)); let f=textureLoad(fluxT,t,0); let sp=textureLoad(spotT,t,0); var o:Sprite; o.pos=vec4f(9.,9.,9.,1.);
  var k=op.star*mix(1.,.4,op.round); if(f.a<1e-7||k<=0.){ return o; }                  // weaker with a wide open, nearly round aperture
  // Only a lamp makes a star: its light sits in one spot. A bright wall or sky fills its surroundings evenly.
  var s=0.; var top=1e-6; let end=vec2i(textureDimensions(fluxT))-1; for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){ let u=clamp(t+vec2i(x,y),vec2i(0),end); s+=textureLoad(fluxT,u,0).a; top=max(top,textureLoad(spotT,u,0).w); }}
  k*=(1.-smoothstep(.08,.45,s*op.small.y*op.grid.x*op.grid.y/(op.small.x*top)))*smoothstep(1.5,8.,top); if(k<=0.){ return o; }
  let asp=op.small.x/op.small.y; let L=(sp.xy-.5)*vec2f(asp,1.); o.color=f.rgb*k*9.*sqrt(exposure()); let r=min(1.,sqrt(dot(o.color,K)*.02/.0012)); if(r<.006){ return o; }
  o.pos=place(L,vec2f(r),v,asp); o.x=corner(v)*r; o.light=L; o.soft=r; return o;
}
@fragment fn starry(i:Sprite)->@location(0) vec4f {
  let r=length(i.x); let e=max(0.,1.-r/i.soft); let u=vec2f((atan2(i.x.y,i.x.x)-op.turn)/6.2831853,log(max(r,NEAR)/NEAR)/SPAN);
  return vec4f(i.color*textureSampleLevel(starT,wrap,u,0.).rgb/(r*r+2e-5)*e*e,1.);
}

// Adds light like film and sensors do: true addition while there is room, then a soft shoulder instead of hard clipping.
fn expose(o:vec3f,f:vec3f)->vec3f { let c=toLin(o); let room=max(vec3f(1.)-c,vec3f(1e-3)); return toSrgb(c+room*(1.-exp(-f/room))); }
fn flareLight(uv:vec2f)->vec3f {
  let s=tent(eT,uv).rgb; let b=max(op.streakTint,vec3f(.002));
  return (tap(aT,uv).rgb+tent(bT,uv).rgb+tent(cT,uv).rgb*op.haze*.05*exposure()+dot(s,K)*b*op.streak*.18*pow(exposure(),.65))*op.gain;
}
@fragment fn finalFlare(@builtin(position) q:vec4f)->@location(0) vec4f { let o=textureLoad(src,vec2i(q.xy),0).rgb; return finish(expose(o,flareLight(q.xy/p.size)),o,q.xy); }
@fragment fn finalFlareDeep(@builtin(position) q:vec4f)->@location(0) vec4f {
  let i=vec2i(q.xy); let o=textureLoad(src,i,0).rgb; var f=flareLight(q.xy/p.size); if(op.own>.5){ f+=op.lamp*disc(q.xy,textureLoad(dT,i,0).r,1.2); } return finish(expose(o,f),o,q.xy);
}

// Halation. Bright light goes through the film, bounces off the back of its base and exposes the emulsion again from behind. Beyond the
// critical angle all of it is reflected, which gives the ring; its brightness falls with cos^4. The red layer lies nearest to the base.
fn soften(q:vec2f,dir:vec2f)->vec4f { let s=max(.6,op.ringR*.17); var c=vec4f(0.); var n=0.; let top=vec2i(textureDimensions(aT))-1; let m=i32(min(12.,ceil(s*2.5)));
  for(var i=-m;i<=m;i++){ let w=exp(-.5*f32(i*i)/(s*s)); c+=w*textureLoad(aT,clamp(vec2i(q)+vec2i(dir)*i,vec2i(0),top),0); n+=w; } return c/n; }
@fragment fn softX(@builtin(position) q:vec4f)->@location(0) vec4f { return soften(q.xy,vec2f(1.,0.)); }
@fragment fn softY(@builtin(position) q:vec4f)->@location(0) vec4f { return soften(q.xy,vec2f(0.,1.)); }
fn back(x:f32)->f32 { let t=x*.906; let c=1.+t*t; return mix(.45,1.,smoothstep(.6,1.15,x))/(c*c)+1.6*exp(-x*x/.14); }        // x = distance / ring radius
@fragment fn ring(@builtin(position) q:vec4f)->@location(0) vec4f {
  let d=vec2f(textureDimensions(aT)); let uv=q.xy/d; var c=vec4f(0.); var n=0.;
  for(var j=0;j<7;j++){ let x=f32(j)*.32; let m=max(1,j*6); let w=back(x)*select(x*.32*6.2831853,.0804,j==0)/f32(m);
    for(var i=0;i<m;i++){ let a=(f32(i)+.5*f32(j&1))*6.2831853/f32(m); c+=w*tap(aT,uv+vec2f(cos(a),sin(a))*x*op.ringR/d); n+=w; } }
  return vec4f((c/n).rgb*.86+tent(bT,uv).rgb*.14,1.);
}
@fragment fn finalHalo(@builtin(position) q:vec4f)->@location(0) vec4f {
  // Evenly bright areas keep their colour: what they send out they also get back. Dark points right beside a lamp take the full glow.
  let o=textureLoad(src,vec2i(q.xy),0).rgb; let uv=q.xy/p.size; let f=max(vec3f(0.),tent(bT,uv).rgb-tent(aT,uv).rgb*smoothstep(.1,.5,dot(toLin(o),K)));
  return finish(expose(o,dot(f,vec3f(.4,.45,.15))*max(op.haloTint,vec3f(.0005))*op.halo*.2),o,q.xy);
}
`;
}
