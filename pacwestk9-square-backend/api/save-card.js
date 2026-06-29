// POST /api/save-card
// Body: { token, ownerName, email, phone }
// Returns: { customerId, cardId }
//
// The browser sends Square's single-use token here (never the raw card number).
// This function creates a Square customer and stores the card on file — no charge,
// just Square's $0 verification. Charge it later from /api/charge-card at drop-off.

import { randomUUID } from "crypto";

const SQUARE_BASE = process.env.SQUARE_ENV === "production"
  ? "https://connect.squareup.com/v2"
  : "https://connect.squareupsandbox.com/v2";
const SQUARE_VERSION = "2025-01-23";
const ACCESS_TOKEN = process.env.SQUARE_ACCESS_TOKEN;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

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
  cors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { token, ownerName, email, phone } = body;
    if (!token) return res.status(400).json({ error: "Missing card token" });

    // 1) Create the customer
    const customer = await square("/customers", {
      given_name: ownerName || undefined,
      email_address: email || undefined,
      phone_number: phone || undefined,
    });
    const customerId = customer.customer.id;

    // 2) Save the card on file (no charge; $0 verification only)
    const card = await square("/cards", {
      idempotency_key: randomUUID(),
      source_id: token,
      card: { customer_id: customerId },
    });

    return res.status(200).json({ customerId, cardId: card.card.id });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
