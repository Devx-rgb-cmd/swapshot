// Reads the words in a picture, with where each letter is. The engine and its data are in this folder, so nothing is fetched from elsewhere.
import Tesseract from './vendor/tesseract.esm.min.js';

const url = p => new URL(p, import.meta.url).href, readers = [];
let queue = Promise.resolve();

// Two readers work side by side: one on the picture as it is, one on a copy with the backgrounds evened out.
function reader(i) {
  if (readers[i]) return readers[i];
  const r = { tell() {} };
  r.worker = Tesseract.createWorker('eng', 1, {
    workerPath: url('vendor/worker.min.js'), corePath: url('vendor').replace(/\/$/, ''), langPath: url('vendor').replace(/\/$/, ''),
    workerBlobURL: false, cacheMethod: 'none', gzip: true,
    logger: m => r.tell(m.status === 'recognizing text' ? .25 + m.progress * .75 : .15),
  }).then(async w => { await w.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1' }); return w; }).catch(e => { readers[i] = null; throw e; });
  return readers[i] = r;
}

// Small text reads better enlarged. Very large pictures are left as they are.
const enlarge = c => Math.max(1, Math.min(2.5, Math.sqrt(6.5e6 / (c.width * c.height))));

export function read(canvas, progress = () => {}) {
  const job = queue.then(async () => {
    const k = enlarge(canvas), big = document.createElement('canvas'), at = [0, 0];
    big.width = Math.round(canvas.width * k); big.height = Math.round(canvas.height * k);
    const g = big.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, big.width, big.height); g.drawImage(canvas, 0, 0, big.width, big.height);
    const found = await Promise.all([big, even(canvas, g, k)].map(async (c, i) => {
      const r = reader(i); r.tell = p => { at[i] = p; progress((at[0] + at[1]) / 2); };
      const { data } = await (await r.worker).recognize(c, {}, { blocks: true, text: false }); r.tell = () => {};
      return wordsIn(data.blocks || [], k);
    }));
    const words = best(found.flat()); return lines([...words, ...await again(canvas, words)]);
  });
  queue = job.catch(() => {});
  return job;
}

// again takes a closer look at the places neither reader could make out, one at a time and without their edges.
// A chat bubble's outline can otherwise make a whole line look like one unreadable word.
async function again(canvas, words) {
  const out = [], spots = unread([{ words }]).sort((a, b) => size(b) - size(a)).slice(0, 8); if (!spots.length) return out;
  const w = await reader(1).worker; await w.setParameters({ tessedit_pageseg_mode: '6' });
  try {
    for (const s of spots) {
      const cut = (s.y1 - s.y0) * .14, x = Math.max(0, Math.round(s.x0 + cut)), y = Math.max(0, Math.round(s.y0 + cut)), W = Math.round(Math.min(canvas.width, s.x1 - cut) - x), H = Math.round(Math.min(canvas.height, s.y1 - cut) - y); if (W < 20 || H < 8) continue;
      const c = document.createElement('canvas'), big = document.createElement('canvas'), k = Math.min(3, Math.max(1, 110 / H)); c.width = W; c.height = H; c.getContext('2d', { willReadFrequently: true }).drawImage(canvas, x, y, W, H, 0, 0, W, H);
      big.width = Math.round(W * k); big.height = Math.round(H * k); const g = big.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, big.width, big.height);
      const { data } = await w.recognize(even(c, g, k), {}, { blocks: true, text: false }), move = b => ({ x0: b.x0 + x, y0: b.y0 + y, x1: b.x1 + x, y1: b.y1 + y });
      const got = wordsIn(data.blocks || [], k).filter(usable).map(o => ({ ...o, box: move(o.box), letters: o.letters.map(move) })).filter(o => ![...words, ...out].some(q => shared(q.box, o.box) > .25 * Math.min(size(q.box), size(o.box))));
      if (got.some(o => o.sure >= 60 && o.text.length > 2)) { out.push(...got); dropped = dropped.filter(d => shared(d.box, s) < .5 * size(d.box)); }
    }
  } finally { await w.setParameters({ tessedit_pageseg_mode: '11' }); }
  return out;
}

// even redraws the picture as dark text on white, by how far each pixel is from the main colour around it.
// That way white text on a coloured button or a chat bubble reads as well as black on white.
function even(canvas, big, k) {
  const T = 8, W = Math.ceil(canvas.width / T), H = Math.ceil(canvas.height / T), px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data, top = [];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const n = new Map;
    for (let y = ty * T; y < Math.min(canvas.height, ty * T + T); y++) for (let x = tx * T; x < Math.min(canvas.width, tx * T + T); x++) {
      const i = (y * canvas.width + x) * 4, key = (px[i] >> 4) << 8 | (px[i + 1] >> 4) << 4 | px[i + 2] >> 4, a = n.get(key) || n.set(key, [0, 0, 0, 0]).get(key);
      a[0]++; a[1] += px[i]; a[2] += px[i + 1]; a[3] += px[i + 2];
    }
    top.push([...n].sort((a, b) => b[1][0] - a[1][0]).slice(0, 3));
  }
  const back = new Float32Array(W * H * 3);
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const n = new Map; let win = null; // a window shaped like a piece of a text line
    for (let y = Math.max(0, ty - 1); y <= Math.min(H - 1, ty + 1); y++) for (let x = Math.max(0, tx - 4); x <= Math.min(W - 1, tx + 4); x++) for (const [key, a] of top[y * W + x]) {
      const b = n.get(key) || n.set(key, [0, 0, 0, 0]).get(key); for (let i = 0; i < 4; i++) b[i] += a[i]; if (!win || b[0] > win[0]) win = b;
    }
    back.set([win[1] / win[0], win[2] / win[0], win[3] / win[0]], (ty * W + tx) * 3);
  }
  const { width, height } = big.canvas, img = big.getImageData(0, 0, width, height), p = img.data;
  for (let y = 0, i = 0; y < height; y++) { const ty = Math.min(H - 1, Math.floor(y / k / T)) * W; for (let x = 0; x < width; x++, i += 4) { const b = (ty + Math.min(W - 1, Math.floor(x / k / T))) * 3; p[i] = p[i + 1] = p[i + 2] = Math.max(0, 255 - 1.5 * Math.hypot(p[i] - back[b], p[i + 1] - back[b + 1], p[i + 2] - back[b + 2])); } }
  const c = document.createElement('canvas'); c.width = width; c.height = height; c.getContext('2d').putImageData(img, 0, 0); return c;
}

