import type { PurchaseOrder, Quote } from "./types";

export type RuleId = "A" | "B";

export interface RuleResult {
  eligible: boolean;
  reason: string;
}

export interface Rule {
  id: RuleId;
  name: string;
  description: string;
  evaluate: (po: PurchaseOrder, quote: Quote) => RuleResult;
}

/** A scan with price confidence below this is treated as low confidence. */
export const LOW_CONFIDENCE = 0.8;

export function isLowConfidenceScan(po: PurchaseOrder): boolean {
  return po.source === "Scan" && po.priceConfidence < LOW_CONFIDENCE;
}

export function formatMoney(value: number): string {
  return `₹${value.toLocaleString("en-IN")}`;
}

export function mismatches(po: PurchaseOrder, quote: Quote): string[] {
  const out: string[] = [];
  if (po.sku !== quote.sku) out.push(`SKU ${po.sku} does not match quote ${quote.sku}`);
  if (po.qty !== quote.qty) out.push(`Quantity ${po.qty} does not match quote ${quote.qty}`);
  if (po.unitPrice !== quote.unitPrice) {
    out.push(
      `Unit price ${formatMoney(po.unitPrice)} does not match quote ${formatMoney(quote.unitPrice)}`,
    );
  }
  return out;
}

/** Rule A: exact match on SKU, quantity and unit price. */
export const ruleA: Rule = {
  id: "A",
  name: "Exact match",
  description: "SKU, quantity and unit price equal the quote.",
  evaluate(po, quote) {
    const issues = mismatches(po, quote);
    if (issues.length > 0) return { eligible: false, reason: issues.join("; ") };
    return { eligible: true, reason: "SKU, quantity and unit price match the quote." };
  },
};

/**
 * Rule B: Rule A and the order is digital.
 * Scan extraction can be wrong at any reported confidence, so scans are never auto-cleared.
 */
export const ruleB: Rule = {
  id: "B",
  name: "Exact match, digital only",
  description: "Rule A, and the order source is Digital.",
  evaluate(po, quote) {
    const issues = mismatches(po, quote);
    if (issues.length > 0) return { eligible: false, reason: issues.join("; ") };
    if (po.source !== "Digital") {
      return {
        eligible: false,
        reason:
          "Fields match the quote, but this is a scan. Extracted values can be wrong at any confidence, so scans go to review.",
      };
    }
    return {
      eligible: true,
      reason: "SKU, quantity and unit price match the quote on a digital order.",
    };
  },
};

export const rules: Rule[] = [ruleA, ruleB];

/** The rule used by the queue. */
export const activeRule: Rule = ruleB;
