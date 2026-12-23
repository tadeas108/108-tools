'use strict';
// Turns a frame plus its depth into the final picture on the GPU.
DM.palettes = { grey: 0, inferno: 1, turbo: 2, viridis: 3, magma: 4 };
/** Animation style in the current mode: 'scan' | 'light' | 'flow' | 'move' (focus or fog travels) | null */
DM.style = s => !s.wave ? null : s.mode === 'light' ? 'relight' : s.mode === 'depth' ? s.waveStyle : s.fxStyle;
/** Phase counts turns: repeating, or 0..1 once over the whole clip. */
DM.phase = (s, t, total) => s.timing === 'once' ? Math.min(1, t / total) : t * s.waveSpeed;
DM.turn = (s, phase) => { if (s.timing === 'once') return Math.min(1, phase); const p = phase - Math.floor(phase); return s.timing === 'bounce' ? 1 - Math.abs(2 * p - 1) : p; };
/** Sweep between two depths (0 = farthest, 1 = nearest). A front runs from one to the other; there and back swaps the ends. */
DM.scan = (s, phase) => {
  let from = 1 - s.fromD / 100, to = 1 - s.toD / 100, p = s.timing === 'once' ? Math.min(1, phase) : phase - Math.floor(phase);
  if (s.timing === 'bounce' && (p *= 2) >= 1) { p -= 1; [from, to] = [to, from]; }
  const dir = to < from ? -1 : 1, len = Math.max(.001, Math.abs(to - from)), trail = Math.max(.02, s.scanTrail / 100 * 1.2), w = .004 + (1 - s.waveSharp / 100) ** 2 * .09, head = p * (len + trail + 4 * w) - 2 * w;
  return { from, dir, len, trail, w, head, at: from + dir * Math.min(len, Math.max(0, head)), on: head > 0 && head < len };
};
DM.moved = (s, phase) => { const p = DM.turn(s, phase), e = p * p * (3 - 2 * p); return 1 - (s.fromD + (s.toD - s.fromD) * e) / 100; };
/** Relight: where the light is (0 = farthest, 1 = nearest) and how bright. A repeating sweep fades at its ends so it never pops. */
DM.lamp = (s, phase) => {
  if (!s.wave) return [1 - s.lightAt / 100, 1];
  const p = DM.turn(s, phase), f = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  return [1 - (s.fromD + (s.toD - s.fromD) * p) / 100, s.timing === 'loop' ? f(p / .12) * f((1 - p) / .12) : 1];
};
DM.limits = s => s.mode === 'depth' ? [Math.max(s.near, s.far + 1) / 100, s.far / 100] : [1, 0];
DM.metres = (s, d) => 1 / (1 / s.farM + Math.min(1, Math.max(0, d)) * (1 / s.nearM - 1 / s.farM));
DM.step = s => { const x = (s.farM - s.nearM) / 10; return [.1, .2, .5, 1, 2, 5, 10, 20, 50].find(v => v >= x) || 100; };
/** Scale along the bottom: far on the left, near on the right, with the scan position. */
DM.ruler = (c, s, phase) => {
  const x = c.getContext('2d'), W = c.width, H = c.height, k = Math.min(W, H) / 720, L = W * .06, R = W * .94, y = H - 46 * k;
  const [near, far] = DM.limits(s), X = u => L + (R - L) * u, q = DM.scan(s, phase), lamp = DM.style(s) === 'relight', move = lamp || DM.style(s) === 'move', u = lamp ? DM.lamp(s, phase)[0] : move ? DM.moved(s, phase) : q.at;
  const dist = u => DM.metres(s, far + u * (near - far)), m = v => (v < 10 ? v.toFixed(1) : Math.round(v)) + ' m';
  x.clearRect(0, 0, W, H);
  const g = x.createLinearGradient(0, H - 130 * k, 0, H); g.addColorStop(0, '#0000'); g.addColorStop(1, '#000c'); x.fillStyle = g; x.fillRect(0, H - 130 * k, W, 130 * k);
  x.strokeStyle = '#fff9'; x.lineWidth = 2 * k; x.beginPath(); x.moveTo(L, y); x.lineTo(R, y); x.stroke();
  x.font = `500 ${15 * k}px Archivo, system-ui, sans-serif`; x.textAlign = 'center'; x.fillStyle = '#fff'; x.textBaseline = 'top';
  let ticks = [0, .25, .5, .75, 1].map(u => [u, Math.round((1 - u) * 100) + '%']);
  if (s.metres) {
    ticks = [[0, m(dist(0))], [1, m(dist(1))]];
    for (const v of [.5, 1, 2, 3, 5, 7, 10, 15, 20, 30, 50, 100, 200]) { const d = (1 / v - 1 / s.farM) / (1 / s.nearM - 1 / s.farM), u = (d - far) / (near - far); if (u > 0 && u < 1 && ticks.every(t => Math.abs(t[0] - u) > .08)) ticks.push([u, v + ' m']); }
  }
  for (const [u, t] of ticks) { x.fillRect(X(u) - k, y - 7 * k, 2 * k, 14 * k); x.fillText(t, X(u), y + 13 * k); }
  const A = X(1 - s.fromD / 100), B = X(1 - s.toD / 100); x.fillStyle = '#fff8'; x.fillRect(Math.min(A, B), y - 3 * k, Math.abs(B - A), 6 * k); x.fillStyle = '#fff';
  if (move || q.on) {
    x.beginPath(); x.arc(X(u), y, 8 * k, 0, 7); x.fill();
    x.font = `700 ${30 * k}px Archivo, system-ui, sans-serif`; x.textBaseline = 'bottom';
    const t = s.metres ? m(dist(u)) : Math.round((1 - u) * 100) + '%', half = x.measureText(t).width / 2; x.fillText(t, Math.min(W - half - 8 * k, Math.max(half + 8 * k, X(u))), y - 14 * k);
  }
};
DM.Renderer = class {
  constructor(dev, canvas) {
    this.dev = dev; this.canvas = canvas; this.tex = {}; this.pipes = {};
    if (canvas) { this.ctx = canvas.getContext('webgpu'); this.format = navigator.gpu.getPreferredCanvasFormat(); this.ctx.configure({ device: dev, format: this.format, alphaMode: 'opaque' }); }
    this.uni = dev.createBuffer({ size: 224, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.smp = dev.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.mod = dev.createShaderModule({ code: DM.wgsl });
    const lut = new Uint8Array(256 * 5 * 4).fill(255);
    for (let i = 0; i < 256; i++) lut.fill(i, i * 4, i * 4 + 3);
    ['inferno', 'turbo', 'viridis', 'magma'].forEach((n, r) => { const s = atob(DM.lut[n]); for (let i = 0; i < 256; i++) for (let c = 0; c < 3; c++) lut[((r + 1) * 256 + i) * 4 + c] = s.charCodeAt(i * 3 + c); });
    this.tex.pal = this.make('pal', 256, 5, 'rgba8unorm');
    dev.queue.writeTexture({ texture: this.tex.pal }, lut, { bytesPerRow: 1024 }, [256, 5]);
  }
  make(name, w, h, format) {
    const t = this.tex[name];
    if (t && t.width === w && t.height === h) return t;
    t?.destroy();
    return this.tex[name] = this.dev.createTexture({ size: [w, h], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
  }
  frame(canvas) {
    this.W = canvas.width; this.H = canvas.height;
    this.dev.queue.copyExternalImageToTexture({ source: canvas }, { texture: this.make('src', this.W, this.H, 'rgba8unorm') }, [this.W, this.H]);
  }
  /** `d` = {data:Uint16Array, w, h, lo, hi}; min/max = range of the whole clip. */
  depth(d, min, max) {
    this.w = d.w; this.h = d.h;
    this.dev.queue.writeTexture({ texture: this.make('dep', d.w, d.h, 'r16uint') }, d.data, { bytesPerRow: d.w * 2 }, [d.w, d.h]);
    const r = Math.max(max - min, 1e-9); this.scale = (d.hi - d.lo) / 65535 / r; this.bias = (d.lo - min) / r;
  }
  pass(enc, entry, target, format, binds) {
    const p = this.pipes[entry + format] ??= this.dev.createRenderPipeline({ layout: 'auto', vertex: { module: this.mod, entryPoint: 'vs' }, fragment: { module: this.mod, entryPoint: entry, targets: [].concat(format).map(format => ({ format })) } });
    const t = this.tex, res = { 0: { buffer: this.uni }, 1: this.smp }, names = { 2: 'src', 3: 'dep', 4: 'guide', 5: 'd', 6: 'd2', 7: 'half', 8: 'far', 9: 'near', 10: 'pal', 13: 'lab' };
    const g = this.dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries: binds.map(b => ({ binding: b, resource: res[b] || t[names[b]].createView() })) });
    const q = enc.beginRenderPass({ colorAttachments: [].concat(target).map(view => ({ view: view.createView?.() ?? view, loadOp: 'clear', storeOp: 'store' })) });
    q.setPipeline(p); q.setBindGroup(0, g); q.draw(3); q.end();
  }
  /** s = settings; target: 'canvas' | 'out' (rgba16float) | 'grey' (r32float) */
  render(s, target = 'canvas', split = -1, phase = 0) {
    const { W, H, dev } = this, blur = s.mode === 'blur', lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    const smooth = s.smooth / 100 * .02 * H, fog = [1, 3, 5].map(i => lin(parseInt(s.fogColor.slice(i, i + 2), 16) / 255));
    const [near, far] = DM.limits(s), scan = DM.scan(s, phase), lamp = DM.lamp(s, phase), style = DM.style(s), at = style === 'move' ? DM.moved(s, phase) : null;
    const focus = at !== null && blur ? at : s.focus / 100, z = at === null ? 0 : 1 / (1 / s.sceneDepth + at * (1 - 1 / s.sceneDepth)), fogStart = at !== null && s.mode === 'fog' ? Math.min(.97, (z - 1) / (s.sceneDepth - 1)) : s.fogStart / 100;
    dev.queue.writeBuffer(this.uni, 0, new Float32Array([W, H, this.w, this.h, this.scale, this.bias, near, far, 1 / s.gamma, +s.invert, +s.isolate, s.target / 100,
      s.range / 100, s.soft / 100, s.edge / 100, { depth: 0, blur: 1, fog: 2, light: 3 }[s.mode], DM.palettes[s.palette], split, target === 'canvas' ? 1 : 0, focus,
      s.focusRange / 100, s.amount / 100 * .09 * H, .045 * H, target === 'canvas' && !s.final ? 110 : 260, s.fog / 100 * 6, fogStart, s.sceneDepth, smooth, ...fog, 0,
      style && style !== 'move' && style !== 'relight' ? s.waveForce / 100 : 0, s.waveCount, DM.turn(s, phase) * (s.waveDir === 'near' ? -1 : 1), 1 + (s.waveSharp / 100) ** 2 * 40, { light: 0, flow: 1, scan: 2 }[style] ?? 0, +s.waveOver, scan.dir, +s.scanLines,
      scan.head, scan.trail, scan.w, s.metres ? DM.step(s) : 0, 1 / s.nearM, 1 / s.farM, scan.from, scan.len,
      ...[1, 3, 5].map(i => lin(parseInt(s.lightColor.slice(i, i + 2), 16) / 255)), lamp[0], .02 + (s.lightWidth / 100) ** 1.5 * .8, s.lightPower / 100 * lamp[1], s.ambient / 100, s.shape / 100]));
    if (DM.hasRuler(s) && target !== 'grey') {
      if (this.rule?.width !== W || this.rule.height !== H) this.rule = DM.canvas(W, H);
      DM.ruler(this.rule, s, phase); dev.queue.copyExternalImageToTexture({ source: this.rule }, { texture: this.make('lab', W, H, 'rgba8unorm'), premultipliedAlpha: true }, [W, H]);
    } else if (!this.tex.lab || this.tex.lab.width > 1) this.make('lab', 1, 1, 'rgba8unorm');
    this.make('guide', this.w, this.h, 'rgba8unorm'); this.make('d', W, H, 'r32float');
    const e = dev.createCommandEncoder(), T = this.tex;
    this.pass(e, 'guide', T.guide, 'rgba8unorm', [0, 1, 2]);
    this.pass(e, 'refine', T.d, 'r32float', [0, 2, 3, 4]);
    if (smooth > .3) { this.make('d2', W, H, 'r32float'); this.pass(e, 'smoothX', T.d2, 'r32float', [0, 5]); this.pass(e, 'smoothY', T.d, 'r32float', [0, 6]); }
    if (blur) {
      const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
      for (const n of ['half', 'far', 'near']) this.make(n, hw, hh, 'rgba16float');
      this.pass(e, 'halve', T.half, 'rgba16float', [0, 2, 5]);
      this.pass(e, 'gather', [T.far, T.near], ['rgba16float', 'rgba16float'], [0, 7]);
    }
    const out = target === 'canvas' ? this.ctx.getCurrentTexture() : this.make(target, W, H, target === 'grey' ? 'r32float' : 'rgba16float');
    if (target === 'grey') this.pass(e, 'grey', out, 'r32float', [0, 5]);
    else this.pass(e, blur ? 'finalBlur' : s.mode === 'light' ? 'finalLight' : 'finalPic', out, target === 'canvas' ? this.format : 'rgba16float', blur ? [0, 1, 2, 5, 8, 9, 13] : s.mode === 'light' ? [0, 2, 3, 5, 13] : [0, 2, 5, 10, 13]);
    dev.queue.submit([e.finish()]);
  }
  /** Pack the last render into bytes: 'i420' (BT.709, video range) or 'be16' (big-endian grey). */
  async bytes(kind) {
    const { W, H, dev } = this, i420 = kind === 'i420', y = i420 ? Math.ceil(W / 4) * 4 : Math.ceil(W / 2) * 4, c = Math.ceil(W / 8) * 4;
    const size = i420 ? y * H + c * H : y * H;
    const st = dev.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), rd = dev.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const src = this.tex[i420 ? 'out' : 'grey'].createView(), e = dev.createCommandEncoder(), q = e.beginComputePass();
    for (const [entry, gx, gy] of i420 ? [['luma', y / 4, H], ['chroma', c / 4, H / 2]] : [['be16', y / 4, H]]) {
      const p = this.pipes[entry] ??= dev.createComputePipeline({ layout: 'auto', compute: { module: this.mod, entryPoint: entry } });
      q.setPipeline(p);
      q.setBindGroup(0, dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: this.uni } }, { binding: 11, resource: src }, { binding: 12, resource: { buffer: st } }] }));
      q.dispatchWorkgroups(Math.ceil(gx / 8), Math.ceil(gy / 8));
    }
    q.end(); e.copyBufferToBuffer(st, 0, rd, 0, size); dev.queue.submit([e.finish()]);
    await rd.mapAsync(GPUMapMode.READ);
    const data = new Uint8Array(rd.getMappedRange().slice(0)); rd.destroy(); st.destroy();
    return i420 ? { data, layout: [{ offset: 0, stride: y }, { offset: y * H, stride: c }, { offset: y * H + c * H / 2, stride: c }] } : { data, stride: y };
  }
  destroy() { for (const k in this.tex) this.tex[k].destroy(); this.uni.destroy(); }
};

