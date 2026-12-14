# PO review

One-screen purchase order review against an approved quote (SKU A100, quantity 10, unit price ₹1,300).

## Run

```
npm install
cp .env.example .env.local   # add your Gemini key
npm run dev
npm test
```

## Environment

| Name | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Gemini API key. Read only in `src/app/api/draft-followup/route.ts`. |
| `GEMINI_MODEL` | Optional. Defaults to `gemini-2.5-flash`. |

## Layout

| Path | Contents |
| --- | --- |
| `src/components` | Review UI |
| `src/app/api/draft-followup` | Server-side LLM endpoint |
| `src/logic/versions.ts` | Delivery, stale approval check, version diff |
| `src/logic/rules.ts` | Rule A and Rule B |
| `src/logic/evaluate.ts` | Scoring against verified outcomes |
| `data/` | Quote and PO fixtures, verified outcomes |

## Version handling

Orders are stored by PO id with a map of versions and a `current` pointer.

- A delivery for a version already held is ignored, so replays change nothing.
- A delivery older than `current` is kept as history and never becomes current.
- Approve carries the version on screen and succeeds only if it equals `current`. Otherwise it is blocked and the field changes are returned.

## Rules

- Rule A: SKU, quantity and unit price equal the quote.
- Rule B: Rule A and source is Digital. Scans always go to review.

Results on PO-001 to PO-008 (v1):

| Rule | Auto-clears / total | Incorrect / auto-clears | Scan auto-clears / total | Scan incorrect / auto-clears |
| --- | --- | --- | --- | --- |
| A | 4/8 | 1/4 (PO-006) | 3/4 | 1/3 |
| B | 1/8 | 0/1 | 0/4 | N/A |

Rule B is used in the queue. A price confidence threshold was not used: PO-006 is a 0.98 scan with a wrong price, and PO-007 is a correct clear at 0.62. Rule B clears less (1 of 8), which is the cost of not clearing scans.

Verified outcomes live in `data/verified-outcomes.json`, are read only in `evaluate.ts`, and are not part of the `PurchaseOrder` type, so rules and the LLM prompt cannot see them.

## Draft follow-up

`POST /api/draft-followup` takes a PO, rebuilds the quote from `data/quote.json`, rejects orders the active rule would clear, and calls Gemini with a 15 second timeout. Scans below 0.80 price confidence are flagged `lowConfidenceScan`, and the prompt requires the note to say to check the original before contacting the buyer. Any failure returns an error status and the UI shows "Draft unavailable" while the review keeps working.

## Deploy on Vercel

1. Import the repo (framework preset: Next.js).
2. Add `GEMINI_API_KEY` under Settings, Environment Variables. Mark it Sensitive. Add `GEMINI_MODEL` if you want a different model.
3. Settings, Deployment Protection: set Vercel Authentication to Disabled for Production so reviewers do not hit a sign-in.
4. Deploy, then test Draft follow-up on the production URL.
