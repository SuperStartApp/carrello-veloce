import { useEffect, useState } from "react";
import { call, values, type Props, type Member } from "./model";
import { Copy, ShieldCheck, Users, History } from "lucide-react";
type User = {
  id: string;
  first: string;
  last: string;
  email: string;
  status: string;
  google: boolean;
  verified: boolean;
  operator: boolean;
  lastLogin: string;
  memberships: Member[];
};
type Directory = {
  users: User[];
  actor: string;
  authMail: boolean;
  history: {
    id: string;
    operation: string;
    actor: string;
    target: string;
    created_at: string;
  }[];
};
export function Access({
  props,
  team = false,
}: {
  props: Props;
  team?: boolean;
}) {
  const { data, t, run, busy, notify } = props;
  const [directory, set] = useState<Directory>(),
    [q, search] = useState(""),
    [secret, reveal] = useState(""),
    [revision, refresh] = useState(0);
  const org = team ? data.org : "";
  useEffect(() => {
    let live = true;
    call(team ? "teamList" : "directory", { org })
      .then((d) => {
        if (live) set(d);
      })
      .catch(() => {
        if (live) notify("Accesso negato / Access denied");
      });
    return () => {
      live = false;
    };
  }, [org, team, revision, notify]);
  useEffect(() => {
    if (!secret) return;
    const timer = setTimeout(() => reveal(""), 60000);
    return () => clearTimeout(timer);
  }, [secret]);
  const roles: Record<string, string> = {
    ...(!team
      ? ({ owner: t("Titolare", "Owner") } as Record<string, string>)
      : {}),
    admin: t("Amministratore", "Admin"),
    staff: t("Collaboratore", "Staff"),
    agent: t("Agente", "Agent"),
  };
  const labels: Record<string, string> = {
    active: t("Attivo", "Active"),
    pending: t("Da attivare", "Pending"),
    expired: t("Scaduto", "Expired"),
    suspended: t("Sospeso", "Suspended"),
  };
  const options = Object.entries(roles).map(([v, s]) => (
    <option key={v} value={v}>
      {s}
    </option>
  ));
  const company = (id: string) => data.orgs.find((o) => o.id === id)?.name;
  function send(action: string, params: object) {
    run(async () => {
      reveal("");
      const result = await call(action, { org, ...params });
      reveal(result.temporary ?? "");
      refresh((v) => v + 1);
      notify(t("Operazione completata", "Saved"));
    });
  }
  if (!directory) return <p>{t("Caricamento…", "Loading…")}</p>;
  const account = (id: string) =>
    directory.users.find((u) => u.id === id)?.email ?? id;
  const list = directory.users.filter((u) =>
    q
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((word) =>
        [
          u.first,
          u.last,
          u.email,
          labels[u.status],
          u.operator ? "Control Center operator" : "",
          ...u.memberships.flatMap((m) => [
            company(m.organization_id),
            m.role,
            roles[m.role],
            m.active ? "" : labels.suspended,
          ]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(word),
      ),
  );
  return (
    <div className="access">
      <div className="row">
        <h2>
          <ShieldCheck />{" "}
          {team
            ? t("Il mio team", "My team")
            : t("Utenti e autorizzazioni", "Users & access")}
        </h2>
        <span className="tag">{list.length}</span>
      </div>
      <details>
        <summary>
          <Users /> {t("Crea o associa utente", "Create or assign user")}
        </summary>
        <p>
          {t(
            "Per un account esistente viene aggiunto solo il ruolo aziendale.",
            "Existing accounts only receive the company role.",
          )}
        </p>
        {!directory.authMail && (
          <p>
            {t(
              "Inviti email disattivati. Puoi associare account verificati.",
              "Email invitations disabled. Verified accounts can be assigned.",
            )}
          </p>
        )}
        <form
          className="editor"
          onSubmit={(e) => {
            e.preventDefault();
            const v = values(e.currentTarget);
            if (
              v.mode === "temporary" &&
              !confirm(
                t(
                  "Confermi di aver verificato l’identità e l’indirizzo email del destinatario su un canale indipendente?",
                  "Have you independently verified the recipient’s identity and email address?",
                ),
              )
            )
              return;
            send(team ? "teamInvite" : "provision", {
              verifiedDelivery: v.mode === "temporary",
              ...v,
              temporary: v.mode === "temporary",
              google: v.google === "on",
            });
          }}
        >
          <label>
            {t("Nome", "First name")}
            <input name="first" required maxLength={80} />
          </label>
          <label>
            {t("Cognome", "Last name")}
            <input name="last" required maxLength={80} />
          </label>
          <label>
            Email
            <input type="email" name="email" required />
          </label>
          {!team && (
            <label>
              {t("Azienda", "Company")}
              <select name="org" required>
                {data.orgs
                  .filter((o) => o.active)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label>
            {t("Ruolo", "Role")}
            <select name="role" defaultValue="staff">
              {options}
            </select>
          </label>
          {!team && (
            <>
              <label>
                {t("Attivazione", "Activation")}
                <select name="mode">
                  <option value="link">
                    {t("Link monouso", "One-time link")}
                  </option>
                  <option value="temporary">
                    {t("Password temporanea", "Temporary password")}
                  </option>
                </select>
              </label>
              <label className="remember">
                <input type="checkbox" name="google" />
                {t("Autorizza Google", "Allow Google")}
              </label>
            </>
          )}
          <button disabled={busy} className="primary">
            {t("Crea o associa", "Create or assign")}
          </button>
        </form>
      </details>
      {secret && (
        <section role="alert">
          <strong>
            {t(
              "Password temporanea · scade in 24 ore",
              "Temporary password · expires in 24 hours",
            )}
          </strong>
          <p>
            {t(
              "Visibile una volta per 60 secondi. Consegnala su un canale sicuro.",
              "Shown once for 60 seconds. Use a secure channel.",
            )}
          </p>
          <code>{secret}</code>
          <div className="tools">
            <button
              onClick={() => run(() => navigator.clipboard.writeText(secret))}
            >
              <Copy />
              {t("Copia", "Copy")}
            </button>
            <button onClick={() => reveal("")}>{t("Nascondi", "Hide")}</button>
          </div>
        </section>
      )}
      <input
        type="search"
        className="finder"
        placeholder={t(
          "Nome, email, azienda, ruolo o stato",
          "Name, email, company, role or status",
        )}
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {list.map((u) => (
        <details key={u.id}>
          <summary>
            {[u.first, u.last].filter(Boolean).join(" ")}
            {u.first || u.last ? " · " : ""}
            {u.email} <span className="tag">{labels[u.status]}</span>{" "}
            <span className={u.operator ? "badge-super" : "badge-team"}>
              {u.operator
                ? t("Operatore SuPeR", "SuPeR operator")
                : t("Utente aziendale", "Company user")}
            </span>
          </summary>
          <p>
            {u.verified
              ? t("Email verificata", "Verified email")
              : t("Email da verificare", "Unverified email")}{" "}
            {u.lastLogin &&
              " · " +
                t("Ultimo accesso", "Last sign-in") +
                " " +
                new Date(u.lastLogin).toLocaleString()}
          </p>
          {!team && (
            <form
              className="tools"
              onSubmit={(e) => {
                e.preventDefault();
                send("rename", { ...values(e.currentTarget), id: u.id });
              }}
            >
              <label>
                {t("Nome", "First name")}
                <input
                  name="first"
                  required
                  maxLength={80}
                  defaultValue={u.first}
                />
              </label>
              <label>
                {t("Cognome", "Last name")}
                <input
                  name="last"
                  required
                  maxLength={80}
                  defaultValue={u.last}
                />
              </label>
              <button disabled={busy}>{t("Salva nome", "Save name")}</button>
            </form>
          )}
          {!!u.memberships.length && <h4>{t("Ruoli", "Roles")}</h4>}
          {u.memberships.map((m) => (
            <div key={m.organization_id}>
              <strong>{company(m.organization_id)}</strong> ·{" "}
              {roles[m.role] ?? m.role} ·{" "}
              {labels[m.active ? "active" : "suspended"]}
              {u.id !== directory.actor && (!team || m.role !== "owner") && (
                <form
                  className="tools"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = values(e.currentTarget);
                    if (confirm(u.email + " · " + v.role + "?"))
                      send(team ? "teamChange" : "member", {
                        id: u.id,
                        org: m.organization_id,
                        role: v.role,
                        active: v.active === "on",
                      });
                  }}
                >
                  <select
                    aria-label={t("Ruolo", "Role")}
                    name="role"
                    defaultValue={m.role}
                  >
                    {options}
                  </select>
                  <label className="remember">
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={m.active}
                    />
                    {labels.active}
                  </label>
                  <button disabled={busy}>{t("Salva", "Save")}</button>
                </form>
              )}
            </div>
          ))}
          {!team && u.id !== directory.actor && (
            <div className="tools">
              {(
                [
                  [
                    "google",
                    u.google
                      ? t("Disabilita Google", "Disable Google")
                      : t("Autorizza Google", "Allow Google"),
                    !u.google,
                  ],
                  [
                    "operator",
                    u.operator
                      ? t("Revoca Control Center", "Remove operator")
                      : t("Abilita Control Center", "Grant operator"),
                    !u.operator,
                  ],
                  [
                    "suspend",
                    u.status === "suspended"
                      ? t("Riattiva", "Reactivate")
                      : t("Sospendi", "Suspend"),
                    u.status !== "suspended",
                  ],
                  ["revoke", t("Revoca sessioni", "Revoke sessions")],
                  ["resetAccount", t("Reset con link", "Reset by link")],
                  [
                    "resetAccount",
                    t(
                      "Reset con password temporanea",
                      "Reset with temporary password",
                    ),
                    undefined,
                    true,
                  ],
                ] as const
              ).map(([action, label, active, temporary]) => (
                <div className="user-action" key={label}>
                  <small>
                    {action === "resetAccount"
                      ? t("Recupero", "Recovery")
                      : action === "operator"
                        ? t("Ruoli", "Roles")
                        : action === "google"
                          ? t("Accessi", "Access")
                          : t("Sicurezza", "Security")}
                  </small>
                  <button
                    key={label}
                    disabled={
                      busy ||
                      (action === "resetAccount" &&
                        !temporary &&
                        !directory.authMail)
                    }
                    onClick={() => {
                      if (
                        confirm(label + " · " + u.email + "?") &&
                        (!temporary ||
                          confirm(
                            t(
                              "Identità e indirizzo email verificati separatamente?",
                              "Identity and email verified independently?",
                            ),
                          ))
                      )
                        send(action, {
                          id: u.id,
                          active,
                          temporary,
                          verifiedDelivery: temporary,
                        });
                    }}
                  >
                    {label}
                  </button>
                </div>
              ))}
            </div>
          )}
        </details>
      ))}
      {!team && (
        <details>
          <summary>
            <History /> {t("Registro amministrativo", "Administrative log")}
          </summary>
          {directory.history.map((h) => (
            <p key={h.id}>
              {new Date(h.created_at).toLocaleString()} · {account(h.actor)} ·{" "}
              {h.operation} · {account(h.target)}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}
