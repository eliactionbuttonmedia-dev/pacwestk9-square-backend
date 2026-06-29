// POST /api/charge-card
// Header: x-charge-key: <CHARGE_SECRET>
// Body: { customerId, cardId, amountCents, note }
// Returns: { paymentId, status }
//
// Run this at drop-off to charge the saved card. It is protected by a shared secret
// (CHARGE_SECRET) so only your staff/automation can trigger a charge — never the public form.

import { randomUUID } from "crypto";

const SQUARE_BASE = process.env.SQUARE_ENV === "production"
  ? "https://connect.squareup.com/v2"
  : "https://connect.squareupsandbox.com/v2";
const SQUARE_VERSION = "2025-01-23";
const ACCESS_TOKEN = process.env.SQUARE_ACCESS_TOKEN;
const CHARGE_SECRET = process.env.CHARGE_SECRET;

async function square(path, body) {
  const r = await fetch(SQUARE_BASE + path, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ACCESS_TOKEN}`,
      "Square-Version": SQUARE_VERSION,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) {
    throw new Error(data?.errors?.[0]?.detail || "Square API error");
  }
  return data;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  // Simple shared-secret gate so randoms can't charge saved cards.
  if (!CHARGE_SECRET || req.headers["x-charge-key"] !== CHARGE_SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { customerId, cardId, amountCents, note } = body;
    if (!customerId || !cardId || !amountCents) {
      return res.status(400).json({ error: "Missing customerId, cardId, or amountCents" });
    }

    const payment = await square("/payments", {
      idempotency_key: randomUUID(),
      source_id: cardId,            // the saved card-on-file id
      customer_id: customerId,
      amount_money: { amount: Number(amountCents), currency: "USD" },
      note: note || "PacWestK9 boarding",
    });

    return res.status(200).json({
      paymentId: payment.payment.id,
      status: payment.payment.status,
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
