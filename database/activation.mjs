// Exercise a never-confirmed invite with the real local Mailpit template.
import { randomUUID, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const origin = "http://127.0.0.1:3000",
  mail = "http://127.0.0.1:58424/api/v1";
const service = createClient(
  "http://127.0.0.1:58421",
  process.env.SBO_SERVICE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const email = randomUUID() + "@example.invalid";
let uid,
  browser,
  stage = "invite";
async function token(kind) {
  for (let n = 0; n < 40; n++) {
    const box = await (await fetch(mail + "/messages")).json();
    for (const m of box.messages.filter((x) =>
      x.To.some((r) => r.Address === email),
    )) {
      const html = (await (await fetch(mail + "/message/" + m.ID)).json()).HTML;
      const result = html.match(new RegExp("#" + kind + "=([a-zA-Z0-9_-]+)"));
      if (result) return result[1];
    }
    await delay(350);
  }
  throw Error();
}
try {
  const invite = await service.auth.admin.inviteUserByEmail(email);
  uid = invite.data.user.id;
  const old = await token("invite");
  await service
    .from("sbo_accounts")
    .insert({
      user_id: uid,
      pending: true,
      expires_at: new Date(Date.now() - 60000).toISOString(),
    })
    .throwOnError();
  stage = "reissue";
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  page.setDefaultTimeout(12000);
  await page.goto(origin + "/admin#invite=" + old);
  await page.locator("[name=password]").waitFor();
  await page.getByText("Attivazione scaduta? Richiedi un nuovo link").click();
  await page.locator("[name=email]").fill(email);
  await page.getByRole("button", { name: "Invia link" }).click();
  const fresh = await token("recovery");
  stage = "personal password";
  await page.goto(origin + "/admin?renew=1#recovery=" + fresh);
  await page.locator("[name=password]").fill(randomBytes(24).toString("hex"));
  await page.getByRole("button", { name: "Salva password" }).click();
  await page.getByText(/Password aggiornata/).waitFor();
  const state = await service
    .from("sbo_accounts")
    .select("pending")
    .eq("user_id", uid)
    .single()
    .throwOnError();
  assert.equal(state.data.pending, false);
  stage = "previous invite";
  const stale = await fetch(origin + "/api/sbo", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({
      action: "password",
      invite: true,
      hash: old,
      password: randomBytes(24).toString("hex"),
    }),
  });
  assert.equal(stale.status, 403);
  console.log(
    "Expired unconfirmed invitation renewed, password saved, old invite denied",
  );
} catch {
  console.error("Failed stage", stage);
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (uid) {
    const { error } = await service.auth.admin.deleteUser(uid);
    if (error) process.exitCode = 1;
  }
}
