/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { Droplets, GlassWater, Beer, Wine, Martini, Coffee, Croissant, Popcorn, Wheat, Soup, Milk, Sandwich, CakeSlice, Package } from "lucide-react";
const families = [
  [/acqu[ae]|water/i, Droplets], [/bibit|soda|juice|succhi|bevande/i, GlassWater],
  [/birr|beer/i, Beer], [/vin[oi]|wine|spumant/i, Wine], [/aperitiv|distillat|spirit|cocktail/i, Martini],
  [/caff|coffee|tè|tea/i, Coffee], [/colazione|croissant|breakfast/i, Croissant],
  [/snack/i, Popcorn], [/pasta|farin|cereal|flour/i, Wheat],
  [/conserv|soup|legum/i, Soup], [/latt|milk|dairy/i, Milk],
  [/panific|pane|bread|sandwich/i, Sandwich], [/dolc|dessert|cake/i, CakeSlice],
] as const;
export function ProductArt({ category = "", image, name = "" }: { sku?: string; category?: string; image?: string | null; name?: string }) {
  const [failed, fail] = useState<string | null>(null);
  const Icon = families.find(([pattern]) => pattern.test(category))?.[1] ?? Package;
  const valid = !!image && /^https:\/\//i.test(image) && failed !== image;
  return (
    <span className="product-art">
      {valid ? <img src={image ?? undefined} alt={name} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => fail(image ?? null)} /> : <Icon aria-hidden="true" size={30} strokeWidth={1.7} />}
    </span>
  );
}
