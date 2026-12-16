import type { SupabaseClient } from "@supabase/supabase-js";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { money, states, type Order } from "../../model";

export function simulateResend(
  org: string,
  events: { order_id: string; event: string; recipient: string | null }[],
) {
  return events.map((e) => ({
    key: ["sbo", org, e.order_id, e.event].join("/"),
    subject: "SBO · " + e.event,
    mode: e.recipient ? "simulated" : "missing_recipient",
  }));
}
type RequestData = { org: string; id: string; command: string };
const enabled = () =>
  process.env.SBO_SUPABASE_URL === "https://cnwoqciqawlxfaakckfs.supabase.co" &&
  process.env.SBO_MAIL_ENABLED === "true" &&
  !!process.env.SBO_RESEND_API_KEY &&
  !!process.env.SBO_MAIL_FROM &&
  !!process.env.SBO_MAIL_REPLY_TO;
export async function outbox(s: SupabaseClient, actor: string, b: RequestData) {
  const org = b.org;
  const { data: company } = await s
    .from("sbo_organizations")
    .select("name,active,demo")
    .eq("id", org)
    .single()
    .throwOnError();
  const queue = async (command: string, receipt?: string) =>
    (
      await s
        .rpc("sbo_outbox", {
          org,
          item: b.id || null,
          command,
          receipt: receipt ?? null,
        })
        .throwOnError()
    ).data;
  const live = enabled() && company.active && !company.demo;
  if (b.command === "list")
    return {
      messages: await queue("list"),
      live,
      automatic: live && process.env.SBO_MAIL_AUTOMATIC_ENABLED === "true",
    };
  if (!b.id || !["preview", "simulate", "send"].includes(b.command))
    throw Error();
  const item = await queue("preview");
  let subject = company.name + " · Benvenuto / Welcome",
    text =
      "Il tuo accesso aziendale è stato predisposto. / Your company access has been set up.";
  let order: Order | undefined;
  if (item.order_id) {
    const { data } = await s
      .from("sbo_orders")
      .select("*,lines:sbo_lines(*)")
      .match({ id: item.order_id, organization_id: org })
      .single()
      .throwOnError();
    order = data as unknown as Order;
    const it = states((a) => a)[item.event],
      en = states((_, v) => v)[item.event];
    subject =
      company.name + " · #" + data.order_number + " · " + it + " / " + en;
    text =
      subject +
      "\n" +
      data.client_name +
      "\nTotale / Total " +
      money(data.total);
  }
  const preview = { subject, text, recipient: item.recipient, pdf: !!order };
  const attachments = [];
  if (order) {
    const doc = new jsPDF();
    doc.setFontSize(11).text(doc.splitTextToSize(text, 175), 14, 15);
    autoTable(doc, {
      startY: 48,
      head: [["SKU", "Articolo / Item", "Qty", "Net", "IVA / VAT"]],
      body: order.lines.map((l) => [
        l.sku,
        l.name,
        l.quantity,
        money(l.subtotal),
        money(l.tax),
      ]),
    });
    attachments.push({
      filename: "SBO.pdf",
      content: Buffer.from(doc.output("arraybuffer")).toString("base64"),
    });
  }
  if (b.command === "preview")
    return { ...preview, document: attachments[0]?.content };
  if (b.command === "simulate") {
    await queue("simulate");
    return preview;
  }
  if (!live || !item.recipient || item.recipient.endsWith(".invalid"))
    throw Error();
  await s
    .from("sbo_audit")
    .insert({
      actor,
      organization_id: org,
      operation: "mail.manual",
      target: b.id,
    })
    .throwOnError();
  await queue("claim");
  let receipt: string;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: "Bearer " + process.env.SBO_RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": "sbo/" + org + "/" + item.id,
      },
      body: JSON.stringify({
        from: process.env.SBO_MAIL_FROM,
        reply_to: process.env.SBO_MAIL_REPLY_TO,
        to: [item.recipient],
        subject,
        text,
        attachments,
      }),
    });
    if (!res.ok) throw Error();
    receipt = (await res.json()).id;
    if (!receipt) throw Error();
  } catch {
    await queue("failed", "delivery_unconfirmed");
    throw Error();
  }
  await queue("sent", receipt);
  return preview;
}
