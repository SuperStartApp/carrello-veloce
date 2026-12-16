import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { audit } from "./identity";
// Enabling real delivery requires a separate reviewed release, even with live mail flags.
const deliveryApproved = false;
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export async function handoff(
  db: SupabaseClient,
  backend: SupabaseClient,
  actor: string,
  org: string,
  id: string,
  link: string,
  confirm: string | undefined,
  local: boolean,
) {
  if (typeof link !== "string" || !/^[a-f0-9]{64}$/.test(link)) throw Error();
  const { data: buyer } = await db
    .from("sbo_clients")
    .select("email,name")
    .match({ organization_id: org, id, active: true })
    .single()
    .throwOnError();
  const { data: company } = await db
    .from("sbo_organizations")
    .select("name,logo_url,demo")
    .match({ id: org, active: true })
    .single()
    .throwOnError();
  if (!buyer.email || !/^\S+@\S+\.\S+$/.test(buyer.email)) throw Error();
  const origin = local ? "http://127.0.0.1:3000" : process.env.SBO_APP_ORIGIN;
  if (!origin || (!local && origin !== "https://orders.superstart.it"))
    throw Error();
  const url = origin + "/#" + link;
  const logo = company.logo_url?.startsWith("https://")
    ? '<img width="80" alt="" src="' + escape(company.logo_url) + '">'
    : "";
  const subject = company.name + " · Portale ordini / Order portal";
  const html =
    '<div style="font:16px Arial;color:#202124">' +
    logo +
    "<h2>" +
    escape(company.name) +
    "</h2><p>" +
    escape(buyer.name) +
    '</p><p>Apri il portale con il tuo link personale. Riceverai il PIN separatamente.</p><p>Open your personal order portal. Your PIN will arrive separately.</p><a style="color:#b4102a" href="' +
    url +
    '">Apri il portale / Open portal</a></div>';
  const preview = { to: [buyer.email], subject, html };
  const live =
    deliveryApproved &&
    !local &&
    !company.demo &&
    process.env.SBO_MAIL_ENABLED === "true" &&
    !!process.env.SBO_RESEND_API_KEY &&
    !!process.env.SBO_MAIL_FROM &&
    !!process.env.SBO_MAIL_REPLY_TO;
  const reference = createHash("sha256")
    .update(JSON.stringify([org, id, actor, live, preview]))
    .digest("hex");
  if (confirm !== undefined) {
    if (confirm !== reference) throw Error();
    if (!live) {
      await audit(backend, actor, "customer.link.simulated", id, org);
      return { simulated: true };
    }
    const digest = createHash("sha256").update(link).digest("hex");
    const { data: flags } = await backend
      .rpc("sbo_access_flags", {
        org,
        actor,
        customers: [id],
        expected_digest: digest,
      })
      .throwOnError();
    if (flags?.[id] !== true || buyer.email.endsWith(".invalid")) throw Error();
    await audit(backend, actor, "customer.link.requested", id, org);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: "Bearer " + process.env.SBO_RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": "sbo/customer/" + org + "/" + id + "/" + digest,
      },
      body: JSON.stringify({
        ...preview,
        from: process.env.SBO_MAIL_FROM,
        reply_to: process.env.SBO_MAIL_REPLY_TO,
      }),
    });
    if (!response.ok || !(await response.json()).id) throw Error();
    await audit(backend, actor, "customer.link.accepted", id, org);
    return { simulated: false };
  }
  return { ...preview, simulated: !live, reference };
}
