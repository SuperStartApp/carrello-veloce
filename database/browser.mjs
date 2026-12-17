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
      await click("Test");
      await click("Acque");
      await page.getByRole("searchbox").fill("BAR-1");
      await page.locator(".product").nth(1).waitFor({ state: "detached" });
      await click("Preferito");
      await click("Per marchio");
      await page.locator(".brand-group>button").filter({hasText:"Fonte"}).click();
      await page.getByRole("button",{name:"+Demo",exact:true}).waitFor();
      await page.reload();
      await page.locator(".brand-group>button").filter({hasText:"Altri prodotti"}).click();
      await page.getByRole("button",{name:"+Minerale",exact:true}).waitFor();
      await click("Lista prodotti");
      await click("+Demo");
      await page
        .locator(".family-grid")
        .getByRole("button", { name: "Tutti", exact: true })
        .click();
      await click("Preferiti");
      await page.getByText("BAR-1", { exact: false }).first().waitFor();
      await click("Abituali");
      await page.getByText("BAR-1", { exact: false }).first().waitFor();
      await click("Catalogo");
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
      await click("+Demo");
      await page.getByRole("button", { name: "Carrello 1" }).waitFor();
      await click("Ordini");
      await page.locator("summary").first().click();
      const studio = await context.newPage();
      studio.setDefaultTimeout(12000);
      await studio.goto(base + "/admin");
      await studio.locator("[name=email]").fill(email);
      await studio.locator("[name=password]").fill(password);
      await studio.getByRole("button", { name: "Accedi", exact: true }).click();
      await studio.getByRole("button", { name: "Ordini", exact: true }).click();
      for (const width of [375, 768, 1280]) {
        await studio.setViewportSize({ width, height: 850 });
        await check(studio);
        const heights = await studio
          .locator(".order-filters input,.order-filters select")
          .evaluateAll((els) =>
            els.map((e) => e.getBoundingClientRect().height),
          );
        assert.equal(heights.length, 4);
        assert.equal(new Set(heights).size, 1);
      }
      const latest = studio.locator(".order-group details").first();
      await latest.locator("summary").click();
      await page.getByRole("searchbox").fill("Demo");
      // Failed requests must leave the saved state intact and never show success.
      await studio.route("**/api/sbo", (route) =>
        route.request().postDataJSON().action === "status"
          ? route.fulfill({ status: 403 })
          : route.continue(),
      );
      await latest
        .getByRole("button", { name: "Confermato", exact: true })
        .click();
      await latest.getByRole("button", { name: "Salva stato" }).click();
      await studio.getByText(/Salvataggio non verificato/).waitFor();
      await latest.locator(".status-submitted").waitFor();
      assert.equal(await studio.getByText(/Stato salvato/).count(), 0);
      await studio.unroute("**/api/sbo");
      for (const [label, status] of [
        ["Confermato", "confirmed"],
        ["In preparazione", "preparing"],
        ["Consegnato", "delivered"],
      ]) {
        await latest.getByRole("button", { name: label, exact: true }).click();
        await latest.getByRole("button", { name: "Salva stato" }).click();
        await studio
          .getByText("Stato salvato · " + label, { exact: true })
          .waitFor();
        await latest.locator(".status-" + status).waitFor();
        await page.bringToFront();
        if (status === "confirmed") await click("Aggiorna ordini");
        if (status === "preparing")
          await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        if (status === "delivered")
          await page.evaluate(() =>
            document.dispatchEvent(new Event("visibilitychange")),
          );
        await page
          .locator(".order-group details")
          .first()
          .locator(".status-" + status)
          .waitFor();
        assert.equal(await page.getByRole("searchbox").inputValue(), "Demo");
      }
      await page.getByRole("button", { name: "Carrello 1" }).waitFor();
      if (channel === "chrome") {
        await page.waitForResponse(
          (r) =>
            r.url().endsWith("/api/sbo") &&
            r.request().postDataJSON().action === "history" &&
            r.ok(),
          { timeout: 35000 },
        );
        console.log("Order history timer responded");
      }
      await studio.reload();
      await studio.getByRole("button", { name: "Ordini", exact: true }).click();
      await studio
        .locator(".order-group details")
        .first()
        .locator(".status-delivered")
        .waitFor();
      await studio.getByRole("button", { name: "Esci", exact: true }).click();
      await studio.locator("[name=email]").waitFor();
      await studio.close();
      console.log(channel, "order lifecycle verified on both interfaces");
      const [pdf] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: "PDF" }).first().click(),
      ]);
      assert.equal(
        (await readFile(await pdf.path())).subarray(0, 4).toString(),
        "%PDF",
      );
      page.once("dialog", (dialog) => dialog.accept());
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
      assert.equal(sheet.getCell("L1").value,"brand");
      if(channel==="chrome") sheet.getCell("L1").value=null;
      const template = book.worksheets[0].getRow(2).values;
      const size = channel === "chrome" ? 100 : 500;
      for (let i = 0; i < size; i++) {
        const row = sheet.addRow(template);
        row.getCell(12).value=channel==="chrome"?null:"Fonte";
        row.getCell(1).value = channel + "-" + i;
        row.getCell(2).value = "Z Coffee " + channel + " " + i;
      }
      const file = {
        name: "valid.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: await upload.xlsx.writeBuffer(),
      };
      const confirm = async (n) => {
        await page.locator("[type=file]").setInputFiles(file);
        await page.getByText(file.name, {exact:true}).waitFor();
        await page.getByRole("button", { name: new RegExp("Conferma importazione.*" + n + "$") }).click();
      };
      const completed = async (n) => {
        await page.getByText("Importazione completata").waitFor({timeout:120000});
        assert.equal(await page.locator("progress").getAttribute("value"), String(n));
      };
      if (channel === "chrome") {
        let calls = 0;
        const interrupt = async route => {
          if (route.request().method() === "POST" && route.request().postDataJSON().action === "import" && ++calls === 2)
            return route.fulfill({status:504,json:{reason:"timeout"}});
          return route.continue();
        };
        await page.route("**/api/sbo", interrupt);
        await confirm(size);
        await page.getByText(/Tempo di attesa del database/).waitFor();
        await page.getByText(/25 \/ 100 inseriti/).waitFor();
        await page.getByText(/Non elaborati 75/).waitFor();
        await page.unroute("**/api/sbo", interrupt);
        await confirm(75);
        await completed(75);
        await page.getByText(/Scartati 25/).waitFor();
      } else {
        await confirm(size);
        await completed(size);
      }
      await click("→");
      await page.getByRole("button", { name: "←" }).waitFor();
      await page.getByRole("combobox", { name: "Modalità" }).selectOption("update");
      await confirm(size);
      await completed(size);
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
