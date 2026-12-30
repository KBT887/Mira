import test from 'node:test';
import assert from 'node:assert/strict';
import { lintCopy } from './lib/copy-tells.mjs';

const ordinary = [
  // the ten reported false alarms
  'Use the side door instead of the front entrance.',
  'Pay by card rather than cash.',
  'The library closes quietly at nine.',
  'Marcus Rashford signed the shirt.',
  'Lumina Theatre box office',
  'Mon–Fri · 9am · Free parking',
  'VAT — included in all prices',
  'Handcrafted in Windsor by our own bakers',
  'Next-generation sequencing results',
  'OPEN — Tuesday to Sunday',
  // more everyday copy
  'Open Tuesday to Sunday, noon to ten.',
  'The dining room opens at noon.',
  'Please quietly close the door behind you.',
  'This bulb gives 800 lumen.',
  'Lumen output: 800',
  'Marcus Aurelius wrote the Meditations.',
  'Marcusville branch opens at noon.',
  'Luminary Theatre box office',
  'Sat · 10:00 · $5 entry',
  'CLOSED — Monday',
  'HOURS — 9am to 5pm',
  'Free parking is behind the building.',
  'Kids under five eat free.',
  'Book a table for up to eight people.',
  'We bake bread every morning.',
  'It is not open on public holidays.',
  "We're not just open weekdays.",
  'Returns are accepted within 30 days.',
  'Call us if you are running late.',
  'The patio is closed for the winter.',
  'Gift cards never expire.',
  'Our 2026 menu is out.',
  'Parking costs $3 an hour.',
  'Dogs are welcome on the patio.',
];

test('ordinary sentences do not block', () => {
  for (const text of ordinary) {
    const { ok, findings } = lintCopy(text);
    assert.ok(ok, `${text} -> ${findings.map(f => f.rule)}`);
  }
});

const cliches = [
  ["It's not a bar, it's a room", 'ai_contrast_cliche'],
  ["It's not a bar,\nit's a room", 'ai_contrast_cliche'],
  ['Not just a cafe,\r\nbut a ritual', 'ai_contrast_cliche'],
  ['A workspace that is quietly powerful.', 'self_virtue_buzzword'],
  ['Software that quietly works.', 'self_virtue_buzzword'],
  ['Elevate\nyour mornings', 'self_virtue_buzzword'],
  ['Next-generation workflows', 'self_virtue_buzzword'],
  ['Handcrafted with care', 'self_virtue_buzzword'],
  ['Marcus Chen, Head of Product', 'ai_default_cast'],
  ['“Great tool,” says Marcus.', 'ai_default_cast'],
  ['Lumen helps teams', 'ai_default_cast'],
  ['Meet Lumina', 'ai_default_cast'],
  ['Lumen Labs', 'ai_default_cast'],
  ['Sun · Sand · Sea', 'middot_stuffed_copy'],
  ['We sat down. Strategy · Design · Motion', 'middot_stuffed_copy'],
  ['Home · About · Contact', 'middot_stuffed_copy'],
  ['COFFEE — made slowly', 'slogan_dash_heading'],
  ['WORK // 2026', 'label_year_header'],
  ['SELECTED WORK //\n2026', 'label_year_header'],
  ['Small-batch artisanal', 'fake_artisanal_specific'],
  ['Contact us for\npricing', 'withheld_visitor_fact'],
];

test('paired cliches still fail', () => {
  for (const [text, rule] of cliches) {
    const result = lintCopy(text);
    assert.equal(result.ok, false, text);
    assert.ok(result.findings.some(f => f.rule === rule && f.severity === 'error'), `${rule}: ${text}`);
  }
});

test('plain contrast and place-of-making wording only warns, on the right line', () => {
  for (const text of ['Clarity instead of clutter', 'Built to help rather than hype', 'Handcrafted in Windsor']) {
    const { ok, findings } = lintCopy(text);
    assert.ok(ok && findings.some(f => f.severity === 'warn'), text);
  }
  assert.equal(lintCopy("Hello\n\nIt's not a bar,\nit's a room").findings[0].line, 3);
});
