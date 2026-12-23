'use strict';
{
  const $ = id => document.getElementById(id), root = document.body, view = $('view');
  const DEF = { mode: 'depth', palette: 'grey', near: 100, far: 0, gamma: 1, invert: false, isolate: false, target: 70, range: 10, soft: 15, edge: 70, smooth: 0, amount: 45, focus: 75, focusRange: 6, fog: 45, fogStart: 10, sceneDepth: 20, fogColor: '#c9d1d8',
    wave: false, waveStyle: 'scan', waveDir: 'near', waveSpeed: .25, waveForce: 100, waveCount: 3, waveSharp: 70, waveOver: false,
    scanTrail: 60, scanLines: true, lightAt: 50, lightGain: 100, lightTint: 25, lightWidth: 35, ambient: 4, shape: 50, lightColor: '#ffdcae', fxStyle: 'move', curve: 'even', hold: 60, curvePts: [[.5, .5]], fromD: 100, toD: 0, timing: 'loop' };
  const CTL = {
    depth: [['far', 'Far limit (black)', 0, 99, 1, '%'], ['near', 'Near limit (white)', 1, 100, 1, '%'], ['gamma', 'Gamma', .2, 4, .05, ''], ['invert', 'Invert'], ['isolate', 'Isolate one depth'],
      ['target', 'Target depth', 0, 100, 1, '%', 'isolate'], ['range', 'Tolerance', 0, 50, 1, '%', 'isolate'], ['soft', 'Softness', 0, 50, 1, '%', 'isolate']],
    blur: [['amount', 'Blur amount', 0, 100, 1, '%'], ['focus', 'Focus depth', 0, 100, 1, '%'], ['focusRange', 'In-focus range', 0, 40, 1, '%']],
    fog: [['fog', 'Fog amount', 0, 100, 1, '%'], ['fogStart', 'Starts at', 0, 90, 1, '%'], ['sceneDepth', 'Scene depth (far ÷ near)', 2, 100, 1, '×'], ['fogColor', 'Fog colour']],
    wave: [['wave', 'Animate'], ['waveStyle', 'Style', { scan: 'Depth scan', light: 'Light waves', flow: 'Colour flow' }, 'inDepth'], ['fxStyle', 'Style', { move: 'Move focus / fog', scan: 'Light scan', light: 'Light waves' }, 'inFx'],
      ['fromD', 'From depth (100% = back)', 0, 100, 1, '%', 'sweep'], ['toD', 'To depth (0% = front)', 0, 100, 1, '%', 'sweep'], ['waveDir', 'Direction', { near: 'Back to front', away: 'Front to back' }, 'waves'],
      ['timing', 'Timing', { loop: 'Repeat', bounce: 'There and back', once: 'Once over whole clip' }, 'wave'], ['waveSpeed', 'Speed', .05, 2, .05, ' /s', 'speed'],
      ['curve', 'Movement', { even: 'Even', smooth: 'Smooth start and end', start: 'Longer at start', middle: 'Longer in the middle', end: 'Longer at end', ends: 'Longer at both ends', custom: 'Custom curve' }, 'wave'], ['hold', 'Time held', 0, 100, 1, '%', 'held'], ['waveForce', 'Strength', 0, 100, 1, '%', 'light'],
      ['scanTrail', 'Trail length', 0, 100, 1, '%', 'scan'], ['waveCount', 'Number of waves', .5, 12, .5, '', 'waves'], ['waveSharp', 'Sharpness', 0, 100, 1, '%', 'light'], ['waveOver', 'Show on original picture', 'inDepth'],
      ['scanLines', 'Depth lines', 'scan']],
    light: [['lightAt', 'Light depth (100% = back)', 0, 100, 1, '%', 'still'], ['lightGain', 'Brightness (100% = original)', 0, 400, 5, '%'], ['lightWidth', 'Light width', 0, 100, 1, '%'], ['ambient', 'Original light left', 0, 100, 1, '%'], ['shape', 'Follow surfaces', 0, 100, 1, '%'], ['lightColor', 'Light colour'], ['lightTint', 'Colour strength', 0, 100, 1, '%']],
    all: [['edge', 'Snap to edges', 0, 100, 1, '%'], ['smooth', 'Soften', 0, 100, 1, '%']],
  };
  let set = { ...DEF }; try { Object.assign(set, JSON.parse(localStorage.getItem('depthmap2') || '{}')); } catch { }
  let clip = null, at = 0, a = 0, b = 0, single = null, range = [0, 1], done = null, job = null, playing = false, split = .5, compare = false, r = null, cur = null, dirty = false, ready = false, autoFocus = true, waiting = null, phase = 0, beat = 0, moveTo = null;
  const src = DM.canvas(2, 2);

  // ---- settings
  const row = ([k, label, min, max, step, unit, needs]) => min?.constructor === Object
    ? `<label class="row" data-needs="${max}"><span>${label}</span><select id="s-${k}">${Object.entries(min).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`
    : typeof min !== 'number'
    ? k.endsWith('Color') ? `<label class="row"><span>${label}</span><input type="color" id="s-${k}"></label>` : `<label class="row check"${min ? ` data-needs="${min}"` : ''}><span>${label}</span><input type="checkbox" id="s-${k}"></label>`
    : `<div class="ctl"${needs ? ` data-needs="${needs}"` : ''}><label for="s-${k}">${label}</label><output id="o-${k}" data-u="${unit}"></output><input type="range" id="s-${k}" min="${min}" max="${max}" step="${step}"></div>`;
  for (const g in CTL) $('g-' + g).insertAdjacentHTML('beforeend', CTL[g].map(row).join(''));
  $('s-hold').parentNode.insertAdjacentHTML('afterend', '<div data-needs="wave"><canvas id="curve" role="img" aria-label="Movement curve. Time runs left to right, the way from the start depth to the end depth runs bottom to top."></canvas><p class="tip" data-needs="custom">Drag points. Click to add one, double-click to remove. Flat parts hold the light still.</p></div>');
  $('pal').innerHTML = Object.keys(DM.palettes).map(p => `<button type="button" data-p="${p}" title="${p}" aria-label="${p} colours"></button>`).join('');
  const lutCss = p => { if (p === 'grey') return 'linear-gradient(90deg,#000,#fff)'; const s = atob(DM.lut[p]); return 'linear-gradient(90deg,' + [0, 32, 64, 96, 128, 160, 192, 224, 255].map(i => `rgb(${[0, 1, 2].map(c => s.charCodeAt(i * 3 + c))})`).join() + ')'; };
  for (const x of $('pal').children) { x.style.background = lutCss(x.dataset.p); x.onclick = () => { set.palette = x.dataset.p; sync(); }; }
  for (const k in DEF) { const e = $('s-' + k); if (e) e.oninput = () => { if (k === 'focus') autoFocus = false; set[k] = e.type === 'checkbox' ? e.checked : e.type === 'color' || e.type === 'select-one' ? e.value : +e.value; if (k === 'far' && set.near <= set.far) set.near = set.far + 1; if (k === 'wave' && set.wave && clip && !clip.video) moveTo = 'mp4'; if (k === 'near' && set.far >= set.near) set.far = set.near - 1; sync(); }; }
  for (const x of document.querySelectorAll('[data-mode]')) x.onclick = () => { set.mode = x.dataset.mode; if (set.mode === 'light') { set.wave = true; if (clip && !clip.video) moveTo = 'mp4'; } sync(); };
  $('reset').onclick = () => { set = { ...DEF, mode: set.mode }; autoFocus = true; centre(); sync(); };
  $('auto').onclick = () => {
    if (!cur) return; const n = new Float64Array(400), R = Math.max(range[1] - range[0], 1e-9); let sum = 0;
    for (const d of done ? clip.depths.slice(a, b + 1) : [cur]) d?.hist.forEach((v, i) => { n[Math.min(399, Math.max(0, Math.floor((d.lo + (i + .5) / 256 * (d.hi - d.lo) - range[0]) / R * 400)))] += v; sum += v; });
    const q = p => { let c = 0; for (let i = 0; i < 400; i++) if ((c += n[i]) >= sum * p) return i / 4; return 100; };
    set.far = Math.floor(q(.01)); set.near = Math.max(set.far + 1, Math.ceil(q(.995))); sync();
  };
  const shown = n => { const y = DM.style(set), sweep = y === 'scan' || y === 'move' || y === 'relight'; return { still: !set.wave, inDepth: y && set.mode === 'depth', inFx: y && (set.mode === 'blur' || set.mode === 'fog'), sweep, scan: y === 'scan', waves: y === 'light' || y === 'flow', light: y && y !== 'move' && y !== 'relight', speed: y && set.timing !== 'once', held: y && ['start', 'middle', 'end', 'ends'].includes(set.curve), custom: y && set.curve === 'custom' }[n] ?? set[n]; };
  function sync() {
    for (const k in DEF) {
      const e = $('s-' + k), o = $('o-' + k); if (!e) continue;
      if (e.type === 'checkbox') e.checked = set[k]; else e.value = set[k];
      if (o) { o.textContent = (k === 'gamma' ? set[k].toFixed(2) : set[k]) + o.dataset.u; e.style.setProperty('--f', (set[k] - e.min) / (e.max - e.min) * 100 + '%'); }
    }
    for (const x of document.querySelectorAll('[data-needs]')) x.hidden = !shown(x.dataset.needs);
    for (const x of document.querySelectorAll('[data-mode]')) x.setAttribute('aria-pressed', x.dataset.mode === set.mode);
    for (const m of ['depth', 'blur', 'fog', 'light']) $('g-' + m).hidden = set.mode !== m;
    for (const x of $('pal').children) x.setAttribute('aria-pressed', x.dataset.p === set.palette);
    try { localStorage.setItem('depthmap2', JSON.stringify(set)); } catch { }
    pick(); formats(); draw(); tick(); graph();
  }
  const pickable = () => DM.style(set) === 'move' ? null : set.mode === 'light' ? (set.wave ? null : 'lightAt') : set.mode === 'blur' ? 'focus' : set.mode === 'depth' && set.isolate ? 'target' : null;
  function pick() { const p = pickable(); view.style.cursor = p ? 'crosshair' : ''; $('hint').textContent = p === 'focus' ? 'Click the picture to choose what stays sharp.' : p === 'lightAt' ? 'Click the picture to place the light at that depth.' : p ? 'Click the picture to choose the depth to keep.' : ''; }

  // ---- picture
  function draw() { if (!dirty) { dirty = true; requestAnimationFrame(() => { dirty = false; paint(); }); } }
  function paint() {
    if (!r || !cur || !clip) return;
    r.depth(cur, ...range); r.render(set, 'canvas', compare ? split : -1, phase); hist(); graph();
  }
  // Movement curve editor
  const PAD = 10, gx = x => PAD + x * ($('curve').offsetWidth - 2 * PAD), gy = y => $('curve').offsetHeight - PAD - y * ($('curve').offsetHeight - 2 * PAD);
  function graph() {
    const c = $('curve'), w = c.offsetWidth, h = c.offsetHeight; if (!w) return; const k = devicePixelRatio, x = c.getContext('2d'), f = DM.curve(set); if (c.width !== Math.round(w * k)) c.width = Math.round(w * k); if (c.height !== Math.round(h * k)) c.height = Math.round(h * k);
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h); x.strokeStyle = '#333'; x.lineWidth = 1; x.beginPath(); for (const v of [0, .25, .5, .75, 1]) { x.moveTo(gx(v), gy(0)); x.lineTo(gx(v), gy(1)); x.moveTo(gx(0), gy(v)); x.lineTo(gx(1), gy(v)); } x.stroke();
    x.strokeStyle = '#ececec'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 120; i++) x.lineTo(gx(i / 120), gy(f(i / 120))); x.stroke();
    x.fillStyle = '#a8a8a8'; x.font = '12px Archivo,system-ui,sans-serif'; x.fillText('To', gx(0) + 4, gy(1) + 14); x.textAlign = 'right'; x.fillText('Time', gx(1) - 4, gy(0) - 6); x.textAlign = 'left';
    x.fillStyle = '#fff'; if (set.curve === 'custom') for (const [a, b] of set.curvePts) { x.beginPath(); x.arc(gx(a), gy(b), 6, 0, 7); x.fill(); }
    const t = DM.time(set, phase); x.beginPath(); x.arc(gx(t), gy(f(t)), 4, 0, 7); x.fillStyle = '#ffb35c'; x.fill();
  }
  {
    const c = $('curve'); let held = -1;
    const pos = e => { const q = c.getBoundingClientRect(); return [(e.clientX - q.left - PAD) / (q.width - 2 * PAD), 1 - (e.clientY - q.top - PAD) / (q.height - 2 * PAD)]; };
    const near = e => { const q = c.getBoundingClientRect(); return set.curvePts.findIndex(([a, b]) => Math.hypot(gx(a) - (e.clientX - q.left), gy(b) - (e.clientY - q.top)) < 16); };
    const own = () => { if (set.curve === 'custom') return; const f = DM.curve(set); set.curvePts = DM.curveKeys(set).map(x => [x, f(x)]); set.curve = 'custom'; };
    c.onpointerdown = e => { own(); held = near(e); if (held < 0 && set.curvePts.length < 10) { const [x, y] = pos(e); if (x > .02 && x < .98 && set.curvePts.every(p => Math.abs(p[0] - x) > .025)) { set.curvePts = [...set.curvePts, [x, Math.min(1, Math.max(0, y))]].sort((p, q) => p[0] - q[0]); held = near(e); } } c.setPointerCapture(e.pointerId); sync(); };
    c.onpointermove = e => { if (held < 0) return; const [x, y] = pos(e), P = set.curvePts, lo = (P[held - 1]?.[0] ?? 0) + .02, hi = (P[held + 1]?.[0] ?? 1) - .02; set.curvePts = P.map((p, i) => i === held ? [Math.min(hi, Math.max(lo, x)), Math.min(1, Math.max(0, y))] : p); sync(); };
    c.onpointerup = c.onpointercancel = () => { held = -1; };
    c.ondblclick = e => { const i = near(e); if (i >= 0) { set.curvePts = set.curvePts.filter((_, j) => j !== i); sync(); } };
  }
  const span = () => clip.video ? clip.end(b) - clip.frames[a].t : +$('length').value;
  /** Live waves while paused or on a photo. During playback the phase follows the video, exactly as in the export. */
  function tick() {
    if (beat || !set.wave) return; let last = performance.now();
    const step = now => {
      if (!set.wave) { beat = 0; phase = 0; draw(); return; }
      if (cur && r && !playing && !job && waiting === null) { const dt = (now - last) / 1000; phase = set.timing === 'once' ? (phase % 1 + dt / span()) % 1 : phase + dt * set.waveSpeed; r.render(set, 'canvas', compare ? split : -1, phase); graph(); }
      last = now; beat = requestAnimationFrame(step);
    };
    beat = requestAnimationFrame(step);
  }
  function hist() {
    const c = $('hist'); if (!c.offsetWidth || !cur) return; const k = devicePixelRatio, w = c.width = c.offsetWidth * k, h = c.height = c.offsetHeight * k, x = c.getContext('2d'), n = new Float32Array(100), R = Math.max(range[1] - range[0], 1e-9);
    cur.hist.forEach((v, i) => { n[Math.min(99, Math.max(0, Math.floor((cur.lo + (i + .5) / 256 * (cur.hi - cur.lo) - range[0]) / R * 100)))] += v; });
    const m = Math.sqrt(Math.max(...n)) || 1;
    n.forEach((v, i) => { x.fillStyle = i < set.far || i >= set.near ? '#5b5b5b' : '#d6d6d6'; const y = Math.sqrt(v) / m * h; x.fillRect(i * w / 100, h - y, w / 100 - 1, y); });
  }
  function fit() {
    if (!clip) return; const box = $('stage').getBoundingClientRect(), k = Math.min(box.width / clip.width, box.height / clip.height), w = Math.floor(clip.width * k), h = Math.floor(clip.height * k);
    $('frame').style.width = w + 'px'; $('frame').style.height = h + 'px';
    const q = Math.min(1, clip.width / (w * devicePixelRatio)), W = Math.max(2, Math.round(w * devicePixelRatio * q)), H = Math.max(2, Math.round(h * devicePixelRatio * q));
    const changed = view.width !== W || view.height !== H; if (changed) { view.width = src.width = W; view.height = src.height = H; } return changed;
  }
  let showing = Promise.resolve();
  /** Show frame i. Uses the clip's depth when calculated, otherwise a quick single-frame estimate. */
  function show(i) { at = i; time(); if (waiting !== null) { waiting = i; return showing; } waiting = i; return showing = (async () => { while (waiting !== null) { const n = waiting; try { await one(n); } catch (e) { if (clip) fail(e); } if (waiting === n) waiting = null; } })(); }
  async function one(i) {
    const c = clip; if (!c || !ready) return;
    await c.still(i, src); if (c !== clip) return;
    let d = await c.depth(i);
    if (!d) {
      if (job) return;
      if (single?.i !== i || single.c !== c) {
        const [w, h] = [c.width, c.height], k = Math.min(1, (c.video ? 1300 : 3200) / Math.max(w, h)), t = DM.canvas(Math.round(w * k), Math.round(h * k));
        await c.still(i, t); const e = await DM.engine.still(t, c.video ? 518 : +$('detail').value); if (c !== clip) return;
        const tmp = { keep: c.keep, depths: [] }; tmp.keep(0, e.data, e.w, e.h); const m = tmp.depths[0]; single = { i, c, d: { ...m, data: new Uint16Array(await m.blob.arrayBuffer()) }, m };
      }
      d = single.d; range = [d.lo, d.hi]; if (!c.video) { c.depths[0] = single.m; done = [0, 0]; }
    } else if (done) range = c.range(done[0], done[1]);
    cur = d; if (autoFocus) { centre(); sync(); } r.frame(src); paint(); state();
  }

  /** Until the user picks a focus, focus on the nearer thing in the middle of the frame. */
  function centre() {
    if (!cur) return; const v = []; for (let y = cur.h * .35 | 0; y < cur.h * .65; y += 3) for (let x = cur.w * .42 | 0; x < cur.w * .58; x += 3) v.push(cur.data[y * cur.w + x]);
    v.sort((x, y) => x - y); set.focus = Math.round(Math.min(1, Math.max(0, (cur.lo + v[v.length * .85 | 0] / 65535 * (cur.hi - cur.lo) - range[0]) / Math.max(range[1] - range[0], 1e-9))) * 100);
  }

  // ---- files
  async function load(file) {
    if (!file || job) return; stop(); fail(null);
    if (!ready) { root.dataset.queued = '1'; await booted; delete root.dataset.queued; if (!ready) return; }
    say('Opening ' + file.name);
    try {
      const n = await DM.open(file); clip?.close(); clip = n; autoFocus = true; single = cur = done = null; at = a = 0; b = n.frames.length - 1;
      root.dataset.view = 'work'; DM.intro?.stop();
      $('name').textContent = file.name; $('info').textContent = `${n.width} × ${n.height}` + (n.video ? ` · ${+n.fps.toFixed(3)} fps · ${n.frames.length} frames` : '');
      $('time').hidden = !n.video; $('q-video').hidden = !n.video; $('q-photo').hidden = n.video; $('scrub').max = b; $('audio-row').hidden = !n.audio; formats(true); sizes(); fit(); state(); say('Estimating depth'); await show(0);
    } catch (e) { fail(e); }
    say(''); state();
  }
  const covered = () => done && a >= done[0] && b <= done[1];
  function formats(force) {
    const f = $('format'), k = clip?.video ? 'v' : 'p', g = DM.isGrey(set), mv = !!clip?.video || set.wave, key = k + g + mv; if (!clip || (f.dataset.k === key && !force)) return; f.dataset.k = key;
    const was = f.value, png = g ? ['png16', 'PNG, 16-bit'] : ['png16', 'PNG'], L = mv ? [['mp4', 'MP4 video (H.264)'], ...(DM.hosted ? [] : [['mov', 'MOV video (H.264)']]), ['zip', g ? 'PNG sequence, 16-bit (ZIP)' : 'PNG sequence (ZIP)'], [png[0], (clip.video ? 'This frame: ' : 'Still picture: ') + png[1]]] : [png, ...(g ? [['png8', 'PNG, 8-bit']] : []), ['jpg', 'JPEG']];
    f.innerHTML = L.map(([v, t]) => `<option value="${v}">${t}</option>`).join(''); const w = moveTo || was; moveTo = null; if (L.some(x => x[0] === w)) f.value = w; if (r) state(); $('q-row').hidden = !/mp4|mov/.test(f.value);
  }
  function sizes() {
    const S = Math.min(clip.width, clip.height); $('size').innerHTML = [[0, `Original (${clip.width} × ${clip.height})`], [2160, '4K'], [1440, '1440p'], [1080, '1080p'], [720, '720p']].filter(([s]) => s < S).map(([s, t]) => `<option value="${s}">${t}</option>`).join('');
  }

  // ---- jobs
  function run(label, work) {
    if (job) return; stop(); fail(null); const ctl = new AbortController(), t0 = performance.now(); job = ctl; state(); let first = null;
    const progress = p => { const now = performance.now(); first ??= [now, p]; const left = p > first[1] + .02 ? (now - first[0]) / (p - first[1]) * (1 - p) / 1000 : null; $('bar').style.width = p * 100 + '%'; say(`${label} ${Math.round(p * 100)}%` + (left === null ? '' : ` · about ${left < 90 ? Math.max(1, Math.round(left)) + ' s' : Math.round(left / 60) + ' min'} left`)); };
    progress(0);
    return work(ctl.signal, progress).then(m => { job = null; say(m ? m.replace('%t', ((performance.now() - t0) / 1000).toFixed(0) + ' s') : ''); }, e => { job = null; if (e.name === 'AbortError') say('Stopped.'); else { say(''); fail(e); } }).finally(() => { $('bar').style.width = 0; state(); });
  }
  const analyse = () => run('Calculating depth', async (sig, p) => {
    const c = clip, x = a, y = b; done = null; single = null; $('note').hidden = true;
    const t = performance.now();
    try { await DM.analyseInto(c, x, y, +$('quality').value, sig, p); } catch (e) { c.depths = []; job = null; await show(at); job = null; throw e; }
    done = [x, y]; if ((performance.now() - t) / (y - x + 1) > 200 && !/NVIDIA/.test(DM.engine.gpu)) $('note').hidden = false;
    if (at < x || at > y) at = x; await show(at); return 'Depth calculated in %t. Adjust the look, then export.';
  });
  const save = () => {
    const k = +$('size').value / Math.min(clip.width, clip.height) || 1, ev = n => Math.max(2, Math.round(n * k / 2) * 2), f = $('format').value, still = /png|jpg/.test(f);
    const o = { clip, a: still ? at : a, b: still ? at : b, W: still && k === 1 ? clip.width : ev(clip.width), H: still && k === 1 ? clip.height : ev(clip.height), format: f, quality: $('bitrate').value, audio: $('audio').checked, length: +$('length').value, phase, settings: { ...set }, range: [...range] };
    if (still && !clip.depths[at]) { clip.depths[at] = single.m; o.temp = true; }
    return run('Exporting', async (sig, p) => { try { const x = await DM.export(o, sig, p); return x ? `Saved ${x.name} (${(x.size / 1e6).toFixed(1)} MB).` : ''; } finally { if (o.temp && clip.video) { clip.depths[at] = undefined; delete clip.depths[at]; } } });
  };
  function state() {
    root.dataset.job = job ? '1' : ''; const still = /png|jpg/.test($('format').value), ok = clip && cur && (covered() || still && (clip.depths[at] || single?.i === at));
    $('calc').hidden = !clip?.video || !!covered() || !!job; $('calc').disabled = !ready || !cur; $('save').hidden = !!job; $('save').disabled = !ok; $('cancel').hidden = !job; $('save').classList.toggle('quiet', !$('calc').hidden);
    $('play').disabled = !covered() || !!job; $('preview').hidden = !clip?.video || !!clip.depths[at] || !!job; $('len-row').hidden = !clip || clip.video || still; for (const e of document.querySelectorAll('.lock')) e.disabled = !!job; time();
  }
  function time() {
    if (!clip?.video) return; const s = $('scrub'), n = clip.frames.length - 1 || 1, t = x => { const v = clip.frames[x].t; return `${Math.floor(v / 60)}:${(v % 60).toFixed(2).padStart(5, '0')}`; };
    s.value = at; s.style.setProperty('--a', a / n * 100 + '%'); s.style.setProperty('--b', b / n * 100 + '%'); s.classList.toggle('done', !!covered()); $('clock').textContent = `${t(at)} · frame ${at + 1} of ${clip.frames.length}`; $('sel').textContent = a || b < clip.frames.length - 1 ? `Using frames ${a + 1} to ${b + 1}` : 'Using the whole clip';
  }
  const say = t => { $('status').textContent = t; }, fail = e => { $('error').hidden = !e; $('error').textContent = e ? e.message || String(e) : ''; if (e) console.error(e); };

  // ---- playback: decodes the same frames that are analysed and exported, so picture and depth always match
  async function play() {
    if (playing) return stop(); if (!covered() || job) return; const me = playing = {}; $('play').textContent = 'Pause'; const c = clip; if (at >= b || at < a) at = a;
    try {
      while (playing === me) {
        const t0 = performance.now(), base = c.frames[at].t;
        for await (const [i, s] of c.samples(at, b)) {
          if (playing !== me) break; const due = t0 + (c.frames[i].t - base) * 1000, late = performance.now() - due;
          if (late > 60 && i < b) continue; c.draw(s, src); const d = await c.depth(i); if (playing !== me) break;
          if (late < 0) await new Promise(q => setTimeout(q, due - performance.now())); await new Promise(requestAnimationFrame); if (playing !== me) break;
          at = i; cur = d; phase = DM.phase(set, c.frames[i].t - c.frames[a].t, c.frames[b].t - c.frames[a].t || 1); r.frame(src); paint(); time();
        }
        if (playing === me) at = a;
      }
    } catch (e) { fail(e); stop(); }
  }
  function stop() { playing = false; $('play').textContent = 'Play'; }

  // ---- events
  $('open').onclick = $('drop').onclick = () => $('file').click(); $('file').onchange = e => { load(e.target.files[0]); e.target.value = ''; };
  addEventListener('dragover', e => { e.preventDefault(); root.dataset.drag = '1'; }); addEventListener('dragleave', e => { if (!e.relatedTarget) delete root.dataset.drag; });
  addEventListener('drop', e => { e.preventDefault(); delete root.dataset.drag; load(e.dataTransfer.files[0]); });
  $('calc').onclick = analyse; $('save').onclick = save; $('cancel').onclick = () => job?.abort(); $('play').onclick = play; $('format').onchange = () => { $('q-row').hidden = !/mp4|mov/.test($('format').value); state(); };
  $('scrub').oninput = e => { stop(); show(+e.target.value); }; $('detail').onchange = () => { if (clip && !clip.video) { single = null; clip.depths = []; clip.cache.clear(); say('Estimating depth'); show(0).then(() => say('')); } }; $('quality').onchange = () => { if (done && !job) { done = null; clip.depths = []; clip.cache.clear(); single = null; stop(); show(at); state(); } };
  const mark = e => { stop(); if (e === 'in') { a = at; if (b < a) b = clip.frames.length - 1; } else { b = at; if (a > b) a = 0; } state(); }; $('in').onclick = () => mark('in'); $('out').onclick = () => mark('out');
  $('compare').onclick = () => { compare = !compare; $('compare').setAttribute('aria-pressed', compare); $('split').hidden = !compare; draw(); };
  const drag = e => { const q = view.getBoundingClientRect(); split = Math.min(1, Math.max(0, (e.clientX - q.left) / q.width)); $('split').style.left = split * 100 + '%'; draw(); };
  $('split').onpointerdown = e => { $('split').setPointerCapture(e.pointerId); $('split').onpointermove = drag; }; $('split').onpointerup = () => { $('split').onpointermove = null; };
  $('split').onkeydown = e => { const d = { ArrowLeft: -.02, ArrowRight: .02 }[e.key]; if (d) { e.stopPropagation(); split = Math.min(1, Math.max(0, split + d)); $('split').style.left = split * 100 + '%'; draw(); } };
  const depthAt = e => { const q = view.getBoundingClientRect(), x = Math.min(cur.w - 1, Math.floor((e.clientX - q.left) / q.width * cur.w)), y = Math.min(cur.h - 1, Math.floor((e.clientY - q.top) / q.height * cur.h)), R = Math.max(range[1] - range[0], 1e-9); return (cur.lo + cur.data[y * cur.w + x] / 65535 * (cur.hi - cur.lo) - range[0]) / R; };
  view.onclick = e => { const p = pickable(); if (!p || !cur) return; let d = depthAt(e); if (p === 'target') d = Math.min(1, Math.max(0, (d - set.far / 100) / ((set.near - set.far) / 100))) ** (1 / set.gamma); if (p === 'focus') autoFocus = false; set[p] = Math.round(Math.min(1, Math.max(0, d)) * 100); if (p === 'lightAt') set[p] = 100 - set[p]; sync(); };
  addEventListener('keydown', e => {
    if (!clip?.video || job || /INPUT|SELECT|BUTTON|SUMMARY/.test(e.target.tagName) && e.target.type !== 'range' || document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); play(); } else if (k === 'i') mark('in'); else if (k === 'o') mark('out'); else if ((k === 'arrowleft' || k === 'arrowright') && e.target.type !== 'range') { stop(); show(Math.min(clip.frames.length - 1, Math.max(0, at + (k === 'arrowleft' ? -1 : 1)))); }
  });
  $('help').onclick = () => $('about').showModal(); $('about').onclick = e => { if (e.target === $('about')) $('about').close(); };
  new ResizeObserver(() => { if (fit() && !playing && !job) show(at); else if (clip) draw(); }).observe($('stage'));

  sync();
  const boot = $('boot'), booted = DM.engine.boot((t, p) => { boot.textContent = p < 1 ? `${t} ${Math.round(p * 100)}%` : t; }).then(() => { r = new DM.Renderer(DM.engine.device, view); ready = true; boot.textContent = 'Ready'; $('gpu').textContent = 'Running on ' + DM.engine.gpu; }, e => { boot.textContent = 'The depth model could not start'; fail(e); });
  DM.engine.onlost = m => { ready = false; job?.abort(); fail(new Error('The graphics card stopped responding. Reload the page and choose a lower quality. ' + (m || ''))); };
  Object.assign(DM, { ui: { load, show, analyse, save, booted, get state() { return { clip, at, a, b, range, done, job, cur, set, ready }; }, set: o => { Object.assign(set, o); sync(); } } });
}
