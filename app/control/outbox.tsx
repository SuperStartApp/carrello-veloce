import { useEffect, useState } from "react";
import { call, type Props } from "../model";
type Item = {
  id: string;
  event: string;
  recipient: string;
  delivery: string;
  simulated_at: string;
  created_at: string;
  error_code: string;
  sent_at: string;
};
export function Outbox({ props, org }: { props: Props; org: string }) {
  const { t, run, busy, notify } = props;
  const [result, set] = useState<{ messages: Item[]; live: boolean }>(),
    [preview, show] = useState<{
      reference: string;
      recipient: string;
      subject: string;
      text: string;
      pdf: boolean;
      document?: string;
      id: string;
    }>();
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    call("outbox", { org, command: "list" })
      .then((d) => {
        if (live) set(d);
      })
      .catch(() => {
        if (live) notify("SBO Mail · Error");
      });
    return () => {
      live = false;
    };
  }, [org, notify, revision]);
  function act(id: string, command: string) {
    run(async () => {
      const p = await call("outbox", {
        org,
        id,
        command,
        confirm: command === "send" ? preview?.reference : undefined,
      });
      show(command === "preview" ? { ...p, id } : undefined);
      if (command !== "preview") refresh((n) => n + 1);
    });
  }
  return (
    <details>
      <summary>
        SBO Mail ·{" "}
        {result?.live ? t("Manuale", "Manual") : t("Simulazione", "Simulation")}
      </summary>
      <p>{t("Ultimi 100 eventi", "Latest 100 events")}</p>
      {result?.messages.map((m) => (
        <article key={m.id}>
          <div>
            <strong>
              {m.event} · {m.recipient || "—"}
            </strong>
            <small>
              {new Date(m.created_at).toLocaleString()} · {m.delivery}{" "}
              {m.error_code}{" "}
              {m.simulated_at && t(" · Simulato", " · Simulated")}
            </small>
          </div>
          <button disabled={busy} onClick={() => act(m.id, "preview")}>
            {t("Anteprima", "Preview")}
          </button>
          {preview?.id === m.id && (
            <section>
              <strong>{preview.subject}</strong>
              <p>{preview.recipient}</p>
              <p style={{ whiteSpace: "pre-line" }}>{preview.text}</p>
              {preview.document && (
                <a
                  download="SBO.pdf"
                  href={"data:application/pdf;base64," + preview.document}
                >
                  PDF ↓
                </a>
              )}
              {preview.pdf && (
                <small>
                  {t("Riepilogo PDF allegato", "PDF summary attached")}
                </small>
              )}
              <div className="tools">
                <button disabled={busy} onClick={() => act(m.id, "simulate")}>
                  {t("Simula", "Simulate")}
                </button>
                {result.live && m.delivery === "queued" && m.recipient && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          t("Inviare a ", "Send to ") + preview.recipient + "?",
                        )
                      )
                        act(m.id, "send");
                    }}
                  >
                    {t("Invia", "Send")}
                  </button>
                )}
              </div>
            </section>
          )}
        </article>
      ))}
    </details>
  );
}
