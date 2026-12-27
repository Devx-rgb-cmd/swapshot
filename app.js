import { read, unread } from './ocr.js';
import { detect, kindOf, KINDS } from './detect.js';
import { StandIns } from './standin.js';
import { study, swap, blackout } from './paint.js';

const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const pic = $('#pic'), ctx = pic.getContext('2d', { willReadFrequently: true }), over = $('#over');
let source, pixels, lines = [], murky = [], items = [], mode = 'swap', stand, turn = 0, past = [], busy = false, checked = null, name = 'screenshot', asked = 0;

const same = (type, v) => type + '\n' + v.toLowerCase().replace(/\s+/g, type === 'name' || type === 'word' ? ' ' : '');
function place(line, start, end) {
  const l = line.boxes.slice(start, end).filter(Boolean);
  // Whether the word itself ends there, so any letter still showing beside it is a leftover.
  const ends = c => !c || /[\s,.;:]/.test(c);
  const box = { x0: Math.min(...l.map(b => b.x0)), y0: Math.min(...l.map(b => b.y0)), x1: Math.max(...l.map(b => b.x1)), y1: Math.max(...l.map(b => b.y1)), first: ends(line.text[start - 1]), last: ends(line.text[end]) };
  // The words on either side, when they were read clearly and stand apart, so painting never runs into them.
  const apart = (box.y1 - box.y0) * .12, clear = w => w.sure >= 60 && w.text.length > 1, before = line.words.filter(w => w.start + w.text.length <= start && clear(w) && w.box.x1 < box.x0 - apart).at(-1), after = line.words.find(w => w.start >= end && clear(w) && w.box.x0 > box.x1 + apart);
  return { ...box, from: before?.box.x1, to: after?.box.x0 };
}
function put(type, value, box) {
  const id = same(type, value); let it = items.find(i => i.id === id);
  if (!it) items.push(it = { id, type, value, on: true, spots: [], fake: type === 'area' ? '' : stand.for(type, value) });
  if (it.spots.some(s => Math.abs(s.box.x0 - box.x0) < 2 && Math.abs(s.box.y0 - box.y0) < 2)) return it;
  it.spots.push({ box, look: type === 'area' ? null : study(pixels, box, value) });
  return it;
}

// Keeps a copy for use without internet. The first picture waits a moment for it, so the text reader is kept too.
let kept = Promise.resolve();
if ('serviceWorker' in navigator && location.protocol === 'https:') kept = Promise.race([new Promise(r => setTimeout(r, 4000)), navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.controller || new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })))]).catch(() => {});

export async function load(blob) {
  // A file that won't open leaves the picture already here alone, so only a good one takes over.
  const mine = ++asked; let bmp, next, px;
  try { bmp = await createImageBitmap(blob); } catch { if (mine === asked) fail("That file isn't a picture this browser can open."); return; }
  if (mine !== asked) return;
  try {
    next = document.createElement('canvas'); next.width = bmp.width; next.height = bmp.height;
    const s = next.getContext('2d', { willReadFrequently: true }); s.drawImage(bmp, 0, 0); px = s.getImageData(0, 0, bmp.width, bmp.height);
  } catch { fail('That picture is too big for this browser. Crop it into smaller pieces and try again.'); return; }
  const me = ++turn;
  name = (blob.name || 'screenshot').replace(/\.\w+$/, '');
  source = next; pixels = px; pic.width = bmp.width; pic.height = bmp.height;
  lines = []; murky = []; items = []; past = []; checked = null; stand = new StandIns; busy = true;
  show(true); draw(); progress(0); say('Reading the picture…', 'The first time takes a few seconds longer.');
  try { await kept; lines = await read(source, p => me === turn && progress(p)); } catch (e) { if (me === turn) { busy = false; progress(null); say("The text reader didn't start.", 'You can still drag over things to black them out. ' + (e?.message || ''), true); controls(); } return; }
  if (me !== turn) return;
  murky = unread(lines);
  const found = lines.map(l => detect(l.text)); stand.meet(found.flat());
  for (const [i, l] of lines.entries()) for (const d of found[i]) put(d.type, d.value, place(l, d.start, d.end));
  busy = false; progress(null); changed();
}

function fail(message) {
  show(true); say(message, source ? 'The picture you had is still here.' : 'Paste, drop or choose another one.', true);
  if (!source) for (const b of ['#copy', '#save', '#undo']) $(b).disabled = true;
}
function show(on) { $('#start').hidden = on; $('#work').hidden = $('#tools').hidden = !on; }
function progress(p) { $('#bar').hidden = p == null; $('#bar i').style.width = (p || 0) * 100 + '%'; }
function say(big, small, bad) { const s = $('#status'); s.replaceChildren(big); if (small) s.append(el('small', bad ? 'bad' : '', small)); }

function paint(g) {
  g.drawImage(source, 0, 0);
  for (const it of items) if (it.on) for (const s of it.spots) {
    if (it.type === 'area') blackout(g, { x: s.box.x0, y: s.box.y0, w: s.box.x1 - s.box.x0, h: s.box.y1 - s.box.y0 });
    else if (mode === 'black') blackout(g, s.look.cover);
    else swap(g, s.look, it.fake);
  }
}
function draw() { paint(ctx); controls(); }

