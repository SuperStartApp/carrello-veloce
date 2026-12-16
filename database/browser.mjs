import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ExcelJS from "exceljs";
const base = "http://127.0.0.1:31876";
async function check(page) {
  await page.evaluate(() => document.fonts.ready);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "horizontal overflow",
  );
}
export async function browse({ credentials, email, password, changePrice }) {
  for (const channel of ["chrome", "msedge"]) {
    const context = await chromium.launchPersistentContext("", {
      channel,
      headless: true,
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    const browser = context.browser();
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.name));
      page.setDefaultTimeout(10000);
      const click = async (name) =>
        page.getByRole("button", { name, exact: true }).click();
      await page.goto(base + "/admin#invite=" + "a".repeat(64));
      await page.locator("[name=password]").waitFor();
      assert.equal(await page.locator("[name=temporary]").count(), 0);
      await page.waitForFunction(() => !location.hash);
      await check(page);
      await click("Attivazione scaduta? Richiedi un nuovo link");
      await page.locator("[name=email]").waitFor();
      await click("Torna all’accesso");
      await click("Ho una password temporanea");
      await page.locator("[name=temporary]").waitFor();
      await check(page);
      await page.goto(base + "/#" + credentials.link);
      await page.waitForFunction(() => !location.hash);
      await page.locator("[name=pin]").fill(credentials.pin);
      await click("Accedi");
      await page.getByText("BAR-1", { exact: false }).first().waitFor();
      await check(page);
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      const cdp = await context.newCDPSession(page);
      const { installabilityErrors } = await cdp.send(
        "Page.getInstallabilityErrors",
      );
      console.log(
        channel,
        browser.version(),
        "PWA checks",
        installabilityErrors.map((e) => e.errorId),
      );
      assert.equal(installabilityErrors.length, 0);
      await page.screenshot({
        path: join(tmpdir(), "sbo-" + channel + ".png"),
      });
      await page.getByRole("searchbox").fill("BAR-1");
      await page.locator(".product").nth(1).waitFor({ state: "detached" });
      await click("Preferito");
      await click("+Demo");
      await page.reload();
      await click("Vedi carrello");
      await check(page);
      if (channel === "chrome") {
        await changePrice();
        await click("Invia ordine");
        await page.getByText(/Prima.*Ora/).waitFor();
        await click("Aggiorna carrello");
        await page
          .getByRole("button", { name: "Invia ordine", disabled: false })
          .waitFor();
      }
      const pending = await page.evaluate(() =>
        Object.entries(localStorage).find(([key]) =>
          key.startsWith("sbo:cart:"),
        ),
      );
      await click("Invia ordine");
      await page.getByText("Ordine ricevuto", { exact: true }).waitFor();
      await page.evaluate(
        ([key, value]) => localStorage.setItem(key, value),
        pending,
      );
      await page.reload();
      await page.getByRole("button", { name: "Carrello 0" }).waitFor();
      await click("Ordini");
      await page.locator("summary").first().click();
      const [pdf] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: "PDF" }).first().click(),
      ]);
      assert.equal(
        (await readFile(await pdf.path())).subarray(0, 4).toString(),
        "%PDF",
      );
      await page.getByRole("button", { name: "Riordina" }).first().click();
      await page.getByRole("button", { name: "Invia ordine" }).waitFor();
      const isolated = await browser.newPage();
      await isolated.route("**/api/sbo", async (route) => {
        if (route.request().postDataJSON().action === "authMode")
          return route.fulfill({
            json: { email: true, recovery: true, google: true, enabled: true },
          });
        await route.continue();
      });
      await isolated.goto(base + "/admin");
      const google = isolated.locator(".google-signin");
      await google.waitFor();
      assert.equal(
        await google.getAttribute("href"),
        "/api/sbo/google/start?area=admin",
      );
      await check(isolated);
      await isolated.goto(base);
      await isolated.locator("[name=pin]").waitFor();
      assert.equal(await isolated.evaluate(() => localStorage.length), 0);
      await isolated.close();
      await click("Esci");
      await page.locator("[name=pin]").waitFor();
      await page.goto(base + "/admin");
      await page.locator("[name=email]").fill(email);
      await page.locator("[name=password]").fill(password);
      await click("Accedi");
      await click("Catalogo");
      await check(page);
      await page.setViewportSize({ width: 1280, height: 850 });
      await check(page);
      const [xlsx] = await Promise.all([
        page.waitForEvent("download"),
        click("Excel"),
      ]);
      assert.equal(
        (await readFile(await xlsx.path())).subarray(0, 2).toString(),
        "PK",
      );
      await page.getByText("Importa Excel").click();
      await page.locator("[type=file]").setInputFiles({
        name: "test.xlsx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: await readFile(await xlsx.path()),
      });
      await page.locator("td").filter({ hasText: "✗ sku" }).first().waitFor();
      assert.ok(
        await page
          .getByRole("button", { name: /Conferma importazione/ })
          .isDisabled(),
      );
      const book = new ExcelJS.Workbook();
      await book.xlsx.readFile(await xlsx.path());
      assert.ok(book.getWorksheet("Categories").rowCount > 1);
      const upload = new ExcelJS.Workbook();
      const sheet = upload.addWorksheet("Catalog");
      sheet.addRow(book.worksheets[0].getRow(1).values);
      const template = book.worksheets[0].getRow(2).values;
      for (let i = 0; i < 13; i++) {
        const row = sheet.addRow(template);
        row.getCell(1).value = channel + "-" + i;
        row.getCell(2).value = "Z Coffee " + channel + " " + i;
      }
      await page.locator("[type=file]").setInputFiles({
        name: "valid.xlsx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: await upload.xlsx.writeBuffer(),
      });
      await page
        .getByRole("button", { name: /Conferma importazione.*13/ })
        .click();
      await page.getByText("Importazione completata").waitFor();
      await click("→");
      await page.getByRole("button", { name: "←" }).waitFor();
      await page
        .getByRole("combobox", { name: "Modalità" })
        .selectOption("update");
      await page.locator("[type=file]").setInputFiles({
        name: "update.xlsx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: await upload.xlsx.writeBuffer(),
      });
      await page
        .getByRole("button", { name: /Conferma importazione.*13/ })
        .click();
      await page.getByText("Importazione completata").waitFor();
      await click("Ordini");
      const [report] = await Promise.all([
        page.waitForEvent("download"),
        click("Excel"),
      ]);
      const orders = new ExcelJS.Workbook();
      await orders.xlsx.readFile(await report.path());
      assert.ok(orders.worksheets[0].rowCount >= 3);
      await page.goto(base + "/control");
      await page
        .getByRole("heading", { name: "Control Center", exact: true })
        .waitFor();
      await page
        .getByRole("heading", { name: "Organizzazioni", exact: true })
        .waitFor();
      await check(page);
      await click("Utenti e autorizzazioni");
      await page.getByRole("searchbox").fill(email);
      await page
        .locator("summary")
        .filter({ hasText: email })
        .first()
        .waitFor();
      await check(page);
      await page.setViewportSize({ width: 375, height: 812 });
      await check(page);
      await click("Aziende");
      await click("Nuova azienda");
      await page.locator("[name=slug]").waitFor();
      await check(page);
      assert.deepEqual(errors, []);
      console.log(
        channel,
        "mobile, reload, PDF, reorder, isolation, Studio XLSX preview and control passed",
      );
    } finally {
      await context.close();
    }
  }
}
