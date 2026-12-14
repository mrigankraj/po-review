import { evaluateRule, percent, ratio, type Tally } from "../logic/evaluate";
import { initialOrders, quote, verifiedOutcomes } from "../logic/fixtures";
import { activeRule, rules } from "../logic/rules";

function Cell({ n, d }: { n: number; d: number }) {
  return (
    <td className="num">
      {ratio(n, d)}
      <span className="muted"> {percent(n, d) === "N/A" ? "" : `(${percent(n, d)})`}</span>
    </td>
  );
}

function Cells({ t }: { t: Tally }) {
  return (
    <>
      <Cell n={t.clears} d={t.total} />
      <Cell n={t.incorrect} d={t.clears} />
    </>
  );
}

export default function RuleComparison() {
  const results = rules.map((rule) => ({
    rule,
    result: evaluateRule(rule, initialOrders, quote, verifiedOutcomes),
  }));

  return (
    <section className="block" aria-label="Rule comparison">
      <h3>Rule comparison</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th rowSpan={2}>Rule</th>
              <th colSpan={2}>Overall</th>
              <th colSpan={2}>Scans</th>
            </tr>
            <tr>
              <th>Auto-clears / total</th>
              <th>Incorrect / auto-clears</th>
              <th>Auto-clears / total</th>
              <th>Incorrect / auto-clears</th>
            </tr>
          </thead>
          <tbody>
            {results.map(({ rule, result }) => (
              <tr key={rule.id}>
                <th scope="row">
                  Rule {rule.id}: {rule.name}
                  {rule.id === activeRule.id && <span className="tag tag-active">In use</span>}
                </th>
                <Cells t={result.overall} />
                <Cells t={result.scans} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="facts">
        {results.map(({ rule, result }) => (
          <li key={rule.id}>
            Rule {rule.id} incorrect clears:{" "}
            {result.incorrectIds.length ? result.incorrectIds.join(", ") : "none"}
          </li>
        ))}
        <li>Scored on PO-001 to PO-008 (v1) against verified outcomes. The rules never read them.</li>
      </ul>
    </section>
  );
}
