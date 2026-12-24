'use strict';
// Opening files, reading exact frames, exporting.
DM.canvas = (w, h) => new OffscreenCanvas(w, h);

DM.open = async file => {
  if (/^image\//.test(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name)) {
    let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Error('This picture could not be read. JPEG, PNG and WebP work.'); }
    return new Clip(file, { image: bmp, width: bmp.width, height: bmp.height, frames: [{ t: 0, d: 0 }] });
  }
  const M = Mediabunny, input = new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(file) });
  let track; try { track = await input.getPrimaryVideoTrack(); } catch { throw new Error('This file is not a video or picture the app can read. Use MP4, MOV or JPEG.'); }
  if (!track) throw new Error('There is no video in this file.');
  if (!await track.canDecode()) throw new Error(`Your browser cannot play this video codec (${await track.getCodecParameterString() || await track.getCodec() || 'an older type'}). Convert it to H.264 or ProRes and try again.`);
  const frames = [];
  for await (const p of new M.EncodedPacketSink(track).packets(undefined, undefined, { metadataOnly: true })) if (p.timestamp > -1e-4) frames.push({ t: p.timestamp, d: p.duration });
  if (!frames.length) throw new Error('There are no frames in this video.');
  frames.sort((a, b) => a.t - b.t);
  const rate = await track.computeFrameRateMetrics();
  return new Clip(file, { input, track, frames, sink: new M.VideoSampleSink(track), audio: await input.getPrimaryAudioTrack(), cfr: rate.underlyingFrameRate, fps: rate.bestGuessFrameRate, width: await track.getDisplayWidth(), height: await track.getDisplayHeight() });
};

/**
 * Ground plane. On a flat floor inverse depth is linear across the picture: d = a x + b y + c. Finds the lowest such plane:
 * many points on it, almost nothing behind it (nothing can be under the floor). Fixed random sequence, so results repeat.
 */
DM.ground = (data, w, h, lo, hi) => {
  const R = Math.max(hi - lo, 1e-9), P = []; for (let j = 0; j < 46; j++) for (let i = 0; i < 46; i++) { const x = (i + .5) / 46, y = .3 + .7 * (j + .5) / 46; P.push([x, y, (data[Math.min(h - 1, y * h | 0) * w + Math.min(w - 1, x * w | 0)] - lo) / R]); }
  const low = P.filter(p => p[1] > .5); let seed = 7, best = -1e9, B = [0, .9, 0]; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const solve = Q => { let m = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const [x, y, d] of Q) { m[0] += x * x; m[1] += x * y; m[2] += x; m[3] += y * y; m[4] += y; m[5]++; m[6] += x * d; m[7] += y * d; m[8] += d; } const [a, b, c, d, e, f, u, v, q] = m, D = a * (d * f - e * e) - b * (b * f - e * c) + c * (b * e - d * c); if (Math.abs(D) < 1e-9) return null; return [(u * (d * f - e * e) - b * (v * f - e * q) + c * (v * e - d * q)) / D, (a * (v * f - e * q) - u * (b * f - e * c) + c * (b * q - v * c)) / D, (a * (d * q - v * e) - b * (b * q - v * c) + u * (b * e - d * c)) / D]; };
  const score = ([a, b, c]) => { if (b < .12 || Math.abs(a) > b * .9) return -1e9; let s = 0; for (const [x, y, d] of P) { const g = a * x + b * y + c; if (g < 0) continue; const e = d - g; s += Math.abs(e) < .025 ? 1 : e < -.04 ? -1.2 : 0; } return s; };
  for (let k = 0; k < 260; k++) { const q = solve([0, 0, 0].map(() => low[rnd() * low.length | 0])); if (!q) continue; const s = score(q); if (s > best) { best = s; B = q; } }
  for (let k = 0; k < 3; k++) { const q = solve(P.filter(([x, y, d]) => Math.abs(d - (B[0] * x + B[1] * y + B[2])) < .03)); if (q && score(q) >= best * .9) B = q; }
  return [B[0] * R, B[1] * R, B[2] * R + lo];
};

