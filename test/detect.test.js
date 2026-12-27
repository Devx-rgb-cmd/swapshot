import test from 'node:test';
import assert from 'node:assert/strict';
import { detect, looksRandom } from '../detect.js';
import { StandIns } from '../standin.js';

const found = s => detect(s).map(d => [d.type, d.value]);
// Made-up keys are put together here so that no scanner mistakes this file for a leak.
const key = (a, b) => a + b;

const HITS = [
  ['Write to jane.miller@acme.co.uk, please', 'email', 'jane.miller@acme.co.uk'],
  ['jane©acme.com', 'email', 'jane©acme.com'],
  ['Call (415) 283-9917 today', 'phone', '(415) 283-9917'],
  ['+44 20 7946 0123', 'phone', '+44 20 7946 0123'],
  ['+14152839917', 'phone', '+14152839917'],
  ['Card 5425 2334 3010 9903 exp', 'card', '5425 2334 3010 9903'],
  ['SSN 219-09-9999', 'ssn', '219-09-9999'],
  ['from 81.2.69.142 port 22', 'ip', '81.2.69.142'],
  ['IBAN DE89 3704 0044 0532 0130 00', 'iban', 'DE89 3704 0044 0532 0130 00'],
  ['OPENAI=' + key('sk-proj-', 'a8Fk2LmQ9xZ4vB7nR1tY'), 'key', key('sk-proj-', 'a8Fk2LmQ9xZ4vB7nR1tY')],
  ['token ' + key('ghp_', 'k3J9dLq0Zx8Wm2Vb5Nc7Rt1Y'), 'key', key('ghp_', 'k3J9dLq0Zx8Wm2Vb5Nc7Rt1Y')],
  [key('AKIA', 'QX7M2RTP4WZKJ9LD'), 'key', key('AKIA', 'QX7M2RTP4WZKJ9LD')],
  ['password: hunter2!', 'secret', 'hunter2!'],
  ["passwora: Tulip'Harbor77", 'secret', "Tulip'Harbor77"],
  ["password='abc123xyz', user='x'", 'secret', 'abc123xyz'],
  ['C:\\Users\\jmiller\\Documents', 'user', 'jmiller'],
  ['/home/jmiller/app', 'user', 'jmiller'],
  ['Ship to 482 Maple Grove Road', 'address', '482 Maple Grove Road'],
  ['Assigned to Priya Raman', 'name', 'Priya Raman'],
  ['Hello Priya', 'name', 'Priya'],
  ['Mark Johnson replied', 'name', 'Mark Johnson'],
  ['Call Daniel Novak on Monday', 'name', 'Daniel Novak'],
  ["Kevin O'Brien paid", 'name', "Kevin O'Brien"],
  ['+353 1 679 3300', 'phone', '+353 1 679 3300'],
  ['key ' + key('sk live ', '9aF3kLm2Qx7Zt4Vb8Nwl'), 'key', key('sk live ', '9aF3kLm2Qx7Zt4Vb8Nwl')],
  ['token ' + key('ghp ', 'k339dLq7Zx8Wm2Vb5Nc4Rt6Y') + ' expires', 'key', key('ghp ', 'k339dLq7Zx8Wm2Vb5Nc4Rt6Y')],
];
for (const [line, type, value] of HITS) test(`finds ${type}: ${line.slice(0, 34)}`, () => assert.deepEqual(found(line), [[type, value]]));

const MISSES = ['Mark as read', 'Released 2024-12-31 at 10:45', 'Version 1.2.3.4-beta', 'server on 192.168.1.20 and 127.0.0.1', 'commit 4080bd7a1c9e3f5b2d6a8c0e4f7b9d1a3c5e7f90', 'Total: $1,204.50 for 12 items', '1234 5678 9012 3456', 'my-long-kebab-case-component-name-v2', '550e8400-e29b-41d4-a716-446655440000', 'Will you come in May?', 'src/components/button/index.tsx', 'Project Settings', '© 2024 Acme Inc. All rights reserved.', '10:45:32 INFO started in 1204 ms'];
for (const line of MISSES) test(`leaves alone: ${line}`, () => assert.deepEqual(found(line), []));

