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
  notify,
}: Props & { reorder?: (o: Order) => void }) {
  const [q, query] = useState(""),
    [status, filter] = useState(""),
    [date, day] = useState("");
  const [group, setGroup] = useState("all");
  const [customer, setCustomer] = useState("");
  const canGroup = !reorder && ["owner","admin"].includes(data.role);
  const agentOf = (o: Order) => data.clients?.find(c => c.id === o.client_id)?.agent_id;
  const labels = states(t);
  const orders = data.orders
    .filter(
      (o) =>
        (!status || o.status === status) &&
        (!customer || o.client_id === customer) &&
        (!date || o.created_at.slice(0, 10) === date) &&
        [o.id, String(o.order_number ?? ""), o.client_name, ...o.lines.map((l) => l.name + " " + l.sku)]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const grouped = new Map<string, {label: string; orders: Order[]}>();
  for (const o of orders) {
    const agent = agentOf(o);
    const key = !canGroup || group === "all" ? "all" : group === "client" ? (o.client_id ?? o.client_name) : (agent ?? "none");
    const label = key === "all" ? "" : group === "client" ? o.client_name : (data.agents?.find(a => a.user_id === agent)?.email ?? (agent ? t("Agente assegnato","Assigned agent") : t("Senza agente","Unassigned")));
    if (!grouped.has(key)) grouped.set(key, {label, orders: []});
    grouped.get(key)!.orders.push(o);
  }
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
      {!reorder && <div className="tools">
        {canGroup && <select aria-label={t("Raggruppa ordini","Group orders")} value={group} onChange={e => setGroup(e.target.value)}><option value="all">{t("Tutti gli ordini","All orders")}</option><option value="client">{t("Per cliente","By customer")}</option><option value="agent">{t("Per agente","By agent")}</option></select>}
        {!!data.clients?.length && <select aria-label={t("Cliente","Customer")} value={customer} onChange={e => setCustomer(e.target.value)}><option value="">{t("Tutti i clienti","All customers")}</option>{data.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
      </div>}
      {Array.from(grouped.entries()).map(([key, g]) => <div key={key} className="order-group">
        {g.label && <h3>{g.label} · {g.orders.length} {t("ordini","orders")} · {money(g.orders.filter(o => o.status !== "cancelled").reduce((n,o) => n + Number(o.total),0))}</h3>}
      {g.orders.map((o) => (
        <details key={o.id}>
          <summary>
            {o.order_number != null ? "ORD-" + String(o.order_number).padStart(6,"0") + " · " : ""}{o.client_name} · {new Date(o.created_at).toLocaleDateString(t("it-IT","en-GB"), {timeZone:"Europe/Rome"})} · {money(o.total)}{" "}
            <span className={"tag status-" + o.status}>{labels[o.status]}</span>
          </summary>

          {o.cancellation_reason && (
            <p>
              {t("Motivo annullamento", "Cancellation reason")} ·{" "}
              {o.cancellation_reason}
            </p>
          )}
          {o.lines.map((l) => (
            <p key={l.product_id}>
              {l.sku} · {l.name} · {l.packaging} · {l.quantity} {l.unit} ×{" "}
              {money(l.unit_price)} · {l.vat}%{" "}
              {l.on_request &&
                t(" · Disponibilità da confermare", " · Availability pending")}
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
            ) : data.role !== "agent" ? (
              nextStates[o.status].map((s) => (
                <button
                  key={s}
                  disabled={busy}
                  onClick={() => {
                    const reason =
                      s === "cancelled"
                        ? prompt(
                            t(
                              "Motivazione obbligatoria per annullare (max 500 caratteri)",
                              "Required cancellation reason (max 500 characters)",
                            ),
                          )?.trim()
                        : undefined;
                    if (s === "cancelled" && (!reason || reason.length > 500)) {
                      notify(
                        t(
                          "Annullamento non eseguito. Inserisci una motivazione valida.",
                          "Not cancelled. Enter a valid reason.",
                        ),
                      );
                      return;
                    }
                    if (confirm(labels[o.status] + " → " + labels[s] + "?"))
                      run(async () => {
                        await call("status", {
                          id: o.id,
                          org: data.org,
                          status: s,
                          reason,
                        });
                        await reload();
                      });
                  }}
                >
                  {labels[s]}
                </button>
              ))
            ) : null}
          </div>
        </details>
      ))}</div>)}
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
