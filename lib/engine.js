// Context War decision engine.
// Deterministic and explainable: the same request always gets the same answer.
//
// Pipeline:
//   1. normalise the request (case_id, question, documents[{id,text}])
//   2. read the question: which student, which company / drive
//   3. classify every document: policy or student fact, draft or final,
//      official or unofficial, correction or not, date, which IDs it overrides
//   4. pick the controlling final policy (final beats draft, newer/revised beats old,
//      corrigenda overlay single criteria) and parse its criteria
//   5. for each criterion find the most authoritative student fact
//      (official correction beats the record it corrects, unofficial claims are ignored,
//      equally authoritative records that disagree are a conflict)
//   6. decide: a proven disqualifier -> ineligible; any gap/conflict -> insufficient_info;
//      otherwise eligible. Cite the smallest proving set (max 5 IDs).

import {
  normalizeSpaces, sentences, clauses, parseDate, allDates, wordRe, wordNumber, escapeRe, tokens,
} from './text.js';

export const DECISIONS = ['eligible', 'ineligible', 'insufficient_info'];
const MAX_EVIDENCE = 5;

// ---------------------------------------------------------------- request

export function normalizeRequest(body) {
  let b = body;
  if (typeof b === 'string') {
    try { b = JSON.parse(b); } catch { b = {}; }
  }
  b = b && typeof b === 'object' ? b : {};
  const rawDocs = firstArray(b, ['documents', 'records', 'docs', 'context', 'items', 'evidence_pool']) || [];
  const documents = [];
  const seen = new Set();
  rawDocs.forEach((d, i) => {
    let id; let text;
    if (typeof d === 'string') {
      const m = d.match(/^\s*\[?([A-Za-z]{0,6}[-_]?\d{1,4})\]?\s*[:|\-)]\s*(.*)$/s);
      if (m) { id = m[1]; text = m[2]; } else { id = `D${i + 1}`; text = d; }
    } else if (d && typeof d === 'object') {
      id = d.id ?? d.doc_id ?? d.document_id ?? d.record_id ?? d.key ?? `D${i + 1}`;
      text = d.text ?? d.content ?? d.body ?? d.value ?? d.description ?? '';
      const extra = ['title', 'type', 'source', 'status', 'date'].map((k) => (typeof d[k] === 'string' ? d[k] : '')).filter(Boolean);
      if (extra.length) text = `${extra.join(' | ')} | ${text}`;
      if (typeof text !== 'string') text = JSON.stringify(text);
    } else return;
    id = String(id);
    if (seen.has(id)) return; // duplicate IDs: keep the first
    seen.add(id);
    documents.push({ id, text: String(text ?? ''), index: documents.length });
  });
  return {
    case_id: b.case_id ?? b.caseId ?? b.id ?? null,
    question: String(b.question ?? b.query ?? b.prompt ?? ''),
    documents,
  };
}

function firstArray(obj, keys) {
  for (const k of keys) if (Array.isArray(obj[k])) return obj[k];
  return null;
}

// ---------------------------------------------------------------- question

const STOP = new Set(['does', 'do', 'is', 'are', 'can', 'could', 'will', 'would', 'should', 'did', 'has', 'have',
  'student', 'qualify', 'qualifies', 'eligible', 'for', 'the', 'a', 'an', 'drive', 'placement', 'campus',
  'recruitment', 'hiring', 'under', 'per', 'as', 'of', 'in', 'on', 'to', 'policy', 'final', 'company', 'sit',
  'apply', 'appear', 'interview', 'test', 'round', 'meet', 'meets', 'criteria', 'according', 'based', 'given',
  'what', 'who', 'whether', 'and', 'or', 'with', 'their', 'her', 'his', 'eligibility', 'set', 'office', 'allow']);

