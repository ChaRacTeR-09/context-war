import { handlePayload } from '../lib/handle.js';

const USAGE = {
  endpoint: 'POST /api/context-war',
  request: { case_id: 'CW-001', question: 'Does Asha qualify for the Nexa drive?', documents: [{ id: 'D1', text: '...' }] },
  response: { case_id: 'CW-001', decision: 'eligible | ineligible | insufficient_info', evidence: ['D1', 'D3', 'D5'], reasoning: 'short explanation' },
  notes: 'No sign-in. Add ?debug=1 to see the full reasoning trace.',
};

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

async function readBody(req) {
  if (req.body !== undefined && req.body !== null && req.body !== '') {
    if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
    if (Buffer.isBuffer(req.body)) { try { return JSON.parse(req.body.toString('utf8')); } catch { return {}; } }
    return req.body;
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json');
    res.statusCode = 200;
    return res.end(JSON.stringify(USAGE, null, 2));
  }
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'Use POST' }));
  }
  const body = await readBody(req);
  const debug = /[?&]debug=1\b/.test(req.url || '');
  const out = handlePayload(body, { debug });
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  return res.end(JSON.stringify(out));
}
