import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPatterns } from './lib/patterns.mjs';

const actions = '<button>Book</button><button>Call</button><button>Visit</button>';
const pills = '<span>Fresh</span>'.repeat(4);
const cards = '<article><svg width="20" height="20"></svg><h3>Visit</h3><p>Studio hours</p></article>'.repeat(3);
const links = [1, 2, 3].map(n => `<a href="/${n}">Read more</a>`).join('');
const wide = '<h1 style="width:80px;overflow:hidden;white-space:nowrap">Full exhibition programme</h1>';
const gradient = '<h1><em style="background:linear-gradient(red,orange);background-clip:text">Studio</em></h1>';
// One positive, two close negatives per rule. Each fixture is also negative for the other rules.
const corpus = {
  gradient_heading: [gradient, gradient.replace('text"', 'padding-box"'), gradient.replace('em style', 'em hidden style')],
  clipped_heading: [wide, wide.replace('80px', '800px'), wide.replace('hidden', 'auto')],
  competing_actions: [actions, '<nav>' + actions + '</nav>', actions.replace('<button>', '<button disabled>')],
  badge_cluster: [pills, pills.replace('<span>Fresh</span>', ''), '<button>' + pills + '</button>'],
  repeated_feature_cards: [cards, cards.replaceAll('<article>', '<article style="background:transparent">'), cards.replaceAll('<svg', '<svg style="display:none"')],
  vague_link_labels: [links, links.replaceAll(/href=".[0-9]"/g, 'href="/news"'),
    links.replace(/href=".(\d)"/g, 'href="/$1" aria-label="Read story $1"')],
};

test('rendered pattern precision and recall on labeled synthetic examples', async t => {
  const { launchBrowser, hasBrowser } = await import('./lib/browser.mjs');
  if (!await hasBrowser()) return t.skip('Playwright Chromium unavailable');
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage();
  let tp = 0, fp = 0, fn = 0;
  const mistakes = [];
  for (const [rule, cases] of Object.entries(corpus)) {
    for (const [i, html] of cases.entries()) {
      await page.setContent(`<base href="https://example.org/"><style>
        button,span,article { background:#ddd; padding:14px; border-radius:10px }
        span { display:inline-block; padding:4px; border-radius:99px }
      </style><main>${html}</main>`);
      const hits = await page.evaluate(detectPatterns);
      for (const hit of hits) {
        assert.ok(hit.detail && hit.fix && Number.isFinite(hit.x + hit.y) && hit.width > 0 && hit.height > 0);
      }
      const match = Number(i === 0 && hits.some(hit => hit.rule === rule));
      tp += match;
      fp += hits.length - match;
      fn += Number(i === 0) - match;
      if (hits.length !== match || (!i && !match)) mistakes.push({ rule, i, hits });
    }
  }
  t.diagnostic(JSON.stringify({ tp, fp, fn, precision: tp / (tp + fp), recall: tp / (tp + fn) }));
  assert.deepEqual(mistakes, []);
});