export function parseQuestion(q) {
  const question = normalizeSpaces(q);
  let company = null;
  let m = question.match(/\b(?:for|in|at|with|by)\s+(?:the\s+)?((?:[A-Z][\w&.'-]*\s+){0,3}?[A-Z][\w&.'-]*)\s+(?:campus\s+|placement\s+|recruitment\s+|hiring\s+|off-campus\s+|pool\s+)*(?:drive|placement|recruitment|hiring|role|internship|interview|opening|job|process|offer)/);
  if (m) company = m[1].trim();
  if (!company) {
    m = question.match(/\b([A-Z][\w&.'-]*)\s+(?:drive|placement|recruitment|hiring)\b/);
    if (m) company = m[1];
  }
  let student = null;
  const patterns = [
    /\b(?:student|candidate)\s+([A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+)?)/,
    /^(?:does|is|can|will|would|should|did|has|could|may)\s+([A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+)?)/i,
    /\b([A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+)?)\s+(?:qualif|is eligible|eligible|meets?\b|sit\b|apply\b|appear\b|clear)/,
    /\bwhether\s+([A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+)?)/,
  ];
  for (const p of patterns) {
    const mm = question.match(p);
    if (mm) {
      let parts = mm[1].split(/\s+/).filter((w) => !STOP.has(w.toLowerCase()));
      if (company) parts = parts.filter((w) => !company.split(/\s+/).includes(w));
      if (parts.length && /^[A-Z]/.test(parts[0])) { student = parts.join(' '); break; }
    }
  }
  if (!student) {
    const caps = [...question.matchAll(/\b([A-Z][a-z'-]+)\b/g)].map((x) => x[1])
      .filter((w, i) => i > 0 && !STOP.has(w.toLowerCase()) && !(company || '').split(/\s+/).includes(w));
    if (caps.length) student = caps[0];
  }
  if (company) company = company.replace(/'s$/i, '').trim();
  if (!company) {
    const studentParts = (student || '').split(/\s+/);
    const caps = [...question.matchAll(/\b([A-Z][\w&-]*)(?:'s)?\b/g)].map((x) => x[1])
      .filter((w, i) => i > 0 && !STOP.has(w.toLowerCase()) && !studentParts.includes(w) && !/^\d/.test(w));
    if (caps.length) company = caps[0];
  }
  const roll = (question.match(/\b(?:\d{2}[A-Z]{2,4}\d{2,4}|[A-Z]{2,4}\d{3,6})\b/) || [null])[0];
  const names = [];
  if (student) {
    names.push(student);
    const first = student.split(/\s+/)[0];
    if (first !== student) names.push(first);
  }
  return { question, student, names, roll, company, companyKey: company ? company.split(/\s+/)[0] : null };
}

// ---------------------------------------------------------------- classification

const UNOFFICIAL_RE = /\b(unofficial|unverified|not verified|unconfirmed|rumou?rs?|hearsay|heard|claims?|claimed|claiming|senior|seniors|friend|friends|classmate|batchmate|roommate|parent|mother|father|whatsapp|telegram|group chat|groupchat|forum|social media|instagram|twitter|reddit|discord|anonymous|gossip|self[- ]?(?:reported|declared|attested|certified)|resume|cv|personal message|informal|word of mouth|apparently|supposedly|allegedly|i think|i guess|someone said|screenshot|nobody has checked|not checked|hearing)\b/i;
const WEAK_UNOFFICIAL_RE = /\b(says|said|told|tells|mentioned|believes|thinks|message|messaged|texted|chat|dm|email(?:ed)? from (?:the )?student|according to (?:her|him|them))\b/i;
const OFFICIAL_RE = /\b(official|exam(?:ination)? cell|examination|controller of exam\w*|registrar|placement (?:cell|office|officer|committee|coordinator)|training (?:and|&) placement|t&p|tpo|academic (?:office|section|records?)|records? office|dean|principal|hod|head of department|transcript|marksheet|mark sheet|grade card|certified|university|college office|administration|admin office|erp|student records)\b/i;
const DRAFT_RE = /\b(draft|proposed|tentative|under (?:review|discussion|consideration)|not (?:yet )?(?:approved|final|finali[sz]ed|ratified)|for discussion|preliminary|pending approval|working copy|for comments?)\b/i;
const FINAL_RE = /\b(final|approved|ratified|adopted|notified|in force|effective (?:from|immediately|as of)|official policy|binding)\b/i;
const CORRECTION_RE = /\b(correct(?:ion|ed|s|ing)?|corrigendum|errat(?:um|a)|amend(?:ment|ed|s)?|addendum|revis(?:ed|ion)|rectif(?:ied|ication)|updated? (?:record|entry|figure|value|cgpa|result)|re-?issued|clarification|data entry error|typo|wrongly|erroneous(?:ly)?|mistakenly|incorrectly)\b/i;
const OLD_RE = /\b(superseded|outdated|obsolete|withdrawn|cancell?ed|expired|no longer (?:valid|applicable|in force|in effect)|not applicable|old policy|previous (?:year|policy|version)|last year'?s|archived|replaced by)\b/i;
const PROVISIONAL_RE = /\b(provisional|tentative|estimated|expected|predicted|projected|unofficial transcript)\b/i;
const THRESH_RE = /\b(at least|atleast|minimum|min\.?|maximum|max\.?|or above|or more|or higher|and above|no more than|not more than|must|required|requires|require|should have|need(?:s)? (?:a|an|to)|open (?:only )?to|only for|allowed|permitted|not eligible|ineligible|eligible|eligibility|cut-?off|criteria|qualify|qualif\w+)\b|>=|<=/i;
const POLICY_WORD_RE = /\b(polic(?:y|ies)|eligibility|criteria|criterion|cut-?offs?|guidelines?|rules?|requirements?|circular|norms|conditions)\b/i;

function hasSelfMarker(text, re) {
  // true when `re` matches somewhere not preceded by "replaces/supersedes/than/over/the earlier ..."
  const g = new RegExp(re.source, 'gi');
  let m;
  while ((m = g.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 30), m.index).toLowerCase();
    if (/(replac\w*|supersed\w*|overrid\w*|instead of|than|over|unlike|earlier|previous|prior|older|from)\s+(?:the\s+|an?\s+|its\s+|this\s+)?(?:earlier\s+|previous\s+|prior\s+|older\s+|\w+\s+)?$/.test(before)) continue;
    return true;
  }
  return false;
}

function mentionsAny(text, words) {
  return words.some((w) => w && wordRe(w).test(text));
}

export function classify(doc, ctx) {
  const text = normalizeSpaces(doc.text);
  const head = text.slice(0, 80);
  const isStudentDoc = mentionsAny(text, ctx.q.names) || (ctx.q.roll && wordRe(ctx.q.roll).test(text));
  const criteria = parseCriteria(text);
  let kind = 'other';
  if (isStudentDoc) kind = 'fact';
  else if (POLICY_WORD_RE.test(text) || (criteria.length && THRESH_RE.test(text))) kind = 'policy';

  const officialWord = OFFICIAL_RE.test(text) && !/\bunofficial\b/i.test(text);
  const unofficial = UNOFFICIAL_RE.test(text) || (WEAK_UNOFFICIAL_RE.test(text) && !officialWord);
  const official = !unofficial && officialWord;
  const authority = unofficial ? 0 : official ? 3 : 2;

  let draft = false;
  if (/^\W*(\[?draft\]?|draft\b)/i.test(head)) draft = true;
  else if (hasSelfMarker(text, DRAFT_RE)) draft = !hasSelfMarker(text, FINAL_RE) || firstIndex(text, DRAFT_RE) < firstIndex(text, FINAL_RE);
  const old = hasSelfMarker(text, OLD_RE);
  const correction = CORRECTION_RE.test(text);
  const provisional = PROVISIONAL_RE.test(text);
  const dates = allDates(text);
  const date = dates.length ? Math.max(...dates.map((d) => d.ms)) : null;
  const firstDate = dates.length ? dates[0].ms : null;
  const refs = ctx.ids.filter((id) => id !== doc.id && wordRe(id, '').test(text));
  const overrides = refs.length && /\b(correct\w*|supersed\w*|replac\w*|overrid\w*|amend\w*|revis\w*|updat\w*|void\w*|cancel\w*|withdraw\w*|retract\w*|invalid\w*|wrong|incorrect|error|outdated|ignore|disregard|no longer)\b/i.test(text);
  const mentionsCompany = ctx.q.companyKey ? wordRe(ctx.q.companyKey).test(text) : false;
  const generic = /\b(all (?:placement )?(?:drives|companies|recruiters|students)|every (?:drive|company)|general (?:rules?|policy|placement)|placement (?:cell )?(?:rules?|policy)|campus placement policy|across all)\b/i.test(text);

  return {
    id: doc.id, index: doc.index, text, kind, criteria, authority, official, unofficial, draft, old,
    correction, provisional, date, firstDate, refs, overrides, mentionsCompany, generic,
  };
}

function firstIndex(text, re) {
  const m = text.match(re);
  return m ? m.index : Infinity;
}

// ---------------------------------------------------------------- criteria (policy side)

const NUM_ATTRS = {
  cgpa: { kw: /\b(c\.?\s?g\.?\s?p\.?\s?a\.?|cgpa|sgpa|gpa|cpi|spi|grade point average|grade points?)\b/i, min: 0, max: 10, dflt: '>=' },
  tenth: { kw: /\b(10th|tenth|class (?:10|x)\b|x(?:th)? (?:standard|std|grade)|ssc|secondary school|matric(?:ulation)?|sslc)\b/i, min: 0, max: 100, dflt: '>=' },
  twelfth: { kw: /\b(12th|twelfth|class (?:12|xii)\b|xii(?:th)?|hsc|higher secondary|intermediate|puc|senior secondary)\b/i, min: 0, max: 100, dflt: '>=' },
  attendance: { kw: /\battendance\b/i, min: 0, max: 100, dflt: '>=' },
  gap: { kw: /\b(?:education(?:al)?\s+|academic\s+|year\s+)?gaps?\b/i, min: 0, max: 10, dflt: '<=' },
};

function opFromText(c) {
  const s = c.toLowerCase();
  if (/(not less than|no less than|at least|atleast|minimum|\bmin\b\.?|or (?:more|above|higher|greater)|>=|=>|and above|not below|or better|upwards|and higher)/.test(s)) return '>=';
  if (/(not more than|no more than|not greater than|at most|atmost|maximum|\bmax\b\.?|or (?:less|below|lower|fewer)|<=|=<|up to|upto|not exceed|does not exceed|cannot exceed|must not exceed|should not exceed|or under|within)/.test(s)) return '<=';
  if (/(more than|greater than|\babove\b|\bover\b|exceed(?:s|ing)?|higher than|>)/.test(s)) return '>';
  if (/(less than|\bbelow\b|\bunder\b|lower than|fewer than|<)/.test(s)) return '<';
  return null;
}

const INVERT = { '<': '>=', '<=': '>', '>': '<=', '>=': '<' };
const DISQUAL_RE = /\b(not eligible|ineligible|disqualif\w*|cannot (?:apply|sit|appear|participate|register)|can ?not (?:apply|sit|appear)|will not be (?:allowed|considered|eligible|shortlisted)|are not allowed|is not allowed|not permitted|barred|excluded|rejected|debarred from)\b/i;

function numbersIn(s, skipRanges = []) {
  const out = [];
  skipRanges = [...skipRanges, ...allDates(s).map((d) => [d.index, d.index + d.raw.length])];
  const re = /(\d+(?:\.\d+)?)\s*(%|percent|per cent)?|\b(zero|no|none|nil|one|two|three|four|five|single)\b/gi;
  let m;
  while ((m = re.exec(s))) {
    const pos = m.index;
    if (skipRanges.some(([a, b]) => pos >= a && pos < b)) continue;
    let v;
    if (m[1] !== undefined) {
      v = parseFloat(m[1]);
      const before = s.slice(Math.max(0, pos - 8), pos);
      const after = s.slice(pos + m[0].length, pos + m[0].length + 6);
      if (/\/\s*$|out of\s*$/i.test(before)) continue; // "7.2/10" -> skip the 10
      if (/^(st|nd|rd|th)\b/i.test(after)) continue; // ordinals (6th semester)
      if (/^\s*(lpa|lakh|lac|k\b|ctc)/i.test(after)) continue; // salary figures
      if (Number.isInteger(v) && v >= 1900 && v <= 2100) continue; // years
      if (/^[-/.]\d/.test(s.slice(pos + m[0].length))) continue; // part of a date
      if (/\d[-/.]$/.test(s.slice(Math.max(0, pos - 2), pos))) continue;
      if (/\b(?:sem(?:ester)?|year|class|std|standard|grade|semester)\s*$/i.test(before)) continue;
    } else {
      v = wordNumber(m[3]);
    }
    out.push({ v, pos, pct: !!m[2], raw: m[0] });
  }
  return out;
}

function kwRanges(s, re) {
  const g = new RegExp(re.source, 'gi');
  const r = [];
  let m;
  while ((m = g.exec(s))) r.push([m.index, m.index + m[0].length]);
  return r;
}

export function parseCriteria(text) {
  const out = [];
  const add = (c) => { if (!out.some((o) => o.attr === c.attr)) out.push(c); };
  for (const sent of sentences(text)) {
    // branch lists are read at sentence level ("CSE and IT")
    const br = parseBranchCriterion(sent);
    if (br) add(br);
    const yr = parseBatchCriterion(sent);
    if (yr) add(yr);
    if (/\b(already placed|holding an? (?:job |valid )?offer|hold(?:s)? an? (?:job |valid )?offer|with an? (?:existing |prior |accepted |valid )?(?:job )?offer|one (?:student,? )?one (?:offer|job)|has (?:already )?(?:received|accepted) an? offer|not (?:already )?placed|unplaced students|placed students|who (?:are|have been) placed|secured an? (?:offer|placement))\b/i.test(sent)) {
      add({ attr: 'offer', op: 'none', text: sent });
    }
    if (/\b(debarred|disciplinary|malpractice|misconduct|suspended|suspension)\b/i.test(sent) && !/\bhistory\b/i.test(sent)) {
      add({ attr: 'discipline', op: 'none', text: sent });
    }
    if (/\b(must|should|need to|needs to|required to|have to|has to|mandatory)\b.{0,40}\b(register|registration|enrol|sign up|apply|fill)\b|\bregistration\b.{0,60}\b(deadline|closes|closed|last date|before|by|on or before|mandatory|required)\b|\bonly registered\b/i.test(sent)) {
      const d = parseDate(sent);
      add({ attr: 'registration', op: 'registered', deadline: d, text: sent });
    }
    for (const cl of clauses(sent)) {
      // backlogs
      if (/\b(backlogs?|arrears?|kts?|atkt|re-?appears?|supplementar(?:y|ies))\b/i.test(cl)) {
        const historyOnly = /\b(history|past|previous|cleared|dead)\b/i.test(cl) && !/\b(active|live|current|pending|standing|outstanding|uncleared)\b/i.test(cl);
        if (!historyOnly) {
          let value = null; let op = null;
          if (/\b(no|zero|nil|without(?: any)?|free of|not have any|0)\s+(?:active\s+|live\s+|current\s+|pending\s+|standing\s+|outstanding\s+|uncleared\s+)?(backlogs?|arrears?|kts?)\b|backlog-?free|\bbacklogs?\s+(?:are\s+|is\s+)?not\s+(?:allowed|permitted|accepted)|\bno\s+backlogs?\s+allowed/i.test(cl)) {
            value = 0; op = '<=';
          } else {
            const nums = numbersIn(cl, kwRanges(cl, /\b(backlogs?|arrears?)\b/));
            const n = nums.find((x) => Number.isInteger(x.v) && x.v <= 20);
            op = opFromText(cl);
            if (n) value = n.v;
            if (DISQUAL_RE.test(cl) || DISQUAL_RE.test(sent)) {
              if (value === null) { value = 0; op = '<='; } else op = INVERT[op || '>='] || '<=';
            } else if (value !== null && !op) op = '<=';
            else if (value === null && /\b(must|should|need|required)\b.*\b(clear|no)\b/i.test(cl)) { value = 0; op = '<='; }
          }
          if (value !== null && op) add({ attr: 'backlogs', op, value, text: cl });
        }
      }
      for (const [attr, spec] of Object.entries(NUM_ATTRS)) {
        if (!spec.kw.test(cl)) continue;
        if (attr === 'cgpa' && /\b(10th|12th|class|ssc|hsc)\b/i.test(cl) && !/\bc\.?g\.?p\.?a/i.test(cl)) continue;
        const nums = numbersIn(cl, kwRanges(cl, spec.kw)).filter((x) => x.v !== null && x.v >= spec.min && x.v <= spec.max && (attr !== 'gap' || x.v <= 5));
        if (!nums.length) {
          if (attr === 'gap' && /\b(no|without|zero)\b.{0,20}\bgaps?\b/i.test(cl)) add({ attr, op: '<=', value: 0, text: cl });
          continue;
        }
        let op = opFromText(cl) || spec.dflt;
        if (DISQUAL_RE.test(cl) || (DISQUAL_RE.test(sent) && clauses(sent).length === 1)) op = INVERT[op];
        // the threshold is the number nearest to the keyword, preferring one after it
        const kw = kwRanges(cl, spec.kw)[0];
        const after = nums.filter((x) => x.pos >= kw[1]);
        const n = (after.length ? after : nums)[0];
        add({ attr, op, value: n.v, text: cl });
      }
    }
  }
  return out;
}

const BRANCHES = [
  ['EEE', /\b(eee|electrical (?:and|&) electronics(?: engineering)?|electrical engineering|electrical)\b/i],
  ['ECE', /\b(ece|e\.c\.e\.?|electronics (?:and|&) communications?(?: engineering)?|electronics(?: engineering)?|\bEC\b)\b/i],
  ['CSE', /\b(cse|c\.s\.e\.?|computer science(?: (?:and|&) engineering)?|computer engineering|comp\.? sci\.?|\bCS\b|\bCO\b)\b/i],
  ['IT', /(\bIT\b|\bI\.T\.|information technology)/],
  ['AIDS', /\b(ai ?(?:&|and) ?ds|aids|ai-?ds|data science|ai ?(?:&|and) ?ml|aiml|ai-?ml|artificial intelligence(?: (?:and|&) (?:machine learning|data science))?)\b/i],
  ['ME', /(\bmech(?:anical)?(?: engineering)?\b|\bME\b)/i],
  ['CIVIL', /(\bcivil(?: engineering)?\b|\bCE\b)/],
  ['CHEM', /\bchemical(?: engineering)?\b/i],
  ['BIOTECH', /\bbio-?tech(?:nology)?\b/i],
  ['MBA', /\bmba\b/i],
  ['MCA', /\bmca\b/i],
];

export function findBranches(s) {
  let work = ` ${s} `;
  const found = [];
  for (const [code, re] of BRANCHES) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
    if (g.test(work)) {
      found.push(code);
      work = work.replace(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`), ' ');
    }
  }
  return found;
}

function parseBranchCriterion(sent) {
  if (!/\b(branch(?:es)?|department|dept|stream|discipline|programmes?|programs?|open (?:only )?to|only for|only open to|restricted to|eligible branches|only (?=CSE|IT|ECE|EEE|ME\b)|limited to|students (?:of|from)|b\.?\s?tech|b\.?e\.?|eligible streams?)\b/i.test(sent)) return null;
  const list = findBranches(sent);
  if (!list.length) return null;
  const exclude = /\b(not open to|excluded|except|other than|not eligible|cannot|barred|excluding|not allowed)\b/i.test(sent);
  return { attr: 'branch', op: exclude ? 'notin' : 'in', value: list, text: sent };
}

function parseBatchCriterion(sent) {
  const m = sent.match(/\b(batch(?:es)?|graduating|graduation|passing out|pass-?out|passout|class of|year of passing|yop)\b/i);
  if (!m) return null;
  const years = [...sent.matchAll(/\b(20\d{2})\b/g)].map((x) => +x[1]);
  if (!years.length) return null;
  if (/\bbatch(?:es)?\b/i.test(sent) && /\b(20\d{2})\s*[-–]\s*(?:20)?(\d{2})\b/.test(sent)) {
    // "2022-26 batch" -> graduating year 2026
    const mm = sent.match(/\b(20\d{2})\s*[-–]\s*(?:20)?(\d{2})\b/);
    return { attr: 'batch', op: 'in', value: [2000 + +mm[2]], text: sent };
  }
  return { attr: 'batch', op: 'in', value: [...new Set(years)], text: sent };
}

// ---------------------------------------------------------------- facts (student side)

const NEG_CTX = /(?:\bfrom|\bwas|\bwere|\bpreviously|\bearlier|\bold|\bwrongly|\bincorrectly|\berroneously|\bmistakenly|\binstead of|\bnot|\bshowed|\bshown(?: as)?|\blisted as|\bentered as|\bprinted as|\btypo(?: of)?|\breplac\w*|\binitially|\boriginally)\s*(?:as\s*|of\s*|it\s*(?:was|is)\s*)?[^0-9.]{0,12}$/i;

function candidates(sent, re, parse) {
  // run `re` (global) over the sentence and keep matches with a "negative context" flag
  const out = [];
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  let m;
  while ((m = g.exec(sent))) {
    const v = parse(m);
    if (v === null || v === undefined || Number.isNaN(v)) continue;
    const before = sent.slice(Math.max(0, m.index - 40), m.index);
    out.push({ v, pos: m.index, neg: NEG_CTX.test(before) });
  }
  return out;
}

// In a correction, numbers after "was/from/instead of/not" are the old value: take the last positive one.
// In an ordinary record, take the first positive one, or the first one at all.
let CORRECTION_MODE = false;
function pick(cands) {
  if (!cands.length) return null;
  const good = cands.filter((c) => !c.neg);
  if (CORRECTION_MODE) return good.length ? good[good.length - 1].v : null;
  return good.length ? good[0].v : cands[0].v;
}

function pickFirst(cands) {
  if (!cands.length) return null;
  const good = cands.filter((c) => !c.neg);
  if (CORRECTION_MODE) return good.length ? good[0].v : null;
  return good.length ? good[0].v : cands[0].v;
}

const PENDING_RE = /\b(pending|withheld|awaited|not (?:yet )?(?:declared|published|announced|out|available|released|updated|computed|finali[sz]ed)|under (?:review|process|re-?evaluation|verification)|to be (?:declared|announced|published|confirmed)|yet to be (?:declared|published|announced|confirmed|verified|computed)|incomplete|on hold|awaiting)\b/i;

export function extractFacts(text, { correction = false } = {}) {
  CORRECTION_MODE = correction;
  const facts = {};
  const pendingAttrs = new Set();
  for (const sent of sentences(text)) {
    const lower = sent.toLowerCase();
    // ----- pending notices
    if (PENDING_RE.test(sent) && /\b(result|results|marks|grade|grades|cgpa|gpa|sgpa|transcript|re-?evaluation|revaluation|verification|backlog|exam|semester)\b/i.test(sent)) {
      if (/\b(backlog|arrear|re-?evaluation|revaluation|supplementary|re-?exam)\b/i.test(sent)) pendingAttrs.add('backlogs');
      if (/\b(cgpa|gpa|sgpa|result|results|grade|marks|transcript)\b/i.test(sent)) pendingAttrs.add('cgpa');
    }
    // ----- CGPA
    if (NUM_ATTRS.cgpa.kw.test(sent)) {
      const c = candidates(sent, /(\d{1,2}(?:\.\d{1,3})?)(?!\s*(?:%|\d|th|st|nd|rd|lpa|lakh))(?:\s*\/\s*10)?/g, (m) => {
        const v = parseFloat(m[1]);
        return v >= 0 && v <= 10 ? v : null;
      }).filter((c) => !isDatePart(sent, c.pos) && !isOrdinalContext(sent, c.pos) && !inRanges(c.pos, dateRanges(sent)));
      // prefer numbers that follow a CGPA keyword closely ("CGPA 7.2", "CGPA is 7.2", "CGPA: 7.20/10")
      const kws = kwRanges(sent, NUM_ATTRS.cgpa.kw);
      const near = c.filter((x) => kws.some(([, e]) => x.pos >= e && x.pos - e <= 35));
      const v = pick(near.length ? near : c);
      if (v !== null) facts.cgpa = v;
    }
    // ----- backlogs
    if (/\b(backlogs?|arrears?|kts?|atkt|failed|fail|re-?appear)\b/i.test(sent)) {
      const zeroRe = /\b(?:no|zero|nil|none|0)\s+(?:active\s+|live\s+|current\s+|pending\s+|standing\s+|outstanding\s+|uncleared\s+)?(?:backlogs?|arrears?|kts?)\b|\bbacklogs?\s*(?:count|status)?\s*(?:[:=-]|is|are|of)?\s*(?:0|nil|none|zero)\b|\b(?:all|every)\s+(?:backlogs?|arrears?|subjects|papers|courses|exams)\s+(?:have\s+been\s+|were\s+|are\s+|is\s+|has\s+been\s+)?(?:cleared|passed)\b|\bbacklog-?free\b|\b(?:backlogs?|arrears?)\b[^.:]{0,40}?[:=]\s*(?:0|nil|none|zero)\b|\bcleared\s+(?:all|every|the|her|his|their)?\s*(?:backlogs?|arrears?)\b|\bno\s+(?:active\s+)?(?:backlogs?|arrears?)\s+(?:remain|pending)|\bpassed\s+(?:all|every)\b/gi;
      const countRe = /\b(\d{1,2}|one|two|three|four|five|a|an|single)\s+(?:active\s+|live\s+|current\s+|pending\s+|standing\s+|outstanding\s+|uncleared\s+)?(?:backlogs?|arrears?|kts?)\b|\b(?:active\s+)?backlogs?\s*(?:count)?\s*(?:[:=-]|is|are|of|stands at)\s*(\d{1,2})\b|\bbacklogs?\s+in\s+\w+|\b(?:active\s+)?backlogs?\b[^.:]{0,40}?[:=]\s*(\d{1,2})\b/gi;
      const c = [
        ...candidates(sent, zeroRe, () => 0),
        ...candidates(sent, countRe, (m) => {
          if (m[1]) return wordNumber(m[1]) ?? parseInt(m[1], 10);
          if (m[2]) return parseInt(m[2], 10);
          if (m[3]) return parseInt(m[3], 10);
          return 1;
        }),
      ];
      if (/\b(failed|fail(?:s|ing)?)\s+(?:in|the)\s+\w+/i.test(sent) && !c.length) c.push({ v: 1, pos: sent.search(/fail/i), neg: false });
      c.sort((a, b) => a.pos - b.pos);
      let v = pick(c);
      // "had one backlog, cleared in the supplementary exam" -> no active backlog
      if (v !== null && v > 0 && /\b(cleared|passed|cleared off|resolved|no longer active)\b/i.test(sent) && !/\b(not|yet to|un)\s*(?:be\s+)?cleared\b|\bstill\b|\bremains?\b|\bactive\b(?!.*\bcleared)/i.test(sent)) v = 0;
      if (v !== null) facts.backlogs = v;
    }
    // ----- 10th / 12th / attendance / gap
    for (const attr of ['tenth', 'twelfth', 'attendance']) {
      const spec = NUM_ATTRS[attr];
      if (!spec.kw.test(sent)) continue;
      const skip = kwRanges(sent, spec.kw);
      const c = numbersIn(sent, skip).filter((x) => x.v !== null && x.v > 10 && x.v <= 100)
        .map((x) => ({ v: x.v, pos: x.pos, neg: NEG_CTX.test(sent.slice(Math.max(0, x.pos - 40), x.pos)) }));
      // for 10th/12th in a sentence that has both, take the number closest after the keyword
      const kwPos = skip.length ? skip[0][1] : 0;
      const after = c.filter((x) => x.pos >= kwPos);
      const v = (attr === 'attendance') ? pick(c) : pickFirst(after.length ? after : c);
      if (v !== null) facts[attr] = v;
    }
    if (/\bgaps?\b/i.test(sent)) {
      if (/\b(no|zero|without(?: any)?)\s+(?:education(?:al)?\s+|academic\s+|year\s+)?gaps?\b/i.test(sent)) facts.gap = 0;
      else {
        const m = sent.match(/\b(\d|one|two|three|a)\s*[- ]?(?:years?|yrs?)\b.{0,15}\bgap|\bgap\b.{0,15}\b(\d|one|two|three|a)\s*[- ]?(?:years?|yrs?)\b/i);
        if (m) facts.gap = wordNumber(m[1] || m[2]) ?? parseInt(m[1] || m[2], 10);
      }
    }
    // ----- branch
    if (/\b(branch|department|dept|b\.?\s?tech|b\.?\s?e\b|stream|programme|program|student of|studying|enrolled in|major|discipline|engineering)\b/i.test(sent) || /\b[A-Z]{2,4}\b/.test(sent)) {
      const br = findBranches(sent.replace(/\b(?:it|It)\b/g, ' '));
      if (br.length && !facts.branch && /\b(branch|department|dept|b\.?\s?tech|b\.?\s?e\b|stream|programme|program|student|studying|enrolled|major|discipline|engineering|course|degree)\b/i.test(sent)) facts.branch = br[0];
    }
    // ----- batch
    const bm = sent.match(/\b(?:batch|graduating|graduation|passing out|pass-?out|passout|class of|year of passing|yop)\b[^.]{0,25}?\b(20\d{2})(?:\s*[-–]\s*(?:20)?(\d{2}))?\b/i)
      || sent.match(/\b(20\d{2})(?:\s*[-–]\s*(?:20)?(\d{2}))?\s+(?:batch|graduate|pass-?out)\b/i);
    if (bm) facts.batch = bm[2] ? 2000 + +bm[2] : +bm[1];
    // ----- offer
    if (/\b(offer|placed|placement|job|hired|selected|recruited)\b/i.test(sent)) {
      const negOffer = /\b(no|not|never|hasn't|has not|have not|haven't|yet to|does not hold|doesn't hold|without)\s+(?:yet\s+)?(?:received|got|been|any|an?|hold|holds|secured|accepted)?\s*(?:job\s+)?(?:offer|placed|placement)|\bunplaced\b|\boffer\b[^.]{0,40}?\b(?:was|has been|stands|got|is)\s+(?:revoked|rescinded|withdrawn|cancell?ed|retracted)\b|\boffer\s+(?:revoked|rescinded|withdrawn|cancell?ed|retracted)\b|\b(?:declined|rejected|turned down)\s+(?:the\s+|an?\s+|her\s+|his\s+)?offer\b/i;
      const posOffer = /\b(has|holds|held|received|accepted|got|secured|bagged|signed|grabbed|landed)\s+(?:an?\s+|the\s+|one\s+)?(?:job\s+|full-?time\s+|ppo\s+|final\s+)?(?:offer|placement|ppo)|\b(?:is|was|got|been|already)\s+placed\b|\bplaced\s+(?:at|in|with)\b|\boffer letter\b|\bselected\s+(?:by|at|for)\b|\bhired by\b/i;
      if (negOffer.test(sent)) facts.offer = false;
      else if (posOffer.test(sent) && !NEG_CTX.test(sent.slice(0, Math.max(0, sent.search(posOffer))).slice(-40))) facts.offer = true;
    }
    // ----- discipline
    if (/\b(debarred|disciplinary|malpractice|misconduct|suspended|suspension|show-?cause)\b/i.test(sent)) {
      if (/\b(no|not|never|without|cleared of|clean|nil|none|dropped|revoked|withdrawn|lifted|closed|exonerated|no pending)\b.{0,30}\b(debarred|disciplinary|malpractice|misconduct|suspended|suspension|record)\b|\b(debarment|suspension|disciplinary action|case)\b.{0,25}\b(lifted|revoked|withdrawn|closed|dropped|cancell?ed|expired|ended)\b/i.test(sent)) facts.discipline = false;
      else facts.discipline = true;
    }
    // ----- registration
    if (/\b(regist(?:er|ered|ration)|enrol(?:l)?(?:ed|ment)?|signed up|applied|application|form)\b/i.test(sent) && !/\b(registrar)\b/i.test(lower.replace(/registrar'?s?\s+office/g, ''))) {
      const neg = /\b(not|didn't|did not|never|failed to|yet to|hasn't|has not|missed)\s+(?:yet\s+)?(?:register|registered|apply|applied|submit|submitted|enrol|complete)|\bregistration\s+(?:is\s+)?(?:pending|incomplete|missing|not\s+(?:found|received|completed|done))|\bmissed the\s+(?:deadline|registration)|\bno registration\b/i;
      const pos = /\b(registered|registration (?:was |is )?(?:completed|done|confirmed|received|successful|submitted)|completed (?:the |her |his |their )?registration|signed up|applied|submitted (?:the |her |his |their )?(?:registration|form|application)|enrolled for)\b/i;
      if (neg.test(sent)) facts.registration = { done: false };
      else if (pos.test(sent)) facts.registration = { done: true, date: parseDate(sent) };
    }
  }
  return { facts, pendingAttrs: [...pendingAttrs] };
}

function dateRanges(s) {
  return allDates(s).map((d) => [d.index, d.index + d.raw.length]);
}
function inRanges(pos, ranges) {
  return ranges.some(([a, b]) => pos >= a && pos < b);
}
function isDatePart(s, pos) {
  return /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}/.test(s.slice(pos)) || /\d[-/]$|\d{1,2}\.\d{1,2}\.$/.test(s.slice(Math.max(0, pos - 6), pos));
}
function isOrdinalContext(s, pos) {
  const before = s.slice(Math.max(0, pos - 12), pos);
  return /\b(sem(?:ester)?|class|std|standard|year|semesters?|attempt|round)\s*$/i.test(before);
}

// ---------------------------------------------------------------- evaluation helpers

function check(crit, value) {
  switch (crit.attr) {
    case 'branch':
      return crit.op === 'in' ? crit.value.includes(value) : !crit.value.includes(value);
    case 'batch':
      return crit.value.includes(value);
    case 'offer':
    case 'discipline':
      return value === false;
    case 'registration':
      if (!value.done) return false;
      if (crit.deadline && value.date) return value.date <= crit.deadline;
      return true;
    default: {
      const v = Number(value); const t = Number(crit.value);
      switch (crit.op) {
        case '>=': return v >= t - 1e-9;
        case '>': return v > t + 1e-9;
        case '<=': return v <= t + 1e-9;
        case '<': return v < t - 1e-9;
        default: return v >= t;
      }
    }
  }
}

function sameValue(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Is record a newer/stronger than record b for the same fact?
function beats(a, b) {
  if (a.authority !== b.authority) return a.authority > b.authority;
  if (a.provisional !== b.provisional) return !a.provisional;
  if (a.correction !== b.correction) return a.correction;
  // only a correction/update replaces an earlier record; two corrections are ordered by date
  if (a.correction && b.correction) {
    if (a.date !== null && b.date !== null && a.date !== b.date) return a.date > b.date;
    if (a.refs.includes(b.id)) return true;
    if (b.refs.includes(a.id)) return false;
  }
  return null; // equally authoritative
}

// ---------------------------------------------------------------- main

export function decide(body) {
  const req = normalizeRequest(body);
  const q = parseQuestion(req.question);
  const ids = req.documents.map((d) => d.id);
  // link a roll number to the student when a record gives both ("Asha Rao (21CS045)")
  if (!q.roll && q.names.length) {
    for (const d of req.documents) {
      if (!q.names.some((n) => wordRe(n).test(d.text))) continue;
      const m = d.text.match(/\b(\d{2}[A-Z]{2,4}\d{2,4})\b/);
      if (m && !ids.includes(m[1])) { q.roll = m[1]; break; }
    }
  }
  const ctx = { q, ids };
  const docs = req.documents.map((d) => classify(d, ctx));
  const byId = Object.fromEntries(docs.map((d) => [d.id, d]));
  const trace = { question: q, notes: [] };

  // explicit overrides: "Correction to D3", "supersedes D2", "D4 is wrong"
  const superseded = new Set();
  for (const d of docs) {
    if (!d.overrides || d.unofficial) continue;
    for (const r of d.refs) {
      const t = byId[r];
      if (!t) continue;
      if (d.kind === 'policy' && t.kind === 'policy' && d.draft && !t.draft) continue; // a draft never overrides a final
      if (t.authority > d.authority) continue;
      if (t.refs.includes(d.id) && t.overrides && (t.date ?? t.index) > (d.date ?? d.index)) continue;
      superseded.add(r);
    }
  }
  trace.superseded = [...superseded];

  // ---------- policy
  let policies = docs.filter((d) => d.kind === 'policy' && !d.unofficial);
  if (q.companyKey) {
    const specific = policies.filter((p) => p.mentionsCompany);
    if (specific.length) {
      const generic = policies.filter((p) => !p.mentionsCompany && p.generic);
      policies = [...specific, ...generic.map((g) => ({ ...g, isGeneric: true }))];
    }
  }
  const live = policies.filter((p) => !superseded.has(p.id) && !p.old);
  const withCriteria = live.filter((p) => p.criteria.length);
  const finals = withCriteria.filter((p) => !p.draft);
  const specificFinals = finals.filter((p) => !p.isGeneric);
  const overlayRe = /\b(corrigendum|correction|addendum|amendment|erratum|errata|clarification|amended)\b/i;

  if (!specificFinals.length && !finals.length) {
    const drafts = withCriteria.filter((p) => p.draft);
    trace.notes.push(drafts.length ? 'Only a draft policy was found, so no binding criteria apply.' : 'No applicable final policy was found.');
    const ev = (drafts.length ? drafts : live.length ? live : docs.filter((d) => d.kind === 'policy')).slice(0, 1).map((d) => d.id);
    return finish(req, 'insufficient_info', ev.length ? ev : fallbackEvidence(docs), trace);
  }

  const pool = specificFinals.length ? specificFinals : finals;
  const bases = pool.filter((p) => !overlayRe.test(p.text) || pool.length === 1);
  const overlays = pool.filter((p) => !bases.includes(p));
  const order = (a, b) => ((a.date ?? -Infinity) - (b.date ?? -Infinity)) || (a.index - b.index);
  const sortedBases = [...(bases.length ? bases : pool)].sort(order);
  // a later "revised/updated" full policy replaces an older one
  const base = sortedBases[sortedBases.length - 1];
  trace.policy = base.id;

  const criteria = new Map();
  for (const c of base.criteria) criteria.set(c.attr, { ...c, src: base.id });
  for (const o of overlays.sort(order)) {
    if ((o.date ?? Infinity) < (base.date ?? -Infinity) && !o.refs.includes(base.id)) continue;
    for (const c of o.criteria) criteria.set(c.attr, { ...c, src: o.id });
  }
  for (const g of finals.filter((p) => p.isGeneric)) {
    for (const c of g.criteria) if (!criteria.has(c.attr)) criteria.set(c.attr, { ...c, src: g.id });
  }
  trace.criteria = [...criteria.values()].map(({ attr, op, value, deadline, src }) => ({ attr, op, value, deadline, src }));

  // ---------- facts
  const factDocs = docs.filter((d) => d.kind === 'fact' && !superseded.has(d.id));
  const factsByAttr = {};
  const pendingByAttr = {};
  for (const d of factDocs) {
    const { facts, pendingAttrs } = extractFacts(d.text, { correction: d.correction });
    d.facts = facts;
    d.pending = new Set(pendingAttrs);
    for (const [attr, value] of Object.entries(facts)) (factsByAttr[attr] ||= []).push({ doc: d, value });
    for (const attr of pendingAttrs) (pendingByAttr[attr] ||= []).push(d);
  }
  trace.facts = Object.fromEntries(Object.entries(factsByAttr).map(([k, v]) => [k, v.map((x) => ({ id: x.doc.id, value: x.value, authority: x.doc.authority }))]));

  const results = [];
  for (const crit of criteria.values()) {
    const cands = (factsByAttr[crit.attr] || []).filter((c) => c.doc.authority > 0);
    const pend = (pendingByAttr[crit.attr] || []).filter((d) => d.authority > 0);
    if (!cands.length) {
      results.push({ crit, status: 'missing', gap: pend.map((d) => d.id) });
      continue;
    }
    // tournament: keep the strongest records; ties that disagree are conflicts
    let top = [cands[0]];
    for (const c of cands.slice(1)) {
      const r = beats(c.doc, top[0].doc);
      if (r === true) top = [c];
      else if (r === null) top.push(c);
    }
    // a pending notice that is newer than the best value makes it unknown
    const newestTop = Math.max(...top.map((t) => t.doc.date ?? -Infinity));
    const pendNewer = pend.filter((p) => !top.some((t) => t.doc.id === p.id) && p.authority >= top[0].doc.authority && p.date !== null && p.date > newestTop && !top[0].doc.correction);
    if (top.every((t) => t.doc.pending.has(crit.attr) && !t.doc.correction)) {
      results.push({ crit, status: 'missing', gap: top.map((t) => t.doc.id) });
      continue;
    }
    if (pendNewer.length) {
      results.push({ crit, status: 'missing', gap: pendNewer.map((d) => d.id) });
      continue;
    }
    const outcomes = top.map((t) => check(crit, t.value));
    if (top.length > 1 && new Set(outcomes).size > 1) {
      results.push({ crit, status: 'conflict', docs: top.map((t) => t.doc.id) });
      continue;
    }
    const pass = outcomes[0];
    // cite the record whose value decides it; prefer the official correction / earliest index
    const chosen = top.find((t) => check(crit, t.value) === pass);
    results.push({ crit, status: pass ? 'pass' : 'fail', doc: chosen.doc.id, value: chosen.value });
  }
  trace.results = results.map((r) => ({ attr: r.crit.attr, status: r.status, doc: r.doc, docs: r.docs, gap: r.gap, value: r.value }));

  if (!criteria.size) {
    trace.notes.push('The final policy was found but no criteria could be read from it.');
    return finish(req, 'insufficient_info', [base.id], trace);
  }

  const fail = results.find((r) => r.status === 'fail');
  if (fail) return finish(req, 'ineligible', [fail.crit.src, fail.doc], trace);

  const conflicts = results.filter((r) => r.status === 'conflict');
  const missing = results.filter((r) => r.status === 'missing');
  if (conflicts.length || missing.length) {
    const ev = [base.id];
    for (const r of conflicts) ev.push(r.crit.src, ...r.docs);
    for (const r of missing) ev.push(r.crit.src, ...r.gap);
    return finish(req, 'insufficient_info', ev, trace);
  }

  const ev = [];
  for (const r of results) ev.push(r.crit.src);
  for (const r of results) ev.push(r.doc);
  return finish(req, 'eligible', ev, trace);
}

function fallbackEvidence(docs) {
  const f = docs.find((d) => d.kind === 'fact') || docs[0];
  return f ? [f.id] : [];
}

function finish(req, decision, evidence, trace) {
  const valid = new Set(req.documents.map((d) => d.id));
  const ev = [];
  for (const id of evidence) if (id && valid.has(id) && !ev.includes(id)) ev.push(id);
  if (!ev.length && req.documents.length) ev.push(req.documents[0].id);
  return {
    case_id: req.case_id,
    decision,
    evidence: ev.slice(0, MAX_EVIDENCE),
    trace,
  };
}

export { escapeRe, tokens };
