export type Choice = { id: string; name: string };
export type Company = Choice & {
  slug: string;
  brand_color: string;
  logo_url?: string;
  demo: boolean;
  active: boolean;
};
export type Product = Choice & {
  brand_id?: string | null;
  brand?: string | null;
  producer?: string | null;
  active?: boolean;
  allow_free?: boolean;
  sku: string;
  unit: string;
  packaging: string;
  category_id: string;
  category: string;
  min_qty: number;
  multiple: number;
  vat: number;
  base_price: number;
  available: boolean;
  on_request: boolean;
  image_url: string | null;
  quote: string;
  price: number;
};
export type Line = {
  name: string;
  sku: string;
  unit: string;
  packaging: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  vat: number;
  tax: number;
  on_request: boolean;
};
export type Order = {
  id: string;
  request_id: string;
  client_id?: string;
  order_number?: number;
  client_name: string;
  created_at: string;
  status: string;
  cancellation_reason?: string;
  net: number;
  tax: number;
  total: number;
  lines: Line[];
};
export type Client = Choice & {
  hasAccess?:boolean;
  active: boolean;
  contact: string;
  phone: string;
  email: string;
  address: string;
  agent_id: string;
  discount: number;
  list_id: string;
};
export type Member = {
  user_id: string;
  organization_id: string;
  role: string;
  email: string;
  active: boolean;
};
export type Data = {
  orgs: Company[];
  org: string;
  role: string;
  members: Member[];
  agents: Member[];
  name: string;
  logo_url?: string;
  color: string;
  scope: string;
  buyer: string;
  products: Product[];
  clients: Client[];
  brands: (Choice & {producer?: string | null})[];
  categories: (Choice & { parent_id: string })[];
  orders: Order[];
  price_lists: Choice[];
  discounts: { list_id: string; category_id: string; discount: number }[];
  prices: { client_id: string; product_id: string; price: number }[];
};
export type Props = {
  data: Data;
  t: (it: string, en: string) => string;
  busy: boolean;
  run: (fn: () => Promise<void>) => Promise<void>;
  reload: (org?: string) => Promise<void>;
  notify: (s: string) => void;
};
export async function call(action: string, params: object = {}) {
  const res = await fetch("/api/sbo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...params }),
  });
  if (!res.ok) {
    if (action === "import" || action === "preview") {
      const problem = await res.json().catch(() => null);
      throw Error(problem?.reason ?? (res.status === 403 ? "denied" : "unknown"));
    }
    throw Error();
  }
  return res.json();
}
export const money = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });
export const avail = (p: Product) =>
  p.available === false
    ? "unavailable"
    : p.on_request
      ? "request"
      : "available";
export const states = (t: Props["t"]): Record<string, string> => ({
  submitted: t("Ricevuto", "Received"),
  confirmed: t("Confermato", "Confirmed"),
  preparing: t("In preparazione", "Preparing"),
  delivered: t("Consegnato", "Delivered"),
  cancelled: t("Annullato", "Cancelled"),
});
export const nextStates: Record<string, string[]> = {
  submitted: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};
export const values = (form: HTMLFormElement) =>
  Object.fromEntries(new FormData(form)) as Record<string, string>;