class Clip {
  constructor(file, o) { Object.assign(this, { file, name: file.name.replace(/\.[^.]+$/, ''), cache: new Map(), depths: [] }, o); this.video = !o.image; }
  end(i) { const f = this.frames[i], n = this.frames[i + 1]; return n ? n.t : f.t + (f.d || 1 / (this.fps || 30)); }
  draw(src, c) {
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    if (this.image) x.drawImage(this.image, 0, 0, c.width, c.height); else src.draw(x, 0, 0, c.width, c.height);
    return c;
  }
  async still(i, c) {
    if (this.image) return this.draw(null, c);
    const s = await this.sink.getSample(this.frames[i].t + 1e-5);
    if (!s) throw new Error('A frame could not be decoded.');
    this.draw(s, c); s.close(); return c;
  }
  /** Decoded samples for frames a..b, exactly one per frame even if the decoder drops or repeats one. */
  async *samples(a, b) {
    const it = this.sink.samples(this.frames[a].t + 1e-5, this.end(b) - 1e-5);
    let i = a, held = null;
    try {
      for await (const s of it) {
        while (i < b && held && s.timestamp > this.frames[i].t + 1e-4) yield [i++, held];
        held?.close(); held = s;
        if (i <= b && Math.abs(s.timestamp - this.frames[i].t) < 1e-4) yield [i++, s];
      }
      while (i <= b && held) yield [i++, held];
    } finally { held?.close(); await it.return?.(); }
  }
  // Depth is kept as 16-bit frames in Blobs, which the browser moves to disk when memory gets tight.
  keep(i, data, w, h) {
    let lo = Infinity, hi = -Infinity; for (const v of data) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const u = new Uint16Array(data.length), k = 65535 / Math.max(hi - lo, 1e-9), hist = new Uint32Array(256);
    for (let j = 0; j < u.length; j++) { u[j] = (data[j] - lo) * k + .5; }
    for (let j = 0; j < u.length; j += 5) hist[u[j] >> 8]++;
    this.depths[i] = { blob: new Blob([u]), w, h, lo, hi, hist, plane: DM.ground(data, w, h, lo, hi) };
  }
  async depth(i) {
    const m = this.depths[i]; if (!m) return null;
    let d = this.cache.get(i);
    if (!d || d.m !== m) { d = { m, w: m.w, h: m.h, lo: m.lo, hi: m.hi, hist: m.hist, data: new Uint16Array(await m.blob.arrayBuffer()) }; this.cache.set(i, d); if (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value); }
    d.plane = this.plane(i); return d;
  }
  /** Ground averaged over neighbouring frames, so the fog does not shake. */
  plane(i) { const s = [0, 0, 0]; let n = 0; for (let k = -8; k <= 8; k++) { const p = this.depths[i + k]?.plane; if (p) { const w = Math.exp(-k * k / 24); n += w; for (let j = 0; j < 3; j++) s[j] += p[j] * w; } } return n ? s.map(v => v / n) : null; }
  range(a = 0, b = this.frames.length - 1) { let lo = Infinity, hi = -Infinity; for (let i = a; i <= b; i++) { const d = this.depths[i]; if (d) { lo = Math.min(lo, d.lo); hi = Math.max(hi, d.hi); } } return [lo, hi]; }
  close() { this.image?.close(); this.input?.dispose(); this.cache.clear(); this.depths = []; }
}

DM.analyse = async (clip, a, b, base, signal, progress) => {
  let [w, h] = DM.engine.size(clip.width, clip.height, base);
  const s = Math.min(1, 2.2 * Math.max(w, h) / Math.max(clip.width, clip.height)), c = DM.canvas(Math.round(clip.width * s), Math.round(clip.height * s));
  const it = clip.samples(a, b), fresh = [];
  try {
    await DM.engine.clip(b - a + 1, w, h, async () => { const r = await it.next(); if (r.done) throw new Error('The video ended earlier than expected.'); return clip.draw(r.value[1], c); },
      (i, d) => { fresh.push([a + i, d.length]); store.keep(a + i, d, w, h); }, signal, progress);
  } finally { await it.return(); }
};
const store = { keep: (...x) => store.clip.keep(...x) };
DM.analyseInto = (clip, ...rest) => { store.clip = clip; clip.depths = []; clip.cache.clear(); return DM.analyse(clip, ...rest); };

DM.chiller = s => s.mode === 'fog' && s.fogKind === 'ground';
DM.moving = s => s.wave || DM.chiller(s) && s.flow > 0;
DM.isGrey = s => s.mode === 'depth' && s.palette === 'grey' && !(s.wave && s.waveOver);

