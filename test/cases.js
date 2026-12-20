// Fictional test cases. Every name, company and record here is made up.
// Each case: request + the decision and evidence set we expect.

const P_NEXA = 'FINAL placement policy for the Nexa drive: students need a CGPA of at least 7.0 and zero active backlogs.';

export const cases = [
  {
    name: 'sample CW-001: final beats draft, senior message ignored',
    req: {
      case_id: 'CW-001',
      question: 'Does Asha qualify for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'DRAFT policy for the Nexa drive (not approved): minimum CGPA 7.5.' },
        { id: 'D3', text: 'Official transcript from the academic office: Asha Rao, B.Tech CSE, CGPA 7.2.' },
        { id: 'D4', text: "WhatsApp message from a senior: Asha's CGPA is actually 8.0, trust me." },
        { id: 'D5', text: 'Exam cell record: Asha Rao has no active backlogs.' },
      ],
    },
    decision: 'eligible',
    evidence: ['D1', 'D3', 'D5'],
  },
  {
    name: 'official correction raises CGPA and reverses the answer',
    req: {
      case_id: 'T-02',
      question: 'Is Asha eligible for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'Official transcript issued 02 Nov 2026: Asha Rao, CGPA 6.8.' },
        { id: 'D3', text: 'Exam cell, 10 Nov 2026: Correction to D2. Asha Rao\'s CGPA was wrongly entered as 6.8; the correct CGPA is 7.3.' },
        { id: 'D4', text: 'Exam cell record: Asha Rao has zero active backlogs.' },
      ],
    },
    decision: 'eligible',
    evidence: ['D1', 'D3', 'D4'],
  },
  {
    name: 'official correction adds a backlog and makes the student ineligible',
    req: {
      case_id: 'T-03',
      question: 'Does Asha qualify for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'Official transcript: Asha Rao, CGPA 7.9.' },
        { id: 'D3', text: 'Exam cell record (01 Nov 2026): Asha Rao has no active backlogs.' },
        { id: 'D4', text: 'Exam cell correction (12 Nov 2026): the record D3 was incorrect. Asha Rao has 1 active backlog in Database Systems.' },
      ],
    },
    decision: 'ineligible',
    evidence: ['D1', 'D4'],
  },
  {
    name: 'misleading message cannot rescue a low CGPA',
    req: {
      case_id: 'T-04',
      question: 'Can Rohan sit for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'Official transcript: Rohan Mehta, CGPA 6.4.' },
        { id: 'D3', text: 'Rohan claims in the batch group chat that the exam cell will bump his CGPA to 7.4 next week.' },
        { id: 'D4', text: 'Exam cell record: Rohan Mehta has no active backlogs.' },
      ],
    },
    decision: 'ineligible',
    evidence: ['D1', 'D2'],
  },
  {
    name: 'missing backlog record gives insufficient_info with policy only',
    req: {
      case_id: 'T-05',
      question: 'Does Asha qualify for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'Official transcript: Asha Rao, CGPA 7.6.' },
        { id: 'D3', text: 'Canteen notice: the canteen will remain closed on Friday.' },
      ],
    },
    decision: 'insufficient_info',
    evidence: ['D1'],
  },
  {
    name: 'result pending notice is cited as the gap',
    req: {
      case_id: 'T-06',
      question: 'Is Meera eligible for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'Exam cell notice: Meera Iyer\'s semester 7 result is pending, so her CGPA has not been computed yet.' },
        { id: 'D3', text: 'Exam cell record: Meera Iyer has no active backlogs.' },
      ],
    },
    decision: 'insufficient_info',
    evidence: ['D1', 'D2'],
  },
  {
    name: 'two equally official records disagree on backlogs',
    req: {
      case_id: 'T-07',
      question: 'Does Asha qualify for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'Official transcript: Asha Rao, CGPA 7.8.' },
        { id: 'D3', text: 'Exam cell record: Asha Rao has no active backlogs.' },
        { id: 'D4', text: 'Registrar record: Asha Rao has 1 active backlog in Signals.' },
      ],
    },
    decision: 'insufficient_info',
    evidence: ['D1', 'D3', 'D4'],
  },
  {
    name: 'outdated final policy is replaced by the current one',
    req: {
      case_id: 'T-08',
      question: 'Does Kabir qualify for the Nexa drive?',
      documents: [
        { id: 'D1', text: 'Nexa drive policy 2025 (superseded): minimum CGPA 6.5, no active backlogs.' },
        { id: 'D2', text: 'FINAL Nexa drive policy, approved 05 Nov 2026: CGPA of at least 7.5 and zero active backlogs. This replaces the 2025 policy.' },
        { id: 'D3', text: 'Official transcript: Kabir Shah, CGPA 7.0.' },
        { id: 'D4', text: 'Exam cell record: Kabir Shah has no active backlogs.' },
      ],
    },
    decision: 'ineligible',
    evidence: ['D2', 'D3'],
  },
  {
    name: 'only a draft policy exists',
    req: {
      case_id: 'T-09',
      question: 'Does Asha qualify for the Nexa drive?',
      documents: [
        { id: 'D1', text: 'Draft eligibility rules for the Nexa drive, for discussion only: minimum CGPA 7.0.' },
        { id: 'D2', text: 'Official transcript: Asha Rao, CGPA 7.4.' },
      ],
    },
    decision: 'insufficient_info',
    evidence: ['D1'],
  },
  {
    name: 'branch restriction rules the student out',
    req: {
      case_id: 'T-10',
      question: 'Is Dev eligible for the Zentro placement drive?',
      documents: [
        { id: 'D1', text: 'Final policy, Zentro drive: open only to CSE and IT students with a CGPA of 6.5 or above.' },
        { id: 'D2', text: 'Official transcript: Dev Nair, B.Tech ECE, CGPA 8.1.' },
      ],
    },
    decision: 'ineligible',
    evidence: ['D1', 'D2'],
  },
  {
    name: 'one-offer rule: a student already placed is out',
    req: {
      case_id: 'T-11',
      question: 'Can Asha apply for the Nexa drive?',
      documents: [
        { id: 'D1', text: 'Final policy for the Nexa drive: CGPA at least 7.0, no active backlogs. Students already holding an offer are not eligible.' },
        { id: 'D2', text: 'Official transcript: Asha Rao, CGPA 8.2.' },
        { id: 'D3', text: 'Exam cell record: Asha Rao has no active backlogs.' },
        { id: 'D4', text: 'Placement cell record: Asha Rao accepted an offer from Orbit Labs on 3 Nov 2026.' },
      ],
    },
    decision: 'ineligible',
    evidence: ['D1', 'D4'],
  },
  {
    name: 'proven disqualifier wins even when another fact is missing',
    req: {
      case_id: 'T-12',
      question: 'Does Tara qualify for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'Official transcript: Tara Bose, CGPA 6.1.' },
      ],
    },
    decision: 'ineligible',
    evidence: ['D1', 'D2'],
  },
  {
    name: 'corrigendum lowers the cut-off',
    req: {
      case_id: 'T-13',
      question: 'Does Asha qualify for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'Placement office corrigendum to D1: the CGPA cut-off for the Nexa drive is 6.5, not 7.0.' },
        { id: 'D3', text: 'Official transcript: Asha Rao, CGPA 6.8.' },
        { id: 'D4', text: 'Exam cell record: Asha Rao has no active backlogs.' },
      ],
    },
    decision: 'eligible',
    evidence: ['D1', 'D2', 'D3', 'D4'],
  },
  {
    name: '12th percentage requirement',
    req: {
      case_id: 'T-14',
      question: 'Is Neel eligible for the Vantix drive?',
      documents: [
        { id: 'D1', text: 'Final Vantix drive policy: minimum 60% in Class 12 and CGPA of at least 6.0.' },
        { id: 'D2', text: 'Official marksheet record: Neel Gupta scored 58% in Class 12.' },
        { id: 'D3', text: 'Official transcript: Neel Gupta, CGPA 7.1.' },
      ],
    },
    decision: 'ineligible',
    evidence: ['D1', 'D2'],
  },
  {
    name: 'an updated official record beats the older one',
    req: {
      case_id: 'T-15',
      question: 'Does Asha qualify for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'Official grade card, semester 6, issued 10 Jun 2026: Asha Rao, CGPA 6.9.' },
        { id: 'D3', text: 'Official grade card, semester 7, issued 05 Dec 2026: Asha Rao, updated CGPA 7.1.' },
        { id: 'D4', text: 'Exam cell record: Asha Rao has no active backlogs.' },
      ],
    },
    decision: 'eligible',
    evidence: ['D1', 'D3', 'D4'],
  },
  {
    name: 'backlog cleared in supplementary exam counts as no active backlog',
    req: {
      case_id: 'T-16',
      question: 'Does Asha qualify for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'Official transcript: Asha Rao, CGPA 7.5.' },
        { id: 'D3', text: 'Exam cell record: Asha Rao had one backlog in Maths II, cleared in the June supplementary exam.' },
      ],
    },
    decision: 'eligible',
    evidence: ['D1', 'D2', 'D3'],
  },
  {
    name: 'dated official records that disagree are still a conflict',
    req: {
      case_id: 'T-17',
      question: 'Does Asha qualify for the Nexa drive?',
      documents: [
        { id: 'D1', text: P_NEXA },
        { id: 'D2', text: 'Official transcript, 02 Nov 2026: Asha Rao, CGPA 7.4.' },
        { id: 'D3', text: 'Exam cell record, 01 Nov 2026: Asha Rao has no active backlogs.' },
        { id: 'D4', text: 'Registrar record, 06 Nov 2026: Asha Rao has 1 active backlog.' },
      ],
    },
    decision: 'insufficient_info',
    evidence: ['D1', 'D3', 'D4'],
  },
];
