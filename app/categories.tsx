import {
  Beer,
  Wine,
  Grape,
  Coffee,
  CupSoda,
  GlassWater,
  Martini,
  Utensils,
  Boxes,
  LayoutGrid,
  Package,
  SlidersHorizontal,
  ChevronLeft,
} from "lucide-react";
import type { Props } from "./model";

function icon(label: string) {
  const key = label.toLowerCase();
  if (/birr|beer/.test(key)) return Beer;
  if (/liquor|distillat|spirits|superalcol/.test(key)) return Martini;
  if (/vini|vino|wine|bollicin/.test(key)) return Wine;
  if (/caff|coffee|tè|tea\b/.test(key)) return Coffee;
  if (/acqu|water/.test(key)) return GlassWater;
  if (/bevand|beverage|bibit|drink/.test(key)) return CupSoda;
  if (/frutt|fruit/.test(key)) return Grape;
  if (/aliment|food|snack|dolci/.test(key)) return Utensils;
  if (/accessor|material/.test(key)) return Boxes;
  return Package;
}
export function Categories({
  paths,
  value,
  choose,
  t,
  count,
}: {
  paths: string[];
  value: string;
  choose: (path: string) => void;
  t: Props["t"];
  count?: number;
}) {
  const parts = value ? value.split(" / ") : [];
  const parent = parts.slice(0, -1).join(" / ");
  const children = (path: string) =>
    paths.filter((p) => p.split(" / ").slice(0, -1).join(" / ") === path);
  const roots = children("");
  const tile = (path: string) => {
    const label = path.split(" / ").at(-1) || t("Tutti", "All");
    const Icon = path ? icon(label) : LayoutGrid;
    return (
      <button
        type="button"
        key={path}
        aria-pressed={
          path === value || (!!path && value.startsWith(path + " / "))
        }
        title={label}
        onClick={() => choose(path)}
      >
        <Icon aria-hidden />
        {label}
      </button>
    );
  };
  return (
    <div className="families">
      <div className={"family-grid" + (value ? " compact" : "")}>
        {tile("")}
        {roots.map(tile)}
      </div>
      {value && (
        <div className="subfamilies">
          {parent && (
            <button onClick={() => choose(parent)}>
              <ChevronLeft />
              {parent.split(" / ").at(-1) || t("Tutti", "All")}
            </button>
          )}
          {parent && <strong>{parts.at(-1)}</strong>}
          {children(value).map(tile)}
        </div>
      )}
      <div className="family-filter">
        <strong>
          {value || t("Tutti i prodotti", "All products")}{" "}
          {count !== undefined && " · " + count}
        </strong>
        <label>
          <SlidersHorizontal />
          {t("Filtri", "Filters")}
          <select
            aria-label={t(
              "Categoria e sottocategoria",
              "Category and subcategory",
            )}
            value={value}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">
              {t("Tutte le categorie", "All categories")}
            </option>
            {paths.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