function controls() {
  // The buttons and boxes are made again each time, so whoever is using the keyboard is put back where they were.
  const on = document.activeElement, box = over.contains(on) ? on.dataset.id : null, row = [...$('#list').querySelectorAll('input')].indexOf(on);
  const pct = (v, of) => 100 * v / of + '%', put = (e, b) => { e.style.left = pct(b.x0, pic.width); e.style.top = pct(b.y0, pic.height); e.style.width = pct(b.x1 - b.x0, pic.width); e.style.height = pct(b.y1 - b.y0, pic.height); return e; };
  const hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0, taken = items.flatMap(i => i.spots.map(s => s.box)), out = [];
  for (const l of lines) for (const w of l.words) if (!taken.some(b => hit(b, w.box))) {
    const b = put(el('button', 'w'), w.box); b.title = 'Swap this word'; b.tabIndex = -1; b.onclick = () => { if (!drew) pick(w.text); }; out.push(b);
  }
  for (const it of items) for (const s of it.spots) {
    const b = put(el('button', 'f' + (it.on ? '' : ' off')), it.on && s.look && mode === 'swap' ? { x0: s.look.x - 3, y0: s.look.cover.y, x1: s.look.x + s.look.drawn + 3, y1: s.look.cover.y + s.look.cover.h } : s.box); b.dataset.id = it.id; b.title = it.on ? 'Put the original back' : 'Swap this again'; b.setAttribute('aria-label', `${b.title}: ${KINDS[it.type]}`); b.onclick = () => { if (!drew) toggle(it); }; out.push(b);
  }
  for (const m of murky) if (!taken.some(b => hit(b, m))) { const b = put(el('button', 'q'), m); b.title = "This couldn't be read. Click to black it out."; b.setAttribute('aria-label', b.title); b.onclick = () => { if (!drew) { keep(); area(m); changed(); } }; out.push(b); }
  over.replaceChildren(...out);
  $('#list').replaceChildren(...items.map(it => {
    const li = el('li'), l = el('label'), c = el('input'), n = it.spots.length; c.type = 'checkbox'; c.checked = it.on; c.onchange = () => toggle(it);
    l.append(c, el('span', '', KINDS[it.type] + (n > 1 ? `, in ${n} places` : ''))); if (it.type !== 'area') l.append(el('b', '', it.value), el('em', '', mode === 'swap' ? it.fake : 'Blacked out'));
    li.append(l); const lit = on => over.querySelectorAll('.f').forEach(b => b.classList.toggle('lit', on && b.dataset.id === it.id)); li.onmouseenter = () => lit(true); li.onmouseleave = () => lit(false); return li;
  }));
  if (box != null) over.querySelector(`.f[data-id="${CSS.escape(box)}"]`)?.focus({ preventScroll: true }); else if (row >= 0) $('#list').querySelectorAll('input')[row]?.focus({ preventScroll: true });
  $('#undo').disabled = !past.length; for (const b of ['#copy', '#save']) $(b).disabled = busy;
}

const area = b => put('area', [b.x0, b.y0, b.x1, b.y1].map(Math.round).join(), b);
const keep = () => { past.push(items.map(i => ({ ...i, spots: [...i.spots] }))); if (past.length > 60) past.shift(); };
function toggle(it) { keep(); items = items.map(i => i.id === it.id ? { ...i, on: !i.on } : i); changed(); }
function pick(text) {
  const clean = text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') || text, type = kindOf(clean);
  keep();
  for (const l of lines) for (const w of l.words) { const i = w.text.indexOf(clean); if (i < 0 || /[\p{L}\p{N}]/u.test((w.text[i - 1] || '') + (w.text[i + clean.length] || ''))) continue; put(type, clean, place(l, w.start + i, w.start + i + clean.length)); }
  changed();
}

let timer;
function changed() {
  checked = null; draw(); status(); clearTimeout(timer);
  if (items.some(i => i.on && i.type !== 'area')) timer = setTimeout(check, 500);
}
// check reads the finished picture again and looks for anything that should be gone.
async function check() {
  const me = turn, was = items, how = mode, c = document.createElement('canvas'); c.width = pic.width; c.height = pic.height; paint(c.getContext('2d'));
  let l; try { l = await read(c); } catch { return; }
  if (me !== turn || was !== items || how !== mode) return;
  const flat = s => s.toLowerCase().replace(/\s+/g, ''), all = l.map(x => flat(x.text)), words = new Set(l.flatMap(x => x.text.toLowerCase().split(/[^\p{L}\p{N}]+/u)));
  checked = { left: items.filter(i => i.on && i.type !== 'area' && (flat(i.value).length < 7 ? words.has(i.value.toLowerCase()) : all.some(t => t.includes(flat(i.value))))).map(i => i.value) };
  status();
}
function status() {
  const on = items.filter(i => i.on).length, done = mode === 'swap' ? 'Swapped' : 'Blacked out';
  const big = !lines.length ? 'No text was found in this picture.' : !items.length ? 'Nothing private was spotted.' : `${done} ${on} ${on === 1 ? 'thing' : 'things'}.`;
  const dim = murky.filter(m => !items.some(i => i.spots.some(({ box: b }) => m.x0 < b.x1 && m.x1 > b.x0 && m.y0 < b.y1 && m.y1 > b.y0))).length;
  if (checked?.left.length) say(big, `Still readable somewhere: ${checked.left.join(', ')}. Click it in the picture to cover it.`, true);
  else say(big, (checked ? 'Read the result again: none of the originals are left. ' : '') + (dim ? `The ${dim === 1 ? 'spot' : dim + ' spots'} in orange couldn't be read, so check ${dim === 1 ? 'it' : 'them'} yourself.` : 'It can miss things, so look before you share.'));
}