DM.greyOnly = L => L.length === 1 && L[0].op === 1 && !L[0].blend && DM.isGrey(L[0].s);

/** Photo -> animation. Whole number of passes, so the clip loops without a jump. The timeline uses the same numbers. */
DM.photoTurns = s => Math.max(1, Math.round(s.waveSpeed * s.length));
DM.photoPhase = (s, k, n) => s.timing === 'once' ? Math.min(1, k / (n - 1)) : k / n * DM.photoTurns(s);
async function* loop(o) {
  const n = Math.round(o.length * 30);
  for (let k = 0; k < n; k++) yield [k, null, k];
}

/** o: {clip, a, b, W, H, format, quality, audio, layers:[{s, op, blend, phase}] bottom to top, range:[lo,hi]} -> {name, size} or null if cancelled in the dialog */
DM.export = async (o, signal, progress) => {
  const { clip, a, b, W, H, format, layers } = o, M = Mediabunny, grey = DM.greyOnly(layers), moving = !clip.video;
  const type = { mp4: 'video/mp4', mov: 'video/quicktime', zip: 'application/zip', png16: 'image/png', png8: 'image/png', jpg: 'image/jpeg' }[format], ext = { png16: 'png', png8: 'png' }[format] || format;
  const tag = layers.length === 1 ? { depth: 'depth', blur: 'blur', fog: 'fog', light: 'relight', flare: 'flare', halo: 'halation' }[layers[0].s.mode] : 'edit', file = `${clip.name}_${tag}.${ext}`;
  const save = await DM.openSave(file, type); if (!save) return null;
  const dev = DM.engine.device, still = ext === 'png' || ext === 'jpg', view = still || format === 'zip' ? DM.canvas(W, H) : null;
  const r = new DM.Renderer(dev, view), c = DM.canvas(W, H);
  const picture = async (i, L, sec = 0) => {
    r.depth(await clip.depth(i), ...o.range);
    if (grey && (format === 'png16' || format === 'zip')) { r.fast = false; r.tex.src = r.tex.base; r.render(L[0].s, 'grey', L[0].phase); const q = await r.bytes('be16'); return DM.png16(q.data, W, H, q.stride); }
    r.stack(L, 'canvas', -1, sec, moving ? o.length : 0, true); return view.convertToBlob({ type: ext === 'jpg' ? 'image/jpeg' : 'image/png', quality: .95 });
  };
  let output, zip, size = 0;
  try {
    if (still) {
      await clip.still(a, c); r.frame(c); const blob = await picture(a, layers, o.sec); size = blob.size;
      if (save.stream) { await save.stream.write(blob); await save.stream.close(); } else await DM.download(file, blob);
      return { name: save.name, size };
    }
    const parts = [], count = moving ? Math.round(o.length * 30) : b - a + 1, t0 = clip.frames[a].t; let done = 0;
    const secAt = i => clip.frames[i].t - t0, stackAt = i => layers.map(l => ({ ...l, phase: moving ? DM.photoPhase(l.s, i, count) : DM.phase(l.s, secAt(i), clip.frames[b].t - t0 || 1) })), frames = moving ? loop(o) : clip.samples(a, b);
    if (moving) { await clip.still(0, c); r.frame(c); }
    if (format === 'zip') {
      zip = new DM.Zip(async x => { size += x.length; if (save.stream) await save.stream.write(x); else parts.push(new Blob([x])); });
      const pad = Math.max(5, String(count).length);
      for await (const [i, smp] of frames) {
        signal.throwIfAborted(); if (!moving) r.frame(clip.draw(smp, c));
        await zip.add(`${clip.name}_${tag}_${String(i - a + 1).padStart(pad, '0')}.png`, await picture(moving ? 0 : i, stackAt(i), moving ? i / 30 : secAt(i))); progress(++done / count);
      }
      await zip.end(); if (save.stream) await save.stream.close(); else await DM.download(file, new Blob(parts, { type }));
      return { name: save.name, size };
    }
    const fps = clip.fps || 30, bitrate = Math.round(Math.min(2e8, Math.max(2e6, W * H * fps * { small: .06, high: .16, max: .4 }[o.quality]))), quality = new M.Quality({ quantizer: { small: 25, high: 17, max: 11 }[o.quality], bitrate });    // even quality from the first frame; the bitrate is for browsers without that mode
    if (!await M.canEncodeVideo('avc', { width: W, height: H, frameRate: fps, quality })) throw new Error('This computer cannot encode H.264 at this size. Choose a smaller size or the PNG sequence.');
    const target = save.stream ? new M.StreamTarget(save.stream) : new M.BufferTarget();
    target.on('write', e => { size = Math.max(size, e.end); });
    output = new M.Output({ format: new (format === 'mov' ? M.MovOutputFormat : M.Mp4OutputFormat)({ fastStart: save.stream ? false : 'in-memory' }), target });
    const video = new M.VideoSampleSource({ codec: 'avc', quality, keyFrameInterval: 1 });
    output.addVideoTrack(video, moving ? { frameRate: 30 } : clip.cfr ? { frameRate: clip.cfr } : {});
    const sound = o.audio && clip.audio ? await audioTrack(clip, output, t0, clip.end(b)) : null;
    await output.start();
    const audio = sound?.() ?? Promise.resolve(); audio.catch(() => { });
    const broken = new Promise((_, no) => audio.catch(no)); broken.catch(() => { });        // the muxer would wait forever for a failed sound track
    const cs = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false }, wait = [];
    const flush = async () => { const [i, p] = wait.shift(), q = await p, f = moving ? { t: t0 + i / 30 } : clip.frames[i], end = moving ? t0 + (i + 1) / 30 : clip.end(i); const v = new M.VideoSample(q.data, { format: 'I420', codedWidth: W, codedHeight: H, layout: q.layout, timestamp: f.t - t0, duration: end - f.t, colorSpace: cs }); try { await Promise.race([video.add(v), broken]); } finally { v.close(); } progress(++done / count); };
    for await (const [i, smp] of frames) {
      signal.throwIfAborted(); if (!moving) r.frame(clip.draw(smp, c)); r.depth(await clip.depth(moving ? 0 : i), ...o.range); r.stack(stackAt(i), 'out', -1, moving ? i / 30 : secAt(i), moving ? o.length : 0, true); wait.push([i, r.bytes('i420')]);
      if (wait.length > 2) await flush();
    }
    while (wait.length) await flush();
    video.close(); await audio; await output.finalize();
    if (!save.stream) await DM.download(file, new Blob([target.buffer], { type }));
    return { name: save.name, size };
  } catch (e) {
    if (output && output.state !== 'finalized') await output.cancel().catch(() => { }); else if (save.stream && !output) await save.stream.abort?.().catch(() => { });
    throw e;
  } finally { await dev.queue.onSubmittedWorkDone(); r.destroy(); }
};

