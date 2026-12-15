import { useState } from "react";
import { call, avail, money, type Props, type Product } from "./model";
import { catalogExcel, preview } from "./files";
import { Sheet, Upload } from "lucide-react";
export function Products({
  data,
  t,
  run,
  busy,
  reload,
  notify,
  edit,
}: Props & { edit: (p: Product) => void }) {
  const [q, query] = useState(""),
    [cat, category] = useState(""),
    [status, filter] = useState(""),
    [page, go] = useState(0);
  const [rows, set] = useState<Awaited<ReturnType<typeof preview>>>([]);
  const products = data.products.filter(
    (p) =>
      (!cat || cat === p.category_id) &&
      (!status || status === avail(p)) &&
      [p.name, p.sku, p.packaging]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(products.length / 12)),
    current = Math.min(page, pages - 1);
  const labels: Record<string, string> = {
    available: t("Disponibile", "Available"),
    unavailable: t("Non disponibile", "Unavailable"),
    request: t("Su richiesta", "On request"),
  };
  return (
    <>
      <div className="tools">
        <input
          type="search"
          placeholder={t("Cerca prodotto o codice", "Product or SKU")}
          onChange={(e) => {
            go(0);
            query(e.target.value);
          }}
        />
        <select
          aria-label={t("Categoria", "Category")}
          onChange={(e) => {
            go(0);
            category(e.target.value);
          }}
        >
          <option value="">{t("Tutte le categorie", "All categories")}</option>
          {data.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label={t("Disponibilità", "Availability")}
          onChange={(e) => {
            go(0);
            filter(e.target.value);
          }}
        >
          <option value="">{t("Tutti", "All")}</option>
          {Object.entries(labels).map(([v, s]) => (
            <option key={v} value={v}>
              {s}
            </option>
          ))}
        </select>
        <button
          onClick={() => run(() => catalogExcel(products, data.categories))}
        >
          <Sheet /> Excel
        </button>
      </div>
      <details>
        <summary>
          <Upload /> {t("Importa nuovi prodotti", "Import new products")}
        </summary>
        <p>
          {t(
            "Usa le colonne dell’export Excel e codici nuovi. Massimo 500 righe, 3 MB.",
            "Use exported Excel columns and new SKUs. Up to 500 rows, 3 MB.",
          )}
        </p>
        <input
          type="file"
          accept=".xlsx"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            set([]);
            if (f)
              run(async () => {
                set(await preview(f, data));
              });
            e.target.value = "";
          }}
        />
        {!!rows.length && (
          <>
            <div className="scroll">
              <table>
                <tbody>
                  {rows.map(({ row, error }, i) => (
                    <tr key={i}>
                      <td>{i + 2}</td>
                      <td>{String(row.sku)}</td>
                      <td>{String(row.name)}</td>
                      <td>{String(row.base_price)}</td>
                      <td>{String(row.vat)}%</td>
                      <td>{error ? "✗ " + error : "✓"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              className="primary"
              disabled={busy || rows.some((r) => r.error)}
              onClick={() =>
                run(async () => {
                  await call("import", {
                    org: data.org,
                    rows: rows.map((r) => r.row),
                  });
                  set([]);
                  await reload();
                  notify(t("Importazione completata", "Import complete"));
                })
              }
            >
              {t("Conferma importazione", "Confirm import")} · {rows.length}
            </button>
          </>
        )}
      </details>
      {products.slice(current * 12, current * 12 + 12).map((p) => (
        <article key={p.id}>
          {p.image_url && (
            <div
              className="photo"
              style={{
                backgroundImage: "url(" + JSON.stringify(p.image_url) + ")",
              }}
            />
          )}
          <div>
            <strong>{p.name}</strong>
            <small>
              {p.sku} · {p.packaging} / {p.unit} · {labels[avail(p)]}
            </small>
          </div>
          <span>
            {money(p.base_price)} + {p.vat}%
          </span>
          <button onClick={() => edit(p)}>{t("Modifica", "Edit")}</button>
        </article>
      ))}
      <div className="tools">
        <button disabled={!current} onClick={() => go(current - 1)}>
          ←
        </button>
        {current + 1} / {pages} · {products.length}
        <button
          disabled={current + 1 === pages}
          onClick={() => go(current + 1)}
        >
          →
        </button>
      </div>
    </>
  );
}
