// Finds private things in a line of text. No page or browser needed, so it can be tested on its own.

export const KINDS = {
  email: 'Email', phone: 'Phone number', card: 'Card number', key: 'Key or token', secret: 'Password', ip: 'IP address',
  ssn: 'US social security number', iban: 'Bank account (IBAN)', name: 'Name', user: 'Username in a path', address: 'Street address', word: 'Your pick', area: 'Drawn box',
};

// Common first names around the world. Names that are also everyday words only count with a surname after them.
const FIRST = new Set(`aaron abdul abigail adam adrian ahmed aisha alan albert alejandro alex alexander alexandra alexis alfred ali alice alicia alina alison allison amanda amelia amina amir amit amy ana anastasia andrea andreas andrew angela anil anita anjali ann anna anne annie anthony antonio anya arjun arthur ashley astrid austin ava barbara beatriz ben benjamin bernard beth betty bianca boris brandon brenda brian bruno bryan camila carl carla carlos carmen carol caroline catherine cecilia charles charlotte chen chloe chris christian christina christine christopher claire clara claudia connor craig cristina cynthia daniel daniela danielle darren dave david deborah deepak denise dennis derek diana diego dmitri dominic donald donna dorothy douglas dylan eduardo edward eileen elaine elena eli elias elijah elizabeth ella ellen emily emma eric erica erik erin ethan eva evelyn fatima felipe felix fernando fiona florian francesca francisco frank gabriel gabriela gareth gary geoffrey george gerald giulia gloria gonzalo gordon graham greg gregory guillermo gustavo hannah hans harold harry hassan heather hector helen helena henry hiroshi howard hugo ian ibrahim igor ines ingrid irene isaac isabel isabella ivan jacob jacqueline jake james jamie jan jane janet jason javier jean jeff jeffrey jennifer jenny jeremy jerry jesse jessica jesus joan joanna joel johan johannes john jonathan jordan jorge jose joseph joshua juan judith julia julian julie justin kaito karen karl kate katherine kathleen katie kavita keith kelly ken kenneth kenji kevin khalid kim kimberly klaus kofi kristen kumar kwame kyle lars laura lauren layla lea leila leo leon leonardo leslie liam linda lisa logan lorenzo louis louise lucas lucia lucy luis luke magnus maja malik manuel marcel marco marcus margaret maria marie marina mario marta martha martin mary mateo matthew matthias maya megan mehmet mei melissa mia michael michel michelle miguel mikhail mina mohamed mohammed monica muhammad nadia nancy naomi natalia natalie natasha nathan neha neil nicholas nicole nikita nikolai nina noah noor nora olga oliver olivia omar oscar pablo pamela patricia patrick paul paula pedro peter philip pierre priya rachel rahul rajesh ralph ravi raymond rebecca renata ricardo richard rita robert roberto robin rodrigo roger ronald rosa ross roy ruth ryan sabrina sam samantha samuel sandra sanjay sara sarah scott sean sebastian sergei sergio shannon sharon simon sofia sonia sophia sophie stefan stella stephanie stephen steve steven stuart susan suresh svetlana sven sylvia tamara tanya tara tatiana teresa thomas tim timothy tina tomas tony tracy tyler ursula valentina vanessa vera veronica victor victoria vijay vincent vivian vladimir walter wei wendy william xavier yara yasmin yuki yusuf zachary zara zoe`.split(' '));
const WORDY = new Set('art bill dean drew faith frank grace hope iris jack jasmine joy june lily mark may melody miles nick pat rich rob rose ruby sue summer violet will'.split(' '));

const luhn = d => { let s = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2 && (n *= 2) > 9) n -= 9; s += n; } return s % 10 === 0; };
const entropy = s => { const n = {}; for (const c of s) n[c] = (n[c] || 0) + 1; return -Object.values(n).reduce((a, k) => a + k / s.length * Math.log2(k / s.length), 0); };
const digits = s => s.replace(/\D/g, '');
// What an error message or a line of code puts after "password is" or "token =", which is no password.
const NOT_SECRET = /^(required|incorrect|invalid|expired|wrong|missing|empty|weak|strong|changed|updated|reset|protected|case-sensitive|null|none|undefined|true|false|await)[.!?]*$/i;

