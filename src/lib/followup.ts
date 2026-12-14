import { isLowConfidenceScan, activeRule, formatMoney } from "../logic/rules";
import type { PurchaseOrder, Quote } from "../logic/types";

/** Builds a clean PurchaseOrder from untrusted input. Returns null if invalid. */
export function parsePurchaseOrder(input: unknown): PurchaseOrder | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const id = /^[A-Za-z0-9-]{1,20}$/;

  if (typeof o.poId !== "string" || !id.test(o.poId)) return null;
  if (typeof o.sku !== "string" || !id.test(o.sku)) return null;
  if (o.source !== "Digital" && o.source !== "Scan") return null;
  if (!Number.isInteger(o.version) || (o.version as number) < 1) return null;
  if (!Number.isFinite(o.qty) || !Number.isFinite(o.unitPrice)) return null;
  if (typeof o.priceConfidence !== "number" || o.priceConfidence < 0 || o.priceConfidence > 1) {
    return null;
  }

  return {
    poId: o.poId,
    version: o.version as number,
    source: o.source,
    sku: o.sku,
    qty: o.qty as number,
    unitPrice: o.unitPrice as number,
    priceConfidence: o.priceConfidence,
  };
}

export const SYSTEM_PROMPT = [
  "You write short internal notes for a purchase order reviewer at a distributor.",
  "Output plain text only: no markdown, no greeting, no sign-off, no bold.",
  "Use exactly two parts. Start one with 'Check:' and the other with 'Next:'.",
  "Under each, write 1 to 3 short lines that start with '- '.",
  "Stay under 90 words. Use only the facts provided. Do not invent names, dates, contacts or policies.",
  "If lowConfidenceScan is true, the first line under 'Next:' must say to check the original scanned document before contacting the buyer.",
  "If source is Scan and lowConfidenceScan is false, add a check to confirm the extracted values against the original scan.",
  "If source is Digital, the next step is to ask the buyer to confirm the intended value or send a corrected order.",
].join(" ");

export function buildPrompt(po: PurchaseOrder, quote: Quote): string {
  const result = activeRule.evaluate(po, quote);
  const lines = [
    `Quote: SKU ${quote.sku}, quantity ${quote.qty}, unit price ${formatMoney(quote.unitPrice)}`,
    `Purchase order ${po.poId} version ${po.version}: SKU ${po.sku}, quantity ${po.qty}, unit price ${formatMoney(po.unitPrice)}`,
    `source: ${po.source}`,
    `priceConfidence: ${po.priceConfidence}`,
    `lowConfidenceScan: ${isLowConfidenceScan(po)}`,
    `Why it needs review: ${result.reason}`,
    "Write the note.",
  ];
  return lines.join("\n");
}
