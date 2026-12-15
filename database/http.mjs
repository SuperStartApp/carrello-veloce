import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { setTimeout as delay } from "node:timers/promises";

const sql = (input) =>
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "supabase_db_sbo-foundation-local",
      "psql",
      "-X",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-q",
    ],
    { input },
  );
const url = "http://127.0.0.1:58421";
if (process.argv.includes("--demo")) throw Error("Use database/demo.ps1 Seed");
const service = createClient(url, process.env.SBO_SERVICE_KEY);
const org = randomUUID(),
  email = org + "@example.invalid",
  password = randomBytes(30).toString("hex");
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "31876",
  ],
  { windowsHide: true, stdio: "inherit" },
);
let uid, second, invited;
async function api(action, values = {}, cookie = "", status = 200) {
  const res = await fetch("http://127.0.0.1:31876/api/sbo", {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
      "content-type": "application/json",
      cookie,
    },
    body: JSON.stringify({ action, ...values }),
  });
  assert.equal(res.status, status, action);
  if (status !== 200) return;
  const header = res.headers.get("set-cookie");
  if (header) {
    for (const attr of ["HttpOnly", "Secure", "SameSite=strict"])
      assert.ok(header.toLowerCase().includes(attr.toLowerCase()));
    if (values.remember) assert.match(header, /Max-Age=2592000/i);
    else if (action === "adminLogin" || action === "login")
      assert.doesNotMatch(header, /Max-Age|Expires=/i);
    return header.split(";")[0];
  }
  return res.json();
}
try {
  await delay(2500);
  assert.equal(server.exitCode, null);
  await api("studio", {}, "", 403);
  await api("portal", {}, "", 403);
  const user = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (user.error) throw user.error;
  uid = user.data.user.id;
  sql(`begin; insert into public.sbo_organizations(id,name,slug) values('${org}','Synthetic','${org}');
 insert into public.sbo_memberships(organization_id,user_id,role) values('${org}','${uid}','admin');commit;`);
  let admin = await api("adminLogin", { email, password, remember: true });
  await api("control", {}, admin, 403);
  sql(`insert into public.sbo_operators(user_id) values('${uid}')`);
  assert.ok((await api("control", {}, admin)).orgs.some((o) => o.id === org));
  const temp = randomUUID();
  const profile = {
    slug: "demo-" + temp,
    name: "Test " + temp,
    brand_color: "#173833",
    demo: true,
  };
  second = (await api("company", profile, admin)).id;
  await api("company", { ...profile, name: "Updated", org: second }, admin);
  await api("activation", { org: second, active: false }, admin);
  await api("activation", { org: second, active: true }, admin);
  assert.equal(
    (await api("control", {}, admin)).orgs.find((o) => o.id === second).name,
    "Updated",
  );
  await api("studio", { org: second }, admin, 403);
  const target = temp + "@example.invalid";
  await api("invite", { org: second, email: target, role: "owner" }, admin);
  invited = (await api("control", {}, admin)).members.find(
    (m) => m.organization_id === second,
  ).user_id;
  await api(
    "member",
    { id: invited, org: second, role: "staff", active: true },
    admin,
    403,
  );
  const mailUrl = "http://127.0.0.1:58424/api/v1";
  let invitation;
  for (let i = 0; i < 20 && !invitation; i++) {
    await delay(300);
    invitation = (
      await (await fetch(mailUrl + "/messages")).json()
    ).messages.find((m) => m.To.some((t) => t.Address === target));
  }
  assert.ok(invitation, "invitation missing");
  const inviteMail = await (
    await fetch(mailUrl + "/message/" + invitation.ID)
  ).json();
  const inviteHash = inviteMail.HTML.match(/#invite=([a-zA-Z0-9_-]+)/)?.[1];
  assert.ok(inviteHash);
  await api("password", { hash: inviteHash, password, invite: true });
  const owner = await api("adminLogin", { email: target, password });
  await api("studio", { org: second }, owner);
  await api("studio", { org }, owner, 403);
  await api("adminLogout", {}, owner);
  // Simulate an unusable access JWT while retaining the authorized device's refresh token.
  const stale = admin.replace(/=[^|%]+/, "=expired");
  admin = await api("studio", { org }, stale);
  assert.equal(typeof admin, "string");
  for (const role of ["staff", "agent"]) {
    sql(
      `update public.sbo_memberships set role='${role}' where user_id='${uid}'`,
    );
    assert.equal((await api("studio", { org }, admin)).role, role);
    await api("reset", { org, id: randomUUID() }, admin, 403);
  }
  sql(`update public.sbo_memberships set role='owner' where user_id='${uid}'`);
  const studio = () => api("studio", { org }, admin);
  await api("brand", { org, color: "#227755" }, admin);
  await api("studio", { org: randomUUID() }, admin, 403);
  const save = (table, values) => api("save", { org, table, values }, admin);
  await save("clients", { name: "Demo" });
  await save("categories", { name: "Test" });
  const state = await studio();
  await save("products", {
    name: "Demo",
    category_id: state.categories[0].id,
    base_price: 10,
    sku: "BAR-1",
    vat: 22,
    min_qty: 1,
    multiple: 2,
    unit: "pz",
    packaging: "Box",
  });
  const credentials = await api(
    "reset",
    { org, id: state.clients[0].id },
    admin,
  );
  const session = await api("login", { ...credentials, remember: true });
  const portal = await api("portal", {}, session);
  assert.equal(portal.color, "#227755");
  const p = portal.products[0];
  const order = {
    key: randomUUID(),
    items: [{ id: p.id, quantity: 2, quote: p.quote }],
  };
  const more = {
    sku: "BAR-2",
    name: "Minerale",
    unit: "pz",
    min_qty: 1,
    multiple: 1,
    category_id: state.categories[0].id,
    base_price: 1,
    vat: 10,
    availability: "request",
    packaging: "Box",
  };
  await api(
    "import",
    { org, rows: [more, { ...more, sku: "BAR-1" }] },
    admin,
    403,
  );
  assert.equal((await studio()).products.length, 1);
  await api("import", { org, mode: "update", rows: [more] }, admin, 403);
  await api("import", { org, rows: [more] }, admin);
  const update = { org, mode: "update", rows: [{ ...more, base_price: 3 }] };
  await api("preview", update, admin);
  const price = async () =>
    (await api("catalog", { org, q: "BAR-2" }, admin)).rows[0].base_price;
  assert.equal(await price(), 1);
  await api("import", update, admin);
  assert.equal(await price(), 3);
  assert.equal((await studio()).products.length, 2);
  await api(
    "save",
    { org, table: "products", id: p.id, values: { base_price: 11 } },
    admin,
  );
  assert.equal((await api("checkout", order, session)).changed, true);
  assert.equal((await studio()).orders.length, 0);
  await api(
    "save",
    { org, table: "products", id: p.id, values: { base_price: 10 } },
    admin,
  );
  await api(
    "checkout",
    { ...order, items: [{ ...order.items[0], price: 0 }] },
    session,
    403,
  );
  const ids = await Promise.all(
    [1, 2].map(() => api("checkout", order, session)),
  );
  assert.equal(ids[0], ids[1]);
  const history = (await studio()).orders;
  assert.equal(history.length, 1);
  assert.equal(history[0].total, 24.4);
  assert.equal(history[0].net, 20);
  assert.equal(history[0].tax, 4.4);
  await api("status", { org, id: ids[0], status: "delivered" }, admin, 403);
  await api("status", { org, id: ids[0], status: "confirmed" }, admin);
  assert.equal(
    (await api("portal", {}, session)).orders[0].status,
    "confirmed",
  );
  assert.equal((await api("simulate", { org }, admin)).length, 2);
  assert.equal((await api("simulate", { org }, admin)).length, 0);
  const cancel = { org, id: ids[0], status: "cancelled" };
  await api("status", { ...cancel, reason: "  " }, admin, 403);
  await api("status", { ...cancel, reason: "Synthetic" }, admin);
  assert.equal(
    (await api("portal", {}, session)).orders[0].cancellation_reason,
    "Synthetic",
  );
  const device = await api("login", credentials);
  await api("logout", {}, device);
  await api("portal", {}, device, 403);
  await api("portal", {}, session);
  if (process.argv.includes("--browser"))
    await (
      await import("./browser.mjs")
    ).browse({
      credentials,
      email,
      password,
      changePrice: () =>
        api(
          "save",
          { org, table: "products", id: p.id, values: { base_price: 12 } },
          admin,
        ),
    });
  const reset = await api("resetPin", { org, id: state.clients[0].id }, admin);
  assert.equal(reset.link, null);
  await api("portal", {}, session, 403);
  await api("login", credentials, "", 403);
  const next = await api("login", { link: credentials.link, pin: reset.pin });
  await api("logout", {}, next);
  await api("portal", {}, next, 403);
  await api("portal", {}, session, 403);
  await api("adminLogout", {}, admin);
  await api("studio", {}, admin, 403);
  {
    const before = await api("adminLogin", { email, password });
    await api("recover", { email });
    const mailbox = "http://127.0.0.1:58424/api/v1";
    let message;
    for (let i = 0; i < 20 && !message; i++) {
      await delay(500);
      const list = await (await fetch(mailbox + "/messages")).json();
      message = list.messages.find((m) =>
        m.To.some((t) => t.Address === email),
      );
    }
    assert.ok(message, "recovery email missing");
    const mail = await (await fetch(mailbox + "/message/" + message.ID)).json();
    const hash = mail.HTML.match(/#recovery=([a-zA-Z0-9_-]+)/)?.[1];
    assert.ok(hash, "recovery link missing");
    const replacement = randomBytes(30).toString("hex");
    await api("password", { hash, password: replacement });
    await api("password", { hash, password: replacement }, "", 403);
    await api("studio", { org }, before, 403);
    await api("adminLogin", { email, password }, "", 403);
    const after = await api("adminLogin", { email, password: replacement });
    await api("adminLogout", {}, after);
    for (let i = 0; i < 5; i++)
      await api("adminLogin", { email, password }, "", 403);
    await api("adminLogin", { email, password: replacement }, "", 403);
    console.log("SBO HTTP assertions passed");
  }
} finally {
  server.kill();
  if (second) {
    sql(
      `delete from public.sbo_memberships where organization_id='${second}';delete from public.sbo_organizations where id='${second}';`,
    );
    if (invited) await service.auth.admin.deleteUser(invited);
  }
  if (uid) {
    sql(
      "begin;" +
        ["lines", "orders", "products", "categories", "clients", "memberships"]
          .map(
            (t) =>
              (t === "clients"
                ? ["sbo_customer_sessions", "sbo_customer_credentials"]
                    .map(
                      (x) =>
                        `delete from sbo_private.${x} where organization_id='${org}';`,
                    )
                    .join("")
                : "") +
              `delete from public.sbo_${t} where organization_id='${org}';`,
          )
          .join("") +
        `delete from public.sbo_organizations where id='${org}';commit;`,
    );
    const { error } = await service.auth.admin.deleteUser(uid);
    if (error) throw error;
  }
}
