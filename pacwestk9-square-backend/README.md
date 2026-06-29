# PacWestK9 — Square card-on-file backend

Two tiny serverless functions that make the boarding form's "save card now, charge at drop-off" work:

- **`/api/save-card`** — the form calls this when a customer books. It creates a Square customer and stores their card on file (no charge, just Square's $0 verification). Returns `{ customerId, cardId }`.
- **`/api/charge-card`** — you call this at drop-off to charge the saved card for the boarding total. Protected by a secret so only you can trigger it.

No card number ever touches this server — only Square's single-use token does. No npm packages to install; it uses Node's built-in `fetch` and `crypto`.

---

## What you need first
- A **Square account** and an app in the [Square Developer Dashboard](https://developer.squareup.com/apps).
- From that app's **Credentials** page: your **Access Token**. There's a separate one for **Sandbox** (testing) and **Production** (live). Start with Sandbox.
- A free [Vercel](https://vercel.com) account.

---

## Deploy to Vercel (about 5 minutes)

### Option A — drag-and-drop with the Vercel CLI (no GitHub needed)
1. Install Node.js (18 or newer) if you don't have it.
2. In a terminal, from inside this folder, run:
   ```
   npm i -g vercel
   vercel
   ```
3. Answer the prompts (accept the defaults; it's a new project). Vercel gives you a live URL like `https://pacwestk9-square-backend.vercel.app`.

### Option B — GitHub import (nice for ongoing edits)
1. Push this folder to a new GitHub repo.
2. In Vercel: **Add New → Project → Import** that repo. Deploy.

Either way, your two endpoints become:
- `https://YOUR-PROJECT.vercel.app/api/save-card`
- `https://YOUR-PROJECT.vercel.app/api/charge-card`

---

## Set the environment variables
In Vercel: **Project → Settings → Environment Variables**. Add these (see `.env.example`):

| Variable | Value |
|---|---|
| `SQUARE_ACCESS_TOKEN` | Your Square **Sandbox** token (switch to Production later) |
| `SQUARE_ENV` | `sandbox` now, `production` when live |
| `ALLOWED_ORIGIN` | `*` while testing; your real site URL when live (e.g. `https://www.pacwestk9.com`) |
| `CHARGE_SECRET` | Any long random string you make up |

**Redeploy** after adding variables (Vercel → Deployments → Redeploy) so they take effect.

---

## Connect it to the form
Open the boarding form's CONFIG block and paste your save-card URL:
```js
saveCardEndpoint: "https://YOUR-PROJECT.vercel.app/api/save-card",
```
That's the last value the form needs. The secure Square card field already shows from your App ID + Location ID; now the **Reserve & save card** button will tokenize the card and store it on file.

---

## Test it (Sandbox)
1. Make sure the form's `<script>` tag uses the **sandbox** SDK while testing:
   `https://sandbox.web.squarecdn.com/v1/square.js`, and that you're using your **Sandbox** App ID / Location ID.
2. Use a Square Sandbox test card: **4111 1111 1111 1111**, any future expiry, CVV **111**, postal code **10003**.
3. Submit a booking. In the Square Developer Dashboard (Sandbox) → your app → **API Logs**, you'll see the customer + card created. The form's webhook payload will now include `squareCustomerId` and `squareCardId`.

When everything works, switch to production: production SDK URL (`https://web.squarecdn.com/v1/square.js`), production App ID / Location ID in the form, `SQUARE_ENV=production` and the production access token in Vercel.

---

## Charge at drop-off
You have the `squareCustomerId` and `squareCardId` from the booking. Charge the saved card by calling `/api/charge-card`. Amount is in **cents** (4 nights × $65 = `26000`).

cURL example:
```bash
curl -X POST https://YOUR-PROJECT.vercel.app/api/charge-card \
  -H "Content-Type: application/json" \
  -H "x-charge-key: YOUR_CHARGE_SECRET" \
  -d '{"customerId":"CUST_ID","cardId":"CARD_ID","amountCents":26000,"note":"PacWestK9 boarding"}'
```

To automate from GoHighLevel, add a workflow that fires on the drop-off date with an **HTTP Request / Webhook** action: POST to the charge-card URL, include the `x-charge-key` header, and map `customerId`, `cardId`, and `amountCents` from the contact's stored fields.

---

## Netlify instead of Vercel?
The logic is identical, but Netlify functions live in `netlify/functions/` and use a different handler signature (`export async function handler(event)` with `event.body` and a returned `{ statusCode, body }`). If you'd rather use Netlify, say so and I'll hand you that version.

---

## Security notes
- The Square **access token** lives only in Vercel environment variables — never in the form or in git.
- Set `ALLOWED_ORIGIN` to your real site before going live so other sites can't use your save-card endpoint.
- `charge-card` requires the `CHARGE_SECRET` header, so only your staff/automation can charge a saved card.
