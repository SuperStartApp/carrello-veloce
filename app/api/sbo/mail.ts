import type { SupabaseClient } from "@supabase/supabase-js";
import { deliver, fingerprint, manualDelivery, mailbox } from "./delivery";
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
type RequestData = {
  org: string;
  id: string;
  command: string;
  confirm?: string;
};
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
  const live = manualDelivery(company.demo) && company.active;
  if (b.command === "list")
    return {
      messages: await queue("list"),
      live,
      automatic: false,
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
  const reference = fingerprint([
    org,
    b.id,
    actor,
    live,
    item.recipient,
    subject,
    text,
    order,
  ]);
  const preview = {
    subject,
    text,
    recipient: item.recipient,
    pdf: !!order,
    reference,
  };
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
  if (
    !live ||
    !mailbox(item.recipient) ||
    b.confirm !== reference ||
    item.delivery !== "queued"
  )
    throw Error();
  if (order) {
    const { data: customer } = await s
      .from("sbo_clients")
      .select("email")
      .match({ organization_id: org, id: order.client_id, active: true })
      .single()
      .throwOnError();
    if (customer.email !== item.recipient || order.status !== item.event)
      throw Error();
  } else {
    if (item.event !== "welcome" || !item.account_id) throw Error();
    await s
      .from("sbo_memberships")
      .select("user_id")
      .match({ organization_id: org, user_id: item.account_id, active: true })
      .single()
      .throwOnError();
    const {
      data: { user },
    } = await s.auth.admin.getUserById(item.account_id);
    if (!user?.email_confirmed_at || user.email !== item.recipient)
      throw Error();
    await s
      .from("sbo_accounts")
      .select("user_id")
      .match({ user_id: item.account_id, pending: false, suspended: false })
      .single()
      .throwOnError();
  }
  await queue("claim");
  let receipt: string;
  try {
    await s
      .from("sbo_audit")
      .insert({
        actor,
        organization_id: org,
        operation: "mail.manual",
        target: b.id,
      })
      .throwOnError();
    receipt = await deliver(
      company.demo,
      "sbo/" + org + "/" + item.id,
      item.recipient,
      { subject, text, attachments },
    );
  } catch {
    await queue("failed", "delivery_unconfirmed");
    throw Error();
  }
  await queue("sent", receipt);
  return preview;
}
