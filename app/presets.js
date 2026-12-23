'use strict';
// Presets per mode. A preset holds the look and the animation of one mode, never the focus point, because that depends on the picture.
DM.presetKeys = {
  all: ['wave', 'timing', 'waveSpeed', 'fromD', 'toD', 'ramp', 'waveForce', 'scanTrail', 'waveSharp', 'waveCount', 'waveDir', 'scanLines', 'edge', 'smooth'],
  depth: ['palette', 'near', 'far', 'gamma', 'invert', 'isolate', 'target', 'range', 'soft', 'waveStyle', 'waveOver'],
  blur: ['amount', 'focusRange', 'fxStyle'],
  fog: ['fog', 'fogStart', 'sceneDepth', 'fogColor', 'fxStyle'],
  light: ['lightAt', 'lightGain', 'lightTint', 'lightWidth', 'ambient', 'shape', 'lightColor'],
};
DM.builtIn = {
  depth: [['Clean matte', {}], ['Scanner', { wave: true }], ['Hologram', { wave: true, waveOver: true, palette: 'viridis', scanTrail: 80 }], ['Heat flow', { wave: true, waveStyle: 'flow', palette: 'inferno', waveSpeed: .2 }]],
  blur: [['Portrait', { focusRange: 9 }], ['Dreamy', { amount: 85, focusRange: 4 }], ['Focus pull', { wave: true, timing: 'once' }], ['Slow breathing', { wave: true, timing: 'bounce', waveSpeed: .1, fromD: 70, toD: 30 }]],
  fog: [['Morning mist', { fog: 25, fogStart: 25, fogColor: '#dbe2e8' }], ['Thick fog', { fog: 80, fogStart: 4 }], ['Dust storm', { fog: 60, fogStart: 6, fogColor: '#c49a63' }], ['Rolling in', { fog: 60, wave: true, timing: 'once' }]],
  light: [['Dark room', { wave: true, lightWidth: 24, ambient: 3, waveSpeed: .2 }], ['Cold sweep', { wave: true, timing: 'bounce', lightColor: '#7fb8ff', lightTint: 70, waveSpeed: .15 }], ['Slow reveal', { wave: true, timing: 'once', lightWidth: 60, ramp: 'hero' }], ['Flash', { wave: true, lightColor: '#ffffff', lightTint: 0, lightWidth: 18, ambient: 1, ramp: 'jump', waveSpeed: .4 }]],
};
/** `api`: { DEF, get(), apply(values) } */
DM.presets = api => {
  const $ = id => document.getElementById(id), KEY = 'depthmap-presets', keys = m => [...DM.presetKeys.all, ...DM.presetKeys[m]];
  let mine = [];
  // Files can come from anywhere, so every value is checked against its own control.
  const clean = (m, v) => {
    const o = {};
    for (const k of keys(m)) {
      const d = api.DEF[k], e = $('s-' + k); let x = v?.[k];
      if (typeof x !== typeof d) x = d;
      else if (typeof x === 'number') x = Number.isFinite(x) ? e ? Math.min(+e.max, Math.max(+e.min, x)) : x : d;
      else if (k.endsWith('Color')) x = /^#[0-9a-f]{6}$/i.test(x) ? x : d;
      else if (k === 'palette') x = x in DM.palettes ? x : d;
      else if (k === 'ramp') x = Object.hasOwn(DM.ramps, x) ? x : d;
      else if (e?.tagName === 'SELECT') x = [...e.options].some(q => q.value === x) ? x : d;
      o[k] = x;
    }
    const P = v?.rampPts, n = Array.isArray(P) ? P.length : 0;
    if (n >= 2 && n <= 12 && P.every((p, i) => Array.isArray(p) && p.length === 2 && p.every(q => typeof q === 'number' && q >= 0 && q <= 1) && (!i || p[0] > P[i - 1][0])) && P[0][0] === 0 && P[n - 1][0] === 1) o.rampPts = P.map(p => [...p]);
    return o;
  };
  const checked = list => (Array.isArray(list) ? list : []).filter(p => p && Object.hasOwn(DM.builtIn, p.mode) && typeof p.name === 'string' && p.name.trim()).slice(0, 300).map(p => ({ mode: p.mode, name: p.name.trim().slice(0, 40), v: clean(p.mode, p.v) }));
  try { mine = checked(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); return true; } catch { return false; } };
  const now = () => { const s = api.get(); return clean(s.mode, { ...s, rampPts: s.rampEdit[s.ramp] }); };
  const say = t => { $('preset-note').textContent = t; };
  const add = p => { mine = [...mine.filter(q => q.mode !== p.mode || q.name !== p.name), p]; };
  function draw() {
    const m = api.get().mode, cur = JSON.stringify(now()), box = $('presets'); box.textContent = '';
    const chip = (name, v, own) => {
      const w = document.createElement('span'), b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.setAttribute('aria-pressed', JSON.stringify(v) === cur); b.onclick = () => { say(''); api.apply(v); }; w.append(b);
      if (own) { const x = document.createElement('button'); x.type = 'button'; x.className = 'del'; x.textContent = '×'; x.setAttribute('aria-label', 'Delete preset ' + name); x.onclick = () => { const old = mine; mine = mine.filter(p => p !== own); store(); draw(); say(`Deleted “${name}”. `); const u = document.createElement('button'); u.type = 'button'; u.textContent = 'Undo'; u.onclick = () => { mine = old; store(); draw(); say(''); }; $('preset-note').append(u); }; w.append(x); }
      box.append(w);
    };
    for (const [n, v] of DM.builtIn[m]) chip(n, clean(m, v));
    for (const p of mine) if (p.mode === m) chip(p.name, p.v, p);
    $('preset-out').disabled = !mine.length;
  }
  $('preset-form').onsubmit = e => {
    e.preventDefault(); const name = $('preset-name').value.trim(); if (!name) { $('preset-name').focus(); return say('Type a name first.'); }
    const m = api.get().mode, had = mine.some(p => p.mode === m && p.name === name); add({ mode: m, name, v: now() }); const ok = store(); $('preset-name').value = ''; draw();
    say(ok ? `${had ? 'Updated' : 'Saved'} “${name}”.` : 'Saved until you close the page. This browser blocks storage.');
  };
  $('preset-out').onclick = async () => { try { await DM.download('depth-map-presets.json', new Blob([JSON.stringify({ app: 'depth-map', presets: mine }, null, 1)], { type: 'application/json' })); } catch (e) { if (e.name !== 'AbortError') say(e.message); } };
  $('preset-in').onclick = () => $('preset-file').click();
  $('preset-file').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; let list = [];
    try { list = checked(JSON.parse(await f.text())?.presets); } catch { }
    if (!list.length) return say('There are no presets in this file.');
    list.forEach(add); store(); draw(); say(`Loaded ${list.length} ${list.length === 1 ? 'preset' : 'presets'}. Each one is in its own mode.`);
  };
  return { draw, note: say };
};
