import type { Rule } from "./rules";
import type { PurchaseOrder, Quote, VerifiedOutcomes } from "./types";

export interface Tally {
  /** orders in the group */
  total: number;
  /** orders the rule auto-cleared */
  clears: number;
  /** auto-cleared orders whose verified outcome is Review */
  incorrect: number;
}

export interface RuleEvaluation {
  ruleId: Rule["id"];
  overall: Tally;
  scans: Tally;
  clearedIds: string[];
  incorrectIds: string[];
}

/** The scoring set: v1 orders that have a verified outcome. */
export function scoringSet(orders: PurchaseOrder[], verified: VerifiedOutcomes): PurchaseOrder[] {
  return orders.filter((po) => po.version === 1 && verified[po.poId] !== undefined);
}

const emptyTally = (): Tally => ({ total: 0, clears: 0, incorrect: 0 });

/**
 * Scores a rule. The rule itself only sees the order and the quote.
 * Verified outcomes are read here, after the decision, and nowhere else.
 */
export function evaluateRule(
  rule: Rule,
  orders: PurchaseOrder[],
  quote: Quote,
  verified: VerifiedOutcomes,
): RuleEvaluation {
  const overall = emptyTally();
  const scans = emptyTally();
  const clearedIds: string[] = [];
  const incorrectIds: string[] = [];

  for (const po of scoringSet(orders, verified)) {
    const cleared = rule.evaluate(po, quote).eligible;
    const wrong = cleared && verified[po.poId] === "Review";
    const groups = po.source === "Scan" ? [overall, scans] : [overall];

    for (const g of groups) {
      g.total += 1;
      if (cleared) g.clears += 1;
      if (wrong) g.incorrect += 1;
    }
    if (cleared) clearedIds.push(po.poId);
    if (wrong) incorrectIds.push(po.poId);
  }

  return { ruleId: rule.id, overall, scans, clearedIds, incorrectIds };
}

/** "n/d", or "N/A" when the denominator is zero. */
export function ratio(numerator: number, denominator: number): string {
  return denominator === 0 ? "N/A" : `${numerator}/${denominator}`;
}

/** Rounded percentage, or "N/A" when the denominator is zero. */
export function percent(numerator: number, denominator: number): string {
  return denominator === 0 ? "N/A" : `${Math.round((numerator / denominator) * 100)}%`;
}
