import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifyStatic, verifyTarget } from './lib/verify.mjs';
import { hasBrowser } from './lib/browser.mjs';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mira-detectors-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const pairs = {
  blue_cyan_trust_gradient: ['background:linear-gradient(#3b82f6,#06b6d4)', 'background:linear-gradient(#222,#fff)'],
  glassmorphism_habit: ['backdrop-filter:blur(8px)', 'background:white'],
  inter_monoculture: ['font-family:Inter,sans-serif', 'font-family:Georgia,serif'],
  missing_reduced_motion: ['transition:opacity .2s', 'transition:none'],
  pulsing_status_dot: ['@keyframes pulse{to{opacity:0}}', '@keyframes appear{to{opacity:1}}'],
  raw_vh_viewport_bug: ['height:100vh', 'height:100dvh'],
  tracked_caps_eyebrows: ['text-transform:uppercase;letter-spacing:.1em', 'text-transform:uppercase;letter-spacing:.01em'],
  transition_all: ['transition:all .2s', 'transition:opacity .2s'],
};
test('CSS detectors distinguish each flagged declaration from its control', t => {
  const file = path.join(fixture(t), 'screen.css');
  for (const [rule, variants] of Object.entries(pairs)) {
    for (const [index, css] of variants.entries()) {
      fs.writeFileSync(file, css.startsWith('@') ? css : '.card{' + css + '}');
      assert.equal(verifyStatic(file).staticFindings.some(f => f.rule === rule), index === 0, rule + ' ' + css);
    }
  }
});

const markup = {
  decorative_section_numbers: ['<span>01</span><h2>Plan</h2><span>02</span><h2>Book</h2>', '<h2>Plan</h2><h2>Book</h2>'],
  nested_card_in_card: ['<div class="card"><div class="card">Plan</div></div>', '<div class="card"><p>Plan</p></div>'],
  placebo_form: ['<form onsubmit="event.preventDefault();alert(1)"><input></form>', '<form action="/book"><input></form>'],
  placeholder_image_url: ['<img src="https://picsum.photos/200">','<img src="/assets/park.jpg">'],
  tinted_icon_tile_card: ['<div class="card"><i class="icon-tile"></i>Pay</div>', '<div class="card">Pay</div>'],
  ai_contrast_cliche: ["It's not a bar, it's a room", 'Book the back room'],
  arrow_stuffed_cta: ['<a>Book now →</a>', '<a>Book now</a>'],
  leaked_code_jargon: ['See SKILL.md', 'See the guide'],
  self_virtue_buzzword: ['Seamlessly plan trips', 'Plan trips'],
  slogan_dash_heading: ['<h2>COFFEE — made slowly</h2>', '<h2>Slow coffee</h2>'],
};
test('markup and copy detectors distinguish paired examples', t => {
  const dir = fixture(t);
  fs.writeFileSync(path.join(dir,'style.css'), '.card{background:#fff}');
  for (const [rule, variants] of Object.entries(markup)) {
    for (const [index, html] of variants.entries()) {
      fs.writeFileSync(path.join(dir,'index.html'), '<main>' + html + '</main>');
      const { staticFindings, copyFindings } = verifyStatic(dir);
      assert.equal([...staticFindings,...copyFindings].some(f => f.rule === rule), index === 0, rule + ' ' + html);
    }
  }
});

test('rendered findings distinguish target sizes, overflow, motion, focus and empty text', { skip: !await hasBrowser() }, async t => {
  const dir = fixture(t);
  async function inspect(html) {
    fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html>' + html);
    const r = await verifyTarget(dir, { requireBrowser: true });
    return new Set(r.browser.findings.map(f => f.rule));
  }
  const bad = await inspect(`<style>@media(prefers-reduced-motion:reduce){h1{opacity:0}}
    a{display:block;overflow:hidden;width:18px;height:18px}a+a{width:36px;height:36px}</style>
    <h1>Tickets</h1><div style="width:650px">Departure</div>
    <button>Behind</button><div role="dialog" aria-modal="true">
    <a href="#day">Day</a><a href="#night">Night</a></div>`);
  const empty = await inspect('<img alt="Map" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">');
  const control = await inspect('<h1>Tickets</h1><a href="#day" style="display:block;width:80px;height:48px">Day</a>');
  for (const rule of ['reduced_motion_hides_content','focus_escaped_modal','viewport_horizontal_overflow',
    'wcag_target_size_minimum','touch_target_below_44px','contrast_unmeasured']) {
    assert.ok((rule === 'contrast_unmeasured' ? empty : bad).has(rule), rule + ': ' + [...bad]);
    assert.ok(!control.has(rule), rule);
  }
});
