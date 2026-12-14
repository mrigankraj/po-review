import { describe, expect, it } from "vitest";
import { evaluateRule, percent, ratio } from "./evaluate";
import { incomingDeliveries, initialOrders, quote, verifiedOutcomes } from "./fixtures";
import { ruleA, ruleB } from "./rules";
import { approve, createState, deliver, getCurrent, isApproved } from "./versions";

const v1 = initialOrders.find((p) => p.poId === "PO-009")!;
const v2 = incomingDeliveries.find((p) => p.poId === "PO-009")!;

describe("version handling", () => {
  it("blocks approval of v1 after v2 is delivered and reports the change", () => {
    let state = createState(initialOrders);
    state = deliver(state, v2).state;
    const result = approve(state, "PO-009", 1);
    expect(result.ok).toBe(false);
    if (!result.ok && result.reason === "stale") {
      expect(result.block.currentVersion).toBe(2);
      expect(result.block.changes).toEqual([{ field: "qty", label: "Quantity", from: 10, to: 12 }]);
    }
    expect(isApproved(state, "PO-009")).toBe(false);
  });

  it("keeps v2 current and one PO-009 when v1 is replayed", () => {
    let state = createState(initialOrders);
    state = deliver(state, v2).state;
    const replay = deliver(state, v1);
    expect(replay.status).toBe("duplicate");
    expect(replay.state).toBe(state);
    expect(getCurrent(replay.state, "PO-009")?.version).toBe(2);
    expect(Object.keys(replay.state.orders).filter((id) => id === "PO-009")).toHaveLength(1);
  });

  it("does not roll back when an older version arrives late", () => {
    let state = deliver({ orders: {}, approvals: {} }, v2).state;
    const late = deliver(state, v1);
    expect(late.status).toBe("superseded");
    expect(getCurrent(late.state, "PO-009")?.version).toBe(2);
  });

  it("approves the current version", () => {
    const state = createState(initialOrders);
    const result = approve(state, "PO-009", 1);
    expect(result.ok).toBe(true);
    if (result.ok) expect(isApproved(result.state, "PO-009")).toBe(true);
  });

  it("drops an approval once a newer version arrives", () => {
    let state = createState(initialOrders);
    const approved = approve(state, "PO-009", 1);
    if (!approved.ok) throw new Error("expected approval");
    state = deliver(approved.state, v2).state;
    expect(isApproved(state, "PO-009")).toBe(false);
  });
});

describe("rules", () => {
  const byId = (id: string) => initialOrders.find((p) => p.poId === id)!;

  it("rule A clears exact matches including scans", () => {
    expect(ruleA.evaluate(byId("PO-005"), quote).eligible).toBe(true);
    expect(ruleA.evaluate(byId("PO-002"), quote).eligible).toBe(false);
  });

  it("rule B sends every scan to review", () => {
    for (const id of ["PO-005", "PO-006", "PO-007", "PO-008"]) {
      expect(ruleB.evaluate(byId(id), quote).eligible).toBe(false);
    }
    expect(ruleB.evaluate(byId("PO-001"), quote).eligible).toBe(true);
  });

  it("explains a mismatch", () => {
    expect(ruleB.evaluate(byId("PO-003"), quote).reason).toBe("Quantity 12 does not match quote 10");
  });
});

describe("evaluation", () => {
  it("scores rule A", () => {
    const r = evaluateRule(ruleA, initialOrders, quote, verifiedOutcomes);
    expect(r.overall).toEqual({ total: 8, clears: 4, incorrect: 1 });
    expect(r.scans).toEqual({ total: 4, clears: 3, incorrect: 1 });
    expect(r.incorrectIds).toEqual(["PO-006"]);
  });

  it("scores rule B and reports N/A for the empty scan denominator", () => {
    const r = evaluateRule(ruleB, initialOrders, quote, verifiedOutcomes);
    expect(r.overall).toEqual({ total: 8, clears: 1, incorrect: 0 });
    expect(r.scans).toEqual({ total: 4, clears: 0, incorrect: 0 });
    expect(ratio(r.scans.incorrect, r.scans.clears)).toBe("N/A");
    expect(percent(r.scans.incorrect, r.scans.clears)).toBe("N/A");
  });

  it("excludes PO-009 from scoring", () => {
    const r = evaluateRule(ruleA, initialOrders, quote, verifiedOutcomes);
    expect(r.overall.total).toBe(8);
  });
});
