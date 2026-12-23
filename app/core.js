'use strict';
// Shared helpers: loading the bundled engine, PNG/ZIP writing, saving files.
const DM = window.DM = {
  parts: {},
  // Engine files call this. They are plain scripts because fetch() is blocked when a page is opened by double-click.
  part(name, i, count, gz, b64) {
    const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(b64) : Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    (this.parts[name] ??= { gz, chunks: [] }).chunks[i] = bytes;
  },
  async take(name) {
    const p = this.parts[name], blob = new Blob(p.chunks);
    delete this.parts[name];
    return new Uint8Array(await (p.gz ? new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))) : blob).arrayBuffer());
  },
  script(src) {
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => { s.remove(); ok(); };
      s.onerror = () => no(new Error('Could not load ' + src + '. Keep the "engine" folder next to index.html.'));
      document.head.append(s);
    });
  },
};

// Pages opened by double-click cannot start module workers. The ProRes decoder's worker also runs as a classic one.
if (location.protocol === 'file:') window.Worker = class extends Worker { constructor(url, o) { super(url, { ...o, type: 'classic' }); } };

DM.crcTable = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
DM.crc = bytes => { const t = DM.crcTable; let c = -1; for (let i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

/** 16-bit greyscale PNG. `be` holds big-endian samples, `stride` bytes per row. */
DM.png16 = async (be, w, h, stride) => {
  const row = w * 2, raw = new Uint8Array((row + 1) * h);
  for (let y = 0; y < h; y++) {
    const o = y * (row + 1), s = y * stride;
    raw[o] = 2;                                             // PNG filter "Up"
    if (y) { const u = s - stride; for (let x = 0; x < row; x++) raw[o + 1 + x] = be[s + x] - be[u + x]; }
    else raw.set(be.subarray(s, s + row), o + 1);
  }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const chunk = (type, data) => {
    const b = new Uint8Array(12 + data.length), v = new DataView(b.buffer);
    v.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i);
    b.set(data, 8);
    v.setUint32(8 + data.length, DM.crc(b.subarray(4, 8 + data.length)));
    return b;
  };
  const head = new Uint8Array(13), v = new DataView(head.buffer);
  v.setUint32(0, w); v.setUint32(4, h); head[8] = 16;       // bit depth 16, colour type 0 (grey)
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', z), chunk('IEND', new Uint8Array())], { type: 'image/png' });
};

/** Uncompressed ZIP written front to back, with ZIP64 records so it may pass 4 GB. */
DM.Zip = class {
  constructor(write) { this.write = write; this.at = 0; this.list = []; }
  async put(x) { await this.write(x); this.at += x.length; }
  async add(name, blob) {
    const data = new Uint8Array(await blob.arrayBuffer()), n = new TextEncoder().encode(name);
    const e = { n, crc: DM.crc(data), size: data.length, at: this.at };
    const h = new Uint8Array(30 + n.length), v = new DataView(h.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint16(12, 0x21, true);
    v.setUint32(14, e.crc, true); v.setUint32(18, e.size, true); v.setUint32(22, e.size, true); v.setUint16(26, n.length, true);
    h.set(n, 30);
    await this.put(h); await this.put(data);
    this.list.push(e);
  }
  async end() {
    const start = this.at;
    for (const e of this.list) {
      const h = new Uint8Array(46 + e.n.length + 12), v = new DataView(h.buffer);
      v.setUint32(0, 0x02014b50, true); v.setUint16(4, 45, true); v.setUint16(6, 45, true); v.setUint16(8, 0x800, true); v.setUint16(14, 0x21, true);
      v.setUint32(16, e.crc, true); v.setUint32(20, e.size, true); v.setUint32(24, e.size, true);
      v.setUint16(28, e.n.length, true); v.setUint16(30, 12, true); v.setUint32(42, 0xffffffff, true);
      h.set(e.n, 46);
      const x = 46 + e.n.length;
      v.setUint16(x, 1, true); v.setUint16(x + 2, 8, true); v.setBigUint64(x + 4, BigInt(e.at), true);
      await this.put(h);
    }
    const size = this.at - start, count = this.list.length, z = this.at;
    const t = new Uint8Array(98), v = new DataView(t.buffer), big = (o, n) => v.setBigUint64(o, BigInt(n), true);
    v.setUint32(0, 0x06064b50, true); big(4, 44); v.setUint16(12, 45, true); v.setUint16(14, 45, true);
    big(24, count); big(32, count); big(40, size); big(48, start);
    v.setUint32(56, 0x07064b50, true); big(64, z); v.setUint32(72, 1, true);
    v.setUint32(76, 0x06054b50, true);
    v.setUint16(84, Math.min(count, 65535), true); v.setUint16(86, Math.min(count, 65535), true);
    v.setUint32(88, size, true); v.setUint32(92, 0xffffffff, true);
    await this.put(t);
  }
};

DM.hosted = !!window.claude || window.self !== window.top;

/** Where a file goes: straight to disk through the save dialog when possible, otherwise memory, then download. Null = cancelled. */
DM.openSave = async (name, type) => {
  if (!DM.hosted && window.showSaveFilePicker) {
    try {
      const h = await showSaveFilePicker({ suggestedName: name, types: [{ accept: { [type]: [name.slice(name.lastIndexOf('.'))] } }] });
      return { stream: await h.createWritable(), name: h.name };
    } catch (e) { if (e.name === 'AbortError') return null; }
  }
  return { stream: null, name };
};
DM.download = async (name, blob) => {
  if (window.claude?.use) {
    const d = await window.claude.use('downloads');
    if (!d) throw new Error('Saving is not available in this view.');
    try { await d.save({ filename: name, data: blob }); } catch (e) { throw e.code === 'declined' ? new DOMException('Not saved', 'AbortError') : new Error(e.message || 'The file could not be saved.'); }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
