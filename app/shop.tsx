import { useState, useEffect } from "react";
import { Heart, Plus, Minus, ShoppingBag, Trash2 } from "lucide-react";
import { call, money, type Props, type Product } from "./model";
import { Categories } from "./categories";
import { ProductArt } from "./ProductArt";
import { Orders, Totals } from "./orders";
type Cart = {
  key: string;
  items: {
    id: string;
    quantity: number;
    quote: string;
    price?: number;
    vat?: number;
  }[];
};
const first = (p: Product) => Math.ceil(p.min_qty / p.multiple) * p.multiple;
const empty = (): Cart => ({ key: crypto.randomUUID(), items: [] });
function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function Shop(props: Props) {
  const { data, t, run, busy, reload, notify } = props;
  const key = "sbo:cart:" + data.scope,
    fav = "sbo:fav:" + data.scope;
  const [cart, set] = useState(() => {
    const c = read(key, empty());
    return data.orders.some((o) => o.request_id === c.key) ? empty() : c;
  });
  const [stars, like] = useState<string[]>(() => read(fav, [])),
    [tab, show] = useState("all"),
    [q, search] = useState("");
  const preference = "sbo:grouped:" + data.scope;
  const [grouped, group] = useState(() => read(preference, false));
  const [brand, setBrand] = useState("");
  const other = t("Altri prodotti", "Other products");
  function filterBrand(value: string) {
    go(0);
    setBrand(value);
  }
  const [paths, setPaths] = useState<string[]>([]);
  const [categoryPath, setCategoryPath] = useState("");
  useEffect(() => {
    let live = true;
    call("shopCategories")
      .then((r) => {
        if (live && Array.isArray(r)) setPaths(r);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [data.scope]);
  const categoryOptions = Array.from(
    new Set(
      paths.flatMap((path) =>
        path.split(" / ").map((_, i, a) => a.slice(0, i + 1).join(" / ")),
      ),
    ),
  ).sort((a, b) => a.localeCompare(b));
  const [fresh, setFresh] = useState<{
    scope: string;
    orders: Props["data"]["orders"];
  }>();
  const orders = fresh?.scope === data.scope ? fresh.orders : data.orders;
  const [revision, bump] = useState(0);
  const [page, go] = useState(0);
  const [result, display] = useState<{
    groups?: {
      key: string;
      name: string | null;
      producer: string | null;
      count: number;
    }[];
    rows: Product[];
    basket: Product[];
    count: number;
    signature: string;
  }>({
    rows: data.products,
    basket: [],
    count: data.products.length,
    signature: "",
  });
  const index = new Map(
    [...result.rows, ...result.basket].map((p) => [p.id, p]),
  );
  const counts = new Map<string, number>();
  for (const o of orders)
    if (o.status !== "cancelled")
      for (const l of o.lines)
        counts.set(l.product_id, (counts.get(l.product_id) ?? 0) + 1);
  const subset =
    tab === "stars"
      ? stars
      : tab === "usual"
        ? Array.from(counts.keys()).sort(
            (a, b) => counts.get(b)! - counts.get(a)!,
          )
        : null;
  const signature = JSON.stringify({
    page,
    q,
    subset,
    brand: tab === "cart" ? "" : brand,
    categoryPath: tab === "cart" ? "" : categoryPath,
    basket: cart.items.map((i) => i.id),
  });
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      call("shop", JSON.parse(signature))
        .then((r) => {
          if (!live) return;
          if (r.scope !== data.scope) {
            location.reload();
            return;
          }
          if (page && page * 12 >= r.count) {
            go(0);
            return;
          }
          display({ ...r, signature });
        })
        .catch(() => {
          if (live) notify("Catalogo non disponibile / Catalogue unavailable");
        });
    }, 120);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [signature, data, notify, revision, page]);
  const pending = result.signature !== signature;
  const lines = cart.items.map((i) => ({ ...i, p: index.get(i.id) }));
  const stale =
    !pending &&
    lines.some(
      (l) =>
        !l.p ||
        l.p.quote !== l.quote ||
        l.quantity < l.p.min_qty ||
        l.quantity % l.p.multiple,
    );
  const net = lines.reduce(
    (s, l) => s + Math.round((l.p?.price ?? 0) * 100) * l.quantity,
    0,
  );
  const tax = lines.reduce(
    (s, l) =>
      s +
      Math.round(
        (Math.round((l.p?.price ?? 0) * 100) *
          l.quantity *
          Math.round((l.p?.vat ?? 0) * 100)) /
          10000,
      ),
    0,
  );
  function persist(c: Cart) {
    localStorage.setItem(key, JSON.stringify(c));
    set(c);
  }
  function adjust(p: Product, delta: number) {
    const item = cart.items.find((i) => i.id === p.id);
    const quantity = item ? item.quantity + delta * p.multiple : first(p);
    if (quantity > 100000 || (!item && cart.items.length >= 200)) return;
    persist({
      key: crypto.randomUUID(),
      items: [
        ...cart.items.filter((i) => i.id !== p.id),
        ...(quantity >= p.min_qty
          ? [{ id: p.id, quantity, quote: p.quote, price: p.price, vat: p.vat }]
          : []),
      ],
    });
  }
  const list = tab === "cart" ? result.basket : result.rows;
  async function review(items: Cart["items"]) {
    const current = await call("shop", { basket: items.map((i) => i.id) });
    if (current.scope !== data.scope) {
      location.reload();
      return;
    }
    const index = new Map<string, Product>(
      current.basket.map((p: Product) => [p.id, p]),
    );
    const next = items.flatMap((i) => {
      const p = index.get(i.id);
      if (!p) return [];
      const quantity = Math.max(
        first(p),
        Math.ceil(i.quantity / p.multiple) * p.multiple,
      );
      return quantity <= 100000
        ? [{ id: p.id, quantity, quote: p.quote, price: p.price, vat: p.vat }]
        : [];
    });
    persist({ key: crypto.randomUUID(), items: next });
    display({ ...current, signature: "" });
    bump((n) => n + 1);
    go(0);
    show("cart");
    notify(
      next.length !== items.length
        ? t(
            "Articoli non disponibili esclusi. Controlla il carrello.",
            "Unavailable items excluded. Check your basket.",
          )
        : t(
            "Verifica quantità e prezzi aggiornati.",
            "Check updated quantities and prices.",
          ),
    );
  }
  const groups = result.groups ?? [];
  const cards = (
    <>
      <div className="grid">
        {list.map((p) => {
          const qty = lines.find((i) => i.id === p.id)?.quantity ?? 0,
            star = stars.includes(p.id);
          return (
            <article key={p.id} className="product">
              <ProductArt
                sku={p.sku}
                category={p.category}
                image={p.image_url}
                name={p.name}
              />
              <button
                aria-label={t("Preferito", "Favourite")}
                aria-pressed={star}
                onClick={() => {
                  const s = star
                    ? stars.filter((id) => id !== p.id)
                    : [...stars, p.id];
                  localStorage.setItem(fav, JSON.stringify(s));
                  like(s);
                }}
              >
                <Heart fill={star ? "currentColor" : "none"} />
              </button>
              <div className="product-copy">
                <small>
                  {p.category} · {p.sku}
                </small>
                <strong>{p.name}</strong>
                {p.brand && (
                  <small className="maker">
                    {[p.brand, p.producer].filter(Boolean).join(" · ")}
                  </small>
                )}
                <small>
                  {p.packaging} · {p.unit} · {t("Minimo", "Minimum")}{" "}
                  {p.min_qty} · {t("Multipli di", "Multiples of")} {p.multiple}
                </small>
                {p.on_request && (
                  <span className="tag">
                    {t(
                      "Su richiesta · disponibilità da confermare",
                      "On request · availability pending",
                    )}
                  </span>
                )}
              </div>
              <div className="row product-actions">
                <span className="product-price">
                  {money(p.price)}{" "}
                  <small>
                    + {t("IVA", "VAT")} {p.vat}%
                  </small>
                </span>
                <div className="tools">
                  {qty > 0 && (
                    <>
                      <button
                        disabled={busy}
                        aria-label="−"
                        onClick={() => adjust(p, -1)}
                      >
                        <Minus />
                      </button>
                      {qty}
                    </>
                  )}
                  <button
                    className="primary"
                    aria-label={"+" + p.name}
                    disabled={busy}
                    onClick={() => adjust(p, 1)}
                  >
                    <Plus />
                  </button>
                </div>
              </div>
              {tab === "cart" && (
                <div className="product-subtotal">
                  {t("Subtotale imponibile", "Net subtotal")}:{" "}
                  {money((Math.round(p.price * 100) * qty) / 100)}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {tab !== "cart" && result.count > 12 && (
        <div className="tools pager">
          <button disabled={pending || !page} onClick={() => go(page - 1)}>
            ←
          </button>
          {page + 1} / {Math.ceil(result.count / 12)} · {result.count}
          <button
            disabled={pending || (page + 1) * 12 >= result.count}
            onClick={() => go(page + 1)}
          >
            →
          </button>
        </div>
      )}
    </>
  );
  return (
    <>
      <small>{data.buyer}</small>
      <nav className="tabs shop-tabs">
        {[
          ["all", t("Catalogo", "Catalogue")],
          ["stars", t("Preferiti", "Favourites")],
          ["usual", t("Abituali", "Usual buys")],
          ["orders", t("Ordini", "Orders")],
          ["cart", t("Carrello", "Basket") + " " + lines.length],
        ].map(([v, s]) => (
          <button
            key={v}
            aria-pressed={tab === v}
            onClick={() => {
              notify("");
              go(0);
              show(v);
            }}
          >
            {s}
          </button>
        ))}
      </nav>
      {tab === "orders" ? (
        <Orders
          {...props}
          data={{ ...data, orders }}
          historyUpdate={setFresh}
          reorder={(o) => {
            if (
              !lines.length ||
              confirm(t("Sostituire il carrello?", "Replace basket?"))
            )
              run(() =>
                review(
                  o.lines.map((l) => ({
                    id: l.product_id,
                    quantity: l.quantity,
                    quote: "",
                  })),
                ),
              );
          }}
        />
      ) : (
        <>
          {tab !== "cart" && (
            <input
              className="finder"
              type="search"
              placeholder={t(
                "Cerca prodotto, codice, categoria o produttore",
                "Find a product, SKU, category or producer",
              )}
              value={q}
              onChange={(e) => {
                go(0);
                search(e.target.value);
              }}
            />
          )}
          {tab !== "cart" && (
            <Categories
              paths={categoryOptions}
              value={categoryPath}
              choose={(path) => {
                go(0);
                setCategoryPath(path);
              }}
              t={t}
              count={pending ? undefined : result.count}
            />
          )}
          {tab !== "cart" && (
            <div className="catalog-modes">
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  aria-pressed={grouped === value}
                  onClick={() => {
                    group(value);
                    filterBrand("");
                    localStorage.setItem(preference, JSON.stringify(value));
                  }}
                >
                  {value
                    ? t("Per marchio", "By brand")
                    : t("Lista prodotti", "Product list")}
                </button>
              ))}
              <select
                aria-label={t("Marchio", "Brand")}
                value={brand}
                onChange={(e) => filterBrand(e.target.value)}
              >
                <option value="">{t("Tutti i marchi", "All brands")}</option>
                {brand && !groups.some((g) => g.key === brand) && (
                  <option value={brand}>
                    {t("Nessuna corrispondenza", "No match")}
                  </option>
                )}
                {groups.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.name || other} · {g.count}
                  </option>
                ))}
              </select>
            </div>
          )}
          {stale && (
            <section role="alert">
              {t(
                "Prezzi, disponibilità o condizioni sono cambiati.",
                "Prices, availability or terms changed.",
              )}{" "}
              {lines
                .filter((i) => i.quote !== i.p?.quote)
                .map((i) => (
                  <p key={i.id}>
                    <strong>
                      {i.p?.name ??
                        t("Prodotto non disponibile", "Unavailable product")}
                    </strong>
                    <br />
                    {t("Prima", "Before")}{" "}
                    {i.price === undefined ? "—" : money(i.price)}{" "}
                    {i.vat !== undefined && "+ " + i.vat + "%"} →{" "}
                    {t("Ora", "Now")}{" "}
                    {i.p ? money(i.p.price) + " + " + i.p.vat + "%" : "—"}
                  </p>
                ))}
              <button onClick={() => run(() => review(cart.items))}>
                {t("Aggiorna carrello", "Update basket")}
              </button>
            </section>
          )}
          {!pending && !list.length && (
            <p>{t("Nessun articolo", "No items")}</p>
          )}
          {!grouped || tab === "cart"
            ? cards
            : groups.map((g) => (
                <section key={g.key} className="brand-group">
                  <button
                    aria-expanded={brand === g.key}
                    onClick={() => filterBrand(brand === g.key ? "" : g.key)}
                  >
                    <span>
                      {g.name || other}
                      {g.producer && <small>{g.producer}</small>}
                    </span>
                    <span>
                      {g.count} {brand === g.key ? "−" : "+"}
                    </span>
                  </button>
                  {brand === g.key && !pending && cards}
                </section>
              ))}
          {tab === "cart" && lines.length > 0 && (
            <button disabled={busy} onClick={() => persist(empty())}>
              <Trash2 />
              {t("Svuota", "Clear")}
            </button>
          )}
          {lines.length > 0 && (
            <footer>
              <Totals
                net={net / 100}
                tax={tax / 100}
                total={(net + tax) / 100}
                t={t}
              />
              <button
                disabled={busy || !!stale || pending}
                onClick={() => {
                  if (tab !== "cart") {
                    show("cart");
                    window.scrollTo(0, 0);
                    return;
                  }
                  run(async () => {
                    const result = await call("checkout", {
                      key: cart.key,
                      items: cart.items.map(({ id, quantity, quote }) => ({
                        id,
                        quantity,
                        quote,
                      })),
                    });
                    if (result.changed) {
                      display((prev) => ({ ...prev, signature: "" }));
                      await reload();
                      notify(
                        t(
                          "Il prezzo è cambiato. Controlla il nuovo totale.",
                          "Price changed. Review the new total.",
                        ),
                      );
                      return;
                    }
                    setFresh(undefined);
                    persist(empty());
                    show("orders");
                    notify(t("Ordine ricevuto", "Order received"));
                    await reload();
                  });
                }}
              >
                <ShoppingBag />
                {tab === "cart"
                  ? t("Invia ordine", "Submit order")
                  : t("Vedi carrello", "View basket")}
              </button>
            </footer>
          )}
        </>
      )}
    </>
  );
}
