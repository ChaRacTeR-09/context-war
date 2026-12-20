import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../lib/engine.js';
import { cases } from './cases.js';
import { bigCase } from './big-case.js';
import { variants } from './variants.js';

function score(res, expected) {
  // same formula as the published scoring: 40 for the decision, 120*match/(sent+expected) for evidence
  const match = res.evidence.filter((id) => expected.evidence.includes(id)).length;
  const ev = (120 * match) / (res.evidence.length + expected.evidence.length);
  return (res.decision === expected.decision ? 40 : 0) + Math.min(60, ev);
}

for (const c of [...cases, bigCase, ...variants]) {
  test(c.name, () => {
    const res = decide(c.req);
    assert.equal(res.case_id, c.req.case_id);
    assert.ok(res.evidence.length >= 1 && res.evidence.length <= 5, 'evidence must have 1 to 5 IDs');
    assert.equal(new Set(res.evidence).size, res.evidence.length, 'no duplicate IDs');
    const ids = new Set(c.req.documents.map((d) => d.id));
    for (const id of res.evidence) assert.ok(ids.has(id), `unknown id ${id}`);
    assert.equal(res.decision, c.decision, JSON.stringify(res.trace.results));
    assert.deepEqual([...res.evidence].sort(), [...c.evidence].sort(), `score ${score(res, c)}`);
  });
}

test('bad input still returns a valid shape', () => {
  const res = decide({});
  assert.ok(['eligible', 'ineligible', 'insufficient_info'].includes(res.decision));
  const res2 = decide({ case_id: 'X', question: 'Does Asha qualify?', documents: [{ id: 'A1', text: 'hello' }] });
  assert.equal(res2.decision, 'insufficient_info');
  assert.deepEqual(res2.evidence, ['A1']);
});

test('public/test-cases.json is in sync with the test modules', async () => {
  const fs = await import('node:fs');
  const pub = JSON.parse(fs.readFileSync(new URL('../public/test-cases.json', import.meta.url), 'utf8'));
  assert.equal(pub.length, [...cases, bigCase, ...variants].length);
});
