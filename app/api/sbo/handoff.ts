import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { audit } from "./identity";
import { deliver, fingerprint, mailbox, manualDelivery } from "./delivery";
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
  if (!mailbox(buyer.email)) throw Error();
  const digest = createHash("sha256").update(link).digest("hex");
  const { data: flags } = await backend
    .rpc("sbo_access_flags", {
      org,
      actor,
      customers: [id],
      expected_digest: digest,
    })
    .throwOnError();
  if (flags?.[id] !== true) throw Error();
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
  const live = !local && manualDelivery(company.demo);
  const reference = fingerprint([org, id, actor, live, preview]);
  if (confirm !== undefined) {
    if (confirm !== reference) throw Error();
    // The audit PK atomically reserves a link once, including across providers' retry windows.
    const claim = createHash("sha256")
      .update(JSON.stringify(["customer.link", org, id, live, digest]))
      .digest("hex")
      .slice(0, 32);
    await backend
      .from("sbo_audit")
      .insert({
        id: claim,
        actor,
        organization_id: org,
        target: id,
        operation: live ? "customer.link.requested" : "customer.link.simulated",
      })
      .throwOnError();
    if (!live) return { simulated: true };
    try {
      const receipt = await deliver(
        company.demo,
        "sbo/customer/" + claim,
        buyer.email,
        { subject, html },
      );
      await audit(backend, actor, "customer.link.accepted." + receipt, id, org);
    } catch {
      await audit(backend, actor, "customer.link.unconfirmed", id, org);
      throw Error();
    }
    return { simulated: false };
  }
  return { ...preview, simulated: !live, reference };
}
