import { useState } from "react";
import {
  call,
  money,
  nextStates,
  states,
  type Order,
  type Props,
} from "./model";
import { pdf, ordersExcel } from "./files";
import { FileDown, Sheet } from "lucide-react";
export function Orders({
  data,
  t,
  run,
  reload,
  busy,
  reorder,
}: Props & { reorder?: (o: Order) => void }) {
  const [q, query] = useState(""),
    [status, filter] = useState(""),
    [date, day] = useState("");
  const labels = states(t);
  const orders = data.orders
    .filter(
      (o) =>
        (!status || o.status === status) &&
        (!date || o.created_at.slice(0, 10) === date) &&
        [o.id, o.client_name, ...o.lines.map((l) => l.name + " " + l.sku)]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <>
      <div className="row">
        <h2>
          {t("Ordini", "Orders")} · {orders.length}
        </h2>
        {!reorder && (
          <button onClick={() => run(() => ordersExcel(orders, t))}>
            <Sheet /> Excel
          </button>
        )}
      </div>
      <div className="tools">
        <input
          type="search"
          placeholder={t("Cerca ordine", "Search orders")}
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        <select
          aria-label={t("Stato", "Status")}
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">{t("Tutti gli stati", "All statuses")}</option>
          {Object.entries(labels).map(([v, s]) => (
            <option key={v} value={v}>
              {s}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="UTC"
          value={date}
          onChange={(e) => day(e.target.value)}
        />
      </div>
      {orders.map((o) => (
        <details key={o.id}>
          <summary>
            {o.client_name} · {o.created_at.slice(0, 10)} · {money(o.total)}{" "}
            <span className="tag">{labels[o.status]}</span>
          </summary>
          <small>{o.id}</small>
          {o.lines.map((l) => (
            <p key={l.product_id}>
              {l.sku} · {l.name} · {l.packaging} · {l.quantity} {l.unit} ×{" "}
              {money(l.unit_price)} · {l.vat}%
            </p>
          ))}
          <Totals {...{ t, ...o }} />
          <div className="tools">
            <button onClick={() => run(() => pdf(o, t))}>
              <FileDown /> PDF
            </button>
            {reorder ? (
              <button onClick={() => reorder(o)}>
                {t("Riordina", "Reorder")}
              </button>
            ) : (
              nextStates[o.status].map((s) => (
                <button
                  key={s}
                  disabled={busy}
                  onClick={() => {
                    if (confirm(labels[o.status] + " → " + labels[s] + "?"))
                      run(async () => {
                        await call("status", {
                          id: o.id,
                          org: data.org,
                          status: s,
                        });
                        await reload();
                      });
                  }}
                >
                  {labels[s]}
                </button>
              ))
            )}
          </div>
        </details>
      ))}
    </>
  );
}
export function Totals({
  net,
  tax,
  total,
  t,
}: {
  net: number;
  tax: number;
  total: number;
  t: Props["t"];
}) {
  return (
    <div className="totals">
      <span>
        {t("Imponibile", "Net")} {money(net)}
      </span>
      <span>
        {t("IVA", "VAT")} {money(tax)}
      </span>
      <strong>
        {t("Totale", "Total")} {money(total)}
      </strong>
    </div>
  );
}
