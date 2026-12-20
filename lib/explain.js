// Turns the engine trace into one short, human-readable explanation.
const LABEL = {
  cgpa: 'CGPA', backlogs: 'active backlogs', tenth: 'Class 10 score', twelfth: 'Class 12 score',
  attendance: 'attendance', gap: 'education gap', branch: 'branch', batch: 'batch',
  offer: 'existing offer', discipline: 'disciplinary record', registration: 'registration',
};

function critText(c) {
  const l = LABEL[c.attr] || c.attr;
  if (c.attr === 'branch') return `${l} ${c.op === 'in' ? 'in' : 'not in'} ${c.value.join(', ')}`;
  if (c.attr === 'batch') return `${l} ${c.value.join(' or ')}`;
  if (c.attr === 'offer') return 'no existing offer';
  if (c.attr === 'discipline') return 'no disciplinary action';
  if (c.attr === 'registration') return 'registered for the drive';
  return `${l} ${c.op} ${c.value}`;
}

export function explain(result) {
  const t = result.trace || {};
  const parts = [];
  if (t.policy) parts.push(`Controlling policy: ${t.policy}.`);
  if (t.superseded?.length) parts.push(`Overridden records: ${t.superseded.join(', ')}.`);
  for (const r of t.results || []) {
    const c = (t.criteria || []).find((x) => x.attr === r.attr) || { attr: r.attr };
    const what = critText(c);
    if (r.status === 'pass') parts.push(`${what}: met (${r.doc}).`);
    else if (r.status === 'fail') parts.push(`${what}: not met (${r.doc}).`);
    else if (r.status === 'conflict') parts.push(`${what}: equally authoritative records disagree (${r.docs.join(', ')}).`);
    else parts.push(`${what}: no authoritative record${r.gap?.length ? ` (gap shown in ${r.gap.join(', ')})` : ''}.`);
  }
  for (const n of t.notes || []) parts.push(n);
  return parts.join(' ');
}
