// Makes believable stand-ins. Everything here is set aside for examples, or can't belong to anyone,
// so a swapped screenshot never points at a real person:
// example.com (RFC 2606), 555-01xx phones, 192.0.2.x and friends (RFC 5737), 2001:db8:: (RFC 3849), card test numbers.

const NAMES = ['Al Ode', 'Bo Lee', 'Ada Poe', 'Sam Roe', 'Max Doe', 'Ivy Bell', 'Alex Doe', 'Jo Sample', 'Robin Roe', 'Casey Hill', 'Jamie Park', 'Taylor Reed', 'Morgan Lane', 'Jordan Blake', 'Riley Sample', 'Avery Collins', 'Cameron Wells', 'Quinn Harrison', 'Rowan Ellington', 'Emerson Whitfield', 'Harper Montgomery', 'Finley Featherstone'];
const MAILBOX = ['al', 'sam', 'alex', 'robin', 'casey', 'taylor', 'alex.doe', 'jamie.lee', 'robin.roe', 'casey.hill', 'taylor.reed', 'jordan.blake', 'avery.collins', 'cameron.wells', 'quinn.harrison', 'rowan.ellington', 'emerson.whitfield', 'harper.montgomery', 'finley.featherstone'];
const wordsOf = s => s.split('@')[0].toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
// A stand-in never repeats a word of a real name or mailbox, or a person called Sam would be "swapped" for Sam.
const near = (list, n, used, real) => [...list].filter(x => !used.has(x) && !(real && wordsOf(x).some(w => real.has(w)))).sort((a, b) => Math.abs(a.length - n) - Math.abs(b.length - n))[0];
const caseLike = (s, like) => like === like.toUpperCase() && /[A-Z]/.test(like) ? s.toUpperCase() : like === like.toLowerCase() ? s.toLowerCase() : s;

// The usual ways a name is turned into a mailbox.
const FORMS = [(a, b) => a + '.' + b, (a, b) => a + '_' + b, (a, b) => a + '-' + b, (a, b) => a + b, (a, b) => a[0] + '.' + b, (a, b) => a[0] + b, (a, b) => a + '.' + b[0], (a, b) => a + b[0], (a, b) => b + '.' + a, (a, b) => b + a, a => a, (a, b) => b];

