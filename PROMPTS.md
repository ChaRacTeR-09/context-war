# PROMPTS.md: AI-usage log

This file records how AI was used to build Context War: the prompts, the design decisions, how each change was tested, and what broke and was fixed. It is kept up to date as the work goes on.

- **AI tool:** Claude (Anthropic), working as a coding agent with a shell, the file system and git.
- **Human role:** chose the problem, set the constraints, reviewed results, created the GitHub repo and the Vercel project.
- **Data:** every case below is fictional.

---

## 1. Kick-off prompt

> Build the Context War entry. The API is `POST /api/context-war`. It gets a `case_id`, a `question` and about 30 short `documents` (`id`, `text`) for a fictional campus placement office, and must return `{ case_id, decision, evidence }`, where `decision` is `eligible`, `ineligible` or `insufficient_info` and `evidence` is 1 to 5 distinct document IDs from the request. A final policy replaces its draft and an official correction replaces the earlier record. A proven disqualifier is enough to rule a student out; otherwise missing evidence or equally authoritative conflicts are `insufficient_info`. Cite the smallest proving set. Deploy on Vercel with no sign-in, keep keys out of the repo, use fictional data only, and keep a PROMPTS.md.

## 2. Design prompt and decision

> Before writing code, read the scoring rules and pick an approach. Judges send up to 100 requests with a 30-second limit, and evidence is scored as 120 × matching IDs ÷ (sent + expected). Decide between an LLM call and a rules engine.

**Decision:** a deterministic, explainable rules engine in plain Node.js with no dependencies.

- Same input always gives the same output, so the judges' runs are stable.
- Answers in milliseconds, with no timeouts and no API cost during the test week.
- Every decision has a trace (`?debug=1`), which makes testing and fixing fast.
- The scoring rewards *minimal* evidence, which is easier to control in code than in a prompt.

The trade-off is wording coverage, so most of the testing below is about paraphrases.

## 3. Build prompts

**Engine**

> Write `lib/engine.js`. Classify each document as policy or student fact; detect draft vs final, official vs unofficial (seniors, WhatsApp, forums, self-declared forms), corrections, dates, and which document IDs a record overrides. Pick the controlling final policy for the company in the question, parse its criteria (CGPA, active backlogs, Class 10/12, attendance, gap, branch, batch, existing offer, disciplinary action, registration), then pick the most authoritative fact per criterion. Fail → `ineligible` with policy + that one record. Missing or conflicting → `insufficient_info`. All met → `eligible` with policy + one record per criterion. Never return more than 5 IDs or an ID that was not sent.

**API**

> Write a Vercel function at `api/context-war.js`: POST returns the decision, GET returns usage, OPTIONS handles CORS. Parse the body defensively. If the engine throws, still return a valid `insufficient_info` answer. Add `?debug=1` for the trace and a short `reasoning` sentence.

**Tester page**

> Write `public/index.html`: paste a case, run it against the live API, show the decision, the cited IDs, the reasoning, and every document with cited ones highlighted and overridden ones struck out. Include four built-in examples.

## 4. Tests

> Write fictional test cases that each target one rule, plus one 30-document case full of distractors. Score every result with the published formula.

`npm test` runs them with Node's built-in test runner. Each test checks that the response is valid (1 to 5 distinct, known IDs), that the decision is right, and that the evidence set matches exactly.

| Group | What it checks |
|---|---|
| Sample CW-001 | final beats draft, senior's message ignored → `eligible` D1 D3 D5 |
| Corrections | correction raises CGPA (reverses to eligible); correction adds a backlog (reverses to ineligible); "corrected from X to Y" |
| Misleading messages | group-chat claim, self-declared form, classmate rumour |
| Gaps | missing record → policy alone; "result pending" notice cited; provisional CGPA with result pending |
| Conflicts | exam cell vs registrar disagree → policy + both |
| Policy versions | superseded 2025 policy, "supersedes D1" revised policy, draft-only, corrigendum that changes one cut-off |
| Other criteria | branch, batch, Class 12 %, one-offer rule, revoked offer, cleared backlog |
| Robustness | 30 documents with other students, other companies and noise; empty and malformed input |
| Paraphrases | colon lists, `>=` symbols, "below 7 are not eligible", "Backlog status: Nil", other question shapes |

## 5. What broke and how it was fixed

Each row is a real failure found by the tests, in order.

