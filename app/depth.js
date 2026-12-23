'use strict';
// Depth engine. Photos: Depth Anything V2 (Small). Video: Video Depth Anything (Small), windowing and stitching as in the
// official infer_video_depth(). Both share one image encoder. Output is relative INVERSE depth: larger = nearer.
{
  const FILES = [['onnxruntime.js', .1], ['mediabunny.js', .8], ['mediabunny-prores.js', .3], ['runtime-glue.js', .1], ['runtime-wasm.js', 9], ['pos-embed.js', 3],
    ['encoder-1.js', 12], ['encoder-2.js', 12], ['encoder-3.js', 12], ['encoder-4.js', 12], ['encoder-5.js', 9], ['image-head.js', 7], ['temporal-1.js', 12], ['temporal-2.js', 5], ['decoder.js', 1]];
  const LEN = 32, OVERLAP = 10, KEY = [0, 12, 24, 25, 26, 27, 28, 29, 30, 31], BLEND = 8, STEP = LEN - OVERLAP;
  const S = {}, posCache = new Map();
  let dev, prep, pos0, chain = Promise.resolve();

  const E = DM.engine = {
    gpu: '',
    async boot(status) {
      if (!navigator.gpu) throw new Error('This browser has no WebGPU. Open the app in a current version of Chrome or Edge.');
      const ad = await navigator.gpu.requestAdapter();
      if (!ad) throw new Error('No usable graphics card was found. Check that hardware acceleration is on in the browser settings.');
      if (!ad.features.has('shader-f16')) throw new Error('This graphics card does not support 16-bit shaders, which the depth model needs.');
      E.gpu = [{ nvidia: 'NVIDIA', amd: 'AMD', intel: 'Intel', apple: 'Apple' }[ad.info.vendor] || ad.info.vendor, ad.info.architecture].join(' ');
      const total = FILES.reduce((a, f) => a + f[1], 0); let got = 0;
      const load = async ([f, mb]) => { await DM.script('engine/' + f); got += mb; status('Loading depth model', got / total); };
      for (const f of FILES.slice(0, 3)) await load(f);       // libraries depend on each other
      await Promise.all(FILES.slice(3).map(load));
      MediabunnyProres.registerProresDecoder();
      status('Starting the graphics card', 1);
      ort.env.logLevel = 'error';
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = { mjs: URL.createObjectURL(new Blob([await DM.take('runtime-glue')], { type: 'text/javascript' })) };
      ort.env.wasm.wasmBinary = await DM.take('runtime-wasm');
      // The runtime creates the GPU device; ask for full-size textures at the same time so large photos fit.
      const P = GPUAdapter.prototype, orig = P.requestDevice;
      P.requestDevice = function (d = {}) { return orig.call(this, { ...d, requiredLimits: { ...d.requiredLimits, maxTextureDimension2D: this.limits.maxTextureDimension2D } }); };
      try { for (const n of ['encoder', 'image-head']) await session(n); } finally { P.requestDevice = orig; }
      dev = E.device = await ort.env.webgpu.device;
      dev.lost.then(i => E.onlost?.(i.message));
      pos0 = new Float32Array((await DM.take('pos-embed')).buffer);
      prep = makePrep();
    },

    /** Network size, same rule as the official code: short side `base`, multiples of 14, very wide clips reduced. */
    size(W, H, base) {
      const r = Math.max(W, H) / Math.min(W, H);
      const s = r > 1.78 ? Math.round(Math.trunc(base * 1.777 / r) / 14) * 14 : base, k = Math.max(s / W, s / H);
      const f = x => { const y = Math.round(x / 14) * 14; return y < s ? Math.ceil(x / 14 - 1e-9) * 14 : y; };
      return [f(k * W), f(k * H)];
    },

    /** One still image -> { data, w, h } */
    still: (canvas, base) => lock(async () => {
      let [w, h] = E.size(canvas.width, canvas.height, base);
      while ((w / 14) * (h / 14) > 7000) { base -= 14; [w, h] = E.size(canvas.width, canvas.height, base); }
      const f = await encode(canvas, w, h), o = await S['image-head'].run(f), d = await read(o.depth.gpuBuffer, w * h * 4);
      free(f); free(o);
      return { data: new Float32Array(d), w, h };
    }),

    /** A clip of `count` frames. `next()` gives a canvas with the next frame; `emit(i, Float32Array)` gets finished frames in order. */
    clip: (count, w, h, next, emit, signal, progress) => lock(async () => {
      await session('temporal'); await session('decoder');
      const ph = h / 14, pw = w / 14, one = 384 * ph * pw * 2, p3n = 64 * 4 * ph * pw * 2, n = w * h;
      const F2 = buffer(one * LEN), F3 = buffer(one * LEN), P3 = buffer(p3n);
      let cur = null, taken = 0, out = 0, ready = [], ref = null, last = null;
      try {
        for (let start = 0; start < count; start += STEP) {
          const prev = cur;
          cur = prev ? KEY.map(k => prev[k]) : [];
          if (prev) for (const f of new Set(prev)) if (!cur.includes(f)) free(f);
          while (cur.length < LEN) {
            signal.throwIfAborted();
            if (taken < count) {
              last = await encode(await next(), w, h);
              if (++taken % 3 === 0) await dev.queue.onSubmittedWorkDone();
              progress?.(taken / count);
            }
            cur.push(last);                                    // past the end: repeat the last frame
          }
          const c = dev.createCommandEncoder();
          cur.forEach((f, i) => { c.copyBufferToBuffer(f.f2.gpuBuffer, 0, F2, i * one, one); c.copyBufferToBuffer(f.f3.gpuBuffer, 0, F3, i * one, one); });
          dev.queue.submit([c.finish()]);
          const t = await S.temporal.run({ f2: tensor(F2, [LEN, 384, ph, pw]), f3: tensor(F3, [LEN, 384, ph, pw]) });
          const d = [];
          for (let i = 0; i < LEN; i++) {
            signal.throwIfAborted();
            const c = dev.createCommandEncoder(); c.copyBufferToBuffer(t.p3.gpuBuffer, i * p3n, P3, 0, p3n); dev.queue.submit([c.finish()]);
            const o = await S.decoder.run({ f0: cur[i].f0, f1: cur[i].f1, p3: tensor(P3, [1, 64, 2 * ph, 2 * pw]) });
            d.push(read(o.depth.gpuBuffer, n * 4).then(b => (free(o), new Float32Array(b))));
            if (i % 4 === 3) await d[i];
          }
          const raw = await Promise.all(d);
          free(t);
          if (!ref) { ready = raw; ref = [raw[0].slice(), raw[12].slice()]; }
          else {
            // Least-squares scale and shift from the two shared key frames, then an 8-frame linear cross-fade.
            const [s, b] = fit([raw[0], raw[1]], ref), fix = a => { for (let i = 0; i < n; i++) { const v = a[i] * s + b; a[i] = v > 0 ? v : 0; } return a; };
            for (let j = 0; j < BLEND; j++) { const a = ready[ready.length - BLEND + j], q = fix(raw[j + 2]), m = j / (BLEND - 1); for (let i = 0; i < n; i++) a[i] = a[i] * (1 - m) + q[i] * m; }
            for (let j = OVERLAP; j < LEN; j++) ready.push(fix(raw[j]));
            ref = [ref[0], raw[12].slice()];
          }
          const hold = start + STEP >= count ? 0 : BLEND;
          while (ready.length > hold) { const a = ready.shift(); if (out < count) await emit(out++, a); }
        }
      } finally {
        await dev.queue.onSubmittedWorkDone();
        for (const f of new Set(cur || [])) if (f) free(f);
        for (const b of [F2, F3, P3]) b.destroy();
      }
    }),
  };

  const lock = f => { const r = chain.then(f, f); chain = r.catch(() => { }); return r; };
  const free = o => { for (const k in o) o[k].dispose?.(); };
  const buffer = (size, usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST) => dev.createBuffer({ size: Math.ceil(size / 16) * 16, usage });
  const tensor = (b, dims, dataType = 'float16') => ort.Tensor.fromGpuBuffer(b, { dataType, dims });
  const session = async n => S[n] ??= await ort.InferenceSession.create(await DM.take(n), { executionProviders: ['webgpu'], preferredOutputLocation: 'gpu-buffer' });
  async function read(src, size) {
    const b = buffer(size, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST), c = dev.createCommandEncoder();
    c.copyBufferToBuffer(src, 0, b, 0, size); dev.queue.submit([c.finish()]);
    await b.mapAsync(GPUMapMode.READ);
    const r = b.getMappedRange().slice(0, size); b.destroy(); return r;
  }
  function fit(p, t) {
    let a = 0, b = 0, n = 0, c = 0, d = 0;
    for (let k = 0; k < 2; k++) for (let i = 0, x = p[k], y = t[k]; i < x.length; i++) { a += x[i] * x[i]; b += x[i]; c += x[i] * y[i]; d += y[i]; n++; }
    const det = a * n - b * b;
    return det ? [(n * c - b * d) / det, (a * d - b * c) / det] : [1, 0];
  }

  async function encode(canvas, w, h) {
    const pixels = prep(canvas, w, h);
    return S.encoder.run({ pixels: tensor(pixels, [1, 3, h, w], 'float32'), pos: tensor(posFor(h / 14, w / 14), [1, h * w / 196 + 1, 384], 'float32') });
  }

  /** Position embedding resized from the trained 37x37 grid (bicubic, a=-0.75, offset 0.1: DINOv2's own formula). */
  function posFor(h, w) {
    const key = h + 'x' + w;
    if (posCache.has(key)) return posCache.get(key);
    const C = 384, N = 37, out = new Float32Array((h * w + 1) * C);
    out.set(pos0.subarray(0, C));
    const same = h === N && w === N;
    const axis = n => Array.from({ length: n }, (_, i) => {
      const x = same ? i : (i + .5) * N / (n + .1) - .5, f = Math.floor(x), t = x - f, A = -.75;
      const k = d => (d = Math.abs(d), d <= 1 ? (A + 2) * d ** 3 - (A + 3) * d * d + 1 : d < 2 ? A * (d ** 3 - 5 * d * d + 8 * d - 4) : 0);
      return [-1, 0, 1, 2].map(j => [Math.min(N - 1, Math.max(0, f + j)), k(t - j)]);
    });
    const ay = axis(h), ax = axis(w);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x + 1) * C;
      for (const [iy, wy] of ay[y]) for (const [ix, wx] of ax[x]) { const s = (iy * N + ix + 1) * C, k = wy * wx; if (k) for (let c = 0; c < C; c++) out[o + c] += pos0[s + c] * k; }
    }
    const b = buffer(out.byteLength); dev.queue.writeBuffer(b, 0, out); posCache.set(key, b); return b;
  }

  /** Canvas -> normalised planar RGB in a GPU buffer, resized with an antialiased bicubic filter. */
  function makePrep() {
    const module = dev.createShaderModule({ code: `
      struct P { W:u32, H:u32, w:u32, h:u32 };
      @group(0) @binding(0) var<uniform> p:P;
      @group(0) @binding(1) var src:texture_2d<f32>;
      @group(0) @binding(2) var<storage,read_write> mid:array<vec4f>;
      @group(0) @binding(3) var<storage,read_write> dst:array<f32>;
      fn k(x:f32)->f32 { let d=abs(x); if(d<1.){return 1.5*d*d*d-2.5*d*d+1.;} if(d<2.){return -.5*d*d*d+2.5*d*d-4.*d+2.;} return 0.; }
      @compute @workgroup_size(8,8) fn hor(@builtin(global_invocation_id) g:vec3u) {
        if(g.x>=p.w||g.y>=p.H){return;}
        let r=f32(p.W)/f32(p.w); let s=max(r,1.); let c=(f32(g.x)+.5)*r-.5;
        var a=vec3f(0.); var n=0.;
        for(var i=i32(ceil(c-2.*s)); i<=i32(floor(c+2.*s)); i++) { let q=k((f32(i)-c)/s); n+=q; a+=q*textureLoad(src,vec2i(clamp(i,0,i32(p.W)-1),i32(g.y)),0).rgb; }
        mid[g.y*p.w+g.x]=vec4f(a/n,0.);
      }
      @compute @workgroup_size(8,8) fn ver(@builtin(global_invocation_id) g:vec3u) {
        if(g.x>=p.w||g.y>=p.h){return;}
        let r=f32(p.H)/f32(p.h); let s=max(r,1.); let c=(f32(g.y)+.5)*r-.5;
        var a=vec3f(0.); var n=0.;
        for(var i=i32(ceil(c-2.*s)); i<=i32(floor(c+2.*s)); i++) { let q=k((f32(i)-c)/s); n+=q; a+=q*mid[u32(clamp(i,0,i32(p.H)-1))*p.w+g.x].rgb; }
        a=(a/n-vec3f(.485,.456,.406))/vec3f(.229,.224,.225);
        let o=g.y*p.w+g.x; let z=p.w*p.h;
        dst[o]=a.r; dst[o+z]=a.g; dst[o+2u*z]=a.b;
      }` });
    const layout = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: 4, buffer: {} }, { binding: 1, visibility: 4, texture: {} }, { binding: 2, visibility: 4, buffer: { type: 'storage' } }, { binding: 3, visibility: 4, buffer: { type: 'storage' } }] });
    const pl = dev.createPipelineLayout({ bindGroupLayouts: [layout] });
    const [hor, ver] = ['hor', 'ver'].map(entryPoint => dev.createComputePipeline({ layout: pl, compute: { module, entryPoint } }));
    let key, tex, bufs, group;
    return (canvas, w, h) => {
      const W = canvas.width, H = canvas.height, k = [W, H, w, h].join();
      if (k !== key) {
        tex?.destroy(); bufs?.forEach(b => b.destroy()); key = k;
        tex = dev.createTexture({ size: [W, H], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
        bufs = [buffer(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST), buffer(w * H * 16), buffer(w * h * 12)];
        dev.queue.writeBuffer(bufs[0], 0, new Uint32Array([W, H, w, h]));
        group = dev.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: bufs[0] } }, { binding: 1, resource: tex.createView() }, { binding: 2, resource: { buffer: bufs[1] } }, { binding: 3, resource: { buffer: bufs[2] } }] });
      }
      dev.queue.copyExternalImageToTexture({ source: canvas }, { texture: tex }, [W, H]);
      const c = dev.createCommandEncoder(), q = c.beginComputePass();
      q.setBindGroup(0, group);
      q.setPipeline(hor); q.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(H / 8));
      q.setPipeline(ver); q.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8));
      q.end(); dev.queue.submit([c.finish()]);
      return bufs[2];
    };
  }
}
