import { useState } from "react";
import { call, values, type Props } from "../model";
export function Center({ data, t, run, reload, notify, busy }: Props) {
  const [id, select] = useState("");
  const org = data.orgs.find((o) => o.id === id);
  function send(action: string, params: object) {
    run(async () => {
      const result = await call(action, { org: id, ...params });
      await reload();
      if (result.id) select(result.id);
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
      <div className="tools">
        <select
          aria-label={t("Azienda", "Company")}
          value={id}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">{t("Nuova azienda", "New company")}</option>
          {data.orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
              {o.demo ? " · Demo" : ""}
              {o.active ? "" : " ⏸"}
            </option>
          ))}
        </select>
      </div>
      <div key={id}>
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
              defaultValue={org?.brand_color ?? "#146755"}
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
      </div>
    </>
  );
}
