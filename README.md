# Context War

**Which five records, or fewer, prove whether a student qualifies?**

An explainable eligibility engine for a fictional campus placement office, built for the Klymb Vibe Code hackathon. It reads a question and about 30 short records (policies, transcripts, exam cell records, corrections, rumours) and answers `eligible`, `ineligible` or `insufficient_info`, citing at most five record IDs.

- **Live demo + tester:** https://context-war-six.vercel.app
- **API:** `POST https://context-war-six.vercel.app/api/context-war` (no sign-in)
- **Deployed commit:** the latest commit on `main`; Vercel deploys every push to `main` to production
- **AI-usage log:** [PROMPTS.md](PROMPTS.md)

## API

### Request

```http
POST /api/context-war
Content-Type: application/json
```

```json
{
  "case_id": "CW-001",
  "question": "Does Asha qualify for the Nexa drive?",
  "documents": [
    { "id": "D1", "text": "FINAL placement policy for the Nexa drive: students need a CGPA of at least 7.0 and zero active backlogs." },
    { "id": "D2", "text": "DRAFT policy for the Nexa drive (not approved): minimum CGPA 7.5." },
    { "id": "D3", "text": "Official transcript from the academic office: Asha Rao, B.Tech CSE, CGPA 7.2." },
    { "id": "D4", "text": "WhatsApp message from a senior: Asha's CGPA is actually 8.0, trust me." },
    { "id": "D5", "text": "Exam cell record: Asha Rao has no active backlogs." }
  ]
}
```

### Response

```json
{
  "case_id": "CW-001",
  "decision": "eligible",
  "evidence": ["D1", "D3", "D5"],
  "reasoning": "Controlling policy: D1. CGPA >= 7: met (D3). active backlogs <= 0: met (D5)."
}
```

| Field | Meaning |
|---|---|
| `case_id` | Echoed from the request. |
| `decision` | `eligible`, `ineligible` or `insufficient_info`. |
| `evidence` | 1 to 5 distinct document IDs, exactly as sent. |
| `reasoning` | Short plain-English explanation (not scored). |

Add `?debug=1` to get the full reasoning trace (how each document was classified, the criteria read from the policy, and the fact chosen for each criterion). `GET /api/context-war` returns a usage summary.

```bash
curl -s -X POST "https://context-war-six.vercel.app/api/context-war" \
  -H "Content-Type: application/json" \
  -d @examples/cw-001.json
```

## How it decides

The engine is deterministic: no model calls, no API keys, the same case always gets the same answer, and it answers in a few milliseconds (well inside the 30-second limit).

1. **Read the question.** Find the student (name or roll number) and the company or drive.
2. **Classify every document.** Policy or student fact; draft or final; official, neutral or unofficial (rumours, seniors, group chats, self-declared forms); correction or not; date; which other document IDs it overrides.
3. **Pick the controlling policy.**
   - A final policy beats a draft. If only a draft exists, there are no binding criteria, so the answer is `insufficient_info`.
   - Superseded, outdated or withdrawn policies are dropped; a revised final policy replaces an older one (explicit "supersedes D1", or the newer date).
   - A corrigendum or addendum changes only the criterion it names.
   - Policies for other companies are ignored; general placement-cell rules (for example the one-offer rule) still apply.
4. **Read the criteria.** CGPA, active backlogs, Class 10 and 12 scores, attendance, education gap, branch, batch, existing offer, disciplinary action, registration and its deadline. Phrasings such as "at least 7.0", "CGPA >= 7", "below 7 are not eligible" and "no backlogs allowed" are all understood.
5. **Choose the fact for each criterion.**
   - An official correction replaces the record it corrects ("Correction to D3", "corrected from 6.8 to 7.3").
   - Unofficial claims never count.
   - Official beats neutral; final beats provisional. Only a correction or update replaces an earlier record; two corrections are ordered by date.
   - Equally authoritative records that disagree in a way that changes the outcome are a **conflict**.
   - A "result pending" notice marks the fact as unknown.
6. **Decide and cite the smallest proving set.**

| Outcome | Rule | Evidence |
|---|---|---|
| `ineligible` | Any requirement proven not met (one is enough, even if other facts are missing) | policy + the one record that proves the disqualifier |
| `insufficient_info` (gap) | A requirement has no authoritative record | policy + the record showing the gap (e.g. "result pending"), or the policy alone |
| `insufficient_info` (conflict) | Equally authoritative records disagree | policy + both conflicting records |
| `eligible` | Every requirement proven met | policy + one record per requirement |

The response is always valid: IDs are de-duplicated, checked against the request and capped at five, and an internal error still returns a well-formed `insufficient_info` answer.

## Project layout

```
api/context-war.js     Vercel serverless function (POST/GET/OPTIONS, CORS)
lib/engine.js          the decision engine
lib/text.js            text helpers (dates, clauses, number words)
lib/explain.js         turns the trace into the "reasoning" sentence
lib/handle.js          shared request handling with a safe fallback
public/index.html      live tester page
scripts/local-server.js  local dev server (same handler)
test/                  28 fictional cases + an input-safety test (node --test)
examples/cw-001.json   the sample case from the brief
```

## Run locally

Node 18 or newer, no dependencies.

```bash
npm test            # runs all fictional test cases
npm run dev         # http://localhost:3000
node scripts/live-check.js https://context-war-six.vercel.app   # score every case against the live API
```

The live page also has a **Run all test cases** button that runs the whole suite against the deployed API and shows the score per case.

## Deploy

Import the repo on Vercel with the "Other" framework preset and no build command. Vercel serves `public/` and turns `api/context-war.js` into the endpoint. No environment variables are needed.

## Data and disclosure

- All names, companies and records in this repo are fictional.
- No API keys, secrets or personal data are used or stored.
- Nothing was pre-built: all code was written during the hackathon with AI assistance (see [PROMPTS.md](PROMPTS.md)).
