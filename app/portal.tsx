"use client";
import { useEffect, useState, useRef, type CSSProperties } from "react";
import Link from "next/link";

import { call, type Data } from "./model";
import { Studio } from "./studio";
import { Shop } from "./shop";
import { Center } from "./control/center";
import { LogOut, ShoppingBasket } from "lucide-react";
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
  const link = useRef("");
  const t = (it: string, english: string) => (en ? english : it);
  useEffect(() => {
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  const mode = control ? "control" : admin ? "studio" : "portal";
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
  const reload = async (id?: string) =>
    set(await call(mode, { org: id ?? org }));
  const company = data?.orgs?.find((o) => o.id === org);
  const logo = company?.logo_url ?? data?.logo_url;
  const rawBrand = data?.color;
  const brand = !admin && typeof rawBrand === "string" && /^#[0-9a-f]{6}$/i.test(rawBrand) ? rawBrand : "#d71938";
  const rgb = [1, 3, 5].map((i) => parseInt(brand.slice(i, i + 2), 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  const props = data ? { data, t, busy, run, reload, notify } : null;
  return (
    <main
      className={admin ? "admin-portal" : "customer-portal"}
      lang={en ? "en" : "it"}
      style={
        { "--brand": brand, "--brand-ink": luminance > 0.179 ? "#000000" : "#ffffff" } as CSSProperties
      }
    >
      <header>
        <strong className="wordmark">
          <ShoppingBasket /> SuPeR <span>Business Orders</span>
        </strong>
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
      {!data ? (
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
    </main>
  );
}
