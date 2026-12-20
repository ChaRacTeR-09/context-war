// Runs every fictional test case against a deployed URL and prints the score per case.
// Usage: node scripts/live-check.js https://your-app.vercel.app
import { cases } from '../test/cases.js';
import { bigCase } from '../test/big-case.js';
import { variants } from '../test/variants.js';

const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
let total = 0; let n = 0;
for (const c of [...cases, bigCase, ...variants]) {
  const t0 = Date.now();
  const r = await fetch(`${base}/api/context-war`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c.req) });
  const j = await r.json();
  const ms = Date.now() - t0;
  const match = j.evidence.filter((id) => c.evidence.includes(id)).length;
  const s = (j.decision === c.decision ? 40 : 0) + Math.min(60, (120 * match) / (j.evidence.length + c.evidence.length));
  total += s; n += 1;
  console.log(`${String(Math.round(s)).padStart(3)}  ${String(ms).padStart(4)}ms  ${r.status}  ${c.req.case_id}  ${j.decision}  [${j.evidence.join(', ')}]`);
}
console.log(`average score ${(total / n).toFixed(1)} over ${n} cases`);