// The edge of a chat bubble or a button can be read as a bracket stuck to the word, or stretch the box of a colon.
// Those are far taller than the letters, so the bracket goes and the word is as tall as its real letters.
function trim(w) {
  const s = w.symbols; if (!s || s.length < 4 || s.map(x => x.text).join('') !== w.text) return;
  const tall = x => x.bbox.y1 - x.bbox.y0, usual = s.map(tall).sort((a, b) => a - b)[s.length >> 1], edge = x => /^[()[\]{}|\\/]$/.test(x.text) && tall(x) > usual * 1.8, junk = x => edge(x) || /^[_|~-]$/.test(x.text);
  let a = 0, z = s.length; if (edge(s[0])) while (a < z && junk(s[a])) a++; if (edge(s[z - 1])) while (z > a && junk(s[z - 1])) z--;
  if (z <= a || !s.some(x => tall(x) > usual * 1.8)) return;
  w.symbols = s.slice(a, z); w.text = w.symbols.map(x => x.text).join('');
  const b = w.symbols.filter(x => tall(x) <= usual * 1.8).map(x => x.bbox), y0 = Math.min(...b.map(x => x.y0)), y1 = Math.max(...b.map(x => x.y1));
  for (const x of w.symbols) x.bbox = { ...x.bbox, y0: Math.max(y0, x.bbox.y0), y1: Math.min(y1, x.bbox.y1) };
  w.bbox = { x0: Math.min(...w.symbols.map(x => x.bbox.x0)), y0, x1: Math.max(...w.symbols.map(x => x.bbox.x1)), y1 };
}
const shrink = (b, k) => ({ x0: b.x0 / k, y0: b.y0 / k, x1: b.x1 / k, y1: b.y1 / k });
function wordsIn(blocks, k) {
  const out = [];
  for (const b of blocks) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) {
    if (!w.text.trim()) continue;
    trim(w);
    const parts = w.symbols?.length && w.symbols.map(s => s.text).join('') === w.text ? w.symbols.flatMap(s => [...s.text].map(() => shrink(s.bbox, k))) : null, box = shrink(w.bbox, k), a = [...w.text];
    out.push({ text: w.text, sure: w.confidence, box, letters: a.flatMap((c, i) => Array(c.length).fill(parts?.[i] || { ...box, x0: box.x0 + (box.x1 - box.x0) * i / a.length, x1: box.x0 + (box.x1 - box.x0) * (i + 1) / a.length })) });
  }
  return out;
}

const size = b => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0), shared = (a, b) => size({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
// Random keys always look unsure to a reader that expects words, so long ones are kept anyway.
const usable = w => w.sure >= 25 || w.text.length >= 10 && /^[\w@.+:/\\=-]+$/.test(w.text) && /[a-z]/i.test(w.text);
let dropped = [];
function best(all) {
  const out = [];
  for (const w of all.filter(usable).sort((a, b) => b.sure - a.sure)) if (!out.some(o => shared(o.box, w.box) > .25 * Math.min(size(o.box), size(w.box)))) out.push(w);
  dropped = all.filter(w => !usable(w));
  return out;
}
// unread gives the places where something looks like text but neither reader could make it out.
export function unread(rows) {
  const known = rows.flatMap(r => r.words.map(w => w.box)), out = [];
  for (const w of dropped) { const b = w.box, wd = b.x1 - b.x0, ht = b.y1 - b.y0; if (w.text.length > 3 && ht > 7 && wd > ht * 1.8 && ht < 90 && !known.some(o => shared(o, b) > .2 * size(b)) && !out.some(o => shared(o, b) > .2 * Math.min(size(o), size(b)))) out.push({ ...b, text: w.text }); }
  return out;
}

// lines joins the words that sit side by side, with a tab where there's a wide gap such as between two columns.
function lines(words) {
  words.sort((a, b) => a.box.x0 - b.box.x0);
  const rows = [], mid = b => (b.y0 + b.y1) / 2;
  for (const w of words) {
    const h = w.box.y1 - w.box.y0, y = mid(w.box);
    const r = rows.filter(r => { const a = r.at(-1).box, hh = a.y1 - a.y0; return y > a.y0 && y < a.y1 && Math.max(h, hh) < 2.6 * Math.min(h, hh) && w.box.x0 - a.x1 > -hh * .5; }).sort((a, b) => Math.abs(mid(a.at(-1).box) - y) - Math.abs(mid(b.at(-1).box) - y))[0];
    if (r) r.push(w); else rows.push([w]);
  }
  rows.sort((a, b) => a[0].box.y0 - b[0].box.y0);
  return rows.map(ws => {
    let text = '', last = null; const boxes = [];
    for (const w of ws) {
      if (last) { text += w.box.x0 - last.x1 > (last.y1 - last.y0) * 1.5 ? '\t' : ' '; boxes.push(null); }
      w.start = text.length; text += w.text; boxes.push(...w.letters); last = w.box;
    }
    return { text, boxes, words: ws };
  });
}