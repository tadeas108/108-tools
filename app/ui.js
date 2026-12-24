'use strict';
{
  const $ = id => document.getElementById(id), root = document.body, view = $('view');
  const DEF = { mode: 'depth', palette: 'grey', near: 100, far: 0, gamma: 1, invert: false, isolate: false, target: 70, range: 10, soft: 15, edge: 70, smooth: 0, amount: 45, focus: 75, focusRange: 6, fog: 45, fogStart: 10, sceneDepth: 20, fogColor: '#c9d1d8', fogKind: 'air', chillHeight: 16, chillSize: 45, flow: 40, flowDir: 'near', groundLevel: 0, takeLight: 75,
    wave: false, waveStyle: 'scan', waveDir: 'near', waveSpeed: .25, waveForce: 100, waveCount: 3, waveSharp: 70, waveOver: false,
    scanTrail: 60, scanLines: true, lightAt: 50, lightGain: 100, lightTint: 25, lightWidth: 35, ambient: 4, shape: 50, lightColor: '#ffdcae', fxStyle: 'move', ramp: 'none', rampEdit: {}, length: 5, fromD: 100, toD: 0, timing: 'loop',
    flareFrom: 'picture', lens: 'anamorphic', flareGain: 100, flareLimit: 88, lampX: 68, lampY: 30, lampX2: 28, lampY2: 34, lampDepth: 100, lampPower: 100, lampSize: 20, lampColor: '#fff1d6', ghosts: 100, streak: 100, streakColor: '#2f6bff', star: 0, haze: 60, fstop: '2.8', blades: 7,
    haloGain: 100, haloSize: 100, haloLimit: 82, haloColor: '#ff6426' };
  const CTL = {
    depth: [['far', 'Far limit (black)', 0, 99, 1, '%'], ['near', 'Near limit (white)', 1, 100, 1, '%'], ['gamma', 'Gamma', .2, 4, .05, ''], ['invert', 'Invert'], ['isolate', 'Isolate one depth'],
      ['target', 'Target depth', 0, 100, 1, '%', 'isolate'], ['range', 'Tolerance', 0, 50, 1, '%', 'isolate'], ['soft', 'Softness', 0, 50, 1, '%', 'isolate']],
    blur: [['amount', 'Blur amount', 0, 100, 1, '%'], ['focus', 'Focus depth', 0, 100, 1, '%'], ['focusRange', 'In-focus range', 0, 40, 1, '%']],
    fog: [['fog', 'Fog amount', 0, 100, 1, '%'], ['chillHeight', 'Fog height', 2, 60, 1, '%', 'chiller'], ['chillSize', 'Puff size', 0, 100, 1, '%', 'chiller'], ['flow', 'Flow speed', 0, 100, 1, '%', 'chiller'], ['flowDir', 'Flows', { near: 'Towards camera', far: 'Away from camera', left: 'To the left', right: 'To the right' }, 'chiller'], ['takeLight', 'Light from scene', 0, 100, 1, '%', 'chiller'], ['groundLevel', 'Ground level', -40, 40, 1, '%', 'chiller'], ['fogStart', 'Starts at', 0, 90, 1, '%', 'air'], ['sceneDepth', 'Scene depth (far ÷ near)', 2, 100, 1, '×'], ['fogColor', 'Fog colour']],
    wave: [['wave', 'Animate'], ['waveStyle', 'Style', { scan: 'Depth scan', light: 'Light waves', flow: 'Colour flow' }, 'inDepth'], ['fxStyle', 'Style', { move: 'Move focus / fog', scan: 'Light scan', light: 'Light waves' }, 'inFx'],
      ['fromD', 'From depth (100% = back)', 0, 100, 1, '%', 'sweep'], ['toD', 'To depth (0% = front)', 0, 100, 1, '%', 'sweep'], ['waveDir', 'Direction', { near: 'Back to front', away: 'Front to back' }, 'waves'],
      ['timing', 'Timing', { loop: 'Repeat', bounce: 'There and back', once: 'Once over whole clip' }, 'wave'], ['waveSpeed', 'Speed', .05, 2, .05, ' /s', 'speed'],
       ['waveForce', 'Strength', 0, 100, 1, '%', 'light'],
      ['scanTrail', 'Trail length', 0, 100, 1, '%', 'scan'], ['waveCount', 'Number of waves', .5, 12, .5, '', 'waves'], ['waveSharp', 'Sharpness', 0, 100, 1, '%', 'light'], ['waveOver', 'Show on original picture', 'inDepth'],
      ['scanLines', 'Depth lines', 'scan']],
    light: [['lightAt', 'Light depth (100% = back)', 0, 100, 1, '%', 'still'], ['lightGain', 'Brightness (100% = original)', 0, 400, 5, '%'], ['lightWidth', 'Light width', 0, 100, 1, '%'], ['ambient', 'Original light left', 0, 100, 1, '%'], ['shape', 'Follow surfaces', 0, 100, 1, '%'], ['lightColor', 'Light colour'], ['lightTint', 'Colour strength', 0, 100, 1, '%']],
    flare: [['lens', 'Lens', { anamorphic: 'Anamorphic', vintage: 'Vintage', modern: 'Modern zoom' }, 'mode'], ['flareGain', 'Flare strength', 0, 300, 5, '%'], ['flareLimit', 'Only lights brighter than', 0, 100, 1, '%', 'pictureLight'],
      ['lampPower', 'Light brightness', 0, 200, 5, '%', 'ownLight'], ['lampSize', 'Light size', 0, 100, 1, '%', 'ownLight'], ['lampDepth', 'Light depth (100% = back)', 0, 100, 1, '%', 'ownStill'], ['lampColor', 'Light colour', 'ownLight'],
      ['streak', 'Streaks', 0, 300, 5, '%'], ['streakColor', 'Streak colour'], ['ghosts', 'Ghosts', 0, 300, 5, '%'], ['star', 'Star', 0, 300, 5, '%'], ['haze', 'Haze', 0, 300, 5, '%'],
      ['fstop', 'Aperture', { 2: 'f/2, large soft ghosts', 2.8: 'f/2.8', 4: 'f/4', 5.6: 'f/5.6', 8: 'f/8', 11: 'f/11', 16: 'f/16, small and sharp' }, 'mode'], ['blades', 'Aperture blades', 5, 9, 1, '']],
    halo: [['haloGain', 'Glow strength', 0, 300, 5, '%'], ['haloSize', 'Glow size (100% = 35 mm film)', 40, 500, 5, '%'], ['haloLimit', 'Only light brighter than', 0, 100, 1, '%'], ['haloColor', 'Glow colour']],
    all: [['edge', 'Snap to edges', 0, 100, 1, '%'], ['smooth', 'Soften', 0, 100, 1, '%']],
  };
  let set = { ...DEF }; try { Object.assign(set, JSON.parse(localStorage.getItem('depthmap2') || '{}')); } catch { }
  let clip = null, at = 0, a = 0, b = 0, single = null, range = [0, 1], done = null, job = null, playing = false, split = .5, compare = false, r = null, cur = null, dirty = false, ready = false, autoFocus = true, waiting = null, phase = 0, beat = 0, moveTo = null, run1 = true, spot = 0, live = 0, aimed = null, tuned = null;
  const src = DM.canvas(2, 2);

  // ---- layers, bottom first. `set` is always the settings object of the active one.
  const newLayer = (s, o = {}) => ({ s, on: true, op: 100, blend: 0, name: '', ...o });
  let layers = [newLayer(set)], act = 0;
  try {
    const q = JSON.parse(localStorage.getItem('depthmap-layers') || 'null'), L = (Array.isArray(q?.list) ? q.list : []).slice(0, 8).filter(l => l?.s && ['depth', 'blur', 'fog', 'light', 'flare', 'halo'].includes(l.s.mode));
    if (L.length) { layers = L.map(l => newLayer(Object.fromEntries(Object.entries(DEF).map(([k, d]) => [k, typeof l.s[k] === typeof d ? l.s[k] : d])), { on: l.on !== false, op: Math.min(100, Math.max(0, +l.op || 0)), blend: [0, 1, 2].includes(l.blend) ? l.blend : 0, name: String(l.name || '').slice(0, 40) })); act = Math.min(L.length - 1, Math.max(0, q.act | 0)); set = layers[act].s; }
  } catch { }
  const phaseOf = s => !clip ? 0 : !clip.video ? DM.photoPhase(s, spot * 30, total()) : playing ? DM.phase(s, live, clip.frames[b].t - clip.frames[a].t || 1) : s.timing === 'once' ? live / span() % 1 : live * s.waveSpeed;
  const shownLayers = () => layers.filter(l => l.on).map(l => ({ s: l.s, op: l.op / 100, blend: l.blend, phase: phaseOf(l.s) })), moving = () => layers.some(l => l.on && DM.moving(l.s));
  const show1 = () => { phase = phaseOf(set); r.stack(shownLayers(), 'canvas', compare ? split : -1, sec(), clip.video ? 0 : set.length); };

  // ---- settings
  const row = ([k, label, min, max, step, unit, needs]) => min?.constructor === Object
    ? `<label class="row" data-needs="${max}"><span>${label}</span><select id="s-${k}">${Object.entries(min).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`
    : typeof min !== 'number'
    ? k.endsWith('Color') ? `<label class="row"${min ? ` data-needs="${min}"` : ''}><span>${label}</span><input type="color" id="s-${k}"></label>` : `<label class="row check"${min ? ` data-needs="${min}"` : ''}><span>${label}</span><input type="checkbox" id="s-${k}"></label>`
    : `<div class="ctl"${needs ? ` data-needs="${needs}"` : ''}><label for="s-${k}">${label}</label><output id="o-${k}" data-u="${unit}"></output><input type="range" id="s-${k}" min="${min}" max="${max}" step="${step}"></div>`;
  for (const g in CTL) $('g-' + g).insertAdjacentHTML('beforeend', CTL[g].map(row).join(''));
  $('s-waveSpeed').parentNode.insertAdjacentHTML('afterend', `<div data-needs="wave" id="ramp"><h3>Speed ramp</h3><div id="ramps">${Object.entries(DM.ramps).map(([k, [n]]) => `<button type="button" data-r="${k}"><svg viewBox="0 0 60 34" aria-hidden="true"><path/></svg>${n}</button>`).join('')}</div>
    <div id="rampbox"><canvas id="curve" role="img" aria-label="Speed ramp. The way from the start depth to the end depth runs left to right, speed runs bottom to top."></canvas><div class="bar"><button type="button" id="beat-add">Add beat</button><button type="button" id="beat-del">Delete beat</button><span class="sp"></span><button type="button" id="ramp-reset">Reset</button></div></div></div>`);
  $('pal').innerHTML = Object.keys(DM.palettes).map(p => `<button type="button" data-p="${p}" title="${p}" aria-label="${p} colours"></button>`).join('');
  const lutCss = p => { if (p === 'grey') return 'linear-gradient(90deg,#000,#fff)'; const s = atob(DM.lut[p]); return 'linear-gradient(90deg,' + [0, 32, 64, 96, 128, 160, 192, 224, 255].map(i => `rgb(${[0, 1, 2].map(c => s.charCodeAt(i * 3 + c))})`).join() + ')'; };
  for (const x of $('pal').children) { x.style.background = lutCss(x.dataset.p); x.onclick = () => { set.palette = x.dataset.p; sync(); }; }
  for (const k in DEF) { const e = $('s-' + k); if (e) e.oninput = () => { if (k === 'focus') autoFocus = false; set[k] = e.type === 'checkbox' ? e.checked : e.type === 'color' || e.type === 'select-one' ? e.value : +e.value; if (k === 'far' && set.near <= set.far) set.near = set.far + 1; if (k === 'wave' && set.wave && clip && !clip.video) moveTo = 'mp4'; if (k === 'wave' && set.wave && ownLamp() && set.fromD === 100 && set.toD === 0) set.fromD = set.toD = set.lampDepth; if (k === 'near' && set.far >= set.near) set.far = set.near - 1; sync(); }; }
  for (const x of document.querySelectorAll('[data-mode]')) x.onclick = () => { set.mode = x.dataset.mode; findLight(); if (set.mode === 'light') { set.wave = true; if (clip && !clip.video) moveTo = 'mp4'; } sync(); };
  $('reset').onclick = () => { set = { ...DEF, mode: set.mode }; autoFocus = true; aimed = tuned = null; centre(); findLight(); sync(); };
  $('auto').onclick = () => {
    if (!cur) return; const n = new Float64Array(400), R = Math.max(range[1] - range[0], 1e-9); let sum = 0;
    for (const d of done ? clip.depths.slice(a, b + 1) : [cur]) d?.hist.forEach((v, i) => { n[Math.min(399, Math.max(0, Math.floor((d.lo + (i + .5) / 256 * (d.hi - d.lo) - range[0]) / R * 400)))] += v; sum += v; });
    const q = p => { let c = 0; for (let i = 0; i < 400; i++) if ((c += n[i]) >= sum * p) return i / 4; return 100; };
    set.far = Math.floor(q(.01)); set.near = Math.max(set.far + 1, Math.ceil(q(.995))); sync();
  };
  const shown = n => { const y = DM.style(set), sweep = y === 'scan' || y === 'move' || y === 'relight' || y === 'glow', own = set.flareFrom === 'own'; return { still: !set.wave, ownLight: own, pictureLight: !own, ownStill: own && !set.wave, chiller: set.fogKind === 'ground', air: set.fogKind !== 'ground', inDepth: y && set.mode === 'depth', inFx: y && (set.mode === 'blur' || set.mode === 'fog'), sweep, scan: y === 'scan', waves: y === 'light' || y === 'flow', light: y && y !== 'move' && y !== 'relight' && !(ownLamp()), speed: y && set.timing !== 'once' }[n] ?? set[n]; };
  for (const x of document.querySelectorAll('[data-fog]')) x.onclick = () => { set.fogKind = x.dataset.fog; if (DM.moving(set) && clip && !clip.video) moveTo = 'mp4'; sync(); };
  const presets = DM.presets({
    DEF, get: () => set,
    apply: ({ rampPts, ...v }) => {
      if (v.wave && !set.wave && clip && !clip.video) moveTo = 'mp4';
      const edit = { ...set.rampEdit }; if (rampPts) edit[v.ramp] = rampPts; else delete edit[v.ramp];
      set = { ...set, ...v, rampEdit: edit }; beat0 = -1; sync();
    },
  });
  const label = s => ({ depth: 'Depth map', blur: 'Blur', fog: s.fogKind === 'ground' ? 'Fog chiller' : 'Fog', light: 'Relight', flare: 'Lens flare', halo: 'Halation' })[s.mode];
  const pickLayer = i => { layers[act].s = set; act = i; set = layers[i].s; beat0 = -1; sync(); };
  function drawLayers() {
    const box = $('layers'); if (box.querySelector('input')) return; box.textContent = '';
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i], w = document.createElement('div'), eye = document.createElement('button'), n = document.createElement('button'); eye.type = n.type = 'button'; w.className = 'layer'; w.draggable = true; w.classList.toggle('off', !l.on);
      eye.className = 'eye'; eye.setAttribute('aria-pressed', l.on); eye.setAttribute('aria-label', `${l.on ? 'Hide' : 'Show'} ${l.name || label(l.s)}`); eye.title = l.on ? 'Hide layer' : 'Show layer'; eye.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z"/><circle cx="10" cy="10" r="2.4"/></svg>';
      eye.onclick = () => { l.on = !l.on; sync(); };
      const t = document.createElement('span'); t.textContent = l.name || label(l.s); n.append(t); if (l.name) { const m = document.createElement('small'); m.textContent = `(${label(l.s).toLowerCase()})`; n.append(m); }
      n.className = 'lname'; n.setAttribute('aria-pressed', i === act); n.title = 'Double-click to rename'; n.onclick = () => { if (i !== act) pickLayer(i); };
      n.ondblclick = () => { const e = document.createElement('input'); e.type = 'text'; e.maxLength = 40; e.value = l.name || label(l.s); e.setAttribute('aria-label', 'Layer name'); let open = true; const end = ok => { if (!open) return; open = false; const v = e.value.trim(); if (ok) l.name = v === label(l.s) ? '' : v; e.remove(); sync(); }; e.onkeydown = k => { if (k.key === 'Enter') end(true); else if (k.key === 'Escape') end(false); }; e.onblur = () => end(true); w.draggable = false; n.replaceWith(e); e.focus(); e.select(); };
      w.ondragstart = e => { e.dataTransfer.setData('text/layer', i); e.dataTransfer.effectAllowed = 'move'; }; w.ondragover = e => { if (e.dataTransfer.types.includes('text/layer')) { e.preventDefault(); w.classList.add('over'); } }; w.ondragleave = () => w.classList.remove('over');
      w.ondrop = e => { const from = e.dataTransfer.getData('text/layer'); if (from !== '') { e.preventDefault(); e.stopPropagation(); moveLayer(+from, i); } };
      w.append(eye, n); box.append(w);
    }
    const l = layers[act]; $('l-op').value = l.op; $('l-op').style.setProperty('--f', l.op + '%'); $('o-l-op').textContent = l.op + '%'; $('l-blend').value = l.blend; $('l-up').disabled = act === layers.length - 1; $('l-down').disabled = act === 0; $('l-del').disabled = layers.length === 1; $('l-copy').disabled = $('l-add').disabled = layers.length >= 8;
  }
  function moveLayer(from, to) { if (from === to || !layers[from] || !layers[to]) return; layers[act].s = set; const cur = layers[act], [l] = layers.splice(from, 1); layers.splice(to, 0, l); act = layers.indexOf(cur); sync(); }
  const insert = l => { layers[act].s = set; layers.splice(act + 1, 0, l); if (DM.moving(l.s) && clip && !clip.video) moveTo = 'mp4'; pickLayer(act + 1); };
  $('l-add').onchange = e => { const [mode, kind] = e.target.value.split('-'); e.target.value = ''; if (mode) insert(newLayer({ ...DEF, mode, fogKind: kind || 'air', wave: mode === 'light', length: set.length, focus: set.focus })); findLight(); sync(); };
  $('l-copy').onclick = () => insert({ ...layers[act], s: structuredClone(set) }); $('l-up').onclick = () => moveLayer(act, act + 1); $('l-down').onclick = () => moveLayer(act, act - 1);
  $('l-del').onclick = () => { if (layers.length < 2) return; layers.splice(act, 1); act = Math.max(0, act - 1); set = layers[act].s; beat0 = -1; sync(); };
  $('l-op').oninput = e => { layers[act].op = +e.target.value; sync(); }; $('l-blend').onchange = e => { layers[act].blend = +e.target.value; sync(); };
  function sync() {
    layers[act].s = set; for (const l of layers) l.s.length = set.length;
    for (const k in DEF) {
      const e = $('s-' + k), o = $('o-' + k); if (!e) continue;
      if (e.type === 'checkbox') e.checked = set[k]; else e.value = set[k];
      if (o) { o.textContent = (k === 'gamma' ? set[k].toFixed(2) : set[k]) + o.dataset.u; e.style.setProperty('--f', (set[k] - e.min) / (e.max - e.min) * 100 + '%'); }
    }
    for (const x of document.querySelectorAll('[data-needs]')) x.hidden = !shown(x.dataset.needs);
    for (const x of document.querySelectorAll('[data-mode]')) x.setAttribute('aria-pressed', x.dataset.mode === set.mode);
    for (const x of document.querySelectorAll('[data-fog]')) x.setAttribute('aria-pressed', x.dataset.fog === (set.fogKind === 'ground' ? 'ground' : 'air'));
    for (const x of document.querySelectorAll('[data-lamp]')) x.setAttribute('aria-pressed', x.dataset.lamp === (set.flareFrom === 'own' ? 'own' : 'picture'));
    for (const m of ['depth', 'blur', 'fog', 'light', 'flare', 'halo']) $('g-' + m).hidden = set.mode !== m;
    for (const x of $('pal').children) x.setAttribute('aria-pressed', x.dataset.p === set.palette);
    try { localStorage.setItem('depthmap2', JSON.stringify(set)); localStorage.setItem('depthmap-layers', JSON.stringify({ list: layers, act })); } catch { }
    pick(); lamps(); formats(); draw(); tick(); ramps(); bar(); presets.draw(); drawLayers();
  }
  const pickable = () => DM.style(set) === 'move' ? null : set.mode === 'light' ? (set.wave ? null : 'lightAt') : set.mode === 'blur' ? 'focus' : set.mode === 'depth' && set.isolate ? 'target' : null;
  function pick() { const p = pickable(); view.style.cursor = p ? 'crosshair' : ''; $('hint').textContent = p === 'focus' ? 'Click the picture to choose what stays sharp.' : p === 'lightAt' ? 'Click the picture to place the light at that depth.' : p ? 'Click the picture to choose the depth to keep.' : ownLamp() ? (set.wave ? 'Drag the two points on the picture: the light travels from Start to End.' : 'Click or drag on the picture to place the light. Nearer things hide it.') : set.mode === 'flare' ? 'Flares come from the brightest lights in the picture.' : ''; }

  // ---- the placed light of a lens flare: one point, or start and end when it moves
  const ownLamp = () => set.mode === 'flare' && set.flareFrom === 'own';
  /** A picture without any lamp gets one, so choosing the effect always shows something. */
  function findLight() {
    if (set.mode === 'halo' && cur && tuned !== clip) { tuned = clip; set.haloLimit = DM.glowLimit(src); }
    if (set.mode === 'flare' && set.flareFrom === 'picture' && cur && !DM.hasLight(src)) { set.flareFrom = 'own'; aimLight(); }
  }
  /** First place for an own light: a deep opening in the upper part, at the depth found there, so nearer things pass in front of it. */
  function aimLight() {
    if (!cur || aimed === clip) return; aimed = clip; let best = 9; const R = Math.max(range[1] - range[0], 1e-9), d = (x, y) => (cur.lo + cur.data[Math.min(cur.h - 1, y * cur.h | 0) * cur.w + Math.min(cur.w - 1, x * cur.w | 0)] / 65535 * (cur.hi - cur.lo) - range[0]) / R;
    for (let y = .12; y < .56; y += .03) for (let x = .14; x < .87; x += .03) {
      let top = 0, sum = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const v = d(x + i * .008, y + j * .012); sum += v; top = Math.max(top, v); }
      const cost = sum / 25 + .3 * Math.abs(y - .3) + .12 * Math.abs(Math.abs(x - .5) - .18); if (cost < best) { best = cost; Object.assign(set, { lampX: Math.round(x * 1000) / 10, lampY: Math.round(y * 1000) / 10, lampX2: Math.round((1 - x) * 1000) / 10, lampY2: Math.round(y * 1000) / 10 + 4, lampDepth: Math.max(0, Math.floor(99 - top * 100)) }); }
    }
  }
  function lamps() {
    const own = ownLamp(), two = own && set.wave; $('lamp-1').hidden = !own; $('lamp-2').hidden = !two; $('lamp-way').toggleAttribute('hidden', !two); view.style.cursor = own ? 'crosshair' : view.style.cursor; view.style.touchAction = own ? 'none' : '';
    for (const [id, x, y] of [['lamp-1', set.lampX, set.lampY], ['lamp-2', set.lampX2, set.lampY2]]) { $(id).style.left = x + '%'; $(id).style.top = y + '%'; } $('lamp-1').dataset.t = two ? 'Start' : '';
    const l = $('lamp-way').firstElementChild; l.setAttribute('x1', set.lampX); l.setAttribute('y1', set.lampY); l.setAttribute('x2', set.lampX2); l.setAttribute('y2', set.lampY2);
  }
  {
    const put = (e, n) => { const q = view.getBoundingClientRect(), lim = v => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10; set['lampX' + n] = lim((e.clientX - q.left) / q.width * 100); set['lampY' + n] = lim((e.clientY - q.top) / q.height * 100); sync(); };
    const drags = (el, n) => { el.onpointerdown = e => { if (e.button || !ownLamp() || !cur || (el === view && set.wave)) return; e.preventDefault(); el.focus?.(); el.setPointerCapture(e.pointerId); if (el === view) set.lampDepth = 100 - Math.round(Math.min(1, Math.max(0, depthAt(e))) * 100); put(e, n); aimed = clip; el.onpointermove = m => put(m, n); }; el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; }; };
    drags(view, ''); drags($('lamp-1'), ''); drags($('lamp-2'), '2');
    for (const [id, n] of [['lamp-1', ''], ['lamp-2', '2']]) $(id).onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const lim = v => Math.min(100, Math.max(0, v)); set['lampX' + n] = lim(set['lampX' + n] + d[0]); set['lampY' + n] = lim(set['lampY' + n] + d[1]); sync(); };
    for (const x of document.querySelectorAll('[data-lamp]')) x.onclick = () => { set.flareFrom = x.dataset.lamp; if (ownLamp()) aimLight(); sync(); };
    // Each lens starts with its typical look; every part can be changed afterwards.
    const TYPICAL = { anamorphic: { streak: 100, ghosts: 100, star: 0, haze: 60, fstop: '2.8' }, vintage: { streak: 0, ghosts: 120, star: 0, haze: 120, fstop: '4' }, modern: { streak: 0, ghosts: 100, star: 100, haze: 40, fstop: '11' } };
    $('s-lens').onchange = () => { Object.assign(set, TYPICAL[set.lens]); sync(); };
  }

  // ---- picture
  function draw() { if (!dirty) { dirty = true; requestAnimationFrame(() => { dirty = false; paint(); }); } }
  function paint() {
    if (!r || !cur || !clip) return;
    r.depth(cur, ...range); show1(); hist(); graph();
  }
  // Speed ramp editor
  const L = 8, gx = x => L + x * ($('curve').offsetWidth - 2 * L), gy = v => 10 + (1 - v) * ($('curve').offsetHeight - 20); let beat0 = -1;
  function graph() {
    const c = $('curve'), w = c.offsetWidth, h = c.offsetHeight; if (!w) return; const k = devicePixelRatio, x = c.getContext('2d'), P = DM.rampPts(set), W = Math.round(w * k), H = Math.round(h * k); if (c.width !== W) c.width = W; if (c.height !== H) c.height = H;
    const line = (y, dash, col) => { x.strokeStyle = col; x.setLineDash(dash); x.beginPath(); x.moveTo(gx(0), gy(y)); x.lineTo(gx(1), gy(y)); x.stroke(); };
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h); x.lineWidth = 1; x.strokeStyle = '#3a3a3a'; x.strokeRect(gx(0), gy(1), gx(1) - gx(0), gy(0) - gy(1));
    line(.75, [7, 6], '#444'); line(.25, [7, 6], '#444'); line(.5, [], '#4a4a4a'); x.setLineDash([]);
    x.fillStyle = '#9a9a9a'; x.font = '13px Archivo,system-ui,sans-serif'; x.fillText('10x', gx(0) + 6, gy(1) + 16); x.fillText('1x', gx(0) + 6, gy(.5) - 5); x.fillText('0.1x', gx(0) + 6, gy(0) - 7);
    x.strokeStyle = '#ececec'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 200; i++) x.lineTo(gx(i / 200), gy(DM.rampLevel(P, i / 200))); x.stroke();
    const at = gx(DM.curve(set)(DM.time(set, phase))); x.strokeStyle = '#a8a8a8'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(at, gy(1)); x.lineTo(at, gy(0)); x.stroke();
    x.strokeStyle = '#fff'; x.lineWidth = 2.5; P.forEach(([a, b], i) => { x.beginPath(); x.arc(gx(a), gy(b), 7, 0, 7); x.fillStyle = i === beat0 ? '#fff' : '#0c0c0c'; x.fill(); x.stroke(); });
    if (P[beat0]) { const v = 10 ** (2 * P[beat0][1] - 1), t = (v < 1 ? v.toFixed(2) : v.toFixed(1)) + 'x', a = Math.min(gx(1) - 22, Math.max(gx(0) + 60, gx(P[beat0][0]))), y = gy(P[beat0][1]); x.fillStyle = '#fff'; x.font = '600 14px Archivo,system-ui,sans-serif'; x.textAlign = 'center'; x.fillText(t, a, y < 34 || P[beat0][1] < .5 && y + 24 < h - 6 ? y + 24 : y - 14); x.textAlign = 'left'; }
  }
  function ramps() {
    if (!DM.ramps[set.ramp]) set.ramp = 'none';
    for (const e of $('ramps').children) { const P = DM.rampPts({ ...set, ramp: e.dataset.r }); let d = ''; for (let i = 0; i <= 40; i++) d += `${i ? 'L' : 'M'}${3 + i * 1.35} ${(31 - 28 * DM.rampLevel(P, i / 40)).toFixed(1)}`; e.firstChild.firstChild.setAttribute('d', d); e.setAttribute('aria-pressed', e.dataset.r === set.ramp); }
    $('rampbox').hidden = set.ramp === 'none'; $('beat-del').disabled = !(beat0 > 0 && beat0 < DM.rampPts(set).length - 1); $('ramp-reset').disabled = !set.rampEdit[set.ramp]; graph();
  }
  {
    const c = $('curve'), put = P => { set.rampEdit = { ...set.rampEdit, [set.ramp]: P }; }, lim = v => Math.min(1, Math.max(0, v));
    const add = (x, v) => { const P = DM.rampPts(set); if (P.length > 11 || x < .02 || x > .98 || P.some(p => Math.abs(p[0] - x) < .02)) return; const Q = [...P, [x, v ?? DM.rampLevel(P, x)]].sort((a, b) => a[0] - b[0]); beat0 = Q.findIndex(p => p[0] === x); put(Q); };
    let down = false;
    for (const e of $('ramps').children) e.onclick = () => { set.ramp = e.dataset.r; beat0 = -1; sync(); };
    c.onpointerdown = e => { const q = c.getBoundingClientRect(), mx = e.clientX - q.left, my = e.clientY - q.top; beat0 = DM.rampPts(set).findIndex(([a, b]) => Math.hypot(gx(a) - mx, gy(b) - my) < 18); down = beat0 >= 0; if (down) c.setPointerCapture(e.pointerId); ramps(); };
    c.onpointermove = e => { if (!down) return; const q = c.getBoundingClientRect(), P = DM.rampPts(set), end = beat0 === 0 || beat0 === P.length - 1, x = (e.clientX - q.left - L) / (q.width - 2 * L), v = 1 - (e.clientY - q.top - 10) / (q.height - 20); put(P.map((p, i) => i !== beat0 ? p : [end ? p[0] : Math.min(P[i + 1][0] - .02, Math.max(P[i - 1][0] + .02, x)), lim(v)])); sync(); };
    c.onpointerup = c.onpointercancel = () => { down = false; };
    c.ondblclick = e => { if (beat0 >= 0) return; const q = c.getBoundingClientRect(); add((e.clientX - q.left - L) / (q.width - 2 * L)); sync(); };
    $('beat-add').onclick = () => { let x = DM.curve(set)(DM.time(set, phase)); const P = DM.rampPts(set); if (x < .02 || x > .98 || P.some(p => Math.abs(p[0] - x) < .02)) { let g = 0; for (let i = 1; i < P.length; i++) if (P[i][0] - P[i - 1][0] > g) { g = P[i][0] - P[i - 1][0]; x = (P[i][0] + P[i - 1][0]) / 2; } } add(x); sync(); };
    $('beat-del').onclick = () => { const i = beat0; beat0 = -1; put(DM.rampPts(set).filter((_, j) => j !== i)); sync(); };
    $('ramp-reset').onclick = () => { const o = { ...set.rampEdit }; delete o[set.ramp]; set.rampEdit = o; beat0 = -1; sync(); };
  }
  const sec = () => clip.video ? Math.max(0, clip.frames[at].t - clip.frames[a].t) : photo() ? spot : 0;
  const span = () => clip.video ? clip.end(b) - clip.frames[a].t : set.length;
  // Timeline for an animated photo: `spot` is the position in seconds, 30 frames per second like the export.
  const photo = () => !!clip && !clip.video && moving(), total = () => Math.round(set.length * 30);
  function seek(t) { const n = total(); spot = t >= set.length ? t % set.length : Math.max(0, t); phase = DM.photoPhase(set, spot * 30, n); time(); }
  function bar() {
    const p = photo(); $('time').hidden = !(clip?.video || p); for (const i of ['in', 'out']) $(i).hidden = p; $('lengths').hidden = !p; if (!clip) return;
    $('scrub').max = p ? total() - 1 : clip.frames.length - 1; $('scrub').classList.toggle('photo', p); if (document.activeElement !== $('length')) $('length').value = set.length;
    for (const e of document.querySelectorAll('[data-len]')) e.setAttribute('aria-pressed', +e.dataset.len === set.length);
    if (p) { $('play').textContent = run1 ? 'Pause' : 'Play'; seek(spot); }
  }
  const setLength = v => { if (!(v > 0)) return; set.length = Math.min(60, Math.max(1, Math.round(v * 10) / 10)); sync(); };
  /** Live waves while paused or on a photo. During playback the phase follows the video, exactly as in the export. */
  function tick() {
    if (beat || !moving()) return; let last = performance.now();
    const step = now => {
      if (!moving()) { beat = 0; live = 0; draw(); return; }
      if (cur && r && !playing && !job && waiting === null) { const dt = (now - last) / 1000; if (!clip.video) { if (run1) seek(spot + dt); } else live += dt; show1(); graph(); }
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
    for (const l of layers) l.s.focus = set.focus;
  }

  // ---- files
  async function load(file) {
    if (!file || job) return; stop(); fail(null);
    if (!ready) { root.dataset.queued = '1'; await booted; delete root.dataset.queued; if (!ready) return; }
    say('Opening ' + file.name);
    try {
      const n = await DM.open(file); clip?.close(); clip = n; autoFocus = true; single = cur = done = null; at = a = 0; b = n.frames.length - 1;
      root.dataset.view = 'work'; DM.intro.stop();
      $('name').textContent = file.name; $('info').textContent = `${n.width} × ${n.height}` + (n.video ? ` · ${+n.fps.toFixed(3)} fps · ${n.frames.length} frames` : '');
      spot = 0; run1 = true; bar(); $('q-video').hidden = !n.video; $('q-photo').hidden = n.video;  $('audio-row').hidden = !n.audio; formats(true); sizes(); fit(); state(); say('Estimating depth'); await show(0); findLight(); sync(); setTimeout(() => r.warm(), 400);
    } catch (e) { fail(e); }
    say(''); state();
  }
  const covered = () => done && a >= done[0] && b <= done[1];
  function formats(force) {
    const f = $('format'), k = clip?.video ? 'v' : 'p', g = DM.greyOnly(shownLayers()), mv = !!clip?.video || moving(), key = k + g + mv; if (!clip || (f.dataset.k === key && !force)) return; f.dataset.k = key;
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
    const o = { clip, a: still ? at : a, b: still ? at : b, W: still && k === 1 ? clip.width : ev(clip.width), H: still && k === 1 ? clip.height : ev(clip.height), format: f, quality: $('bitrate').value, audio: $('audio').checked, length: set.length, sec: sec(), layers: shownLayers().map(l => ({ ...l, s: structuredClone(l.s) })), range: [...range] };
    if (still && !clip.depths[at]) { clip.depths[at] = single.m; o.temp = true; }
    return run('Exporting', async (sig, p) => { try { const x = await DM.export(o, sig, p); return x ? `Saved ${x.name} (${(x.size / 1e6).toFixed(1)} MB).` : ''; } finally { if (o.temp && clip.video) { clip.depths[at] = undefined; delete clip.depths[at]; } } });
  };
  function state() {
    root.dataset.job = job ? '1' : ''; const still = /png|jpg/.test($('format').value), ok = clip && cur && (covered() || still && (clip.depths[at] || single?.i === at));
    $('calc').hidden = !clip?.video || !!covered() || !!job; $('calc').disabled = !ready || !cur; $('save').hidden = !!job; $('save').disabled = !ok; $('cancel').hidden = !job; $('save').classList.toggle('quiet', !$('calc').hidden);
    $('play').disabled = !covered() || !!job; $('preview').hidden = !clip?.video || !!clip.depths[at] || !!job; bar(); for (const e of document.querySelectorAll('.lock')) e.disabled = !!job; time();
  }
  function time() {
    if (photo()) {
      const s = $('scrub'), f = Math.min(total() - 1, Math.floor(spot * 30)), n = DM.photoTurns(set); s.value = f; s.style.setProperty('--a', '0%'); s.style.setProperty('--b', '100%'); s.style.setProperty('--s', 100 / set.length + '%'); s.classList.add('done');
      $('clock').textContent = `${spot.toFixed(2)} s of ${set.length} s`; $('sel').textContent = !DM.moving(set) ? '' : set.timing === 'once' ? '1 pass' : `${n} ${n > 1 ? 'passes' : 'pass'}`; return;
    }
    if (!clip?.video) return; const s = $('scrub'), n = clip.frames.length - 1 || 1, t = x => { const v = clip.frames[x].t; return `${Math.floor(v / 60)}:${(v % 60).toFixed(2).padStart(5, '0')}`; };
    s.value = at; s.style.setProperty('--a', a / n * 100 + '%'); s.style.setProperty('--b', b / n * 100 + '%'); s.classList.toggle('done', !!covered()); $('clock').textContent = `${t(at)} · frame ${at + 1} of ${clip.frames.length}`; $('sel').textContent = a || b < clip.frames.length - 1 ? `Using frames ${a + 1} to ${b + 1}` : 'Using the whole clip';
  }
  const say = t => { $('status').textContent = t; }, fail = e => { if (e && root.dataset.right === 'closed') fold('right', false); $('error').hidden = !e; $('error').textContent = e ? e.message || String(e) : ''; if (e) console.error(e); };

  // ---- playback: decodes the same frames that are analysed and exported, so picture and depth always match
  async function play() {
    if (photo()) { run1 = !run1; $('play').textContent = run1 ? 'Pause' : 'Play'; return; }
    if (playing) return stop(); if (!covered() || job) return; const me = playing = {}; $('play').textContent = 'Pause'; const c = clip; if (at >= b || at < a) at = a;
    try {
      while (playing === me) {
        const t0 = performance.now(), base = c.frames[at].t;
        for await (const [i, s] of c.samples(at, b)) {
          if (playing !== me) break; const due = t0 + (c.frames[i].t - base) * 1000, late = performance.now() - due;
          if (late > 60 && i < b) continue; c.draw(s, src); const d = await c.depth(i); if (playing !== me) break;
          if (late < 0) await new Promise(q => setTimeout(q, due - performance.now())); await new Promise(requestAnimationFrame); if (playing !== me) break;
          at = i; cur = d; live = c.frames[i].t - c.frames[a].t; r.frame(src); paint(); time();
        }
        if (playing === me) at = a;
      }
    } catch (e) { fail(e); stop(); }
  }
  function stop() { playing = false; if (!photo()) $('play').textContent = 'Play'; }

  // ---- events
  $('open').onclick = $('drop').onclick = () => $('file').click(); $('file').onchange = e => { load(e.target.files[0]); e.target.value = ''; };
  addEventListener('dragover', e => { e.preventDefault(); root.dataset.drag = '1'; }); addEventListener('dragleave', e => { if (!e.relatedTarget) delete root.dataset.drag; });
  addEventListener('drop', e => { e.preventDefault(); delete root.dataset.drag; load(e.dataTransfer.files[0]); });
  $('calc').onclick = analyse; $('save').onclick = save; $('cancel').onclick = () => job?.abort(); $('play').onclick = play; $('format').onchange = () => { $('q-row').hidden = !/mp4|mov/.test($('format').value); state(); };
  $('scrub').oninput = e => { if (photo()) { run1 = false; $('play').textContent = 'Play'; seek(+e.target.value / 30 + 1e-4); draw(); return; } stop(); show(+e.target.value); };
  $('length').onchange = e => { setLength(+e.target.value); e.target.value = set.length; }; for (const e of document.querySelectorAll('[data-len]')) e.onclick = () => setLength(+e.dataset.len); $('detail').onchange = () => { if (clip && !clip.video) { single = null; clip.depths = []; clip.cache.clear(); say('Estimating depth'); show(0).then(() => say('')); } }; $('quality').onchange = () => { if (done && !job) { done = null; clip.depths = []; clip.cache.clear(); single = null; stop(); show(at); state(); } };
  const mark = e => { stop(); if (e === 'in') { a = at; if (b < a) b = clip.frames.length - 1; } else { b = at; if (a > b) a = 0; } state(); }; $('in').onclick = () => mark('in'); $('out').onclick = () => mark('out');
  $('compare').onclick = () => { compare = !compare; $('compare').setAttribute('aria-pressed', compare); $('split').hidden = !compare; draw(); };
  const drag = e => { const q = view.getBoundingClientRect(); split = Math.min(1, Math.max(0, (e.clientX - q.left) / q.width)); $('split').style.left = split * 100 + '%'; draw(); };
  $('split').onpointerdown = e => { $('split').setPointerCapture(e.pointerId); $('split').onpointermove = drag; }; $('split').onpointerup = () => { $('split').onpointermove = null; };
  $('split').onkeydown = e => { const d = { ArrowLeft: -.02, ArrowRight: .02 }[e.key]; if (d) { e.stopPropagation(); split = Math.min(1, Math.max(0, split + d)); $('split').style.left = split * 100 + '%'; draw(); } };
  const depthAt = e => { const q = view.getBoundingClientRect(), x = Math.min(cur.w - 1, Math.floor((e.clientX - q.left) / q.width * cur.w)), y = Math.min(cur.h - 1, Math.floor((e.clientY - q.top) / q.height * cur.h)), R = Math.max(range[1] - range[0], 1e-9); return (cur.lo + cur.data[y * cur.w + x] / 65535 * (cur.hi - cur.lo) - range[0]) / R; };
  view.onclick = e => { const p = pickable(); if (!p || !cur) return; let d = depthAt(e); if (p === 'target') d = Math.min(1, Math.max(0, (d - set.far / 100) / ((set.near - set.far) / 100))) ** (1 / set.gamma); if (p === 'focus') autoFocus = false; set[p] = Math.round(Math.min(1, Math.max(0, d)) * 100); if (p === 'lightAt') set[p] = 100 - set[p]; sync(); };
  addEventListener('keydown', e => {
    if (!(clip?.video || photo()) || job || /INPUT|SELECT|BUTTON|SUMMARY/.test(e.target.tagName) && e.target.type !== 'range' || document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); play(); } else if (photo()) { const d = { arrowleft: -1, arrowright: 1 }[k]; if (d && e.target.type !== 'range') { run1 = false; $('play').textContent = 'Play'; seek((Math.min(total() - 1, Math.max(0, Math.floor(spot * 30) + d)) + .01) / 30); draw(); } } else if (k === 'i') mark('in'); else if (k === 'o') mark('out'); else if ((k === 'arrowleft' || k === 'arrowright') && e.target.type !== 'range') { stop(); show(Math.min(clip.frames.length - 1, Math.max(0, at + (k === 'arrowleft' ? -1 : 1)))); }
  });
  // Side panels: each folds to a strip, H folds or opens both.
  const SIDES = { left: ['fold', 'presets'], right: ['fold-r', 'settings'] };
  const fold = (side, closed) => { const [i, n] = SIDES[side]; root.dataset[side] = closed ? 'closed' : 'open'; $(i).setAttribute('aria-expanded', !closed); $(i).title = `${closed ? 'Show' : 'Hide'} ${n} (H: both)`; try { localStorage.setItem('depthmap-' + side, closed ? 'closed' : 'open'); } catch { } };
  for (const side in SIDES) { let c = false; try { c = localStorage.getItem('depthmap-' + side) === 'closed'; } catch { } fold(side, c); $(SIDES[side][0]).onclick = () => fold(side, root.dataset[side] !== 'closed'); }
  const foldX = c => { root.dataset.xport = c ? 'closed' : 'open'; $('fold-x').setAttribute('aria-expanded', !c); $('fold-x').title = c ? 'Show export' : 'Hide export'; try { localStorage.setItem('depthmap-xport', c ? 'closed' : 'open'); } catch { } };
  { let c = false; try { c = localStorage.getItem('depthmap-xport') === 'closed'; } catch { } foldX(c); $('fold-x').onclick = () => foldX(root.dataset.xport !== 'closed'); }
  const foldY = c => { root.dataset.layers = c ? 'closed' : 'open'; $('fold-y').setAttribute('aria-expanded', !c); $('fold-y').title = c ? 'Show layers' : 'Hide layers'; try { localStorage.setItem('depthmap-layers-fold', c ? 'closed' : 'open'); } catch { } };
  { let c = false; try { c = localStorage.getItem('depthmap-layers-fold') === 'closed'; } catch { } foldY(c); $('fold-y').onclick = () => foldY(root.dataset.layers !== 'closed'); }
  const LIMIT = { left: [170, 420, '--lw', 'grip-l', 1], right: [300, 620, '--rw', 'grip-r', -1] };
  for (const side in LIMIT) {
    const [min, max, v, id, dir] = LIMIT[side], g = $(id), key = 'depthmap-' + side + '-width', wide = () => (side === 'left' ? $('left') : document.querySelector('aside')).offsetWidth;
    // Dragged well below the smallest width, the panel folds; dragged back out, it opens again.
    const size = w => { if (w < min - 70) return fold(side, true); if (root.dataset[side] === 'closed') fold(side, false); const n = Math.round(Math.min(max, Math.max(min, w))); root.style.setProperty(v, n + 'px'); try { localStorage.setItem(key, n); } catch { } };
    try { const n = +localStorage.getItem(key); if (n >= min && n <= max) root.style.setProperty(v, n + 'px'); } catch { }
    g.onpointerdown = e => { if (e.button) return; e.preventDefault(); const x = e.clientX, w = wide(); g.setPointerCapture(e.pointerId); g.classList.add('on'); g.onpointermove = m => { if (Math.abs(m.clientX - x) > 2) size(w + (m.clientX - x) * dir); }; };
    g.onpointerup = g.onpointercancel = () => { g.onpointermove = null; g.classList.remove('on'); };
    g.ondblclick = () => { root.style.removeProperty(v); fold(side, false); try { localStorage.removeItem(key); } catch { } };
    g.onkeydown = e => { const d = { ArrowLeft: -20, ArrowRight: 20 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); size(wide() + d * dir); } };
  }
  addEventListener('keydown', e => { if (e.key.toLowerCase() !== 'h' || e.ctrlKey || e.metaKey || e.altKey || !clip || e.target.matches('input[type=text],input[type=number],select') || document.querySelector('dialog[open]')) return; const c = root.dataset.left !== 'closed' || root.dataset.right !== 'closed'; fold('left', c); fold('right', c); });
  $('help').onclick = () => $('about').showModal(); $('about').onclick = e => { if (e.target === $('about')) $('about').close(); };
  new ResizeObserver(() => { if (fit() && !playing && !job) show(at); else if (clip) draw(); }).observe($('stage'));

  sync();
  const boot = $('boot'), booted = DM.intro.ready.then(() => DM.engine.boot((t, p) => { boot.textContent = p < 1 ? `${t} ${Math.round(p * 100)}%` : t; })).then(() => { r = new DM.Renderer(DM.engine.device, view); ready = true; boot.textContent = 'Ready'; $('gpu').textContent = 'Running on ' + DM.engine.gpu; }, e => { boot.textContent = 'The depth model could not start'; fail(e); });
  DM.engine.onlost = m => { ready = false; job?.abort(); fail(new Error('The graphics card stopped responding. Reload the page and choose a lower quality. ' + (m || ''))); };
  Object.assign(DM, { ui: { load, show, analyse, save, booted, get state() { return { clip, at, a, b, range, done, job, cur, set, ready, layers, act }; }, set: o => { Object.assign(set, o); sync(); } } });
}
