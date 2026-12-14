import type { PurchaseOrder } from "./types";

export interface PoRecord {
  current: number;
  versions: Record<number, PurchaseOrder>;
}

export interface ReviewState {
  orders: Record<string, PoRecord>;
  /** poId -> version that was approved */
  approvals: Record<string, number>;
}

export type DeliveryStatus = "applied" | "duplicate" | "superseded";

export interface FieldChange {
  field: "source" | "sku" | "qty" | "unitPrice" | "priceConfidence";
  label: string;
  from: string | number;
  to: string | number;
}

export interface StaleBlock {
  poId: string;
  viewedVersion: number;
  currentVersion: number;
  changes: FieldChange[];
}

export type ApproveResult =
  | { ok: true; state: ReviewState }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "stale"; block: StaleBlock };

const FIELDS: { field: FieldChange["field"]; label: string }[] = [
  { field: "source", label: "Source" },
  { field: "sku", label: "SKU" },
  { field: "qty", label: "Quantity" },
  { field: "unitPrice", label: "Unit price" },
  { field: "priceConfidence", label: "Price confidence" },
];

export function emptyState(): ReviewState {
  return { orders: {}, approvals: {} };
}

export function createState(pos: PurchaseOrder[]): ReviewState {
  return pos.reduce((state, po) => deliver(state, po).state, emptyState());
}

/**
 * Applies a delivery. Safe to repeat and safe out of order:
 * - a version already held is ignored (duplicate)
 * - a version older than the current one is kept as history only (superseded)
 * - a newer version becomes current (applied)
 */
export function deliver(
  state: ReviewState,
  po: PurchaseOrder,
): { state: ReviewState; status: DeliveryStatus } {
  const record = state.orders[po.poId];

  if (!record) {
    return {
      status: "applied",
      state: {
        ...state,
        orders: {
          ...state.orders,
          [po.poId]: { current: po.version, versions: { [po.version]: po } },
        },
      },
    };
  }

  if (record.versions[po.version]) {
    return { state, status: "duplicate" };
  }

  const isNewest = po.version > record.current;
  const next: PoRecord = {
    current: isNewest ? po.version : record.current,
    versions: { ...record.versions, [po.version]: po },
  };

  return {
    status: isNewest ? "applied" : "superseded",
    state: { ...state, orders: { ...state.orders, [po.poId]: next } },
  };
}

export function getVersion(
  state: ReviewState,
  poId: string,
  version: number,
): PurchaseOrder | undefined {
  return state.orders[poId]?.versions[version];
}

export function getCurrent(state: ReviewState, poId: string): PurchaseOrder | undefined {
  const record = state.orders[poId];
  return record ? record.versions[record.current] : undefined;
}

export function diffVersions(from: PurchaseOrder, to: PurchaseOrder): FieldChange[] {
  return FIELDS.filter(({ field }) => from[field] !== to[field]).map(({ field, label }) => ({
    field,
    label,
    from: from[field],
    to: to[field],
  }));
}

/** Approval only succeeds for the version the operator viewed if it is still current. */
export function approve(state: ReviewState, poId: string, viewedVersion: number): ApproveResult {
  const record = state.orders[poId];
  const viewed = record?.versions[viewedVersion];
  if (!record || !viewed) return { ok: false, reason: "not_found" };

  if (viewedVersion !== record.current) {
    return {
      ok: false,
      reason: "stale",
      block: {
        poId,
        viewedVersion,
        currentVersion: record.current,
        changes: diffVersions(viewed, record.versions[record.current]),
      },
    };
  }

  return {
    ok: true,
    state: { ...state, approvals: { ...state.approvals, [poId]: viewedVersion } },
  };
}

/** Approved only if the approved version is still the current one. */
export function isApproved(state: ReviewState, poId: string): boolean {
  const record = state.orders[poId];
  return !!record && state.approvals[poId] === record.current;
}
