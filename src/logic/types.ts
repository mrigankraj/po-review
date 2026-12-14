export type Source = "Digital" | "Scan";
export type Outcome = "Clear" | "Review";

export interface Quote {
  sku: string;
  qty: number;
  unitPrice: number;
  currency: string;
}

/** What a rule or the LLM may see. Verified outcomes are deliberately not part of this type. */
export interface PurchaseOrder {
  poId: string;
  version: number;
  source: Source;
  sku: string;
  qty: number;
  unitPrice: number;
  priceConfidence: number;
  manualReview?: boolean;
}

export type VerifiedOutcomes = Record<string, Outcome>;
