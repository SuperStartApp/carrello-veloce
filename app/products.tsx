import { ProductArt } from "./ProductArt";
import { useState, useEffect, useRef } from "react";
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
  const [picked, pick] = useState<string[]>([]);
  const [brand, choose] = useState("");
  const [filename, fileName] = useState("");
  const [saved, count] = useState(0);
  const [uncertain, pending] = useState(0);
  const [problem, report] = useState("");
  const [finished, finish] = useState(false);
  const locked = useRef(false);
  const valid = rows.filter((r) => !r.error);
  const errors: Record<string, string> = {
    timeout: t("Tempo di attesa del database scaduto.", "Database timeout."),
    busy: t(
      "Altra importazione in corso. Riprova tra poco.",
      "Another import is running. Try again shortly.",
    ),
    sku: t(
      "SKU duplicato o assente per la modalità scelta.",
      "Duplicate or missing SKU for this mode.",
    ),
    category: t("Categoria non disponibile.", "Category unavailable."),
    invalid: t("Controlla i valori delle colonne.", "Check column values."),
    denied: t(
      "Verifica sessione e permessi.",
      "Check session and permissions.",
    ),
  };
  function resetImport(name = "") {
    fileName(name);
    set([]);
    count(0);
    pending(0);
    report("");
    finish(false);
  }
  async function submitImport() {
    if (locked.current || finished || !valid.length) return;
    locked.current = true;
    let done = 0;
    try {
      while (done < valid.length) {
        const batch = valid.slice(done, done + 25).map((r) => r.row);
        try {
          const result = await call("import", {
            org: data.org,
            mode,
            rows: batch,
          });
          if (result?.processed !== batch.length) throw Error("unknown");
        } catch (e) {
          const code = e instanceof Error ? e.message : "";
          const known = Object.hasOwn(errors, code);
          if (!known) pending(batch.length);
          report(
            "SKU " +
              batch[0].sku +
              " – " +
              batch.at(-1)?.sku +
              ". " +
              (known
                ? errors[code]
                : t(
                    "Esito incerto. Verifica il catalogo.",
                    "Outcome unknown. Check the catalogue.",
                  )) +
              t(
                " Seleziona di nuovo il file per ricontrollare gli SKU.",
                " Select the file again to recheck SKUs.",
              ),
          );
          break;
        }
        done += batch.length;
        count(done);
      }
      finish(true);
      try {
        await reload();
      } catch {
        report(
          (prev) =>
            prev +
            t(
              " Aggiorna il catalogo manualmente.",
              " Refresh the catalogue manually.",
            ),
        );
      }
    } finally {
      locked.current = false;
    }
  }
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
    await catalogExcel(all, data.categories, data.brands);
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
          {t("Assegna marchio", "Assign brand")} · {picked.length}/500
        </summary>
        <div className="tools">
          <button
            disabled={busy}
            onClick={() =>
              pick(
                [...new Set([...picked, ...products.map((p) => p.id)])].slice(
                  0,
                  500,
                ),
              )
            }
          >
            {t("Seleziona pagina", "Select page")}
          </button>
          <button disabled={busy} onClick={() => pick([])}>
            {t("Azzera selezione", "Clear selection")}
          </button>
          <select
            aria-label={t("Marchio da assegnare", "Assign brand")}
            value={brand}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">{t("Scegli marchio", "Choose brand")}</option>
            {data.brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
            <option value="remove">
              {t("Rimuovi associazione", "Remove assignment")}
            </option>
          </select>
          <button
            className="primary"
            disabled={busy || !picked.length || !brand}
            onClick={() =>
              run(async () => {
                const n = await call("assignBrands", {
                  org: data.org,
                  ids: picked,
                  brand: brand === "remove" ? null : brand,
                });
                pick([]);
                choose("");
                await reload();
                notify(
                  t("Prodotti aggiornati", "Products updated") + " · " + n,
                );
              })
            }
          >
            {t("Applica a", "Apply to")} {picked.length}
          </button>
        </div>
      </details>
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
              resetImport();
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
            "Usa il modello esportato. La colonna facoltativa brand accetta un marchio già registrato. Se vuota o assente, mantiene il marchio. Gli altri campi del file sostituiscono quelli esistenti, salvo il codice. Massimo 500 righe, 3 MB.",
            "Use exported columns. Optional brand accepts a registered name. Blank or missing keeps the brand. Other fields in the file replace existing values except SKU. Up to 500 rows, 3 MB.",
          )}
        </p>
        <input
          type="file"
          accept=".xlsx"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            resetImport(f.name);
            e.target.value = "";
            run(async () => {
              try {
                set(await preview(f, data, mode));
              } catch (e) {
                const code = e instanceof Error ? e.message : "";
                report(
                  Object.hasOwn(errors, code)
                    ? errors[code]
                    : code === "unknown" || e instanceof TypeError
                      ? t(
                          "Anteprima non confermata. Verifica la connessione.",
                          "Preview unavailable. Check your connection.",
                        )
                      : t(
                          "File non valido. Usa il modello Excel esportato, massimo 500 prodotti e 3 MB.",
                          "Invalid file. Use the exported Excel template, up to 500 products and 3 MB.",
                        ),
                );
              }
            });
          }}
        />
        {filename && (
          <p style={{ overflowWrap: "anywhere" }}>
            <strong>{filename}</strong>
          </p>
        )}
        {problem && <p role="alert">{problem}</p>}
        {!!rows.length && (
          <section aria-live="polite">
            <progress
              style={{ width: "100%" }}
              aria-label={t("Prodotti salvati", "Saved products")}
              max={valid.length || 1}
              value={saved}
            />
            <strong>
              {saved} / {valid.length}{" "}
              {mode === "insert"
                ? t("inseriti", "inserted")
                : t("aggiornati", "updated")}
            </strong>
            {" · "}
            {t("Scartati", "Skipped")} {rows.length - valid.length}
            {" · "}
            {t("Non elaborati", "Not processed")}{" "}
            {valid.length - saved - uncertain}
            {!!uncertain && (
              <>
                {" "}
                · {t("Da verificare", "Unconfirmed")} {uncertain}
              </>
            )}
            {finished && saved === valid.length && (
              <p>{t("Importazione completata", "Import complete")}</p>
            )}
            {rows.length > valid.length && (
              <p>
                {t(
                  "Le righe con errori saranno escluse. Controlla la colonna Esito.",
                  "Rows with errors will be skipped. Check the Result column.",
                )}
              </p>
            )}
            {!finished && (
              <button
                className="primary"
                disabled={busy || !valid.length}
                onClick={() => run(submitImport)}
              >
                {t("Conferma importazione", "Confirm import")} · {valid.length}
              </button>
            )}
          </section>
        )}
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
                      t("Marchio", "Brand"),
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
                      <td>{String(row.brand ?? "—")}</td>
                      <td>{old == null ? "—" : money(old)}</td>
                      <td>{String(row.base_price)}</td>
                      <td>{String(row.vat)}%</td>
                      <td>
                        {error
                          ? "✗ " +
                            error +
                            " · " +
                            (error === "sku"
                              ? errors.sku
                              : t("Valore non valido", "Invalid value"))
                          : "✓"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </details>
      {products.map((p) => (
        <article key={p.id} className="studio-product">
          <ProductArt
            sku={p.sku}
            category={
              p.category ??
              data.categories.find((c) => c.id === p.category_id)?.name
            }
            image={p.image_url}
            name={p.name}
          />
          <div>
            <label>
              <input
                style={{ width: 18, minHeight: 18 }}
                type="checkbox"
                checked={picked.includes(p.id)}
                disabled={
                  busy || (!picked.includes(p.id) && picked.length >= 500)
                }
                onChange={(e) =>
                  pick(
                    e.target.checked
                      ? [...picked, p.id]
                      : picked.filter((id) => id !== p.id),
                  )
                }
              />{" "}
              <strong>{p.name}</strong>
            </label>
            <small>
              {data.brands.find((b) => b.id === p.brand_id)?.name}{" "}
              {p.active === false && t("Inattivo", "Inactive")}{" "}
              {p.allow_free &&
                t("Prezzo zero consentito", "Zero price allowed")}
            </small>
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