// Drawing a box by hand.
let from = null, box = null, drew = false;
const spot = e => { const r = over.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.x) / r.width)) * pic.width, Math.max(0, Math.min(1, (e.clientY - r.y) / r.height)) * pic.height]; };
over.addEventListener('pointerdown', e => { if (e.button === 0) { from = [...spot(e), e.clientX, e.clientY]; drew = false; } });
addEventListener('pointermove', e => {
  if (!from || !drew && Math.hypot(e.clientX - from[2], e.clientY - from[3]) < 6) return;
  drew = true; const [x, y] = spot(e); if (!box) { box = el('div', 'box'); over.append(box); }
  box.at = { x0: Math.min(x, from[0]), y0: Math.min(y, from[1]), x1: Math.max(x, from[0]), y1: Math.max(y, from[1]) };
  box.style.cssText = `left:${100 * box.at.x0 / pic.width}%;top:${100 * box.at.y0 / pic.height}%;width:${100 * (box.at.x1 - box.at.x0) / pic.width}%;height:${100 * (box.at.y1 - box.at.y0) / pic.height}%`;
});
addEventListener('pointerup', () => { if (box) { const b = box.at; box.remove(); box = null; if (b.x1 - b.x0 > 3 && b.y1 - b.y0 > 3) { keep(); area(b); changed(); } } from = null; setTimeout(() => drew = false); });

// A new PNG is made from the painted picture, so the original pixels, location and camera details aren't in it.
const png = () => new Promise(done => { const c = document.createElement('canvas'); c.width = pic.width; c.height = pic.height; paint(c.getContext('2d')); c.toBlob(done, 'image/png'); });
const flash = (b, x) => { const was = b.dataset.was ||= b.textContent; b.textContent = x; clearTimeout(b.t); b.t = setTimeout(() => b.textContent = was, 1800); };
async function copy() { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]); flash($('#copy'), 'Copied'); } catch { flash($('#copy'), 'Use Save instead'); } }
async function save() { const a = el('a'); a.href = URL.createObjectURL(await png()); a.download = name + '-swapped.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function undo() { if (past.length) { items = past.pop(); changed(); } }

$('#copy').onclick = copy; $('#save').onclick = save; $('#undo').onclick = undo;
$('#pick').onclick = $('#again').onclick = () => $('#file').click();
$('#file').onchange = e => { if (e.target.files[0]) load(e.target.files[0]); e.target.value = ''; };
$('#try').onclick = async () => { try { const r = await fetch('docs/before.png'); if (!r.ok) throw new Error('missing'); await load(await r.blob()); } catch { fail('The example could not be loaded. Check your connection, or choose a picture of your own.'); } };
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode; document.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x === b)); if (source && !busy) changed(); });
const peek = on => { if (!source) return; over.classList.toggle('peek', on); if (on) ctx.drawImage(source, 0, 0); else paint(ctx); };
$('#peek').onpointerdown = () => peek(true); for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => over.classList.contains('peek') && peek(false));
$('#peek').onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); peek(true); } }; $('#peek').onkeyup = () => peek(false);
$('.pair input').oninput = e => $('.pair').style.setProperty('--at', e.target.value + '%');
addEventListener('paste', e => { const f = [...e.clipboardData.items].find(i => i.type.startsWith('image/')); if (f) load(f.getAsFile()); });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && source && !busy && !getSelection().toString()) { e.preventDefault(); copy(); } });
let depth = 0; addEventListener('dragenter', e => { if (e.dataTransfer?.types.includes('Files')) { depth++; $('#veil').hidden = false; } }); addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; $('#veil').hidden = true; } });
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); depth = 0; $('#veil').hidden = true; const all = [...e.dataTransfer.files], f = all.find(f => f.type.startsWith('image/')) || all[0]; if (f) load(f); });


// For the self-test.
window.swapshot = { load, png, pick, get state() { return { busy, mode, checked, size: [pic.width, pic.height], text: lines.map(l => l.text), murky, items: items.map(i => ({ type: i.type, value: i.value, fake: i.fake, on: i.on, boxes: i.spots.map(s => s.look?.cover || s.box), looks: i.spots.map(s => s.look && [s.look.font, s.look.weight, Math.round(s.look.size)]) })) }; } };
