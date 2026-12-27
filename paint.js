// Paints over a piece of text and writes something else there in the same colours, size and closest font.
// It only ever reads the original picture to learn the look. The old pixels are fully replaced.

const FONTS = ['"Segoe UI",system-ui', 'system-ui', 'Inter,Roboto', 'Arial,Helvetica', 'Verdana,"DejaVu Sans"', 'Tahoma', 'Georgia,"DejaVu Serif",serif', '"Times New Roman",Times,serif', 'Consolas,"DejaVu Sans Mono",Menlo,monospace', '"Cascadia Mono","SF Mono",ui-monospace,monospace', '"Courier New",Courier,monospace'];
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mid = l => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1] || 0; };
const middle = ps => [0, 1, 2].map(i => mid(ps.map(p => p[i])));
const css = c => `rgb(${c.map(Math.round).join()})`;

let pad;
const scratch = (w, h) => { pad ||= document.createElement('canvas'); pad.width = Math.max(1, w); pad.height = Math.max(1, h); return pad.getContext('2d', { willReadFrequently: true }); };

// study learns the background, text colour, exact ink position and font of the text in a box.
export function study(img, box, text) {
  const { width: W, height: H, data } = img, at = (x, y) => { const i = (y * W + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  const grow = Math.max(2, Math.round((box.y1 - box.y0) * .16)), side = Math.max(4, Math.round((box.y1 - box.y0) * 1.1));
  const x0 = Math.max(0, Math.floor(box.x0) - side), y0 = Math.max(0, Math.floor(box.y0) - grow), x1 = Math.min(W, Math.ceil(box.x1) + side), y1 = Math.min(H, Math.ceil(box.y1) + grow), w = x1 - x0, h = y1 - y0;
  const ring = [];
  for (let x = x0; x < x1; x++) ring.push(at(x, y0), at(x, y1 - 1));
  for (let y = y0; y < y1; y++) ring.push(at(x0, y), at(x1 - 1, y));
  const bg = middle(ring);
  let most = 0; const all = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const p = at(x, y), d = far(p, bg); const own = x >= box.x0 && x < box.x1; all.push([p, own ? d : 0]); if (own && d > most) most = d; }
  const fg = most < 30 ? (bg[0] + bg[1] + bg[2] > 380 ? [30, 30, 30] : [235, 235, 235]) : middle(all.filter(a => a[1] > most * .9).map(a => a[0]));
  // How much of each pixel is ink, from 0 to 1.
  const axis = fg.map((v, i) => v - bg[i]), len = axis.reduce((s, v) => s + v * v, 0) || 1, ink = new Float32Array(w * h);
  all.forEach(([p], i) => ink[i] = Math.max(0, Math.min(1, p.reduce((s, v, k) => s + (v - bg[k]) * axis[k], 0) / len)));
  // Only ink that belongs to this text counts, not a line or a neighbour that touches the edge of the box.
  let l = w, r = 0, t = h, b = 0; const a = Math.max(0, Math.floor(box.x0) - x0 - 1), z = Math.min(w, Math.ceil(box.x1) - x0 + 1), c = Math.max(0, Math.floor(box.y0) - y0 - 1), e = Math.min(h, Math.ceil(box.y1) - y0 + 1);
  for (let y = c; y < e; y++) for (let x = a; x < z; x++) if (ink[y * w + x] > .4) { l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
  if (r <= l || b <= t) { l = a; r = z; t = c; b = e; }
  // The reader sometimes cuts through the first or last letter, so carry on to the end of any letter it touches.
  const inked = x => { for (let y = t; y < b; y++) if (ink[y * w + x] > .2) return true; };
  while (r < w && inked(r)) r++; while (l > 0 && inked(l - 1)) l--;
  // It can also miss a whole letter at either end. Where the word is known to end, take in everything as tall as a letter up to the gap between words.
  const letter = (x, step) => { let from = x, high = b, low = t; while (x >= 0 && x < w && inked(x)) { for (let y = t; y < b; y++) if (ink[y * w + x] > .4) { high = Math.min(high, y); low = Math.max(low, y + 1); } x += step; } return x !== from && low - high > (b - t) * .4 ? x : null; };
  const reach = (x, step) => { for (;;) { let y = x, gap = 0; while (y >= 0 && y < w && !inked(y)) { y += step; gap++; } if (y < 0 || y >= w || gap > Math.max(2, (b - t) * .22)) return x; const on = letter(y, step); if (on == null) return x; x = on; } };
  if (box.last) r = reach(r, 1); if (box.first) l = reach(l - 1, -1) + 1;
  // Never into the next word, which can sit closer than a gap between words usually is.
  const stop = (edge, near, step) => { let x = Math.round(edge) - x0; while (x !== near && inked(x)) x += step; while (x !== near && !inked(x)) x += step; return x; };
  if (box.from != null && l + x0 < box.from) l = stop(box.from, Math.floor(box.x0) - x0, 1); if (box.to != null && r + x0 > box.to) r = stop(box.to, Math.ceil(box.x1) - x0 - 1, -1) + 1;
  let cl = l, cr = r; while (cl > 0 && l - cl < grow && !inked(cl - 1)) cl--; while (cr < w && cr - r < grow && !inked(cr)) cr++;
  let best = null;
  const g = scratch(w, h);
  for (const f of FONTS) for (const weight of [400, 600, 700]) {
    g.letterSpacing = '0px'; g.font = `${weight} 100px ${f}`;
    const m = g.measureText(text), up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent, wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    if (!(up + down > 0) || !wide) continue;
    // The height can be read a pixel short on soft edges, which matters in a long word, so the size that fills the width is tried as well.
    const tall = Math.max(5, (b - t) / (up + down) * 100), full = (r - l) / wide * 100;
    for (const size of Math.abs(full / tall - 1) < .08 ? [tall, full] : [tall]) {
      const gap = ((r - l) - wide * size / 100) / Math.max(1, text.length - 1);
      if (Math.abs(gap) > size * .12) continue;
      g.clearRect(0, 0, w, h); g.fillStyle = '#000'; g.font = `${weight} ${size}px ${f}`; g.letterSpacing = gap + 'px';
      g.fillText(text, l + m.actualBoundingBoxLeft * size / 100, b - down * size / 100);
      // Soft edges can also put the bottom of the letters a pixel or two out, so the line is tried a little higher and lower.
      const px = g.getImageData(0, 0, w, h).data;
      for (const drop of [0, 1, 2, -1]) {
        let miss = Math.abs(gap) / size * w * h * .15;
        for (let y = Math.max(t, drop); y < Math.min(h, b + 2); y++) for (let x = l; x < r; x++) miss += Math.abs(px[((y - drop) * w + x) * 4 + 3] / 255 - ink[y * w + x]);
        if (weight > 400) miss *= 1.6; // plain unless it's clearly bold, since thin text on a screen looks heavier than it is
        if (!best || miss < best.miss) best = { miss, font: f, weight, size, gap, base: y0 + b + drop - down * size / 100, pen: x0 + l + m.actualBoundingBoxLeft * size / 100 };
      }
    }
  }
  best ||= { font: FONTS[0], weight: 400, size: (b - t) * 1.05, gap: 0, base: y0 + b - (b - t) * .18, pen: x0 + l };
  // Room to the right before something else starts, so a longer stand-in doesn't have to be squeezed.
  let room = x0 + cr;
  for (; room < Math.min(W, x0 + cr + (r - l) * .5); room++) { let clear = true; for (let y = y0; y < y1 && clear; y++) clear = far(at(room, y), bg) < 26; if (!clear) break; }
  return { ...best, bg, fg, x: x0 + l, wide: r - l, room: Math.max(r - l, room - x0 - l - best.size * .45), cover: { x: x0 + cl, y: y0, w: cr - cl, h } };
}

export function swap(ctx, look, words) {
  const { cover: c } = look;
  ctx.save();
  ctx.fillStyle = css(look.bg); ctx.fillRect(c.x, c.y, c.w, c.h);
  ctx.beginPath(); ctx.rect(c.x, c.y, Math.max(c.w, look.x + look.room - c.x), c.h); ctx.clip();
  ctx.font = `${look.weight} ${look.size}px ${look.font}`; ctx.letterSpacing = look.gap + 'px'; ctx.fillStyle = css(look.fg); ctx.textBaseline = 'alphabetic';
  // It starts where the first letter really starts. A j hangs out to the left of that, and lining up with its tail would crowd the word before.
  const m = ctx.measureText(words), w = m.width, k = Math.min(1, (look.room - Math.max(0, look.pen - look.x)) / w); look.drawn = w * k;
  ctx.translate(Math.max(look.pen, c.x + m.actualBoundingBoxLeft * k), look.base); ctx.scale(k, 1); ctx.fillText(words, 0, 0);
  ctx.restore();
}

export function blackout(ctx, c) {
  ctx.save(); ctx.fillStyle = '#111'; ctx.fillRect(Math.floor(c.x), Math.floor(c.y), Math.ceil(c.w), Math.ceil(c.h)); ctx.restore();
}
