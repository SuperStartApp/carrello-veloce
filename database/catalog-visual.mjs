// Isolate visual checks from real session cookies and catalogues.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
const url = "http://127.0.0.1:3000";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const families = [
    "Bevande / Acque",
    "Birre",
    "Vini",
    "Superalcolici",
    "Caffè",
    "Alimentari",
    "Accessori",
  ];
  const product = {
    id: "synthetic",
    category: families[0],
    name: "Acqua di fonte",
    sku: "DEMO-01",
    packaging: "Confezione",
    unit: "pz",
    min_qty: 1,
    multiple: 1,
    price: 16.16,
    vat: 22,
    quote: "sample",
  };
  const scope = "synthetic";
  await page.route("**/*", (route) => {
    const request = route.request();
    if (new URL(request.url()).origin !== url) return route.abort();
    if (!request.url().endsWith("/api/sbo")) return route.continue();
    const { action, basket } = request.postDataJSON();
    if (action === "portal")
      return route.fulfill({
        json: {
          scope,
          orders: [],
          products: [product],
          name: "SuPeR Distribuzione",
          buyer: "Bar dimostrativo",
          color: "#d71938",
        },
      });
    if (action === "shopCategories") return route.fulfill({ json: families });
    if (action === "shop")
      return route.fulfill({
        json: {
          scope,
          count: 1,
          rows: [product],
          basket: basket.length ? [product] : [],
        },
      });
    return route.abort();
  });
  await page.goto(url);
  await page.getByText("Superalcolici", { exact: true }).first().waitFor();
  await page
    .getByRole("button", { name: "+Acqua di fonte", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Vedi carrello", disabled: false })
    .waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const result = await page.evaluate(() => {
      const cards = [...document.querySelectorAll(".family-grid button")];
      return {
        art:document.querySelector(".product-art").getBoundingClientRect().width,
        left:document.querySelector(".product-art").getBoundingClientRect().right<=document.querySelector(".product-copy").getBoundingClientRect().left,
        fits: document.documentElement.scrollWidth <= innerWidth,
        columns: cards.filter((el) => el.offsetTop === cards[0].offsetTop)
          .length,
      };
    });
    assert.equal(result.fits, true);
    assert.equal(result.left,true);
    assert.equal(result.art,width<=540?82:96);
    if (width === 375 || width === 390) assert.equal(result.columns, 4);
    if (width === 390)
      await page.screenshot({ path: join(tmpdir(), "sbo-catalog-301.png") });
  }
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.getByRole("button", { name: "All", exact: true }).waitFor();
  assert.equal(
    await page.getByRole("contentinfo").getByRole("link").count(),
    4,
  );
  console.log(
    "Visual catalogue 320/375/390/768/1280, four columns, EN and footer passed",
  );
} finally {
  await browser.close();
}