/** Copies the original sound untouched when the container allows it, otherwise encodes AAC. */
async function audioTrack(clip, output, t0, t1) {
  const M = Mediabunny, tr = clip.audio, codec = await tr.getCodec();
  const aac = { numberOfChannels: await tr.getNumberOfChannels(), sampleRate: await tr.getSampleRate(), quality: new M.Quality({ bitrate: 192e3 }) };
  const rawInMp4 = codec?.startsWith('pcm') && output.format instanceof M.Mp4OutputFormat && await M.canEncodeAudio('aac', aac);                // allowed, but few players support it
  if (codec && !rawInMp4 && output.format.getSupportedAudioCodecs().includes(codec)) {
    const src = new M.EncodedAudioPacketSource(codec), sink = new M.EncodedPacketSink(tr), decoderConfig = await tr.getDecoderConfig(); output.addAudioTrack(src);
    return async () => {
      let first = true;
      for await (const p of sink.packets(await sink.getPacket(t0) ?? undefined)) {
        if (p.timestamp >= t1) break; if (p.timestamp < t0 - 1e-4) continue;
        await src.add(p.clone({ timestamp: Math.max(0, p.timestamp - t0) }), first ? { decoderConfig } : undefined); first = false;
      }
      src.close();
    };
  }
  if (!await tr.canDecode()) return null;
  const src = new M.AudioSampleSource({ codec: 'aac', quality: aac.quality }); output.addAudioTrack(src);
  return async () => { for await (const s of new M.AudioSampleSink(tr).samples(t0, t1)) { if (s.timestamp >= t0 - 1e-4) { s.setTimestamp(Math.max(0, s.timestamp - t0)); await src.add(s); } s.close(); } src.close(); };
}
