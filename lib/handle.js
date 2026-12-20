import { decide } from './engine.js';
import { explain } from './explain.js';

// Shared request handling for Vercel and the local server.
export function handlePayload(body, { debug = false } = {}) {
  const started = Date.now();
  let result;
  try {
    result = decide(body);
  } catch (err) {
    // never fail the request: fall back to a valid insufficient_info answer
    const docs = Array.isArray(body?.documents) ? body.documents : [];
    const first = docs.find((d) => d && d.id !== undefined);
    result = {
      case_id: body?.case_id ?? null,
      decision: 'insufficient_info',
      evidence: first ? [String(first.id)] : [],
      trace: { notes: [`Engine error: ${err.message}`] },
    };
  }
  const out = {
    case_id: result.case_id,
    decision: result.decision,
    evidence: result.evidence,
    reasoning: explain(result),
  };
  if (debug) out.trace = { ...result.trace, ms: Date.now() - started };
  return out;
}
