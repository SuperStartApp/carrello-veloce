import { Access } from "./access";
import { useState } from "react";
import {
  call,
  values,
  money,
  avail,
  type Props,
  type Product,
  type Choice,
} from "./model";
import { Orders } from "./orders";
import { Products } from "./products";
import { AgentStudio } from "./agent";
import {
  Boxes,
  ClipboardList,
  Users,
  LayoutDashboard,
  Tags,
  Plus,
  MessageCircle,
} from "lucide-react";
export function Studio(props: Props) {
  const { data, t, run, busy, reload, notify } = props;
  const { org, role, orders, products, clients, categories, price_lists } =
    data;
  const [tab, view] = useState("home"),
    [editing, edit] = useState<string>(),
    [q, search] = useState("");
  const [selectedProduct, selectProduct] = useState<Product>();
  const [priceProducts, priceOptions] = useState<Product[]>(products);
  const [access, show] = useState<{
    id: string;
    pin: string;
    link: string | null;
  }>();
  const [preview, setPreview] = useState<{
    to: string[];
    subject: string;
    html: string;
    reference: string;
    simulated: boolean;
  }>();
  const manage = ["admin", "owner"].includes(role);
  function open(s: string) {
    view(s);
    if (s === "prices")
      run(async () => {
        const all: Product[] = [];
        for (let page = 0; ; page++) {
          const part = await call("catalog", { org, page, limit: 500 });
          all.push(...part.rows);
          if (!part.rows.length || all.length >= part.count) break;
        }
        priceOptions(all);
      });
    edit(undefined);
    show(undefined);
    notify("");
  }
  const tabs = [
    ["home", t("Panoramica", "Overview"), LayoutDashboard],
    ["orders", t("Ordini", "Orders"), ClipboardList],
    ["products", t("Catalogo", "Catalogue"), Boxes],
    ["clients", t("Clienti", "Clients"), Users],
    ["prices", t("Listini", "Pricing"), Tags],
  ] as const;
  const tables: Record<string, string[]> = {
    brands: ["name", "producer"],
    categories: ["name", "parent_id"],
    products: [
      "sku",
      "name",
      "category_id",
      "brand_id",
      "active",
      "allow_free",
      "packaging",
      "unit",
      "min_qty",
      "multiple",
      "base_price",
      "vat",
      "availability",
      "image_url",
    ],
    clients: [
      "name",
      "contact",
      "phone",
      "email",
      "address",
      "agent_id",
      "list_id",
      "discount",
    ],
    price_lists: ["name"],
    discounts: ["list_id", "category_id", "discount"],
    prices: ["client_id", "product_id", "price"],
  };
  const labels: Record<string, string> = {
    name: t("Nome", "Name"),
    producer: t("Produttore", "Producer"),
    brand_id: t("Marchio", "Brand"),
    active: t("Prodotto attivo", "Active product"),
    allow_free: t(
      "Consenti prezzo zero per tutti i clienti",
      "Allow zero price for all customers",
    ),
    parent_id: t("Categoria madre", "Parent category"),
    category_id: t("Categoria", "Category"),
    packaging: t("Confezione", "Packaging"),
    unit: t("Unità di vendita", "Sales unit"),
    sku: t("Codice articolo", "SKU"),
    min_qty: t("Minimo", "Minimum"),
    multiple: t("Multiplo", "Step"),
    base_price: t("Imponibile €", "Net price €"),
    vat: t("IVA %", "VAT %"),
    availability: t("Disponibilità", "Availability"),
    image_url: t("Immagine HTTPS", "Image HTTPS"),
    contact: t("Referente", "Contact"),
    phone: t("Telefono", "Phone"),
    email: "Email",
    address: t("Indirizzo", "Address"),
    agent_id: t("Agente", "Agent"),
    list_id: t("Listino", "Price list"),
    discount: t("Sconto %", "Discount %"),
    client_id: t("Cliente", "Customer"),
    product_id: t("Prodotto", "Product"),
    price: t("Prezzo netto €", "Net price €"),
  };
  const options: Record<string, Choice[]> = {
    brand_id: data.brands,
    active: [
      { id: "true", name: t("Sì", "Yes") },
      { id: "false", name: t("No", "No") },
    ],
    allow_free: [
      { id: "false", name: t("No", "No") },
      { id: "true", name: t("Sì", "Yes") },
    ],
    parent_id: categories,
    category_id: categories,
    list_id: price_lists,
    agent_id: data.agents?.map((m) => ({ id: m.user_id, name: m.email })),
    client_id: clients,
    product_id: priceProducts,
    availability: [
      { id: "available", name: t("Disponibile", "Available") },
      { id: "unavailable", name: t("Non disponibile", "Unavailable") },
      { id: "request", name: t("Su richiesta", "On request") },
    ],
  };
  function save(table: string, fields: object, id?: string) {
    run(async () => {
      await call("save", { table, org, values: fields, id });
      await reload();
      edit(undefined);
      notify(t("Salvato", "Saved"));
    });
  }
  function form(table: string, row?: Choice) {
    const current: Record<string, unknown> = { ...row };
    return (
      <form
        className="editor"
        key={table + row?.id}
        onSubmit={(e) => {
          e.preventDefault();
          const fields: Record<string, string | null | boolean> =
            Object.fromEntries(
              Object.entries(values(e.currentTarget)).map(([k, v]) => [
                k,
                v.trim() || null,
              ]),
            );
          if (table === "products") {
            fields.active = fields.active === "true";
            fields.allow_free = fields.allow_free === "true";
            fields.available = fields.availability !== "unavailable";
            fields.on_request = fields.availability === "request";
            delete fields.availability;
          }
          save(table, fields, row?.id);
        }}
      >
        {tables[table].map((n) => {
          const count = ["min_qty", "multiple"].includes(n),
            numeric =
              count || ["vat", "base_price", "discount", "price"].includes(n);
          const required =
            ![
              "brand_id",
              "producer",
              "parent_id",
              "agent_id",
              "contact",
              "address",
              "email",
              "phone",
              "image_url",
            ].includes(n) && !(table === "clients" && n === "list_id");
          const initial =
            n === "availability"
              ? row
                ? avail(row as Product)
                : "available"
              : String(
                  current[n] ??
                    (n === "active"
                      ? true
                      : n === "allow_free"
                        ? false
                        : count
                          ? 1
                          : n === "unit"
                            ? "pz"
                            : numeric
                              ? 0
                              : ""),
                );
          return (
            <label key={n}>
              {labels[n]}
              {options[n] ? (
                <select
                  name={n}
                  required={required}
                  defaultValue={initial}
                  disabled={n === "parent_id" && !!row}
                >
                  {n !== "availability" && <option value="">—</option>}
                  {options[n].map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  name={n}
                  required={required}
                  defaultValue={initial}
                  type={
                    numeric
                      ? "number"
                      : n === "email"
                        ? "email"
                        : n === "image_url"
                          ? "url"
                          : "text"
                  }
                  pattern={n === "image_url" ? "https://.*" : undefined}
                  min={count ? 1 : 0}
                  max={
                    count
                      ? 100000
                      : ["vat", "discount"].includes(n)
                        ? 100
                        : undefined
                  }
                  step={count ? 1 : 0.01}
                />
              )}
            </label>
          );
        })}
        <button className="primary" disabled={busy}>
          {t("Salva", "Save")}
        </button>
      </form>
    );
  }
  const pending = orders.filter((o) => o.status === "submitted").length;
  async function copyCredential(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify(t("Copiato negli appunti.", "Copied to clipboard."));
    } catch {
      notify(
        t(
          "Seleziona il campo e copia manualmente.",
          "Select the field and copy manually.",
        ),
      );
    }
  }
  function credentials(id: string, action: string) {
    if (
      confirm(
        action === "reset"
          ? t(
              "Sostituire link e PIN e revocare le sessioni?",
              "Replace link and PIN and revoke sessions?",
            )
          : t(
              "Cambiare PIN mantenendo il link e revocare le sessioni?",
              "Change PIN and revoke sessions while keeping the link?",
            ),
      )
    )
      run(async () => {
        show(undefined);
        try {
          setPreview(undefined);
          show({ id, ...(await call(action, { org, id })) });
          await reload();
        } catch (error) {
          if (action === "resetPin") {
            notify(
              t(
                "PIN non aggiornato. Se il cliente non ha ancora un link, usa Nuovo accesso; altrimenti verifica i permessi e riprova.",
                "PIN not updated. If the customer has no link yet, use New credentials; otherwise check permissions and retry.",
              ),
            );
            return;
          }
          throw error;
        }
      });
  }
  if (role === "agent") return <AgentStudio {...props} />;
  return (
    <>
      <div className="row">
        <small>
          BUSINESS STUDIO ·{" "}
          {t(
            role === "owner"
              ? "Titolare"
              : role === "admin"
                ? "Amministratore"
                : "Collaboratore",
            role === "owner"
              ? "Owner"
              : role === "admin"
                ? "Administrator"
                : "Staff",
          )}
        </small>
        <select
          aria-label={t("Azienda", "Company")}
          value={org}
          disabled={busy}
          onChange={(e) => {
            const id = e.target.value;
            run(() => reload(id));
          }}
        >
          {data.orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </div>
      {role !== "agent" && (
        <nav className="tabs">
          {tabs.slice(0, manage ? 5 : 2).map(([v, s, Icon]) => (
            <button
              key={v}
              disabled={busy}
              aria-pressed={tab === v}
              onClick={() => open(v)}
            >
              <Icon />
              {s}
            </button>
          ))}
          {role === "owner" && (
            <button
              disabled={busy}
              aria-pressed={tab === "team"}
              onClick={() => open("team")}
            >
              {t("Team", "Team")}
            </button>
          )}
        </nav>
      )}
      {role === "owner" && tab === "team" && <Access props={props} team />}
      {role !== "agent" && tab === "home" && (
        <>
          <div className="stats">
            {[
              [t("Da confermare", "To confirm"), pending],
              [
                t("Ordini attivi", "Open orders"),
                orders.filter(
                  (o) => !["cancelled", "delivered"].includes(o.status),
                ).length,
              ],
              [
                t("Clienti attivi", "Active clients"),
                clients.filter((c) => c.active).length,
              ],
              [
                t("Totale non annullato", "Non-cancelled total"),
                money(
                  orders.reduce(
                    (sum, o) => sum + (o.status === "cancelled" ? 0 : o.total),
                    0,
                  ),
                ),
              ],
            ].map(([s, n]) => (
              <section key={s}>
                <small>{s}</small>
                <strong>{n}</strong>
              </section>
            ))}
          </div>
          <Orders
            {...props}
            data={{
              ...data,
              orders: orders.filter((o) => o.status === "submitted"),
            }}
          />
        </>
      )}
      {tab === "orders" && <Orders {...props} />}
      {tab === "products" && (
        <>
          <details>
            <summary>
              {t("Marchi e produttori", "Brands and producers")} ·{" "}
              {data.brands.length}
            </summary>
            {form("brands")}
            {data.brands.map((b) => (
              <details key={b.id}>
                <summary>
                  {b.name} {b.producer}
                </summary>
                {form("brands", b)}
              </details>
            ))}
          </details>
          <details>
            <summary>{t("Categorie", "Categories")}</summary>
            {form("categories")}
            {categories.map((c) => (
              <details key={c.id}>
                <summary>
                  {categories.find((p) => p.id === c.parent_id)?.name} /{" "}
                  {c.name}
                </summary>
                {form("categories", c)}
              </details>
            ))}
          </details>
          <div className="row">
            <h2>{t("Prodotti", "Products")}</h2>
            <button
              className="primary"
              onClick={() => edit(editing === undefined ? "" : undefined)}
            >
              <Plus />
              {editing === undefined
                ? t("Nuovo prodotto", "New product")
                : t("Chiudi", "Close")}
            </button>
          </div>
          {editing !== undefined &&
            form(
              "products",
              selectedProduct?.id === editing ? selectedProduct : undefined,
            )}
          <Products
            key={org}
            {...props}
            edit={(p) => {
              selectProduct(p);
              edit(p.id);
              window.scrollTo(0, 0);
            }}
          />
        </>
      )}
      {(tab === "clients" || role === "agent") && (
        <>
          <div className="row">
            <h2>{t("Clienti", "Customers")}</h2>
            {manage && (
              <button
                className="primary"
                onClick={() => edit(editing === undefined ? "" : undefined)}
              >
                {editing === undefined
                  ? t("Nuovo cliente", "New customer")
                  : t("Chiudi", "Close")}
              </button>
            )}
          </div>
          {manage &&
            editing !== undefined &&
            form(
              "clients",
              clients.find((c) => c.id === editing),
            )}
          <input
            type="search"
            placeholder={t("Cerca cliente", "Find customer")}
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {clients
            .filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))
            .map((c) => (
              <section key={c.id}>
                <strong>{c.name}</strong>
                {manage && (
                  <span className="tag">
                    {!c.active
                      ? t("Accesso sospeso", "Access suspended")
                      : c.hasAccess || access?.id === c.id
                        ? t("Accesso attivato", "Access activated")
                        : c.hasAccess === false
                          ? t("Non attivato", "Not activated")
                          : t("Accesso da verificare", "Access unverified")}
                  </span>
                )}
                <small>
                  {t("Agente", "Agent")}:{" "}
                  {data.agents?.find((a) => a.user_id === c.agent_id)?.email ??
                    "—"}{" "}
                  · {t("Listino", "Price list")}:{" "}
                  {price_lists.find((l) => l.id === c.list_id)?.name ?? "—"} ·{" "}
                  {c.active ? t("Attivo", "Active") : t("Sospeso", "Suspended")}
                </small>
                <p>
                  {[c.contact, c.email, c.phone, c.address]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {manage && (
                  <>
                    <div className="tools">
                      <button
                        onClick={() => {
                          edit(c.id);
                          window.scrollTo(0, 0);
                        }}
                      >
                        {t("Modifica", "Edit")}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => {
                          show(undefined);
                          save("clients", { active: !c.active }, c.id);
                        }}
                      >
                        {c.active
                          ? t("Sospendi", "Suspend")
                          : t("Attiva", "Activate")}
                      </button>
                      <button
                        disabled={busy || !c.active}
                        onClick={() => credentials(c.id, "reset")}
                      >
                        {t("Nuovo accesso", "New credentials")}
                      </button>
                      <button
                        disabled={busy || !c.active || c.hasAccess === false}
                        onClick={() => credentials(c.id, "resetPin")}
                      >
                        {t("Reimposta PIN", "Reset PIN")}
                      </button>
                    </div>
                    {access?.id === c.id && (
                      <section
                        aria-label={t(
                          "Credenziali cliente",
                          "Customer credentials",
                        )}
                      >
                        <h3>
                          {t("Accesso cliente pronto", "Customer access ready")}{" "}
                          · {c.name}
                        </h3>
                        <p>
                          {t(
                            "Consegna manualmente il link e il PIN su canali separati. Nessuna email viene inviata automaticamente. Copia le credenziali prima di chiudere.",
                            "Share the link and PIN manually through separate channels. No automatic email is sent. Copy the credentials before closing.",
                          )}
                        </p>
                        {access.link ? (
                          <>
                            <label>
                              {t("Link personale", "Personal link")}
                              <input
                                readOnly
                                value={location.origin + "/#" + access.link}
                                onFocus={(event) => event.target.select()}
                              />
                            </label>
                            <div className="tools">
                              <button
                                type="button"
                                onClick={() =>
                                  copyCredential(
                                    location.origin + "/#" + access.link,
                                  )
                                }
                              >
                                {t("Copia link", "Copy link")}
                              </button>
                              <a
                                href={location.origin + "/#" + access.link}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {t(
                                  "Apri portale cliente",
                                  "Open customer portal",
                                )}
                              </a>
                              <button
                                type="button"
                                disabled={busy || !c.email}
                                onClick={() =>
                                  run(async () =>
                                    setPreview(
                                      await call("customerMail", {
                                        org,
                                        id: c.id,
                                        link: access.link,
                                      }),
                                    ),
                                  )
                                }
                              >
                                {t("Anteprima email", "Preview email")}
                              </button>
                            </div>
                            {!c.email && (
                              <small>
                                {t(
                                  "Aggiungi un indirizzo email per l’anteprima.",
                                  "Add an email address for a preview.",
                                )}
                              </small>
                            )}
                            {preview && (
                              <section>
                                <strong>{preview.subject}</strong>
                                <p>{preview.to[0]}</p>
                                <iframe
                                  sandbox=""
                                  referrerPolicy="no-referrer"
                                  title={t("Anteprima", "Preview")}
                                  srcDoc={preview.html}
                                />
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    run(async () => {
                                      const r = await call("customerMail", {
                                        org,
                                        id: c.id,
                                        link: access.link,
                                        confirm: preview.reference,
                                      });
                                      if (!r.simulated) {
                                        setPreview(undefined);
                                        notify(
                                          t(
                                            "Richiesta accettata da Resend",
                                            "Request accepted by Resend",
                                          ),
                                        );
                                      } else {
                                        setPreview(undefined);
                                        notify(
                                          t(
                                            "Simulazione registrata. Nessuna email inviata.",
                                            "Simulation recorded. No email sent.",
                                          ),
                                        );
                                      }
                                    })
                                  }
                                >
                                  {preview.simulated
                                    ? t(
                                        "Conferma simulazione Resend",
                                        "Confirm Resend simulation",
                                      )
                                    : t(
                                        "Conferma invio del link",
                                        "Confirm sending the link",
                                      )}
                                </button>
                              </section>
                            )}
                          </>
                        ) : (
                          <p>
                            {t(
                              "Il link precedente rimane valido. Se non lo possiedi, usa Nuovo accesso per generarne un altro insieme a un nuovo PIN.",
                              "The previous link remains valid. If you no longer have it, use New credentials to generate a replacement link and PIN.",
                            )}
                          </p>
                        )}
                        <label>
                          {t("PIN personale", "Personal PIN")}
                          <input
                            readOnly
                            value={access.pin}
                            onFocus={(event) => event.target.select()}
                          />
                        </label>
                        <div className="tools">
                          <button
                            type="button"
                            onClick={() => copyCredential(access.pin)}
                          >
                            {t("Copia PIN", "Copy PIN")}
                          </button>
                          {c.phone && (
                            <a
                              target="_blank"
                              rel="noopener noreferrer"
                              href={
                                "https://wa.me/" + c.phone.replace(/\D/g, "")
                              }
                            >
                              <MessageCircle />
                              {t(
                                "Apri WhatsApp e incolla solo il PIN",
                                "Open WhatsApp and paste only the PIN",
                              )}
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              show(undefined);
                              setPreview(undefined);
                            }}
                          >
                            {t("Chiudi credenziali", "Close credentials")}
                          </button>
                        </div>
                        <small>
                          {t(
                            "Per provare come cliente, apri il link e inserisci il PIN. Non condividere entrambi nello stesso messaggio.",
                            "To test as a customer, open the link and enter the PIN. Do not share both in the same message.",
                          )}
                        </small>
                      </section>
                    )}
                  </>
                )}
              </section>
            ))}
        </>
      )}
      {tab === "prices" && (
        <>
          <details open>
            <summary>{t("Listini condivisi", "Shared lists")}</summary>
            {form("price_lists")}
            {price_lists.map((l) => (
              <details key={l.id}>
                <summary>
                  {l.name} · {clients.filter((c) => c.list_id === l.id).length}{" "}
                  {t("clienti", "customers")} ·{" "}
                  {data.discounts.filter((d) => d.list_id === l.id).length}{" "}
                  {t("sconti", "discounts")}
                </summary>
                {form("price_lists", l)}
              </details>
            ))}
          </details>
          <details>
            <summary>{t("Sconti per categoria", "Category discounts")}</summary>
            {form("discounts")}
            {data.discounts.map((d) => (
              <p key={d.list_id + d.category_id}>
                {price_lists.find((l) => l.id === d.list_id)?.name} ·{" "}
                {categories.find((c) => c.id === d.category_id)?.name} ·{" "}
                {d.discount}%
              </p>
            ))}
          </details>
          <details>
            <summary>{t("Prezzi personalizzati", "Custom prices")}</summary>
            {form("prices")}
            {data.prices.map((d) => (
              <p key={d.client_id + d.product_id}>
                {clients.find((c) => c.id === d.client_id)?.name} ·{" "}
                {priceProducts.find((p) => p.id === d.product_id)?.name} ·{" "}
                {money(d.price)}
              </p>
            ))}
          </details>
        </>
      )}
    </>
  );
}
