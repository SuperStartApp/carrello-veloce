export const columns = [
  "sku",
  "name",
  "category_id",
  "packaging",
  "unit",
  "min_qty",
  "multiple",
  "base_price",
  "vat",
  "availability",
  "image_url",
] as const;
export function validateProduct(row: Record<string, unknown>) {
  function str(k: string, optional = false) {
    const s = row[k] ?? "";
    if (typeof s !== "string" || (!optional && !s.trim()) || s.length > 2048)
      throw Error(k);
    return s.trim();
  }
  function num(k: string, min: number, max: number, integer = false) {
    const n = row[k];
    if (
      typeof n !== "number" ||
      !Number.isFinite(n) ||
      n < min ||
      n > max ||
      Number(n.toFixed(integer ? 0 : 2)) !== n
    )
      throw Error(k);
    return n;
  }
  const brand = str("brand", true);
  if (brand.length > 120) throw Error("brand");
  const sku = str("sku"),
    availability = str("availability"),
    image_url = str("image_url", true) || null;
  if (sku.length > 80) throw Error("sku");
  if (!["available", "unavailable", "request"].includes(availability))
    throw Error("availability");
  if (
    image_url &&
    (!/^https:\/\/\S+$/.test(image_url) || !URL.canParse(image_url))
  )
    throw Error("image_url");
  const min_qty = num("min_qty", 1, 100000, true),
    multiple = num("multiple", 1, 100000, true);
  if (Math.ceil(min_qty / multiple) * multiple > 100000)
    throw Error("multiple");
  return {
    sku,
    brand: brand || null,
    name: str("name"),
    category_id: str("category_id"),
    unit: str("unit"),
    packaging: str("packaging"),
    min_qty,
    multiple,
    base_price: num("base_price", 0, 9999999999.99),
    vat: num("vat", 0, 100),
    available: availability !== "unavailable",
    on_request: availability === "request",
    image_url,
  };
}
