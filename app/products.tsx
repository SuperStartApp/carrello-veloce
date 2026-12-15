import { ProductArt } from "./ProductArt";
import { useState, useEffect } from "react";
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
  const [mode, selectMode] = useState("insert");
  const [result, setResult] = useState<{ rows: Product[]; count: number }>({
    rows: data.products,
    count: data.products.length,
  });
  const products = result.rows,
    pages = Math.max(1, Math.ceil(result.count / 12)),
    current = Math.min(page, pages - 1);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      call("catalog", { org: data.org, q, cat, stock: status, page })
        .then((r) => {
          if (live) {
            setResult(r);
            if (page && page * 12 >= r.count) go(0);
          }
        })
        .catch(() => {
          if (live) notify(t("Errore di ricerca", "Search failed"));
        });
    }, 180);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [data, q, cat, status, page, notify, t]);
  async function exportAll() {
    const all: Product[] = [];
    for (let i = 0; ; i++) {
      const part = await call("catalog", {
        org: data.org,
        q,
        cat,
        stock: status,
        page: i,
        limit: 500,
      });
      all.push(...part.rows);
      if (!part.rows.length || all.length >= part.count) break;
    }
    await catalogExcel(all, data.categories);
  }
  const labels: Record<string, string> = {
    available: t("Disponibile", "Available"),
    unavailable: t("Non disponibile", "Unavailable"),
    request: t(
      "Su richiesta · da confermare",
      "On request · pending confirmation",
    ),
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
        <button onClick={() => run(exportAll)}>
          <Sheet /> Excel
        </button>
      </div>
      <details>
        <summary>
          <Upload /> {t("Importa Excel", "Import Excel")}
        </summary>
        <label>
          {t("Modalità", "Mode")}
          <select
            disabled={busy}
            value={mode}
            onChange={(e) => {
              selectMode(e.target.value);
              set([]);
            }}
          >
            <option value="insert">
              {t("Inserisci nuovi SKU", "Insert new SKUs")}
            </option>
            <option value="update">
              {t("Aggiorna SKU esistenti", "Update existing SKUs")}
            </option>
          </select>
        </label>
        <p>
          {t(
            "Usa le colonne dell’export Excel. In aggiornamento tutti i campi del prodotto vengono sostituiti, salvo il codice. Massimo 500 righe, 3 MB.",
            "Use exported Excel columns . Updates replace all product fields except the SKU. Up to 500 rows, 3 MB.",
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
                set(await preview(f, data, mode));
              });
            e.target.value = "";
          }}
        />
        {!!rows.length && (
          <>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "#",
                      "SKU",
                      t("Nome", "Name"),
                      t("Prima", "Before"),
                      t("Dopo", "After"),
                      t("IVA", "VAT"),
                      t("Esito", "Result"),
                    ].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ row, error, old }, i) => (
                    <tr key={i}>
                      <td>{i + 2}</td>
                      <td>{String(row.sku)}</td>
                      <td>{String(row.name)}</td>
                      <td>{old == null ? "—" : money(old)}</td>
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
                    mode,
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
      {products.map((p) => (
        <article key={p.id}>
          {p.image_url ? (
            <div
              className="photo"
              style={{
                backgroundImage: "url(" + JSON.stringify(p.image_url) + ")",
              }}
            />
          ) : (
            <ProductArt sku={p.sku} />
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
        {current + 1} / {pages} · {result.count}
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
