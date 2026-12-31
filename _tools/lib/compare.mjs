import { PNG_SIGNATURE } from './png.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { randomInt, randomUUID } from 'node:crypto';
import { readJson, REPO_ROOT } from './evidence.mjs';

const criteria = ['briefFit', 'hierarchy', 'actionClarity', 'craft', 'responsive'];
const sides = ['A', 'B'];
const nonempty = s => typeof s === 'string' && s.trim().length > 0;
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });

// Keep pixel data, palette and colour information, dropping attribution and timestamps.
export function screenshot(file, width) {
  const data = fs.readFileSync(file);
  if (!data.subarray(0, 8).equals(PNG_SIGNATURE) || data.readUInt32BE(16) !== width)
    throw new Error(`Expected a ${width}px PNG at ${file}`);
  if (data.toString('ascii', 12, 16) !== 'IHDR' || !data.readUInt32BE(20))
    throw new Error('Missing PNG header or height.');
  const chunks = [data.subarray(0, 8)];
  let pixels = false;
  for (let i = 8; i + 12 <= data.length;) {
    const end = i + data.readUInt32BE(i) + 12;
    const type = data.toString('ascii', i + 4, i + 8);
    if (end > data.length) break;
    if (['IHDR', 'PLTE', 'tRNS', 'sRGB', 'gAMA', 'cHRM', 'IDAT', 'IEND'].includes(type))
      chunks.push(data.subarray(i, end));
    if (type === 'IDAT' && end > i + 12) pixels = true;
    if (type === 'IEND' && pixels) return Buffer.concat(chunks);
    i = end;
  }
  throw new Error(`Incomplete PNG at ${file}`);
}

function prepare(manifest, dir) {
  const { tools, model, budget, cases } = readJson(manifest);
  if (!Array.isArray(tools) || tools.length !== 2 || !tools.every(nonempty) || tools[0] === tools[1]
      || !nonempty(model) || !nonempty(budget) || !Array.isArray(cases) || !cases.length)
    throw new Error('Supply two distinct tools, a shared model and budget, and at least one case.');
  const root = path.join(fs.realpathSync(path.dirname(path.resolve(dir))), path.basename(dir));
  const relative = path.relative(REPO_ROOT, root);
  if (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))
    throw new Error('Keep benchmark runs outside the Mira repository.');
  const run = randomUUID();
  const files = new Map();
  const key = [];
  const ballot = cases.map(({ brief, entries }, i) => {
    if (!nonempty(brief) || !Array.isArray(entries) || entries.length !== 2)
      throw new Error(`Case ${i + 1} needs a brief and two entries.`);
    const first = randomInt(2);
    key.push({ brief, first });
    const row = { brief };
    for (const [j, side] of sides.entries()) {
      const entry = entries[j === 0 ? first : 1 - first];
      for (const width of [390, 1440]) {
        const image = screenshot(path.resolve(path.dirname(manifest), entry[width]), width);
        const other = files.get(`${i + 1}-A-${width}.png`);
        if (other && other.readUInt32BE(20) !== image.readUInt32BE(20))
          throw new Error(`Case ${i + 1} requires matching screenshot heights at ${width}px.`);
        files.set(`${i + 1}-${side}-${width}.png`, image);
      }
      row[side] = { ...Object.fromEntries(criteria.map(name => [name, null])), evidence: '' };
    }
    return row;
  });
  fs.mkdirSync(root);
  const packet = path.join(root, 'judge');
  fs.mkdirSync(packet);
  for (const [name, image] of files) fs.writeFileSync(path.join(packet, name), image);
  write(path.join(root, 'key.json'), { run, tools, model, budget, key });
  write(path.join(packet, 'ballot.json'), { run, ballot });
  return { ok: true, cases: cases.length, packet };
}

function score(dir) {
  const { run, tools, model, budget, key } = readJson(path.join(dir, 'key.json'));
  const sheet = readJson(path.join(dir, 'judge', 'ballot.json'));
  if (sheet.run !== run || !Array.isArray(sheet.ballot) || sheet.ballot.length !== key.length)
    throw new Error('Wrong run or missing ballots.');
  const cases = key.map(({ brief, first }, i) => {
    const row = sheet.ballot[i];
    if (row.brief !== brief) throw new Error('Brief or ballot order changed.');
    const scores = sides.map(side => {
      const values = criteria.map(name => row[side]?.[name]);
      if (!values.every(v => Number.isInteger(v) && v >= 0 && v <= 4) || !nonempty(row[side].evidence))
        throw new Error(`Case ${i + 1} ${side} requires integer ratings from 0 to 4 and visible evidence.`);
      return values.reduce((a, b) => a + b, 0);
    });
    if (first) scores.reverse();
    const winner = scores[0] === scores[1] ? null : tools[scores[0] > scores[1] ? 0 : 1];
    return { brief, scores, winner };
  });
  const results = tools.map((tool, i) => ({
    tool, wins: cases.filter(c => c.winner === tool).length,
    meanOutOf20: cases.reduce((total, c) => total + c.scores[i], 0) / cases.length,
  }));
  return { ok: true, model, budget, results, ties: cases.filter(c => !c.winner).length, cases };
}

export async function compare(args) {
  if (args[0] === 'prepare' && args.length === 3) return prepare(args[1], args[2]);
  if (args[0] === 'score' && args.length === 2) return score(args[1]);
  throw new Error('Usage: compare prepare <manifest.json> <new-run-dir> | compare score <run-dir>');
}
