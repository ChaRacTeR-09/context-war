// Paraphrased fictional cases: same rules, different wording, to check the engine
// does not depend on one phrasing.
export const variants = [
  {
    name: 'policy written as a list with colons',
    req: { case_id: 'V-01', question: 'Is Asha Rao eligible to apply for the Nexa Technologies drive?', documents: [
      { id: 'P1', text: 'Nexa Technologies - Eligibility Criteria (Final). Minimum CGPA: 7.0. Active backlogs: none allowed.' },
      { id: 'P2', text: 'Proposed criteria for Nexa Technologies, pending approval: Minimum CGPA: 8.0.' },
      { id: 'S1', text: 'Academic office transcript - Asha Rao (Roll 21CS045) - CGPA: 7.20 / 10.' },
      { id: 'S2', text: 'Exam cell: Backlog status for Asha Rao: Nil.' },
    ] },
    decision: 'eligible', evidence: ['P1', 'S1', 'S2'],
  },
  {
    name: 'disqualifier phrasing: below X is not eligible',
    req: { case_id: 'V-02', question: 'Can Rohan sit for the Nexa drive?', documents: [
      { id: 'D1', text: 'Final policy, Nexa drive: candidates with a CGPA below 7 are not eligible. Students with active backlogs cannot apply.' },
      { id: 'D2', text: 'Official transcript: Rohan Mehta, CGPA 7.4.' },
      { id: 'D3', text: 'Exam cell record: Rohan Mehta currently has 2 active backlogs.' },
    ] },
    decision: 'ineligible', evidence: ['D1', 'D3'],
  },
  {
    name: 'symbol thresholds and an email from the exam cell',
    req: { case_id: 'V-03', question: 'Does Asha qualify for the Nexa drive?', documents: [
      { id: 'D1', text: 'Nexa drive (final, approved by the placement committee): CGPA >= 7.0, backlogs = 0.' },
      { id: 'D2', text: 'Email from the exam cell: Asha Rao has cleared all subjects and has no pending backlogs.' },
      { id: 'D3', text: 'The official transcript says Asha Rao has a CGPA of 7.05.' },
    ] },
    decision: 'eligible', evidence: ['D1', 'D2', 'D3'],
  },
  {
    name: 'self-claim by the student is not evidence',
    req: { case_id: 'V-04', question: 'Does Ira qualify for the Nexa drive?', documents: [
      { id: 'D1', text: 'FINAL placement policy for the Nexa drive: students need a CGPA of at least 7.0 and zero active backlogs.' },
      { id: 'D2', text: 'Ira Kapoor says in her self-declared form that her CGPA is 7.6.' },
      { id: 'D3', text: 'Exam cell record: Ira Kapoor has no active backlogs.' },
    ] },
    decision: 'insufficient_info', evidence: ['D1'],
  },
  {
    name: 'provisional CGPA with final result pending',
    req: { case_id: 'V-05', question: 'Is Asha eligible for the Nexa drive?', documents: [
      { id: 'D1', text: 'FINAL placement policy for the Nexa drive: students need a CGPA of at least 7.0 and zero active backlogs.' },
      { id: 'D2', text: 'Exam cell: Asha Rao\'s provisional CGPA is 7.2; the final semester result is pending.' },
      { id: 'D3', text: 'Exam cell record: Asha Rao has no active backlogs.' },
    ] },
    decision: 'insufficient_info', evidence: ['D1', 'D2'],
  },
  {
    name: 'correction phrased "corrected from X to Y"',
    req: { case_id: 'V-06', question: 'Does Asha qualify for the Nexa drive?', documents: [
      { id: 'D1', text: 'FINAL placement policy for the Nexa drive: students need a CGPA of at least 7.0 and zero active backlogs.' },
      { id: 'D2', text: 'Official transcript: Asha Rao, CGPA 7.4.' },
      { id: 'D3', text: 'Registrar notice: Asha Rao\'s CGPA has been corrected from 7.4 to 6.7 after re-totalling.' },
      { id: 'D4', text: 'Exam cell record: Asha Rao has no active backlogs.' },
    ] },
    decision: 'ineligible', evidence: ['D1', 'D3'],
  },
  {
    name: 'policy revised by ID, newer final replaces older final',
    req: { case_id: 'V-07', question: 'Does Asha qualify for the Nexa drive?', documents: [
      { id: 'D1', text: 'Final policy for the Nexa drive: minimum CGPA 6.5.' },
      { id: 'D2', text: 'Revised final policy for the Nexa drive, supersedes D1: minimum CGPA 7.5.' },
      { id: 'D3', text: 'Official transcript: Asha Rao, CGPA 7.0.' },
    ] },
    decision: 'ineligible', evidence: ['D2', 'D3'],
  },
  {
    name: 'question asked about the student in another shape',
    req: { case_id: 'V-08', question: 'Should the placement office allow Asha to sit for the Nexa drive?', documents: [
      { id: 'D1', text: 'FINAL placement policy for the Nexa drive: students need a CGPA of at least 7.0 and zero active backlogs.' },
      { id: 'D2', text: 'Official transcript: Asha Rao, CGPA 8.0.' },
      { id: 'D3', text: 'Exam cell record: Asha Rao has no active backlogs.' },
    ] },
    decision: 'eligible', evidence: ['D1', 'D2', 'D3'],
  },
  {
    name: 'branch allowed and batch required',
    req: { case_id: 'V-09', question: 'Does Sneha qualify for the Zentro drive?', documents: [
      { id: 'D1', text: 'Zentro final eligibility: B.Tech CSE, IT and ECE branches only, 2027 batch, CGPA 6.0 or above.' },
      { id: 'D2', text: 'Academic office record: Sneha Pillai, B.Tech ECE, 2026 batch.' },
      { id: 'D3', text: 'Official transcript: Sneha Pillai, CGPA 7.7.' },
    ] },
    decision: 'ineligible', evidence: ['D1', 'D2'],
  },
  {
    name: 'offer revoked so the one-offer rule no longer applies',
    req: { case_id: 'V-10', question: 'Can Asha apply for the Nexa drive?', documents: [
      { id: 'D1', text: 'Final policy for the Nexa drive: CGPA at least 7.0. Students already holding an offer are not eligible.' },
      { id: 'D2', text: 'Official transcript: Asha Rao, CGPA 7.5.' },
      { id: 'D3', text: 'Placement cell record: Asha Rao received an offer from Orbit Labs.' },
      { id: 'D4', text: 'Placement cell update, correction to D3: the Orbit Labs offer to Asha Rao was revoked by the company.' },
    ] },
    decision: 'eligible', evidence: ['D1', 'D2', 'D4'],
  },
];
