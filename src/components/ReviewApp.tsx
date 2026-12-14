"use client";

import { useState } from "react";
import DraftFollowup from "./DraftFollowup";
import RuleComparison from "./RuleComparison";
import { incomingDeliveries, initialOrders, quote } from "../logic/fixtures";
import { activeRule, formatMoney, isLowConfidenceScan } from "../logic/rules";
import {
  approve,
  createState,
  deliver,
  getCurrent,
  getVersion,
  isApproved,
  type FieldChange,
  type ReviewState,
  type StaleBlock,
} from "../logic/versions";
import type { PurchaseOrder } from "../logic/types";

const DEMO_ID = "PO-009";
const demoV1 = initialOrders.find((p) => p.poId === DEMO_ID && p.version === 1)!;
const demoV2 = incomingDeliveries.find((p) => p.poId === DEMO_ID && p.version === 2)!;

function showValue(field: FieldChange["field"], value: string | number): string {
  return field === "unitPrice" && typeof value === "number" ? formatMoney(value) : String(value);
}

export default function ReviewApp() {
  const [state, setState] = useState<ReviewState>(() => createState(initialOrders));
  const [view, setView] = useState<{ poId: string; version: number } | null>(null);
  const [block, setBlock] = useState<StaleBlock | null>(null);
  const [log, setLog] = useState<string[]>([]);

  const ids = Object.keys(state.orders).sort();
  const po = view ? getVersion(state, view.poId, view.version) : undefined;
  const currentVersion = view ? state.orders[view.poId].current : 0;
  const result = po ? activeRule.evaluate(po, quote) : null;

  function addLog(message: string) {
    setLog((prev) => [message, ...prev].slice(0, 6));
  }

  function open(poId: string) {
    setView({ poId, version: state.orders[poId].current });
    setBlock(null);
  }

  function runDelivery(delivery: PurchaseOrder) {
    const label = `${delivery.poId} v${delivery.version}`;
    const res = deliver(state, delivery);
    setState(res.state);
    if (res.status === "applied") {
      addLog(`Delivered ${label}: applied, v${delivery.version} is current`);
    } else if (res.status === "duplicate") {
      addLog(`Delivered ${label}: ignored, already received`);
    } else {
      addLog(`Delivered ${label}: kept as history, v${res.state.orders[delivery.poId].current} stays current`);
    }
  }

  function approveViewed() {
    if (!view) return;
    const res = approve(state, view.poId, view.version);
    if (res.ok) {
      setState(res.state);
      setBlock(null);
      addLog(`Approved ${view.poId} v${view.version}`);
    } else if (res.reason === "stale") {
      setBlock(res.block);
      addLog(`Blocked approval of ${view.poId} v${view.version}: v${res.block.currentVersion} is current`);
    }
  }

  function reset() {
    setState(createState(initialOrders));
    setView(null);
    setBlock(null);
    setLog([]);
  }

  const rows = po
    ? [
        { label: "SKU", quote: quote.sku, value: po.sku, ok: po.sku === quote.sku },
        { label: "Quantity", quote: String(quote.qty), value: String(po.qty), ok: po.qty === quote.qty },
        {
          label: "Unit price",
          quote: formatMoney(quote.unitPrice),
          value: formatMoney(po.unitPrice),
          ok: po.unitPrice === quote.unitPrice,
        },
      ]
    : [];

  const approved = view ? isApproved(state, view.poId) && state.approvals[view.poId] === view.version : false;

  return (
    <div className="app">
      <header className="top">
        <h1>PO review</h1>
        <p className="rule-line">
          Active rule: <strong>Rule {activeRule.id}, {activeRule.name}</strong>. {activeRule.description}
        </p>
      </header>

      <main className="grid">
        <nav className="panel" aria-label="Queue">
          <h2>Queue</h2>
          <ul className="queue">
            {ids.map((id) => {
              const cur = getCurrent(state, id)!;
              const rec = activeRule.evaluate(cur, quote);
              const isSel = view?.poId === id;
              const done = isApproved(state, id);
              return (
                <li key={id}>
                  <button
                    type="button"
                    className={`q-item${isSel ? " selected" : ""}`}
                    onClick={() => open(id)}
                    aria-current={isSel}
                  >
                    <span className="q-top">
                      <strong>{id}</strong>
                      <span className="muted">v{cur.version}</span>
                      <span className="muted">{cur.source}</span>
                    </span>
                    <span className="q-bottom">
                      <span className={`tag ${rec.eligible ? "tag-ok" : "tag-review"}`}>
                        {rec.eligible ? "Eligible for auto-clear" : "Needs review"}
                      </span>
                      {done && <span className="tag tag-done">Approved</span>}
                      {!done && cur.manualReview && <span className="tag tag-manual">Manual review</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <section className="panel" aria-label="Review">
          {!po || !result || !view ? (
            <>
              <h2>Review</h2>
              <p className="muted">Select a purchase order from the queue.</p>
            </>
          ) : (
            <>
              <div className="review-head">
                <h2>
                  {po.poId} <span className="ver">v{po.version}</span>
                </h2>
                {po.manualReview && <span className="tag tag-manual">Manual review</span>}
                {isLowConfidenceScan(po) && <span className="tag tag-review">Low confidence scan</span>}
              </div>

              <div className={`rec ${result.eligible ? "rec-ok" : "rec-review"}`}>
                <strong>{result.eligible ? "Eligible for auto-clear" : "Needs review"}</strong>
                <span>{result.reason}</span>
              </div>

              <table className="compare">
                <thead>
                  <tr>
                    <th>Field</th>
                    <th>Quote</th>
                    <th>Order v{po.version}</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.label} className={r.ok ? "" : "row-bad"}>
                      <th scope="row">{r.label}</th>
                      <td>{r.quote}</td>
                      <td>{r.value}</td>
                      <td>{r.ok ? "Match" : "Differs"}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row">Source</th>
                    <td className="muted">n/a</td>
                    <td>{po.source}</td>
                    <td />
                  </tr>
                  <tr>
                    <th scope="row">Price confidence</th>
                    <td className="muted">n/a</td>
                    <td>{po.priceConfidence.toFixed(2)}</td>
                    <td />
                  </tr>
                </tbody>
              </table>

              <div className="actions">
                <button type="button" className="primary" onClick={approveViewed} disabled={approved}>
                  {approved ? `v${po.version} approved` : `Approve v${po.version}`}
                </button>
              </div>

              {block && block.poId === po.poId && (
                <div className="notice notice-block" role="alert">
                  <strong>Approval blocked.</strong> v{block.viewedVersion} is no longer current. v
                  {block.currentVersion} replaced it.
                  <ul>
                    {block.changes.map((c) => (
                      <li key={c.field}>
                        {c.label}: {showValue(c.field, c.from)} → {showValue(c.field, c.to)}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      setView({ poId: block.poId, version: block.currentVersion });
                      setBlock(null);
                    }}
                  >
                    Open v{block.currentVersion}
                  </button>
                </div>
              )}

              {!result.eligible && (
                <DraftFollowup
                  key={`${po.poId}-${po.version}`}
                  po={po}
                  currentVersion={currentVersion}
                />
              )}
            </>
          )}
        </section>

        <aside className="side">
          <RuleComparison />

          <section className="block" aria-label="Simulate deliveries">
            <h3>Simulate deliveries ({DEMO_ID})</h3>
            <div className="btn-row">
              <button type="button" onClick={() => runDelivery(demoV2)}>
                Deliver v2
              </button>
              <button type="button" onClick={() => runDelivery(demoV1)}>
                Replay v1 delivery
              </button>
              <button type="button" className="ghost" onClick={reset}>
                Reset
              </button>
            </div>
            {log.length > 0 && (
              <ol className="log" aria-live="polite">
                {log.map((entry, i) => (
                  <li key={`${i}-${entry}`}>{entry}</li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </main>
    </div>
  );
}
