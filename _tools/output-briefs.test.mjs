import test from 'node:test';
import fs from 'node:fs';
import { makeTempDir, writePngFile } from './phase4-fixture.mjs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { buildPortableBrief, createJobTemplate } from './lib/brief.mjs';
import { makesLogo, routeDirector } from './lib/routing.cjs';
import { buildDirectorPacket } from './lib/director.mjs';
import { captureReviewProof, checkCreation } from './lib/gates.mjs';

const cases = [
  ['typeface', 'brand', '11', 'Draw a custom alphabet for a ferry company and deliver installable OTF files.', /kerning/i],
  ['mascot', 'spatial', '02', 'Animate the otter mascot so it blinks and waves in a looping SVG.', /loop seam/i],
  ['line-art', 'spatial', '02', 'Make an interactive isometric line drawing of the harbour.', /keyboard/i],
  ['dimensions', 'product-ui', '05', 'Create a dimensioned handoff for a ticket card with component states.', /measur/i],
  ['device-photo', 'campaign', '13', 'Photograph a real phone with the ticket screen open in a passenger’s hand.', /capture/i],
  ['launch-film', 'campaign', '02', 'Cut a short launch video for our reservations app.', /export/i],
];

test('specific output checks follow a real assignment from brief to independent review', () => {
  for (const [id, medium, card, brief, check] of cases) {
    const job = createJobTemplate({ brief });
    const packet = buildDirectorPacket(job);
    assert.equal(job.medium, medium, brief);
    assert.equal(packet.director.outputs[0].id, id);
    assert.match(packet.director.outputs[0].check, check);
    assert.equal(job.creation.outputs[id].path, '');
    for (const stage of ['direction', 'create']) {
      const plan = buildPortableBrief({ brief, stage });
      assert.equal(plan.routedCards[0], card);
      assert.equal(plan.director.outputs[0].id, id);
      assert.match(plan.markdown, check);
      assert.ok(plan.markdown.length < 18000, brief);
    }
  }
});

test('keep the requested surface, ignore background references and respect explicit medium', () => {
  for (const brief of [
    'Reuse our launch video and its launch video clips on the landing page.',
    'Design a launch video thumbnail.',
    'Write copy for a product video.',
    'Make a landing page that links to the launch film.',
    'Animate the logo, and place a static mascot on the footer.',
    'Design a website for a launch film studio.',
    'Build an Android app for previewing custom fonts.',
    'Fix only the font size of this launch video player.',
    'Design a logo for a mascot animation company.',
    'Build a checkout without a launch film.',
    'Show the existing device photo on a landing page.',
    'Design a booking form with a font family picker.',
    'Make a custom font size slider for the dashboard.',
    'Choose two fonts and set a type scale for a flight app.',
    'Capture the phone number on the registration form.',
    'Design an interactive wireframe for a shop.',
    'Build a dashboard of equipment measurements.',
    'Design a new family booking app.',
    'Add a link to our launch video.',
    'Create a storyboard for the existing launch film.',
    'Design a dashboard using a new typeface.',
    'Add hover animation to the current logo.',
  ]) assert.equal(routeDirector(brief).outputs, undefined, brief);
  assert.equal(makesLogo('Don\u2019t redesign our logo.'), false);
  const mixed = routeDirector('Build a website and produce a launch film for the same project.');
  assert.equal(mixed.id, 'web');
  assert.deepEqual(mixed.outputs.map(x => x.id), ['launch-film']);
  assert.equal(routeDirector(cases[1][3], { medium: 'mobile' }).id, 'mobile');
});

test('route work on an existing asset and ignore earlier references to the same output', () => {
  for (const [brief, id] of [
    ['Create a static landing page, plus a launch film.', 'launch-film'],
    ['Animate our existing mascot as a looping SVG.', 'mascot'],
    ['Reuse our launch video. Cut a new launch video as well.', 'launch-film'],
    ['Cut a launch film and export the launch film twice.', 'launch-film'],
  ]) assert.deepEqual(routeDirector(brief).outputs?.map(x => x.id), [id], brief);
  assert.equal(routeDirector('Use the existing mascot. Animate the menu.').outputs, undefined);
});

test('a storyboard and a still cannot stand in for a finished film', () => {
  const job = createJobTemplate({ brief: cases[5][3] });
  delete job.creation.outputs;
  assert.ok(checkCreation(job).failures.some(s => s.includes('creation.outputs.launch-film')));
  job.creation.outputs = { 'launch-film': { path: import.meta.filename, observed: 'Checked the first and last frames in a player.' } };
  assert.ok(checkCreation(job).failures.some(s => s.includes('creation.outputs.launch-film')));
});

test('ordinary files and disguised stills cannot satisfy specialist checks', t => {
  const dir = makeTempDir(t, 'mira-formats-');
  for (const [index, name, contents] of [
    [0, 'empty.otf', 'not a font'],
    [0, 'header.otf', 'OTTO00000000'],
    [4, 'notes.avif', 'todo'],
    [5, 'notes.mp4', 'moov mdat vide'],
    [1, 'settings.json', '{"name":"project"}'],
    [1, 'logo.svg', '<svg><circle r="10"/></svg>'],
    [4, 'photo.png', 'not an image'],
    [5, 'photo.mp4', '....ftypavif....'],
    [1, 'still.mp4', '<svg/>'],
  ]) {
    const [id, , , brief] = cases[index];
    const job = createJobTemplate({ brief });
    const file = path.join(dir, name);
    fs.writeFileSync(file, contents);
    job.creation.outputs[id] = { path: file, observed: 'Reviewed the final export in the target application.' };
    const rejected = () => checkCreation(job).failures.some(s => s.includes('creation.outputs.' + id));
    assert.ok(rejected(), name);
    if (name === 'photo.png') writePngFile(file, { width: 100, height: 100, shade: 70 });
    else if (name === 'logo.svg') fs.writeFileSync(file, '<svg><animate attributeName="opacity" values="0;1;0" dur="2s"/></svg>');
    else continue;
    assert.ok(!rejected(), name);
  }
});

test('specialist evidence is required at both gates and bound to file contents and observations', t => {
  const dir = makeTempDir(t, 'mira-output-');
  const job = createJobTemplate({ brief: cases[2][3] });
  const output = job.creation.outputs['line-art'];
  const invalid = result => result.failures.some(s => s.includes('creation.outputs.line-art'));
  output.path = path.join(dir, 'drawing.svg');
  fs.writeFileSync(output.path, '');
  output.observed = 'Arrow keys rotated the scene and Home reset the view.';
  assert.ok(invalid(checkCreation(job)));
  assert.throws(() => captureReviewProof(job), /creation.outputs.line-art/);
  fs.writeFileSync(output.path, '<svg><path d="M0 0L5 5"/></svg>');
  const initial = checkCreation(job);
  assert.ok(!invalid(initial));
  fs.appendFileSync(output.path, '\n');
  const changed = checkCreation(job);
  assert.notEqual(initial.artifactSha256, changed.artifactSha256);
  output.observed = 'Touch rotation and keyboard reset both worked.';
  assert.notEqual(changed.artifactSha256, checkCreation(job).artifactSha256);
  output.observed = 'Done';
  assert.ok(invalid(checkCreation(job)));
});
