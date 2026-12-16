import { Access } from "../access";
import { Outbox } from "./outbox";
import { useState } from "react";
import { call, values, type Props } from "../model";
export function Center(props: Props) {
  const { data, t, run, reload, notify, busy } = props;
  const [users, view] = useState(false);
  const [id, select] = useState("");
  const [creating, create] = useState(false);
  const [q, search] = useState("");
  const [filter, setFilter] = useState("all");
  const org = data.orgs.find((o) => o.id === id);
  function send(action: string, params: object) {
    run(async () => {
      const result = await call(action, { org: id, ...params });
      await reload();
      if (result.id) {
        select(result.id);
        create(false);
      }
      notify(
        action === "simulate"
          ? t("Simulazioni elaborate", "Simulations processed") +
              " · " +
              result.length
          : t("Salvato", "Saved"),
      );
    });
  }
  return (
    <>
      <h1>Control Center</h1>
      <nav className="tabs">
        <button aria-pressed={!users} onClick={() => view(false)}>
          {t("Aziende", "Companies")}
        </button>
        <button aria-pressed={users} onClick={() => view(true)}>
          {t("Utenti e autorizzazioni", "Users & access")}
        </button>
      </nav>
      {users ? (
        <Access props={props} />
      ) : (
        <>
          <div className="stats">
            {[
              [t("Aziende", "Companies"), data.orgs.length],
              [t("Attive", "Active"), data.orgs.filter((o) => o.active).length],
              [
                t("Sospese", "Suspended"),
                data.orgs.filter((o) => !o.active).length,
              ],
              ["Demo", data.orgs.filter((o) => o.demo).length],
            ].map(([label, count]) => (
              <section key={label}>
                <small>{label}</small>
                <strong>{count}</strong>
              </section>
            ))}
          </div>
          <div className="row">
            <h2>{t("Organizzazioni", "Organisations")}</h2>
            <button
              className="primary"
              onClick={() => {
                select("");
                create(true);
              }}
            >
              {t("Nuova azienda", "New company")}
            </button>
          </div>
          <div className="tools">
            <input
              type="search"
              value={q}
              onChange={(e) => search(e.target.value)}
              placeholder={t("Cerca azienda", "Find company")}
            />
            <select
              aria-label={t("Filtro aziende", "Company filter")}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">{t("Tutte", "All")}</option>
              <option value="active">{t("Attive", "Active")}</option>
              <option value="inactive">{t("Sospese", "Suspended")}</option>
              <option value="demo">Demo</option>
            </select>
          </div>
          <div className="grid">
            {data.orgs
              .filter(
                (o) =>
                  o.name.toLowerCase().includes(q.toLowerCase()) &&
                  (filter === "all" ||
                    (filter === "active" && o.active) ||
                    (filter === "inactive" && !o.active) ||
                    (filter === "demo" && o.demo)),
              )
              .map((o) => (
                <section key={o.id}>
                  <strong>{o.name}</strong>
                  <p>
                    <span className="tag">
                      {o.active
                        ? t("Attiva", "Active")
                        : t("Sospesa", "Suspended")}
                    </span>{" "}
                    {o.demo && <span className="tag">Demo</span>}
                  </p>
                  <small>
                    {t("Membri attivi", "Active members")}:{" "}
                    {
                      data.members.filter(
                        (m) => m.organization_id === o.id && m.active,
                      ).length
                    }
                  </small>
                  <button
                    aria-pressed={id === o.id}
                    onClick={() => {
                      select(o.id);
                      create(false);
                    }}
                  >
                    {t("Gestisci azienda", "Manage company")}
                  </button>
                </section>
              ))}
          </div>
          {(creating || org) && (
            <div key={id}>
              <div className="row">
                <h2>{org?.name ?? t("Nuova azienda", "New company")}</h2>
                <button
                  onClick={() => {
                    select("");
                    create(false);
                  }}
                >
                  {t("Chiudi", "Close")}
                </button>
              </div>
              <form
                className="editor"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fields = values(e.currentTarget);
                  send("company", {
                    ...fields,
                    brand_color: "#d71938",
                    demo: fields.demo === "on",
                  });
                }}
              >
                <label>
                  {t("Nome", "Name")}
                  <input name="name" required defaultValue={org?.name} />
                </label>
                <label>
                  Slug
                  <input
                    name="slug"
                    required
                    pattern="[a-z0-9]+(-[a-z0-9]+)*"
                    defaultValue={org?.slug}
                  />
                </label>
                <label>
                  Logo HTTPS
                  <input
                    name="logo_url"
                    type="url"
                    pattern="https://.*"
                    defaultValue={org?.logo_url ?? ""}
                  />
                </label>
                <label className="remember">
                  <input
                    name="demo"
                    type="checkbox"
                    defaultChecked={org?.demo}
                  />
                  Demo
                </label>
                <button className="primary" disabled={busy}>
                  {t("Salva azienda", "Save company")}
                </button>
              </form>
              {org && (
                <>
                  <div className="tools">
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (confirm(org.name + "?"))
                          send("activation", { active: !org.active });
                      }}
                    >
                      {org.active
                        ? t("Sospendi", "Suspend")
                        : t("Attiva", "Activate")}
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => send("simulate", {})}
                    >
                      SBO Mail · {t("Simula coda", "Simulate queue")}
                    </button>
                  </div>
                  <Outbox org={id} props={props} />
                  <button onClick={() => view(true)}>
                    {t("Gestisci team", "Manage team")}
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
