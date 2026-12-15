"use client";
import { useEffect, useState, useRef, type CSSProperties } from "react";
import Link from "next/link";

type Row = {
  [key: string]: string | number | boolean | null;
  id: string;
  name: string;
  available: boolean;
  active: boolean;
  price: number;
  category: string;
  packaging: string;
  min_qty: number;
};
type Order = {
  id: string;
  client_name: string;
  status: string;
  total: number;
  created_at: string;
  lines: (Row & { quantity: number; unit_price: number })[];
};
type Data = {
  name: string;
  buyer: string;
  color: string;
  products: Row[];
  orders: Order[];
  org: string;
  orgs: (Row & { brand_color: string })[];
  role: string;
  clients: Row[];
  categories: Row[];
  price_lists: Row[];
};
async function call(action: string, params: object = {}) {
  const res = await fetch("/api/sbo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...params }),
  });
  if (!res.ok) throw Error();
  return res.json();
}
export default function Portal({
  admin = false,
  control = false,
}: {
  admin?: boolean;
  control?: boolean;
}) {
  const [step, change] = useState<"login" | "recover" | "password">("login");
  const [en, language] = useState(false),
    [data, set] = useState<Data>(),
    [message, notify] = useState(""),
    [busy, wait] = useState(false);
  const [cart, update] = useState<Record<string, number>>({}),
    [search, filter] = useState("");
  const [edit, choose] = useState<Record<string, Row | undefined>>({});
  const request = useRef(""),
    link = useRef("");
  const t = (it: string, english: string) => (en ? english : it);
  const money = (n: number) =>
    n.toLocaleString(t("it-IT", "en-GB"), {
      style: "currency",
      currency: "EUR",
    });
  const mode = control ? "control" : admin ? "studio" : "portal";
  useEffect(() => {
    link.current ||= location.hash.slice(1);
    if (admin && link.current.startsWith("recovery=")) {
      history.replaceState(null, "", location.pathname);
      queueMicrotask(() => change("password"));
      return;
    }
    if (link.current && !admin) {
      history.replaceState(null, "", "/");
      return;
    }
    let current = true;
    call(mode)
      .then((d) => {
        if (current) set(d);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [admin, mode]);
  async function run(work: () => Promise<void>) {
    wait(true);
    notify("");
    try {
      await work();
    } catch {
      notify(
        t(
          "Operazione non riuscita. Controlla i dati o accedi di nuovo.",
          "Request failed. Check your details or sign in again.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  const org = data?.org;
  const reload = async () => set(await call(mode, { org }));
  const save = (table: string, values: object, id?: string) =>
    run(async () => {
      await call("save", { org, table, values, id });
      await reload();
      choose({});
      notify(t("Salvato", "Saved"));
    });
  const company = data?.orgs?.find((o) => o.id === org);
  const products = data?.products ?? [];
  const selected = products.filter((p) => cart[p.id]);
  const total =
    selected.reduce(
      (sum, p) => sum + Math.round(p.price * 100) * cart[p.id],
      0,
    ) / 100;
  const fields = [
    ["categories", t("Categorie", "Categories"), ["name", "parent_id"]],
    [
      "products",
      t("Prodotti", "Products"),
      ["name", "category_id", "packaging", "min_qty", "base_price"],
    ],
    ["price_lists", t("Listini", "Price lists"), ["name"]],
    ["clients", t("Clienti", "Clients"), ["name", "list_id", "discount"]],
    [
      "discounts",
      t("Sconti per categoria", "Category discounts"),
      ["list_id", "category_id", "discount"],
    ],
    [
      "prices",
      t("Prezzi personalizzati", "Custom prices"),
      ["client_id", "product_id", "price"],
    ],
  ] as const;
  const labels: Record<string, string> = {
    name: t("Nome", "Name"),
    parent_id: t("Categoria madre", "Parent category"),
    category_id: t("Categoria", "Category"),
    packaging: t("Confezione", "Packaging"),
    min_qty: t("Minimo e multiplo", "Minimum and step"),
    base_price: t("Prezzo base €", "Base price €"),
    list_id: t("Listino", "Price list"),
    discount: t("Sconto %", "Discount %"),
    client_id: t("Cliente", "Customer"),
    product_id: t("Prodotto", "Product"),
    price: t("Prezzo €", "Price €"),
  };
  const options: Record<string, Row[] | undefined> = {
    parent_id: data?.categories,
    category_id: data?.categories,
    client_id: data?.clients,
    list_id: data?.price_lists,
    product_id: products,
  };
  const statuses: Record<string, string> = {
    submitted: t("Ricevuto", "Submitted"),
    processed: t("Elaborato", "Processed"),
    delivered: t("Consegnato", "Delivered"),
  };
  return (
    <main
      lang={en ? "en" : "it"}
      style={
        { "--brand": company?.brand_color ?? data?.color } as CSSProperties
      }
    >
      <header>
        <strong>SuPeR Business Orders</strong>
        <nav>
          <button onClick={() => language(!en)}>{en ? "IT" : "EN"}</button>
          {data ? (
            <button
              onClick={() =>
                run(async () => {
                  await call(admin ? "adminLogout" : "logout");
                  location.reload();
                })
              }
            >
              {t("Esci", "Sign out")}
            </button>
          ) : (
            <Link href={admin ? "/" : "/admin"}>
              {admin ? t("Clienti", "Customers") : t("Fornitori", "Suppliers")}
            </Link>
          )}
        </nav>
      </header>
      {message && <p role="alert">{message}</p>}
      {!data ? (
        <form
          key={step}
          className="login"
          onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              if (step !== "login") {
                await call(step, { ...values, hash: link.current.slice(9) });
                notify(
                  step === "recover"
                    ? t(
                        "Se l’indirizzo è registrato, riceverai un link per il recupero.",
                        "If the address is registered, a reset link will be sent.",
                      )
                    : t(
                        "Password aggiornata. Accedi di nuovo.",
                        "Password updated. Sign in again.",
                      ),
                );
                link.current = "";
                change("login");
                return;
              }
              await call(admin ? "adminLogin" : "login", {
                ...values,
                remember: values.remember === "on",
                link: link.current,
              });
              await reload();
            });
          }}
        >
          <small>
            {admin
              ? control
                ? "CONTROL CENTER"
                : t("AREA FORNITORI", "SUPPLIER STUDIO")
              : t("AREA CLIENTI", "CUSTOMER PORTAL")}
          </small>
          <h1>
            {step === "recover"
              ? t("Recupera password", "Forgot password")
              : step === "password"
                ? t("Nuova password", "New password")
                : control
                  ? "Control Center"
                  : admin
                    ? t("Gestisci gli ordini", "Manage orders")
                    : t("Il tuo catalogo", "Your catalogue")}
          </h1>
          {admin ? (
            <>
              {step !== "password" && (
                <label>
                  Email
                  <input
                    required
                    name="email"
                    autoComplete="email"
                    type="email"
                  />
                </label>
              )}
              {step !== "recover" && (
                <label>
                  {step === "password"
                    ? t("Almeno 12 caratteri", "At least 12 characters")
                    : "Password"}
                  <input
                    required
                    name="password"
                    autoComplete={
                      step === "password" ? "new-password" : "current-password"
                    }
                    minLength={step === "password" ? 12 : undefined}
                    type="password"
                  />
                </label>
              )}
            </>
          ) : (
            <>
              <small>
                {t(
                  "Apri il link personale ricevuto dal fornitore e inserisci il PIN.",
                  "Open your supplier’s personal link and enter your PIN.",
                )}
              </small>
              <label>
                PIN
                <input
                  required
                  type="password"
                  name="pin"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                />
              </label>
            </>
          )}
          {step === "login" && (
            <label className="remember">
              <input type="checkbox" name="remember" />
              {t(
                "Resta connesso su questo dispositivo per 30 giorni",
                "Stay signed in on this device for 30 days",
              )}
            </label>
          )}
          <button className="primary" disabled={busy}>
            {step === "recover"
              ? t("Invia link", "Send link")
              : step === "password"
                ? t("Salva password", "Save password")
                : t("Accedi", "Sign in")}
          </button>
          {admin && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                notify("");
                change(step === "login" ? "recover" : "login");
              }}
            >
              {step === "login"
                ? t("Password dimenticata?", "Forgot password?")
                : t("Torna all’accesso", "Back to sign in")}
            </button>
          )}
        </form>
      ) : control ? (
        <>
          <h1>Control Center</h1>
          {data.orgs.map((o) => (
            <article key={o.id}>
              {o.name}
              <small>
                {o.active ? t("Attiva", "Active") : t("Sospesa", "Suspended")}
              </small>
            </article>
          ))}
        </>
      ) : (
        <>
          <h1>{company?.name ?? data.name}</h1>
          {admin ? (
            <>
              <select
                aria-label={t("Azienda", "Company")}
                value={org}
                disabled={busy}
                onChange={(e) => {
                  const org = e.target.value;
                  run(async () => {
                    set(await call(mode, { org }));
                    choose({});
                  });
                }}
              >
                {data.orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              {data.role === "agent" && (
                <p>
                  {t(
                    "Accesso agente. Nessuna assegnazione disponibile.",
                    "Agent access. No assignments available.",
                  )}
                </p>
              )}
              {["owner", "admin"].includes(data.role) && (
                <div key={org}>
                  {data.role === "owner" && (
                    <details>
                      <summary>{t("Colore aziendale", "Brand colour")}</summary>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const color = new FormData(e.currentTarget).get(
                            "color",
                          );
                          run(async () => {
                            await call("brand", { org, color });
                            await reload();
                          });
                        }}
                      >
                        <input
                          aria-label={t("Colore", "Colour")}
                          type="color"
                          name="color"
                          defaultValue={company?.brand_color}
                        />
                        <button disabled={busy}>{t("Salva", "Save")}</button>
                      </form>
                    </details>
                  )}
                  {fields.map(([table, title, names]) => (
                    <details key={table}>
                      <summary>{title}</summary>
                      {table !== "prices" && table !== "discounts" && (
                        <select
                          aria-label={title}
                          value={edit[table]?.id ?? ""}
                          onChange={(e) =>
                            choose({
                              ...edit,
                              [table]: data[table].find(
                                (row) => row.id === e.target.value,
                              ),
                            })
                          }
                        >
                          <option value="">{t("Nuovo", "New")}</option>
                          {data[table].map((row) => (
                            <option key={row.id} value={row.id}>
                              {row.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <form
                        key={edit[table]?.id ?? "new"}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const values = Object.fromEntries(
                            new FormData(e.currentTarget),
                          );
                          save(
                            table,
                            Object.fromEntries(
                              Object.entries(values).map(([k, v]) => [
                                k,
                                v || null,
                              ]),
                            ),
                            edit[table]?.id,
                          );
                        }}
                      >
                        {names.map((n) => (
                          <label key={n}>
                            {labels[n]}
                            {options[n] ? (
                              <select
                                name={n}
                                disabled={n === "parent_id" && !!edit[table]}
                                defaultValue={String(edit[table]?.[n] ?? "")}
                                required={
                                  n !== "parent_id" &&
                                  !(n === "list_id" && table === "clients")
                                }
                              >
                                <option value="">—</option>
                                {options[n]?.map((o) => (
                                  <option key={o.id} value={o.id}>
                                    {o.name}
                                  </option>
                                ))}
                              </select>
                            ) : ["name", "packaging"].includes(n) ? (
                              <input
                                required
                                name={n}
                                defaultValue={
                                  edit[table]?.name &&
                                  String(edit[table]?.[n] ?? "")
                                }
                              />
                            ) : (
                              <input
                                required
                                type="number"
                                min={n === "min_qty" ? 1 : 0}
                                max={n === "discount" ? 100 : undefined}
                                step={n === "min_qty" ? 1 : 0.01}
                                defaultValue={Number(
                                  edit[table]?.[n] ?? (n === "min_qty" ? 1 : 0),
                                )}
                                name={n}
                              />
                            )}
                          </label>
                        ))}
                        <button disabled={busy} className="primary">
                          {t("Salva", "Save")}
                        </button>
                      </form>
                      {table === "clients" &&
                        data.clients.map((c) => (
                          <article key={c.id}>
                            {c.name}
                            <button
                              disabled={busy}
                              onClick={() =>
                                save(table, { active: !c.active }, c.id)
                              }
                            >
                              {c.active
                                ? t("Sospendi", "Suspend")
                                : t("Attiva", "Enable")}
                            </button>
                            <button
                              disabled={busy || !c.active}
                              onClick={() => {
                                if (
                                  confirm(
                                    t(
                                      "Sostituire link e PIN e revocare le sessioni?",
                                      "Replace link and PIN and revoke sessions?",
                                    ),
                                  )
                                )
                                  run(async () => {
                                    const r = await call("reset", {
                                      org,
                                      id: c.id,
                                    });
                                    alert(
                                      location.origin +
                                        "/#" +
                                        r.link +
                                        "\nPIN " +
                                        r.pin,
                                    );
                                  });
                              }}
                            >
                              {t("Nuovo accesso", "New credentials")}
                            </button>
                            <button
                              disabled={busy || !c.active}
                              onClick={() => {
                                if (
                                  confirm(
                                    t(
                                      "Sostituire il PIN e revocare tutte le sessioni mantenendo il link?",
                                      "Replace the PIN and revoke all sessions while keeping the link?",
                                    ),
                                  )
                                )
                                  run(async () => {
                                    const result = await call("resetPin", {
                                      org,
                                      id: c.id,
                                    });
                                    alert("PIN " + result.pin);
                                  });
                              }}
                            >
                              {t("Reimposta PIN", "Reset PIN")}
                            </button>
                          </article>
                        ))}
                      {table === "products" &&
                        products.map((p) => (
                          <article key={p.id}>
                            {p.name} · {p.packaging}
                            <button
                              disabled={busy}
                              onClick={() =>
                                save(table, { available: !p.available }, p.id)
                              }
                            >
                              {p.available
                                ? t("Ritira", "Hide")
                                : t("Pubblica", "Show")}
                            </button>
                          </article>
                        ))}
                    </details>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <p>{data.buyer}</p>
              <input
                type="search"
                placeholder={t(
                  "Cerca prodotto o categoria",
                  "Search products or categories",
                )}
                style={{ width: "100%" }}
                value={search}
                onChange={(e) => filter(e.target.value)}
              />
              {products
                .filter((p) =>
                  (p.name + " " + p.category)
                    .toLowerCase()
                    .includes(search.toLowerCase()),
                )
                .map((p) => (
                  <article key={p.id}>
                    <div>
                      <small>{p.category}</small>
                      <strong>{p.name}</strong>
                      <small>
                        {p.packaging} · min. {p.min_qty}
                      </small>
                      {money(p.price)}
                    </div>
                    <div className="row">
                      {[-1, 1].map((delta) => (
                        <button
                          key={delta}
                          disabled={busy || (delta < 0 && !cart[p.id])}
                          aria-label={(delta < 0 ? "-" : "+") + p.name}
                          onClick={() => {
                            request.current = "";
                            update({
                              ...cart,
                              [p.id]: (cart[p.id] || 0) + delta * p.min_qty,
                            });
                          }}
                        >
                          {delta < 0 ? "−" : "+"}
                        </button>
                      ))}
                      <strong>{cart[p.id] || 0}</strong>
                    </div>
                  </article>
                ))}
              {!products.length && (
                <p>
                  {t("Nessun prodotto disponibile", "No products available")}
                </p>
              )}
            </>
          )}
          <h2>{t("Storico ordini", "Order history")}</h2>
          {!data.orders.length && <p>{t("Nessun ordine", "No orders")}</p>}
          {data.orders.map((o) => (
            <details key={o.id}>
              <summary>
                {o.client_name}{" "}
                {new Date(o.created_at).toLocaleString(en ? "en-GB" : "it-IT")}{" "}
                · {money(o.total)} · {statuses[o.status]}
              </summary>
              {o.lines.map((l, i) => (
                <p key={i}>
                  {l.name} · {l.packaging} · {l.quantity} ×{" "}
                  {money(l.unit_price)}
                </p>
              ))}
              {admin && o.status !== "delivered" && (
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await call("status", {
                        org,
                        id: o.id,
                        status:
                          o.status === "submitted" ? "processed" : "delivered",
                      });
                      await reload();
                    })
                  }
                >
                  {t("Avanza stato", "Advance status")}
                </button>
              )}
            </details>
          ))}
          {!admin && selected.length > 0 && (
            <footer>
              <strong>{money(total)}</strong>
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      selected
                        .map((p) => p.name + " × " + cart[p.id])
                        .join("\n") +
                        "\n" +
                        money(total),
                    )
                  )
                    run(async () => {
                      request.current ||= crypto.randomUUID();
                      await call("checkout", {
                        key: request.current,
                        items: selected.map((p) => ({
                          id: p.id,
                          quantity: cart[p.id],
                        })),
                      });
                      update({});
                      request.current = "";
                      await reload();
                      notify(t("Ordine ricevuto", "Order received"));
                    });
                }}
              >
                {t("Conferma ordine", "Confirm order")}
              </button>
            </footer>
          )}
        </>
      )}
    </main>
  );
}