test('a password under a longer name is found, and the name is left alone', () => {
  for (const [line, value] of [['DB_PASSWORD=sup3rSecret!', 'sup3rSecret!'], ['DB_PASSWORD=hunter22', 'hunter22'], ['client_secret: 9f8a7b6c5d4e', '9f8a7b6c5d4e'], ['AWS_SECRET_ACCESS_KEY=' + key('wJalrXUtnFEMI/K7MDENG/', 'bPxRfiCYzz'), key('wJalrXUtnFEMI/K7MDENG/', 'bPxRfiCYzz')]])
    assert.deepEqual(found(line), [['secret', value]], line);
  const long = key('a8Fk2LmQ9xZ4', 'vB7nR1tY3wq');
  assert.deepEqual(found('SESSION_ID=' + long), [['key', long]]);
});
test('error messages, picture names and dates are left alone', () => {
  for (const line of ['Your password is incorrect', 'Password is required.', 'This token is expired', 'token: null', 'const token = await getToken()', 'logo@2x.png', 'icon@1.5x.webp', 'Saved 05.01.2024 14.30', '01-05-2024 09.15'])
    assert.deepEqual(found(line), [], line);
});
test('a stand-in never keeps a real name', () => {
  for (const real of ['Sam', 'Alex', 'Jordan', 'Robin']) { const s = new StandIns; assert(!s.for('name', real).includes(real), real); }
  const s = new StandIns; s.meet(detect('Jane Carter and Sam Fox'));
  for (const v of ['Jane Carter', 'Sam Fox']) assert.doesNotMatch(s.for('name', v), /\b(Jane|Carter|Sam|Fox)\b/);
  assert.doesNotMatch(new StandIns().for('email', 'alex@acme.com'), /^alex@/);
});
test('finds several things in one line', () => assert.deepEqual(found('Jane Miller <jane@acme.com> 415-283-9917').map(x => x[0]), ['name', 'email', 'phone']));
test('one person keeps one stand-in', () => {
  const s = new StandIns; s.meet([{ type: 'name', value: 'Jane Miller' }]);
  const [first, last] = s.for('name', 'Jane Miller').split(' ');
  assert.equal(s.for('name', 'Jane'), first); assert.equal(s.for('email', 'jane.miller@northwind.co'), `${first}.${last}@example.com`.toLowerCase()); assert.equal(s.for('email', 'jmiller@acme.com'), `${first[0]}${last}@example.com`.toLowerCase());
});
test('random check', () => { assert(looksRandom('x7Kp2mQ9vL4nR8tW1zB6')); assert(!looksRandom('internationalization')); });

test('stand-ins are only ever reserved values', () => {
  const s = new StandIns;
  for (let i = 0; i < 30; i++) {
    assert.match(s.for('email', `person${i}.surname@company.com`), /@example\.(com|org)$/);
    assert.match(s.for('phone', `(415) 283-99${10 + i}`), /^\(202\) 555-01\d\d$/);
    assert.match(s.for('phone', `+1 415 283 99${10 + i}`), /^\+1 202 555 01\d\d$/);
    assert.match(s.for('ip', `81.2.69.${i}`), /^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d+$/);
    assert.match(s.for('ssn', `219-09-99${10 + i}`), /^000-/);
    assert.match(s.for('key', key('sk-proj-', 'a8Fk2LmQ9xZ4vB7nR1t') + i), /^sk-proj-.*EXAMPLE/);
  }
  assert.equal(s.for('card', '5425 2334 3010 9903'), '4242 4242 4242 4242');
  assert.equal(s.for('phone', '+44 20 7946 0123').slice(0, 3), '+44');
});
test('the same value always gets the same stand-in, and different ones differ', () => {
  const s = new StandIns, a = s.for('email', 'jane@acme.com'), b = s.for('email', 'raj@acme.com');
  assert.equal(s.for('email', 'JANE@acme.com'), a); assert.notEqual(a, b);
  const all = new Set; for (let i = 0; i < 40; i++) all.add(s.for('email', `someone${i}@acme.com`)); assert.equal(all.size, 40);
  const names = new Set; for (let i = 0; i < 15; i++) names.add(s.for('name', `Jane Smith${'abcdefghijklmno'[i]}`)); assert.equal(names.size, 15);
});
test('a stand-in never contains the original', () => {
  const s = new StandIns;
  for (const [, type, v] of HITS) { const o = s.for(type, v); assert.notEqual(o, v); assert(!o.includes(v), `${type}: ${o}`); }
});
