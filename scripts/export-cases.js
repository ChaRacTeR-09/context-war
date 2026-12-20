// Writes public/test-cases.json from the test modules so the live page can run the whole suite.
import fs from 'node:fs';
import { cases } from '../test/cases.js';
import { bigCase } from '../test/big-case.js';
import { variants } from '../test/variants.js';

const all = [...cases, bigCase, ...variants].map(({ name, req, decision, evidence }) => ({ name, req, expected: { decision, evidence } }));
fs.writeFileSync(new URL('../public/test-cases.json', import.meta.url), `${JSON.stringify(all, null, 1)}\n`);
console.log(`wrote ${all.length} cases`);