DM.wgsl = `
struct P { size:vec2f, low:vec2f, scale:f32, bias:f32, near:f32, far:f32, gamma:f32, invert:f32, iso:f32, aim:f32, tol:f32, soft:f32, edge:f32, mode:f32,
  pal:f32, split:f32, dither:f32, focus:f32, range:f32, k:f32, cap:f32, taps:f32, fog:f32, fogStart:f32, ratio:f32, smo:f32, fogColor:vec3f, pad:f32,
  wave:f32, waves:f32, phase:f32, sharp:f32, flow:f32, over:f32, dir:f32, lines:f32,
  head:f32, trail:f32, width:f32, step:f32, nearInv:f32, farInv:f32, start:f32, len:f32,
  lampColor:vec3f, lampAt:f32, lampWidth:f32, lampPower:f32, ambient:f32, shape:f32 };
@group(0) @binding(0) var<uniform> p:P;
@group(0) @binding(1) var smp:sampler;
@group(0) @binding(2) var src:texture_2d<f32>;
@group(0) @binding(3) var dep:texture_2d<u32>;
@group(0) @binding(4) var guideT:texture_2d<f32>;
@group(0) @binding(5) var dT:texture_2d<f32>;
@group(0) @binding(6) var d2T:texture_2d<f32>;
@group(0) @binding(7) var halfT:texture_2d<f32>;
@group(0) @binding(8) var farT:texture_2d<f32>;
@group(0) @binding(9) var nearT:texture_2d<f32>;
@group(0) @binding(10) var palT:texture_2d<f32>;
@group(0) @binding(11) var inT:texture_2d<f32>;
@group(0) @binding(13) var labT:texture_2d<f32>;
@group(0) @binding(12) var<storage,read_write> bytes:array<u32>;

@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f { return vec4f(f32(i&1u)*4.-1., f32(i>>1u)*4.-1., 0., 1.); }
fn toLin(c:vec3f)->vec3f { return select(pow((c+.055)/1.055, vec3f(2.4)), c/12.92, c<=vec3f(.04045)); }
fn toSrgb(c:vec3f)->vec3f { let x=clamp(c,vec3f(0.),vec3f(1.)); return select(1.055*pow(x,vec3f(1./2.4))-.055, x*12.92, x<=vec3f(.0031308)); }
fn noise(q:vec2f)->f32 { return fract(52.9829189*fract(dot(q,vec2f(.06711056,.00583715)))); }

// Small copy of the picture at depth-map size: the colour guide for edge-aware upsampling.
@fragment fn guide(@builtin(position) q:vec4f)->@location(0) vec4f {
  let n=vec2i(clamp(ceil(p.size/p.low*.5),vec2f(1.),vec2f(8.))); var c=vec3f(0.);
  for(var y=0;y<n.y;y++){for(var x=0;x<n.x;x++){ c+=textureSampleLevel(src,smp,(q.xy-.5+(vec2f(f32(x),f32(y))+.5)/vec2f(n))/p.low,0.).rgb; }}
  return vec4f(c/f32(n.x*n.y),1.);
}
// Joint bilateral upsampling (Kopf et al. 2007): depth samples count more when their colour matches this pixel.
@fragment fn refine(@builtin(position) q:vec4f)->@location(0) f32 {
  let g=q.xy/p.size*p.low-.5; let c=vec2i(round(g)); let I=textureLoad(src,vec2i(q.xy),0).rgb;
  var a=0.; var wa=0.; var b=0.; var wb=0.; let top=vec2i(p.low)-1;
  for(var y=-3;y<=3;y++){for(var x=-3;x<=3;x++){
    let t=c+vec2i(x,y); let u=clamp(t,vec2i(0),top); let r=vec2f(t)-g; let d2=dot(r,r);
    let d=f32(textureLoad(dep,u,0).r)*p.scale+p.bias;
    let s=exp(-d2/.72); a+=s*d; wa+=s;
    let e=I-textureLoad(guideT,u,0).rgb; let w=exp(-d2/4.5-dot(e,e)/.012); b+=w*d; wb+=w;
  }}
  let base=a/wa; return mix(base, b/max(wb,1e-8), p.edge*smoothstep(.02,.3,wb));
}
fn gauss(t:texture_2d<f32>, q:vec2i, dir:vec2i)->f32 {
  let step=max(1.,p.smo*2.5/16.); var a=0.; var n=0.;
  for(var i=-16;i<=16;i++){ let o=f32(i)*step; let w=exp(-.5*o*o/(p.smo*p.smo)); a+=w*textureLoad(t,clamp(q+dir*i32(round(o)),vec2i(0),vec2i(p.size)-1),0).r; n+=w; }
  return a/n;
}
@fragment fn smoothX(@builtin(position) q:vec4f)->@location(0) f32 { return gauss(dT,vec2i(q.xy),vec2i(1,0)); }
@fragment fn smoothY(@builtin(position) q:vec4f)->@location(0) f32 { return gauss(d2T,vec2i(q.xy),vec2i(0,1)); }

// Depth scan -> (front, trail, distance lines). The front moves through the scene from one end of the depth range to the other.
fn scan(d:f32)->vec3f {
  let u=clamp((d-p.far)/(p.near-p.far),0.,1.); let x=(u-p.start)*p.dir; let b=p.head-x;
  let inside=smoothstep(-.012,-.002,x)*(1.-smoothstep(p.len+.002,p.len+.012,x));
  let front=exp(-b*b/(p.width*p.width))*(.25+.75*smoothstep(0.,.03,u));
  let trail=select(0.,pow(clamp(1.-b/p.trail,0.,1.),1.4),b>=0.);
  let q=select((1.-u)*10., 1./mix(p.farInv,p.nearInv,clamp(d,0.,1.))/max(p.step,.01), p.step>0.); let w=max(fwidth(q),1e-5);
  let line=(1.-smoothstep(.6,1.6,abs(fract(q+.5)-.5)/w))*(1.-smoothstep(.12,.35,w))*smoothstep(.01,.03,u)*smoothstep(0.,.0005,w);
  return vec3f(front,trail,line*p.lines*(trail*.8+front))*inside;
}
fn scanned(m:f32,s:vec3f)->f32 { return mix(m,clamp((.2+.75*m)*s.y*.85+s.x+s.z*.6,0.,1.),p.wave); }
// The same light on any finished picture (blur, fog, original).
fn lit(c:vec3f,d:f32,tint:vec3f,s:vec3f)->vec3f {
  if(p.wave<=0.){return c;}
  if(p.flow>1.5){ return toSrgb(toLin(c)*mix(1.,.18+.82*s.y,p.wave)+toLin(tint)*(s.x+s.z*.6)*p.wave*.85); }
  let l=clamp(d,0.,1.); return toSrgb(toLin(c)*(1.-.45*p.wave)+toLin(tint)*crest(l)*p.wave*(.25+.75*l));
}
// Travelling wave: its position depends on depth, so it moves through the scene instead of across the picture.
fn crest(m:f32)->f32 { return pow(.5+.5*cos(6.2831853*(m*p.waves+p.phase)),p.sharp); }
fn animate(m:f32)->f32 {
  if(p.wave<=0.||p.over>.5){return m;}
  let f=fract(m*p.waves*.5+p.phase); // colour flow: the whole scale scrolls and turns back without a jump
  return mix(m, select(crest(m)*(.3+.7*m), 1.-abs(2.*f-1.), p.flow>.5), p.wave);
}
fn level(d:f32)->f32 {
  var m=pow(clamp((d-p.far)/(p.near-p.far),0.,1.),p.gamma);
  if(p.iso>.5){ m=1.-smoothstep(p.tol,p.tol+max(p.soft,.001),abs(m-p.aim)); }
  return select(m,1.-m,p.invert>.5);
}
@fragment fn grey(@builtin(position) q:vec4f)->@location(0) f32 {
  let d=textureLoad(dT,vec2i(q.xy),0).r; let s=scan(d);
  if(p.wave>0.&&p.flow>1.5&&p.over<.5){return scanned(level(d),s);} return animate(level(d));
}
fn finish(c:vec3f,o:vec3f,q:vec2f)->vec4f {
  var r=clamp(c,vec3f(0.),vec3f(1.));
  let u=min(vec2i(q),vec2i(textureDimensions(labT))-1); let t=textureLoad(labT,u,0); r=r*(1.-t.a)+t.rgb;
  if(p.split>=0.){ let x=q.x-p.split*p.size.x; if(x<0.){r=o;} }
  return vec4f(r+(noise(q)-.5)/255.*p.dither,1.);
}
@fragment fn finalPic(@builtin(position) q:vec4f)->@location(0) vec4f {
  let i=vec2i(q.xy); let d=textureLoad(dT,i,0).r; let o=textureLoad(src,i,0).rgb; let sc=scan(d);
  if(p.mode>1.5){
    // Koschmieder fog, in linear light: I = J t + A (1 - t), t = exp(-beta z). z comes from inverse depth.
    let r=p.ratio; let z=1./mix(1./r,1.,clamp(d,0.,1.)); let s=max(0.,(z-1.)/(r-1.)-p.fogStart)/max(1.-p.fogStart,.01);
    return finish(lit(toSrgb(mix(p.fogColor,toLin(o),exp(-p.fog*s))),d,vec3f(1.),sc),o,q.xy);
  }
  let l=level(d);
  if(p.wave>0.&&p.flow>1.5){
    let hue=select(textureLoad(palT,vec2i(i32(l*255.),i32(p.pal)),0).rgb,vec3f(l),p.pal<.5); let glow=sc.x+sc.z*.6;
    if(p.over>.5){ let tint=select(textureLoad(palT,vec2i(i32(90.+l*165.),i32(p.pal)),0).rgb,vec3f(1.),p.pal<.5);
      return finish(lit(o,d,tint,sc),o,q.xy); }
    if(p.pal<.5){ return finish(vec3f(scanned(l,sc)),o,q.xy); }
    return finish(mix(hue,hue*sc.y+vec3f(glow)*.9,p.wave),o,q.xy);
  }
  let m=animate(l);
  if(p.wave>0.&&p.over>.5){ // light waves on the original picture, tinted by the colour scale
    let tint=select(textureLoad(palT,vec2i(i32(.35*255.+l*.65*255.),i32(p.pal)),0).rgb,vec3f(1.),p.pal<.5);
    return finish(toSrgb(toLin(o)*(1.-.45*p.wave)+toLin(tint)*crest(l)*p.wave*(.25+.75*l)),o,q.xy);
  }
  if(p.pal<.5){ return finish(vec3f(m),o,q.xy); }
  let x=m*255.; let j=i32(floor(x)); let row=i32(p.pal);
  return finish(mix(textureLoad(palT,vec2i(j,row),0).rgb, textureLoad(palT,vec2i(min(j+1,255),row),0).rgb, fract(x)),o,q.xy);
}

// Thin lens: blur radius is linear in inverse depth, r = K max(0, |d - focus| - range). Positive = nearer than focus.
fn coc(d:f32)->f32 { let s=d-p.focus; return sign(s)*min(p.cap,p.k*max(0.,abs(s)-p.range)); }
@fragment fn halve(@builtin(position) q:vec4f)->@location(0) vec4f {
  let b=vec2i(q.xy)*2; let top=vec2i(p.size)-1; var c=vec3f(0.); var n=0.; var m=-9.;
  for(var i=0;i<4;i++){ m=max(m,textureLoad(dT,min(b+vec2i(i&1,i>>1),top),0).r); }
  for(var i=0;i<4;i++){ let u=min(b+vec2i(i&1,i>>1),top); let e=(textureLoad(dT,u,0).r-m)*30.; let w=exp(-e*e)+1e-4; c+=w*toLin(textureLoad(src,u,0).rgb); n+=w; }
  return vec4f(c/n,coc(m)*.5);
}
struct Two { @location(0) far:vec4f, @location(1) near:vec4f };
// Every pixel spreads over its own disc (scatter), evaluated as a gather. Sharp or nearer things never leak into the background.
@fragment fn gather(@builtin(position) q:vec4f)->Two {
  let i=vec2i(q.xy); let top=vec2i(textureDimensions(halfT))-1; let me=textureLoad(halfT,i,0); let r0=max(-me.a,0.);
  let R=max(1.,p.cap*.5); let N=i32(p.taps); let turn=noise(q.xy)*6.2831853;
  var f=vec4f(me.rgb,1.)*step(.01,r0); var n=vec4f(0.);
  for(var j=0;j<N;j++){
    let t=(f32(j)+.5)/f32(N); let rho=R*sqrt(t); let a=f32(j)*2.39996323+turn;
    let s=textureLoad(halfT,clamp(i+vec2i(round(rho*vec2f(cos(a),sin(a)))),vec2i(0),top),0);
    if(s.a<0.){ f+=vec4f(s.rgb,1.)*clamp(min(-s.a,r0)-rho+.5,0.,1.); }
    if(s.a>0.){ let r=max(s.a,.6); n+=vec4f(s.rgb,1.)*clamp(r-rho+.5,0.,1.)*R*R/(r*r*f32(N)); }
  }
  // far field again on its own disc so small radii get enough samples
  if(r0>.5){ for(var j=0;j<N/2;j++){ let rho=r0*sqrt((f32(j)+.5)/f32(N/2)); let a=f32(j)*2.39996323+turn; let s=textureLoad(halfT,clamp(i+vec2i(round(rho*vec2f(cos(a),sin(a)))),vec2i(0),top),0); if(s.a<0.&&-s.a+.5>=rho){ f+=vec4f(s.rgb,1.); } } }
  return Two(vec4f(f.rgb/max(f.a,1e-4)*step(1e-4,f.a),step(1e-4,f.a)), n);
}
fn tent(t:texture_2d<f32>,uv:vec2f)->vec4f { let e=1./vec2f(textureDimensions(t)); var c=vec4f(0.); for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){ c+=textureSampleLevel(t,smp,uv+vec2f(f32(x),f32(y))*e,0.)*f32((2-abs(x))*(2-abs(y))); }} return c/16.; }
@fragment fn finalBlur(@builtin(position) q:vec4f)->@location(0) vec4f {
  let i=vec2i(q.xy); let o=textureLoad(src,i,0).rgb; let d=textureLoad(dT,i,0).r; let sc=scan(d); let r=coc(d); let uv=q.xy/p.size;
  let f=tent(farT,uv); let n=tent(nearT,uv);
  var c=toLin(o); c=mix(c,f.rgb/max(f.a,1e-3),smoothstep(.5,2.5,-r)*step(.02,f.a));
  c=mix(c,n.rgb/max(n.a,1e-3),max(clamp(n.a,0.,1.)*step(.02,n.a),smoothstep(.5,2.5,r)*step(.001,n.a)));
  return finish(lit(toSrgb(c),d,vec3f(1.),sc),o,q.xy);
}

// Relight. A curtain of light stands at one depth. Each point gets light by its depth distance from the curtain and by how its
// surface faces the light, with surface direction taken from the depth map. Things nearer than the light turn into silhouettes.
fn soft(q:vec2f)->f32 {
  let g=q/p.size*p.low-.5; let c=vec2i(round(g)); let top=vec2i(p.low)-1; var a=0.; var n=0.;
  for(var y=-2;y<=2;y++){for(var x=-2;x<=2;x++){ let t=c+vec2i(x,y); let r=vec2f(t)-g; let w=exp(-dot(r,r)/2.4); n+=w; a+=w*(f32(textureLoad(dep,clamp(t,vec2i(0),top),0).r)*p.scale+p.bias); }}
  return a/n;
}
fn depthZ(d:f32)->f32 { return 1./mix(1./p.ratio,1.,clamp(d,0.,1.)); }
fn point(q:vec2f)->vec3f { let z=depthZ(soft(q)); return vec3f((q.x-p.size.x*.5)/p.size.y,(p.size.y*.5-q.y)/p.size.y,1.)*vec3f(z,z,z); }
@fragment fn finalLight(@builtin(position) q:vec4f)->@location(0) vec4f {
  let i=vec2i(q.xy); let o=textureLoad(src,i,0).rgb; let d=textureLoad(dT,i,0).r;
  let e=p.size.y/p.low.y*1.5; let P=point(q.xy);
  var n=cross(point(q.xy+vec2f(e,0.))-point(q.xy-vec2f(e,0.)), point(q.xy-vec2f(0.,e))-point(q.xy+vec2f(0.,e)));
  n=n/max(length(n),1e-9); if(dot(n,P)>0.){ n=-n; }
  let toLight=normalize(vec3f(-P.x*.4,.45*P.z,depthZ(p.lampAt)-P.z));
  let face=clamp(dot(n,toLight)*1.25+.12,0.,1.3); let a=(d-p.lampAt)/p.lampWidth;
  let light=p.lampColor*p.lampPower*exp(-a*a)*mix(1.,face,p.shape);
  let c=toLin(o)*(p.ambient+light);
  return finish(toSrgb(select(c,1.-(1.-.7)*exp(-(c-.7)/.3),c>vec3f(.7))),o,q.xy);   // soft shoulder instead of clipped highlights
}

fn px(x:i32,y:i32)->vec3f { return textureLoad(inT,clamp(vec2i(x,y),vec2i(0),vec2i(p.size)-1),0).rgb; }
const K=vec3f(.2126,.7152,.0722);
@compute @workgroup_size(8,8) fn luma(@builtin(global_invocation_id) g:vec3u) {
  let w=(u32(p.size.x)+3u)/4u; if(g.x>=w||g.y>=u32(p.size.y)){return;} var v=0u;
  for(var i=0u;i<4u;i++){ let x=g.x*4u+i; v|=u32(clamp(16.+219.*dot(px(i32(x),i32(g.y)),K)+noise(vec2f(f32(x),f32(g.y))),16.,235.))<<(8u*i); }
  bytes[g.y*w+g.x]=v;
}
@compute @workgroup_size(8,8) fn chroma(@builtin(global_invocation_id) g:vec3u) {
  let W=u32(p.size.x); let H=u32(p.size.y); let yw=(W+3u)/4u; let w=(W+7u)/8u; if(g.x>=w||g.y>=H/2u){return;}
  var cb=0u; var cr=0u; let y=i32(g.y)*2;
  for(var i=0u;i<4u;i++){ let x=i32(g.x*4u+i)*2;
    let c=(px(x-1,y)+px(x-1,y+1)+px(x+1,y)+px(x+1,y+1))*.125+(px(x,y)+px(x,y+1))*.25; let l=dot(c,K);
    cb|=u32(clamp(round(128.+224.*(c.b-l)/1.8556),16.,240.))<<(8u*i); cr|=u32(clamp(round(128.+224.*(c.r-l)/1.5748),16.,240.))<<(8u*i); }
  let o=yw*H+g.y*w+g.x; bytes[o]=cb; bytes[o+w*(H/2u)]=cr;
}
@compute @workgroup_size(8,8) fn be16(@builtin(global_invocation_id) g:vec3u) {
  let w=(u32(p.size.x)+1u)/2u; if(g.x>=w||g.y>=u32(p.size.y)){return;} var v=0u;
  for(var i=0u;i<2u;i++){ let s=u32(round(clamp(px(i32(g.x*2u+i),i32(g.y)).r,0.,1.)*65535.)); v|=((s>>8u)|((s&255u)<<8u))<<(16u*i); }
  bytes[g.y*w+g.x]=v;
}`;