// The same real value always gets the same stand-in, so a screenshot still makes sense.
export class StandIns {
  constructor() { this.map = new Map; this.used = new Set; this.real = new Set; this.people = []; this.n = 0; }
  note(type, value) { if (type === 'name' || type === 'email' || type === 'user' || type === 'word') for (const w of wordsOf(value)) this.real.add(w); }
  // Every real value is noted before any stand-in is picked. Full names go first, so that a first name or an email of the same person follows them.
  meet(found) { for (const d of found) this.note(d.type, d.value); for (const d of found) if (d.type === 'name' && /\s/.test(d.value)) { const v = this.for('name', d.value).toLowerCase().split(' '), r = d.value.toLowerCase().replace(/['’]/g, '').split(/\s+/); this.people.push([r[0], r.at(-1), v[0], v.at(-1)]); } }
  mailbox(v) {
    const [, own, n] = /^(.*?)(\d*)$/.exec(v.split('@')[0].toLowerCase());
    for (const [a, b, x, y] of this.people) for (const f of FORMS) if (own === f(a, b)) for (const at of ['com', 'org', 'net']) { const m = f(x, y) + (n && '1') + '@example.' + at; if (!this.used.has(m)) return m; }
  }
  for(type, value) {
    const k = type + '\n' + (type === 'phone' || type === 'card' ? value.replace(/\D/g, '') : value.toLowerCase().replace(/\s+/g, ' '));
    this.note(type, value);
    if (!this.map.has(k)) { const v = this.make(type, value, ++this.n); this.map.set(k, v); this.used.add(v); }
    return this.map.get(k);
  }
  // Fills the digits of a pattern from the right, so the brackets, spaces and dashes stay as they were.
  digits(like, from) { let i = from.length; return [...like].reverse().map(c => /\d/.test(c) ? (i > 0 ? from[--i] : '0') : c).reverse().join(''); }
  noise(n, i, chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789') { let s = i * 7919 + 17, o = ''; while (o.length < n) { s = (s * 1103515245 + 12345) % 2147483648; o += chars[Math.floor(s / 65536) % chars.length]; } return o; }
  make(type, v, i) {
    const two = String(i % 100).padStart(2, '0');
    switch (type) {
      case 'email': { const own = this.mailbox(v); if (own) return own; const box = near(MAILBOX.map(x => x + '@example.com'), v.length, this.used, this.real) || `person${i}@example.com`; return v.length < 14 ? near(['a@example.com', 'me@example.com', 'al@example.org'], v.length, this.used, this.real) || box : box; }
      case 'phone': {
        const d = v.replace(/\D/g, '');
        if (d.length === 7) return this.digits(v, '55501' + two);
        if (d.length === 10 || d.length === 11 && d[0] === '1') return this.digits(v, (d.length === 11 ? '1' : '') + '20255501' + two);
        const cc = /^\+(\d{1,3})(?=[ .(-])/.exec(v)?.[1] ?? (v[0] === '+' ? d.slice(0, 2) : '');
        return this.digits(v, cc + '55501'.padStart(d.length - cc.length - 2, '0') + two);
      }
      case 'card': { const d = v.replace(/\D/g, ''); return this.digits(v, d.length === 15 ? '378282246310005' : d.length === 16 ? '4242424242424242' : '4'.padEnd(d.length, '0')); }
      case 'ssn': return this.digits(v, '0001234' + two);
      case 'ip': return v.includes(':') ? `2001:db8::${i.toString(16)}` : near([`192.0.2.${i}`, `203.0.113.${i}`, `198.51.100.${i}`, `198.51.100.${100 + i}`], v.length, this.used) || `192.0.2.${i}`;
      case 'iban': { let k = 0; const fill = this.noise(v.length, i, '0123456789'); return v.slice(0, 2) + '00' + [...v.slice(4)].map(c => /\d/.test(c) ? fill[k++] : /[A-Z]/.test(c) ? 'EXAM'[k++ % 4] : c).join(''); }
      case 'key': {
        const pre = /^(?:(?:sk|pk|rk) +(?:live|test|proj|ant) +|(?:gh[pousr]|npm|hf|glpat) +|(?:sk|pk|rk)[-_](?:(?:live|test|proj|ant|or|api\d+|v\d+)[-_])*|gh[pousr]_|github_pat_|glpat-|xox[abeprs]-|AKIA|ASIA|AIza|npm_|hf_|SG\.|ya29\.|eyJ)/.exec(v)?.[0].replace(/ +/g, '_') || '', n = Math.max(0, v.length - pre.length - 7);
        const body = this.noise(n, i, /^(AKIA|ASIA)/.test(pre) ? 'ABCDEFGHJKLMNPQRSTUVWXYZ234567' : undefined);
        return (pre + body.slice(0, n >> 1) + 'EXAMPLE' + body.slice(n >> 1)).slice(0, Math.max(v.length, 8));
      }
      case 'secret': return 'example'.padEnd(Math.min(v.length, 14), '1234567').slice(0, Math.max(4, v.length));
      case 'user': return near(['you', 'user', 'person', 'someone', 'example-user'], v.length, this.used, this.real) || 'user' + i;
      case 'address': return near(['1 Sample St', '12 Example St', '12 Example Road', '100 Example Street', '100 Sample Avenue', '1200 Example Boulevard'], v.length, this.used) || `${i} Example Street`;
      case 'name': {
        const known = !/\s/.test(v) && this.people.find(p => p[0] === v.toLowerCase());
        if (known) return caseLike(known[2][0].toUpperCase() + known[2].slice(1), v);
        if (!/\s/.test(v)) return caseLike(near(['Al', 'Sam', 'Alex', 'Robin', 'Jordan', 'Cameron', 'Quinn', 'Rowan'], v.length, this.used, this.real) || 'Alex', v);
        return caseLike(near(NAMES, v.length, this.used, this.real) || 'Alex Doe', v);
      }
      default: { // a word picked by hand keeps its shape
        if (/^\p{L}[\p{L}'’.-]*$/u.test(v)) return caseLike(near(['Ode', 'Doe', 'Roe', 'Bell', 'Lane', 'Reed', 'Blake', 'Wells', 'Sample', 'Collins', 'Harrison', 'Whitfield', 'Montgomery'], v.length, this.used, this.real) || 'Sample', v);
        let k = 0; const a = this.noise(v.length, i, 'abcdefghjkmnpqrstuvwxyz'), d = this.noise(v.length, i + 3, '0123456789');
        return [...v].map(c => /\d/.test(c) ? d[k++] : /\p{Lu}/u.test(c) ? a[k++].toUpperCase() : /\p{L}/u.test(c) ? a[k++] : c).join('');
      }
    }
  }
}