| # | Symptom | Cause | Fix |
|---|---|---|---|
| 1 | Sample case returned `insufficient_info` | `CGPA 7.2` was treated as part of a date (`7.2` looked like `d.m`) | Only treat a number as a date part when it has the full `d.m.yyyy` shape |
| 2 | Superseded-policy case read the cut-off as 5 | "approved **05** Nov 2026: CGPA of at least 7.5" picked the day of the month | Remove dates before reading numbers, and take the number nearest after the keyword |
| 3 | Branch restriction ignored | "open **only** to CSE and IT" was not matched | Accept "open only to", "only open to", "eligible branches" |
| 4 | A newer semester grade card lost to the older one | "semester 6, issued **10** Jun 2026" gave CGPA 10 | Skip dates and ordinals, and prefer numbers within a few words after "CGPA" |
| 5 | Risk: "The exam cell record **says** Asha has no backlogs" would be read as hearsay | "says" was in the unofficial list | Split hearsay words into strong (senior, rumour, WhatsApp, self-declared) and weak (says, told, message); weak ones only count when no official source is named |
| 6 | Risk: another student's transcript with "CGPA 6.2" could be mistaken for a policy | Any number next to "CGPA" looked like a criterion | A document is a policy only if it also uses policy or threshold language |
| 7 | "Backlog status for Asha Rao: Nil" not read | Words between "backlog" and the value | Allow a short gap before `: Nil` / `: 0` / `: 2` |
| 8 | "the Orbit Labs offer to Asha Rao was revoked" not read | Words between "offer" and "revoked" | Allow a short gap; treat revoked, withdrawn and rescinded offers as no offer |
| 9 | Provisional CGPA with "result pending" was called eligible | The pending note was ignored when the same record had a number | If the strongest record for a fact is itself marked pending, the fact is unknown |

| 10 | Design review: two official records with different dates were resolved as "newer wins" | That turns a real conflict into a guess whenever records carry dates | Re-read the brief: only an *official correction* replaces an earlier record. Now dates only order two corrections; plain records that disagree are a conflict. Added a dated-conflict test |

| 11 | "eligible for Nexa's drive" did not match any policy | The possessive `'s` stayed in the company name | Strip `'s`; if no "X drive" phrase, take the first capitalised word that is not the student |
| 12 | Records that name the student only by roll number were skipped | The question gave only a name | When a record gives both name and roll number, use the roll number to find the student's other records |

After these fixes all 29 tests pass (28 fictional cases plus a malformed-input test).

## 6. Still open / known limits

- Wording far outside the patterns above (for example a brand-new criterion type) falls back to `insufficient_info` rather than guessing.
- A newer record that does not call itself a correction or update ("updated CGPA", "revised", "corrigendum") is treated as equal to the older one, so a disagreement becomes `insufficient_info`.

## 7. Deploy and live test

> Deploy the repo to Vercel as a project with no framework and no build step, production branch `main`, public with no sign-in. Then test the live endpoint, not just the local one.

- Vercel project `context-war`, production domain https://context-war-six.vercel.app, auto-deploys every push to `main`.
- Deployment protection is off, so judges' requests need no sign-in.
- `GET /api/context-war` returned the usage JSON with CORS headers (200).
- In a browser with no Vercel session, the tester page sent the sample case to the live `POST /api/context-war` and got `eligible` with `D1, D3, D5` in about 170 ms.

> Add a "Run all test cases" button to the live page that loads every fictional case, sends it to the live API and scores it with the published formula.

Added `public/test-cases.json` (generated by `scripts/export-cases.js`, with a test that keeps it in sync) and the suite panel on the page. **Live run on 20 Dec 2026 (commit `e460d77`):** all 28 fictional cases returned the expected decision and evidence on the deployed API, average score 100 / 100, 61 to 128 ms per request in the browser, well inside the 30-second limit.

## 8. Page polish

> Polish the live page for judges: a clear header, a plain explanation of the rules, a sample request and response, and keep the tester and the "Run all test cases" button. Do not touch the API code. Build it on a branch and check the Vercel preview before it goes to production.

- New page sections: hero with the problem question, "How it decides" (four steps and four rules), a citation table, an API reference with a worked example and a curl command, the tester, and the test suite.
- The tester now labels every record with the role it played (controlling policy, overridden, CGPA met, backlogs conflict, cited), using the existing `?debug=1` trace, so the decision explains itself.
- Checked on the branch preview: the hero sat flush left because a section rule overrode the container padding, and the API code blocks pushed the two-column layout wider than the card. Fixed both, and added an anchor offset so the sticky nav does not cover section headings.
- `git diff main -- lib api` was empty, so the API and its scores are unchanged; all 30 local tests still pass.

