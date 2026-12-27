// Runs whole screenshots through the real page in a hidden Chrome or Edge.
// Each page in test/shots marks its private parts with <i data-p>. The test takes a picture of it, swaps it, and checks what's left.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from './serve.js';
import { open } from './browser.js';

const out = process.argv[2] || path.join(os.tmpdir(), 'swapshot-test'); mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms)), site = await serve(), browser = await open(), tab = browser.tab;

let fails = 0; const say = (good, x) => { if (!good) fails++; console.log((good ? 'pass  ' : 'FAIL  ') + x); };
const flat = s => s.toLowerCase().replace(/\s+/g, '');
const LOAD = b64 => `(async()=>{const b=new Blob([Uint8Array.from(atob('${b64}'),c=>c.charCodeAt(0))],{type:'image/png'});await swapshot.load(new File([b],'shot.png',{type:'image/png'}));for(let i=0;i<300&&swapshot.state.items.length&&!swapshot.state.checked;i++)await new Promise(r=>setTimeout(r,100));return swapshot.state})()`;

const SIZE = { order: [500, 510] };
async function one(app, name, dpr) {
  const page = await tab(`${site.url}test/shots/${name}.html`, ...(SIZE[name] || [900, 560]), dpr);
  const truth = await page.run(`[...document.querySelectorAll('[data-p]')].map(e=>{const r=e.getBoundingClientRect();return{text:e.textContent,x:r.x*devicePixelRatio,y:r.y*devicePixelRatio,w:r.width*devicePixelRatio,h:r.height*devicePixelRatio,bold:+getComputedStyle(e).fontWeight>=600}})`), before = await page.shot(); await page.close();
  const t0 = Date.now(), s = await app.run(LOAD(before)), ms = Date.now() - t0, label = `${name} at ${dpr}x`;
  // A private part counts as covered when what was painted over reaches across nearly all of it.
  const covered = t => s.items.some(i => i.on && i.boxes.some(b => { const w = Math.min(b.x + b.w, t.x + t.w) - Math.max(b.x, t.x), h = Math.min(b.y + b.h, t.y + t.h) - Math.max(b.y, t.y); return w > t.w * .93 && h > t.h * .5; }));
  const missed = truth.filter(t => !covered(t)).map(t => t.text), extra = s.items.filter(i => !truth.some(t => i.boxes.some(b => b.x < t.x + t.w && b.x + b.w > t.x && b.y < t.y + t.h && b.y + b.h > t.y))).map(i => i.type + ' ' + i.value);
  say(!missed.length, `${label}: covered ${truth.length - missed.length} of ${truth.length} in ${ms} ms${missed.length ? ', missed ' + missed.join(' | ') : ''}`);
  say(!extra.length, `${label}: leaves the rest alone${extra.length ? ', but changed ' + extra.join(' | ') : ''}`);
  say(s.checked && !s.checked.left.length, `${label}: no originals left when read again${s.checked?.left.length ? ': ' + s.checked.left : ''}`);
  const heavy = truth.filter(t => s.items.some(i => i.boxes.some((b, n) => b.x < t.x + t.w && b.x + b.w > t.x && b.y < t.y + t.h && b.y + b.h > t.y && i.looks[n] && i.looks[n][1] >= 600 !== t.bold))).map(t => t.text);
  say(!heavy.length, `${label}: bold only where the original is${heavy.length ? ', but not ' + heavy.join(' | ') : ''}`);
  // Pixels outside the painted boxes must be exactly the same as before.
  const same = await app.run(`(async()=>{const a=await createImageBitmap(new Blob([Uint8Array.from(atob('${before}'),c=>c.charCodeAt(0))])),b=await createImageBitmap(await swapshot.png()),g=x=>{const c=new OffscreenCanvas(x.width,x.height).getContext('2d');c.drawImage(x,0,0);return c.getImageData(0,0,x.width,x.height).data};const p=g(a),q=g(b),W=a.width;let n=0;const bs=swapshot.state.items.flatMap(i=>i.boxes);for(let i=0;i<p.length;i+=4)if(p[i]!==q[i]||p[i+1]!==q[i+1]||p[i+2]!==q[i+2]){const x=i/4%W,y=Math.floor(i/4/W);if(!bs.some(b=>x>=b.x-1&&x<b.x+b.w*1.6+1&&y>=b.y-1&&y<b.y+b.h+1))n++}return n})()`);
  say(same === 0, `${label}: every other pixel is untouched${same ? `, but ${same} changed` : ''}`);
  const after = await app.run(`(async()=>{const b=new Uint8Array(await(await swapshot.png()).arrayBuffer());let s='';for(const c of b)s+=String.fromCharCode(c);return btoa(s)})()`);
  writeFileSync(path.join(out, `${name}-${dpr}-before.png`), Buffer.from(before, 'base64')); writeFileSync(path.join(out, `${name}-${dpr}-after.png`), Buffer.from(after, 'base64'));
  if (process.env.TALK) console.log(s.text.join('\n'), '\nunread:', JSON.stringify(s.murky.map(m => [m.x0, m.y0, m.x1, m.y1, m.text].map(v => typeof v === 'number' ? Math.round(v) : v))), s.items.map(i => `\n${i.type}: ${i.value} -> ${i.fake} ${JSON.stringify(i.looks)}`).join(''));
}

