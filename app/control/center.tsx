import { useState } from "react";
import { call, values, type Props } from "../model";
export function Center({ data, t, run, reload, notify, busy }: Props) {
  const [id, select] = useState("");
  const [creating, create] = useState(false);
  const [q, search] = useState("");
  const [filter, setFilter] = useState("all");
  const org = data.orgs.find((o) => o.id === id);
  function send(action: string, params: object) {
    run(async () => {
      const result = await call(action, { org: id, ...params });
      await reload();
      if (result.id) { select(result.id); create(false); }
      notify(
        action === "simulate"
          ? t("Simulazioni elaborate", "Simulations processed") +
              " · " +
              result.length
          : t("Salvato", "Saved"),
      );
    });
  }
  const roles = {
    owner: t("Titolare", "Owner"),
    admin: t("Amministratore", "Admin"),
    staff: t("Collaboratore", "Staff"),
    agent: t("Agente", "Agent"),
  };
  const options = Object.entries(roles).map(([v, s]) => (
    <option key={v} value={v}>
      {s}
    </option>
  ));
  return (
    <>
      <h1>Control Center</h1>
      <div className="stats">
        {[[t("Aziende", "Companies"), data.orgs.length], [t("Attive", "Active"), data.orgs.filter(o => o.active).length], [t("Sospese", "Suspended"), data.orgs.filter(o => !o.active).length], ["Demo", data.orgs.filter(o => o.demo).length]].map(([label, count]) => <section key={label}><small>{label}</small><strong>{count}</strong></section>)}
      </div>
      <div className="row"><h2>{t("Organizzazioni", "Organisations")}</h2><button className="primary" onClick={() => { select(""); create(true); }}>{t("Nuova azienda", "New company")}</button></div>
      <div className="tools">
        <input type="search" value={q} onChange={e => search(e.target.value)} placeholder={t("Cerca azienda", "Find company")} />
        <select aria-label={t("Filtro aziende", "Company filter")} value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">{t("Tutte", "All")}</option><option value="active">{t("Attive", "Active")}</option><option value="inactive">{t("Sospese", "Suspended")}</option><option value="demo">Demo</option>
        </select>
      </div>
      <div className="grid">
        {data.orgs.filter(o => o.name.toLowerCase().includes(q.toLowerCase()) && (filter === "all" || (filter === "active" && o.active) || (filter === "inactive" && !o.active) || (filter === "demo" && o.demo))).map(o => <section key={o.id}><strong>{o.name}</strong><p><span className="tag">{o.active ? t("Attiva", "Active") : t("Sospesa", "Suspended")}</span> {o.demo && <span className="tag">Demo</span>}</p><small>{t("Membri attivi", "Active members")}: {data.members.filter(m => m.organization_id === o.id && m.active).length}</small><button aria-pressed={id === o.id} onClick={() => { select(o.id); create(false); }}>{t("Gestisci azienda", "Manage company")}</button></section>)}
      </div>
      {(creating || org) && <div key={id}>
        <div className="row"><h2>{org?.name ?? t("Nuova azienda", "New company")}</h2><button onClick={() => { select(""); create(false); }}>{t("Chiudi", "Close")}</button></div>
        <form
          className="editor"
          onSubmit={(e) => {
            e.preventDefault();
            const fields = values(e.currentTarget);
            send("company", { ...fields, demo: fields.demo === "on" });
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
          <label>
            {t("Colore", "Colour")}
            <input
              name="brand_color"
              type="color"
              defaultValue={org?.brand_color ?? "#d71938"}
            />
          </label>
          <label className="remember">
            <input name="demo" type="checkbox" defaultChecked={org?.demo} />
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
              <button disabled={busy} onClick={() => send("simulate", {})}>
                SBO Mail · {t("Simula coda", "Simulate queue")}
              </button>
            </div>
            <h2>{t("Titolare e collaboratori", "Owner and team")}</h2>
            <form
              className="editor"
              onSubmit={(e) => {
                e.preventDefault();
                send("invite", values(e.currentTarget));
              }}
            >
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  required
                  placeholder="team@example.invalid"
                />
              </label>
              <label>
                {t("Ruolo", "Role")}
                <select name="role">{options}</select>
              </label>
              <button disabled={busy}>
                {t("Assegna o invita", "Assign or invite")}
              </button>
            </form>
            {data.members
              .filter((m) => m.organization_id === id)
              .map((m) => (
                <form
                  key={m.user_id}
                  className="editor"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = values(e.currentTarget);
                    send("member", {
                      id: m.user_id,
                      role: v.role,
                      active: v.active === "on",
                    });
                  }}
                >
                  <strong>{m.email}</strong>
                  <select
                    aria-label={m.email}
                    name="role"
                    defaultValue={m.role}
                  >
                    {options}
                  </select>
                  <label className="remember">
                    <input
                      name="active"
                      type="checkbox"
                      defaultChecked={m.active}
                    />
                    {t("Attivo", "Active")}
                  </label>
                  <button disabled={busy}>{t("Salva", "Save")}</button>
                </form>
              ))}
          </>
        )}
      </div>}
    </>
  );
}