// Long, random-looking, and not a file path, a version, a commit or words joined with dashes.
export function looksRandom(s) {
  if (s.length < 20 || !/\d/.test(s) || !/[a-z]/i.test(s)) return false;
  if (/^[0-9a-f]{40}$/i.test(s) || /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s)) return false;
  if ((s.match(/\//g) || []).length > 1) return false;
  const parts = s.split(/[-_./]/);
  if (parts.length > 1 && parts.every(p => p.length < 12)) return false;
  return entropy(s) > 3.4;
}

const RULES = [
  // The @ is sometimes read as © or ®.
  ['email', /[A-Za-z0-9][A-Za-z0-9._%+-]*\s?[@©®]\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, 0, s => !/@\d+(\.\d+)?x\./i.test(s)], // logo@2x.png is a picture
  // Underscores are easily lost when a picture is read, so a space there is fine too.
  ['key', /\b(?:sk|pk|rk)[-_ ]+(?:live|test|proj|ant)[-_ ]+[A-Za-z0-9_-]{12,}|\b(?:gh[pousr]|npm|hf|glpat|github[-_ ]pat)[-_ ]+(?=[A-Za-z_-]*\d)[A-Za-z0-9_]{16,}|\b(?:sk|pk|rk)[-_](?:[A-Za-z0-9]+[-_])*[A-Za-z0-9_-]{16,}|\bgh[pousr]_[A-Za-z0-9]{16,}|\bgithub_pat_\w{16,}|\bglpat-[\w-]{16,}|\bxox[abeprs]-[\w-]{10,}|\b(?:AKIA|ASIA)[A-Z0-9]{12,}|\bAIza[\w-]{20,}|\b(?:npm|hf)_[A-Za-z0-9]{20,}|\bSG\.[\w-]{10,}\.[\w-]{10,}|\bya29\.[\w-]{20,}|\beyJ[\w-]{8,}(?:\.[\w-]+){0,2}/g],
  // An underscore may come before the word, as in DB_PASSWORD= or client_secret:
  ['secret', /(?<![A-Za-z0-9])(?:passw[o0]r[da]|passwd|passcode|passphrase|pwd|secret[ _-]access[ _-]key|secret|pin code|api[ _-]?key|token)["']?\s?(?:[:=]|is)\s?["']?((?:[^\s"',;]|["'](?=[\p{L}\p{N}])){4,})/giu, 1, s => !NOT_SECRET.test(s)],
  ['iban', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g, 0, s => digits(s).length >= 10],
  ['card', /\b\d(?:[ -]?\d){12,18}\b/g, 0, s => { const d = digits(s); return /^[2-6]/.test(d) && luhn(d); }],
  ['ssn', /\b\d{3}-\d{2}-\d{4}\b/g, 0, s => !/^(000|666|9)/.test(s)],
  ['ip', /(?<![\w.-])(?:\d{1,3}\.){3}\d{1,3}(?![\w-]|\.\d)/g, 0, s => { const p = s.split('.').map(Number); return p.every(n => n < 256) && !(p[0] === 10 || p[0] === 127 || p[0] === 0 || p[0] === 255 || p[0] === 192 && p[1] === 168 || p[0] === 172 && p[1] > 15 && p[1] < 32); }],
  ['ip', /(?<![\w:])(?:[0-9a-f]{1,4}:){2,7}(?::?[0-9a-f]{1,4}){1,6}(?![\w:])/gi, 0, s => (s.match(/:/g) || []).length > 3 && !/^(fe80|::1)/i.test(s)],
  ['phone', /(?<![\w.+-])(?:\+\d{1,3}[ .-]?)?(?:\(\d{1,4}\)[ .-]?)?\d{2,5}(?:[ .-]\d{2,5}){1,4}(?![\w-]|\.\d)/g, 0, s => { const n = digits(s).length; return n >= 10 && n <= 15 && !/^\d{4}[-.]\d{2}[-.]\d{2}|^\d{1,2}[-.]\d{1,2}[-.](19|20)\d\d(?!\d)/.test(s) || /^\+/.test(s) && n >= 8 && n <= 15 || /^\d{3}[-.]\d{4}$/.test(s); }],
  ['phone', /(?<![\w.])\+\d{1,3}(?:[ .-]?\(?\d{1,5}\)?){2,6}(?![\w-]|\.\d)/g, 0, s => { const n = digits(s).length; return n >= 8 && n <= 15; }],
  ['user', /(?:[A-Za-z]:\\Users\\|\/(?:Users|home)\/)([^\s\\/:"'<>|]+)/gi, 1, s => !/^(public|default|shared|you|user|runner)$/i.test(s)],
  ['address', /\b\d{1,5}[A-Za-z]? (?:[A-Z][A-Za-z.']+ ){1,4}(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Ct|Way|Terrace|Place|Close)\b\.?/g],
];

export function detect(line) {
  const out = [], free = (a, b) => out.every(o => b <= o.start || a >= o.end);
  const add = (type, start, end) => { while (end > start && /[.,;:)\]}>]/.test(line[end - 1]) && type !== 'address') end--; if (end > start && free(start, end)) out.push({ type, start, end, value: line.slice(start, end) }); };
  for (const [type, re, group = 0, ok] of RULES) for (const m of line.matchAll(re)) {
    const v = m[group], at = m.index + (group ? m[0].lastIndexOf(v) : 0);
    if (!ok || ok(v)) add(type, at, at + v.length);
  }
  for (const m of line.matchAll(/[A-Za-z0-9_+/=.-]{20,}/g)) if (looksRandom(m[0].replace(/[.=]+$/, ''))) add('key', m.index + (/^[A-Za-z_][\w.-]*=(?=[^=])/.exec(m[0])?.[0].length || 0), m.index + m[0].length); // the name before = stays
  for (const m of line.matchAll(/(?<![\p{L}\p{N}_@./\\-])\p{Lu}\p{L}+(?![\p{L}\p{N}_@])/gu)) {
    const low = m[0].toLowerCase(), known = FIRST.has(low); if (!known && !WORDY.has(low) || m[0].slice(1) !== m[0].slice(1).toLowerCase() && m[0] !== m[0].toUpperCase()) continue;
    const end = m.index + m[0].length, more = /^ (?:\p{Lu}\.? )?(?:(?:van|von|de|da|der|bin|al) )*(?:\p{Lu}['’])?\p{Lu}[\p{Ll}\p{Lu}]+(?:-\p{Lu}\p{L}+)?(?![\p{L}\p{N}_@])/u.exec(line.slice(end));
    if (known || more) add('name', m.index, end + (more ? more[0].length : 0));
  }
  return out.sort((a, b) => a.start - b.start);
}

// What a word the person picked by hand should be treated as.
export function kindOf(word) {
  const d = detect(word);
  if (d.length === 1 && d[0].end - d[0].start > word.length * .7) return d[0].type;
  return 'word';
}
