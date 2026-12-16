"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";

import { call, type Data } from "./model";
import { Studio } from "./studio";
import { Shop } from "./shop";
import { Center } from "./control/center";
import {
  LogOut,
  ShoppingBasket,
  Phone,
  Mail,
  MessageCircle,
} from "lucide-react";
export default function Portal({
  admin = false,
  control = false,
}: {
  admin?: boolean;
  control?: boolean;
}) {
  const [step, change] = useState<
    "login" | "recover" | "password" | "temporary" | "reissue"
  >("login");
  const [en, language] = useState(false),
    [data, set] = useState<Data>(),
    [message, notify] = useState(""),
    [busy, wait] = useState(false);
  const [authMode, setAuthMode] = useState<{
    email?: boolean;
    recovery?: boolean;
    google: boolean;
    enabled: boolean;
  }>();
  useEffect(() => {
    if (admin)
      call("authMode")
        .then(setAuthMode)
        .catch(() => {});
  }, [admin]);
  const link = useRef("");
  const t = (it: string, english: string) => (en ? english : it);
  useEffect(() => {
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  const [both, allowSwitch] = useState(false);
  const mode = control ? "control" : admin ? "studio" : "portal";
  async function loadArea(mode: string, id?: string) {
    if (mode !== "portal") {
      const areas = await call("areas");
      if (!areas[mode]) {
        location.replace(areas.control ? "/control" : "/admin");
        return;
      }
      allowSwitch(areas.studio && areas.control);
    }
    return call(mode, { org: id });
  }
  useEffect(() => {
    link.current ||= location.hash.slice(1);
    if (admin && /^(invite|recovery)=/.test(link.current)) {
      history.replaceState(null, "", location.pathname);
      queueMicrotask(() => change("password"));
      return;
    }
    if (link.current && !admin) {
      history.replaceState(null, "", "/");
      return;
    }
    let current = true;
    loadArea(mode)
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
  const reload = async (id?: string) => set(await loadArea(mode, id ?? org));
  const company = data?.orgs?.find((o) => o.id === org);
  const logo = company?.logo_url ?? data?.logo_url;
  const props = data ? { data, t, busy, run, reload, notify } : null;
  return (
    <main
      className={admin ? "admin-portal" : "customer-portal"}
      style={
        !admin && data?.color
          ? ({ "--brand": data.color } as React.CSSProperties)
          : undefined
      }
      lang={en ? "en" : "it"}
    >
      <header>
        <strong className="wordmark">
          <ShoppingBasket /> SuPeR <span>Business Orders</span>
        </strong>
        <nav>
          {both && data && (
            <Link
              className="switch-area"
              href={control ? "/admin" : "/control"}
            >
              {control ? "Business Studio" : "Control Center"} ↗
            </Link>
          )}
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
              <LogOut />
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
      {!data && admin && !authMode ? (
        <p>{t("Verifica accesso…", "Checking sign-in…")}</p>
      ) : !data && admin && authMode?.google && !authMode.email ? (
        <section className="login">
          <small>
            {control
              ? "CONTROL CENTER"
              : t("AREA FORNITORI", "SUPPLIER STUDIO")}
          </small>
          <h1>{t("Accedi con Google", "Sign in with Google")}</h1>
          <p>
            {t(
              "Accesso riservato agli account autorizzati.",
              "Access restricted to authorized accounts.",
            )}
          </p>
          {authMode.enabled ? (
            <a
              className="google-signin"
              href={
                "/api/sbo/google/start?area=" + (control ? "control" : "admin")
              }
            >
              <svg
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 48 48"
                width="18"
                height="18"
              >
                <path
                  fill="#4285F4"
                  d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.8 6.1-14.8z"
                />
                <path
                  fill="#34A853"
                  d="M24 44c5.5 0 10.1-1.8 13.5-4.7l-6.6-5a12.3 12.3 0 0 1-18.2-6.5H6v5.2A20 20 0 0 0 24 44z"
                />
                <path
                  fill="#FBBC05"
                  d="M12.7 27.8a12 12 0 0 1 0-7.6V15H6a20 20 0 0 0 0 18z"
                />
                <path
                  fill="#EA4335"
                  d="M24 12c3 0 5.7 1 7.8 3l5.8-5.8A19.2 19.2 0 0 0 24 4 20 20 0 0 0 6 15l6.7 5.2A12 12 0 0 1 24 12z"
                />
              </svg>
              <span>{t("Continua con Google", "Continue with Google")}</span>
            </a>
          ) : (
            <p>
              {t(
                "Accesso pilota non ancora attivo.",
                "Pilot sign-in not yet enabled.",
              )}
            </p>
          )}
        </section>
      ) : !data ? (
        <form
          key={step}
          className="login"
          onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              if (step !== "login") {
                await call(step, {
                  ...values,
                  hash: link.current.split("=")[1],
                  invite: link.current.startsWith("invite="),
                });
                notify(
                  step === "recover" || step === "reissue"
                    ? t(
                        "Se la richiesta è valida, riceverai un link via email.",
                        "If the request is valid, a link will arrive by email.",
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
            {step === "temporary"
              ? t("Attiva con password temporanea", "Use a temporary password")
              : step === "reissue"
                ? t("Richiedi un nuovo link", "Request a new link")
                : step === "recover"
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
              {step === "temporary" && (
                <label>
                  {t("Password temporanea", "Temporary password")}
                  <input
                    required
                    name="temporary"
                    autoComplete="off"
                    type="password"
                  />
                </label>
              )}
              {step !== "recover" && step !== "reissue" && (
                <label>
                  {step === "password" || step === "temporary"
                    ? t("Almeno 12 caratteri", "At least 12 characters")
                    : "Password"}
                  <input
                    required
                    name="password"
                    autoComplete={
                      step === "password" || step === "temporary"
                        ? "new-password"
                        : "current-password"
                    }
                    minLength={
                      step === "password" || step === "temporary"
                        ? 12
                        : undefined
                    }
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
            {step === "recover" || step === "reissue"
              ? t("Invia link", "Send link")
              : step === "password" || step === "temporary"
                ? t("Salva password", "Save password")
                : t("Accedi", "Sign in")}
          </button>
          {admin &&
            step === "login" &&
            authMode?.google &&
            authMode.enabled && (
              <div className="google-alternative">
                <span className="login-divider">{t("oppure", "or")}</span>
                <a
                  className="google-signin"
                  href={
                    "/api/sbo/google/start?area=" +
                    (control ? "control" : "admin")
                  }
                >
                  <svg
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 48 48"
                    width="18"
                    height="18"
                  >
                    <path
                      fill="#4285F4"
                      d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.8 6.1-14.8z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 44c5.5 0 10.1-1.8 13.5-4.7l-6.6-5a12.3 12.3 0 0 1-18.2-6.5H6v5.2A20 20 0 0 0 24 44z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M12.7 27.8a12 12 0 0 1 0-7.6V15H6a20 20 0 0 0 0 18z"
                    />
                    <path
                      fill="#EA4335"
                      d="M24 12c3 0 5.7 1 7.8 3l5.8-5.8A19.2 19.2 0 0 0 24 4 20 20 0 0 0 6 15l6.7 5.2A12 12 0 0 1 24 12z"
                    />
                  </svg>
                  <span>
                    {t("Continua con Google", "Continue with Google")}
                  </span>
                </a>
              </div>
            )}
          {admin && step === "login" && (
            <button
              type="button"
              onClick={() => {
                notify("");
                change("temporary");
              }}
            >
              {t("Ho una password temporanea", "I have a temporary password")}
            </button>
          )}
          {admin && step !== "reissue" && authMode?.recovery && (
            <button
              type="button"
              onClick={() => {
                notify("");
                link.current = "";
                change("reissue");
              }}
            >
              {t(
                "Attivazione scaduta? Richiedi un nuovo link",
                "Activation expired? Request a new link",
              )}
            </button>
          )}
          {admin && (step !== "login" || authMode?.recovery) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                notify("");
                link.current = "";
                change(step === "login" ? "recover" : "login");
              }}
            >
              {step === "login"
                ? t("Password dimenticata?", "Forgot password?")
                : t("Torna all’accesso", "Back to sign in")}
            </button>
          )}
        </form>
      ) : (
        props && (
          <>
            {!control && (
              <div className="identity">
                {logo && (
                  <div
                    className="photo"
                    style={{
                      backgroundImage: "url(" + JSON.stringify(logo) + ")",
                    }}
                  />
                )}
                <h1>{company?.name ?? data.name}</h1>
              </div>
            )}
            {control ? (
              <Center {...props} />
            ) : admin ? (
              <Studio key={data.org} {...props} />
            ) : (
              <Shop key={data.scope} {...props} />
            )}
          </>
        )
      )}
      {!data && (
        <div
          className="legal-links"
          style={{ textAlign: "center", fontSize: "0.8rem", margin: "24px 0" }}
        >
          <a
            href="https://www.superstart.it/privacy/"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Informativa privacy", "Privacy policy")}
          </a>
          {" · "}
          <a
            href="https://www.superstart.it/termini-di-servizio/"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Termini di servizio", "Terms of service")}
          </a>
        </div>
      )}
      <div role="contentinfo" className="super-footer">
        <a
          href="https://www.superstart.it/"
          target="_blank"
          rel="noopener noreferrer"
          className="wordmark"
          aria-label="SuPeR"
        >
          <ShoppingBasket /> SuPeR
        </a>
        {(
          [
            [
              "mailto:info@superstart.it",
              Mail,
              t("Scrivi a Gloria", "Email Gloria"),
            ],
            ["tel:+393934533500", Phone, t("Chiama Gloria", "Call Gloria")],
            ["https://wa.me/393934533500", MessageCircle, "WhatsApp · Gloria"],
          ] as const
        ).map(([href, Icon, label]) => (
          <a
            key={href}
            href={href}
            title={label}
            aria-label={label}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon aria-hidden />
          </a>
        ))}
      </div>
    </main>
  );
}
