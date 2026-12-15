import {
  Droplets,
  GlassWater,
  Citrus,
  Beer,
  Wine,
  Martini,
  CupSoda,
  Coffee,
  Croissant,
  Popcorn,
  Wheat,
  Soup,
  Milk,
  Sandwich,
  CakeSlice,
  Package,
} from "lucide-react";
const symbols = [
  Droplets,
  GlassWater,
  Citrus,
  Beer,
  Wine,
  Martini,
  CupSoda,
  Coffee,
  Croissant,
  Popcorn,
  Wheat,
  Soup,
  Milk,
  Sandwich,
  CakeSlice,
];
export function ProductArt({ sku }: { sku: string }) {
  const group = /^SD-\d{3}$/.test(sku)
    ? Math.floor((Number(sku.slice(3)) - 1) / 10)
    : -1;
  const Icon = symbols[group] ?? Package;
  const hue =
    group < 0
      ? 166
      : ([199, 165, 29, 39, 340, 9, 175, 21, 36, 45, 34, 10, 87, 20, 325][
          group
        ] ?? 166);
  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-grid",
        placeItems: "center",
        width: 44,
        height: 46,
        borderRadius: 12,
        background: `hsl(${hue} 72% 94%)`,
        color: `hsl(${hue} 62% 32%)`,
      }}
    >
      <Icon size={26} strokeWidth={1.7} />
    </span>
  );
}
