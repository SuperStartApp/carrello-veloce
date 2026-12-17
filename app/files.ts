import type { Order, Product, Props } from "./model";
import { call, states, avail, money } from "./model";
import { columns, validateProduct } from "./catalog";
async function workbook() {
  const { Workbook } = await import("exceljs");
  return new Workbook();
}
async function excel(
  name: string,
  headers: readonly string[],
  rows: (string | number | null)[][],
  categories?: Props["data"]["categories"],
) {
  const book = await workbook(),
    sheet = book.addWorksheet(name);
  sheet.addRow([...headers]);
  sheet.addRows(rows);
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFD71938" },
  };
  sheet.columns.forEach((c) => (c.width = 22));
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  if (categories) {
    const lookup = book.addWorksheet("Categories");
    lookup.addRow(["category_id", "name", "parent_id"]);
    lookup.addRows(categories.map((c) => [c.id, c.name, c.parent_id]));
    lookup.columns.forEach((c) => (c.width = 40));
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([await book.xlsx.writeBuffer()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  a.download = name + ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export const catalogExcel = (
  products: Product[],
  categories: Props["data"]["categories"],
  brands: Props["data"]["brands"],
) =>
  excel(
    "SBO-Catalog",
    [...columns, "brand"],
    products.map((p) => [
      ...columns.map((c) => (c === "availability" ? avail(p) : p[c])),
      brands.find((b) => b.id === p.brand_id)?.name ?? null,
    ]),
    categories,
  );
export async function preview(file: File, data: Props["data"], mode: string) {
  if (file.size > 3000000) throw Error();
  const book = await workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const sheet = book.worksheets[0];
  if (
    !sheet ||
    sheet.rowCount < 2 ||
    sheet.rowCount > 501 ||
    columns.some((k, i) => sheet.getCell(1, i + 1).value !== k)
  )
    throw Error();
  const headers =
    sheet.getCell(1, columns.length + 1).value === "brand"
      ? [...columns, "brand"]
      : columns;
  const seen = new Set<string>(),
    repeated = new Set<string>();
  const parsed = Array.from({ length: sheet.rowCount - 1 }, (_, i) => {
    const row = Object.fromEntries(
      headers.map((k, j) => [k, sheet.getCell(i + 2, j + 1).value]),
    );
    try {
      const p = validateProduct(row);
      if (!data.categories.some((c) => c.id === p.category_id))
        throw Error("category_id");
      if (seen.has(p.sku.toLowerCase())) repeated.add(p.sku.toLowerCase());
      seen.add(p.sku.toLowerCase());
      return { row, error: "" };
    } catch (e) {
      return { row, error: e instanceof Error ? e.message : "?" };
    }
  });
  for (const p of parsed)
    if (repeated.has(String(p.row.sku).trim().toLowerCase())) p.error = "sku";
  const valid = parsed.filter((r) => !r.error);
  const checked: { sku: string; error: string; old: number | null }[] =
    valid.length
      ? await call("preview", {
          org: data.org,
          mode,
          rows: valid.map((r) => r.row),
        })
      : [];
  if (
    checked.length !== valid.length ||
    checked.some((r, i) => r.sku !== String(valid[i].row.sku).trim())
  )
    throw Error("unknown");
  const bySku = new Map(checked.map((r) => [r.sku, r]));
  return parsed.map((p) => {
    const check = bySku.get(String(p.row.sku).trim());
    return { ...p, error: p.error || check?.error || "", old: check?.old };
  });
}
const orderRef = (o: Order) =>
  o.order_number == null
    ? o.id
    : "ORD-" + String(o.order_number).padStart(6, "0");
const headings = (t: Props["t"]) => [
  "SKU",
  t("Prodotto", "Product"),
  t("Confezione", "Pack"),
  t("Unità", "Unit"),
  t("Qtà", "Qty"),
  "€/u",
  t("Imponibile", "Net"),
  "VAT %",
  t("IVA", "VAT"),
  t("Totale", "Total"),
];
const rows = (o: Order, t: Props["t"]) =>
  o.lines.map((l) => [
    l.sku ?? "",
    l.name +
      (l.on_request
        ? t(" · disponibilità da confermare", " · availability pending")
        : ""),
    l.packaging,
    l.unit ?? "",
    l.quantity,
    l.unit_price,
    l.subtotal,
    l.vat,
    l.tax,
    Number((l.subtotal + l.tax).toFixed(2)),
  ]);
export const ordersExcel = (orders: Order[], t: Props["t"]) =>
  excel(
    "SBO-Orders",
    [
      t("Numero ordine", "Order number"),
      t("Data", "Date"),
      t("Cliente", "Client"),
      t("Stato", "Status"),
      t("Motivo annullamento", "Cancellation reason"),
      ...headings(t),
    ],
    orders.flatMap((o) =>
      rows(o, t).map((r) => [
        orderRef(o),
        o.created_at,
        o.client_name,
        states(t)[o.status],
        o.cancellation_reason ?? "",
        ...r,
      ]),
    ),
  );
export async function pdf(o: Order, t: Props["t"]) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(18).text("SuPeR Business Orders", 14, 18);
  doc
    .setFontSize(10)
    .text(
      orderRef(o) +
        "   /   " +
        new Date(o.created_at).toLocaleDateString(t("it-IT", "en-GB"), {
          timeZone: "Europe/Rome",
        }) +
        "   /   " +
        states(t)[o.status],
      14,
      26,
    );
  const name = doc.splitTextToSize(
    o.client_name +
      (o.cancellation_reason
        ? "\n" +
          t("Annullamento", "Cancellation") +
          " — " +
          o.cancellation_reason
        : ""),
    260,
  );
  doc.text(name, 14, 33);
  autoTable(doc, {
    startY: 38 + name.length * 4,
    head: [headings(t)],
    body: rows(o, t),
    foot: [
      ["", "", "", "", "", "", money(o.net), "", money(o.tax), money(o.total)],
    ],
    showFoot: "lastPage",
    headStyles: { fillColor: "#d71938" },
  });
  doc.save("SBO-" + orderRef(o) + ".pdf");
}