let code = 1;
try {
  const names = readdirSync(new URL('shots/', import.meta.url)).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5)), zooms = process.env.ZOOMS?.split(',').map(Number) || [1, 2], jobs = names.flatMap(n => [...zooms, ...(!process.env.ZOOMS && { order: [2.4], chat: [1.75] }[n] || [])].map(z => [n, z])), tabs = [];
  await Promise.all([0, 1].map(async () => { const app = await tab(site.url, 1400, 860); tabs.push(app); while (jobs.length) { const j = jobs.shift(); await one(app, ...j).catch(e => say(false, j.join(' at ') + ': ' + e.message)); } }));
  const app = tabs[0];
  await app.cmd('Page.bringToFront'); // a tab behind another one may never draw, and a picture of it then waits for minutes
  writeFileSync(path.join(out, 'app.png'), Buffer.from(await app.shot(), 'base64'));
  // The example people see first: the word before the email stays, and the new one is drawn like the words around it.
  const eg = await app.run(`(async()=>{await swapshot.load(await(await fetch('docs/before.png')).blob());for(let i=0;i<300&&!swapshot.state.checked;i++)await new Promise(r=>setTimeout(r,100));const i=swapshot.state.items.find(i=>i.type==='email');await swapshot.load(await swapshot.png());for(let n=0;n<300&&!swapshot.state.checked;n++)await new Promise(r=>setTimeout(r,100));return{font:i.looks[0][0],text:swapshot.state.text.join(' ')}})()`);
  say(/reach me at \S+@example\.com or/.test(eg.text), 'the example keeps the word before the email'); say(/Segoe|system-ui/.test(eg.font) || process.platform !== 'win32', `the example keeps its font: ${eg.font}`);
  // The person's own changes.
  const r = await app.run(`(async()=>{const s=()=>swapshot.state,n=s().items.length;document.querySelector('#list input').click();const off=s().items.filter(i=>!i.on).length;document.querySelector('#undo').click();const back=s().items.every(i=>i.on);const w=document.querySelector('#over .w');w.click();const more=s().items.length;document.querySelector('[data-mode=black]').click();const c=document.querySelector('#pic'),b=s().items[0].boxes[0],p=c.getContext('2d').getImageData(b.x+b.w/2,b.y+b.h/2,1,1).data;return{off,back,more:more-n,black:p[0]+p[1]+p[2]}})()`);
  say(r.off === 1 && r.back && r.more === 1, 'putting one back, undo, and picking a word by hand');
  say(r.black === 51, 'black out mode paints solid black');
  const o = JSON.parse(await app.run(`JSON.stringify(document.querySelector('#over').getBoundingClientRect())`)), at = (type, x, y) => app.cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await at('mousePressed', o.x + 5, o.y + 5); await at('mouseMoved', o.x + 60, o.y + 40); await at('mouseReleased', o.x + 60, o.y + 40); await sleep(150);
  say(await app.run(`(()=>{const c=document.querySelector('#pic'),k=c.width/document.querySelector('#over').offsetWidth,p=c.getContext('2d').getImageData(20*k,20*k,1,1).data;return swapshot.state.items.some(i=>i.type==='area')&&p[0]===17})()`), 'dragging a box blacks it out');
  // Things that go wrong say so, and leave the picture that was there alone.
  const bad = await app.run(`(async()=>{const before=swapshot.state.items.length,d=new DataTransfer;d.items.add(new File(['hello'],'notes.pdf',{type:'application/pdf'}));dispatchEvent(new DragEvent('drop',{dataTransfer:d,cancelable:true}));await new Promise(r=>setTimeout(r,400));return{said:document.querySelector('#status').textContent,same:swapshot.state.items.length===before,save:!document.querySelector('#save').disabled}})()`);
  say(/isn't a picture/.test(bad.said) && bad.same && bad.save, 'a file that is not a picture says so and keeps the one there');
  // The keyboard stays where it was after a change.
  say(await app.run(`(()=>{const c=document.querySelector('#list input');c.focus();c.click();const a=document.activeElement===document.querySelector('#list input');const f=document.querySelector('#over .f'),id=f.dataset.id;f.focus();f.click();return a&&document.activeElement.dataset.id===id})()`), 'the keyboard keeps its place after a change');
  const away = tabs.flatMap(t => t.asked).filter(u => !u.startsWith(site.url) && !/^(blob|data):/.test(u)), errs = tabs.flatMap(t => t.errors).filter(e => !/^Estimating resolution/.test(e));
  say(!away.length, `contacts no other site${away.length ? ': ' + away : ''}`); say(!errs.length, `no errors on the page${errs.length ? ': ' + errs.join(' / ') : ''}`);
  const blocked = await app.run(`fetch('https://example.com').then(()=>false,()=>true)`); say(blocked, 'the browser refuses to let the page contact another site');
  code = fails ? 1 : 0; console.log(fails ? `${fails} failed` : 'All good', 'pictures in ' + out);
} finally { await browser.close(); site.close(); }
process.exit(code);
