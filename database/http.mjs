import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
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
  {
    windowsHide: true,
    stdio: "inherit",
    env: {
      ...process.env,
      SBO_SUPABASE_URL: url,
      SBO_GOOGLE_ENABLED: "false",
      SBO_MAIL_ENABLED: "false",
      SBO_MAIL_AUTOMATIC_ENABLED: "false",
    },
  },
);
let uid, second, invited, extra, altId;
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
  assert.deepEqual(await api("areas", {}, admin), {
    control: false,
    studio: true,
  });
  sql(`insert into public.sbo_operators(user_id) values('${uid}')`);
  assert.ok((await api("control", {}, admin)).orgs.some((o) => o.id === org));
  assert.deepEqual(await api("areas", {}, admin), {
    control: true,
    studio: true,
  });
  sql(
    `update public.sbo_memberships set active=false where organization_id='${org}' and user_id='${uid}'`,
  );
  assert.deepEqual(await api("areas", {}, admin), {
    control: true,
    studio: false,
  });
  await api("studio", {}, admin, 403);
  sql(
    `update public.sbo_memberships set active=true where organization_id='${org}' and user_id='${uid}'`,
  );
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
  const issued = await api(
    "provision",
    {
      org: second,
      email: target,
      first: "Demo",
      last: "Owner",
      role: "owner",
      temporary: false,
    },
    admin,
  );
  assert.equal(issued.temporary, undefined);
  const directory = await api("directory", {}, admin);
  assert.ok(!JSON.stringify(directory).includes("temporary_digest"));
  assert.equal(
    directory.users.find((u) => u.email === target).status,
    "pending",
  );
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
  assert.ok(inviteMail.HTML.includes("24 ore"));
  const deadline = await service
    .from("sbo_accounts")
    .select("expires_at")
    .eq("user_id", invited)
    .single()
    .throwOnError();
  assert.ok(
    Math.abs(Date.parse(deadline.data.expires_at) - Date.now() - 86400000) <
      60000,
  );
  await api("password", {
    hash: inviteHash,
    password,
    invite: true,
  });
  await api("password", { hash: inviteHash, password, invite: true }, "", 403);
  const owner = await api("adminLogin", { email: target, password });
  await api("studio", { org: second }, owner);
  await api("studio", { org }, owner, 403);
  await api("directory", {}, owner, 403);
  await api("teamList", { org: second }, owner);
  await api("teamList", { org }, owner, 403);
  await api("suspend", { id: invited, active: true }, admin, 403);
  await api(
    "teamChange",
    { org: second, id: invited, role: "admin", active: true },
    owner,
    403,
  );
  const altEmail = randomUUID() + "@example.invalid";
  const params = {
    org: second,
    email: altEmail,
    first: "Demo",
    last: "Temporary",
    temporary: true,
    role: "staff",
  };
  await api("provision", params, admin, 403);
  const alt = await api(
    "provision",
    { ...params, verifiedDelivery: true },
    admin,
  );
  const altAccount = (await api("directory", {}, admin)).users.find(
    (u) => u.email === altEmail,
  );
  altId = altAccount.id;
  assert.equal(altAccount.verified, false);
  const exp = await service
    .from("sbo_accounts")
    .select("expires_at")
    .eq("user_id", altId)
    .single()
    .throwOnError();
  assert.ok(
    Math.abs(Date.parse(exp.data.expires_at) - Date.now() - 86400000) < 60000,
  );
  const altPassword = randomBytes(24).toString("base64url");
  const activate = {
    email: altEmail,
    temporary: alt.temporary,
    password: altPassword,
  };
  await api("temporary", { ...activate, password: alt.temporary }, "", 403);
  await api("temporary", activate);
  await api("temporary", activate, "", 403);
  const staffSession = await api("adminLogin", {
    email: altEmail,
    password: altPassword,
  });
  await api("studio", { org: second }, staffSession);
  await api("adminLogout", {}, staffSession);
  const renewed = await api(
    "resetAccount",
    { id: altId, temporary: true },
    admin,
  );
  sql(
    `update public.sbo_accounts set expires_at=now()-interval '1 minute' where user_id='${altId}'`,
  );
  await api(
    "temporary",
    { ...activate, temporary: renewed.temporary },
    "",
    403,
  );
  // App expiry is advanced synthetically. Respect the independent GoTrue cooldown
  // after rotating the unused recovery token for the temporary reset.
  await delay(61000);
  await api("reissue", { email: altEmail });
  const pending = await service
    .from("sbo_accounts")
    .select("expires_at,temporary_digest")
    .eq("user_id", altId)
    .single()
    .throwOnError();
  assert.ok(Date.parse(pending.data.expires_at) > Date.now() + 86000000);
  assert.equal(pending.data.temporary_digest, null);
  await api(
    "temporary",
    { ...activate, temporary: renewed.temporary },
    "",
    403,
  );
  let newMail;
  for (let n = 0; n < 20 && !newMail; n++) {
    await delay(250);
    newMail = (await (await fetch(mailUrl + "/messages")).json()).messages.find(
      (m) => m.To.some((t) => t.Address === altEmail),
    );
  }
  assert.ok(newMail);
  const mailBody = await (
    await fetch(mailUrl + "/message/" + newMail.ID)
  ).json();
  assert.ok(mailBody.HTML.includes("24 ore"));
  const renewedToken = mailBody.HTML.match(/#recovery=([a-zA-Z0-9_-]+)/)?.[1];
  assert.ok(renewedToken);
  await api("password", {
    hash: renewedToken,
    password: randomBytes(20).toString("hex"),
  });
  for (let i = 0; i < 5; i++) await api("reissue", { email: altEmail });
  const blocked = await service.rpc("sbo_attempt", {
    key_hash: createHash("sha256")
      .update("reissue:" + altEmail)
      .digest("hex"),
  });
  assert.equal(blocked.data, false);
  console.log("Temporary delivery, 24h, expiry, reissue and throttling passed");
  // Multi-tenant membership and reset with a disposable non-owner.
  const testLogin = {
    email: randomUUID() + "@example.invalid",
    password: randomBytes(20).toString("hex"),
  };
  const added = await service.auth.admin.createUser({
    ...testLogin,
    email_confirm: true,
  });
  assert.ok(added.data.user);
  extra = added.data.user.id;
  await api(
    "teamInvite",
    { email: testLogin.email, org: second, role: "owner" },
    owner,
    403,
  );
  await api(
    "teamInvite",
    { email: testLogin.email, org: second, role: "staff" },
    owner,
  );
  await api("provision", { email: testLogin.email, org, role: "agent" }, admin);
  const employee = await api("adminLogin", testLogin);
  await api(
    "rename",
    { id: invited, first: "Demo", last: "Revised" },
    employee,
    403,
  );
  await api("rename", { id: invited, first: "Demo", last: "Revised" }, admin);
  assert.equal(
    (await api("directory", {}, admin)).users.find((u) => u.id === invited)
      .last,
    "Revised",
  );
  assert.equal((await api("studio", { org }, employee)).role, "agent");
  assert.equal((await api("studio", { org: second }, employee)).role, "staff");
  await api("operator", { id: extra, active: true }, employee, 403);
  await api("teamList", { org: second }, employee, 403);
  await api(
    "teamChange",
    { org: second, id: extra, role: "owner", active: true },
    owner,
    403,
  );
  await api("suspend", { id: extra, active: true }, admin);
  await api("studio", { org }, employee, 403);
  await api("adminLogin", testLogin, "", 403);
  await api("suspend", { id: extra, active: false }, admin);
  await api("studio", { org }, employee, 403);
  const restored = await api("adminLogin", testLogin);
  await api("google", { id: extra, active: true }, admin);
  await api("studio", { org }, restored, 403);
  const resetAccess = await api(
    "resetAccount",
    { id: extra, temporary: true },
    admin,
  );
  assert.ok(resetAccess.temporary);
  await api("adminLogin", testLogin, "", 403);
  const direct = createClient(url, process.env.SBO_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const signed = await direct.auth.signInWithPassword(testLogin);
  assert.ok(signed.data.session);
  const hidden = await direct
    .from("sbo_memberships")
    .select("user_id")
    .throwOnError();
  assert.equal(hidden.data.length, 0);
  await direct.auth.signOut();
  const newPassword = randomBytes(30).toString("hex");
  await api("temporary", {
    email: testLogin.email,
    password: newPassword,
    temporary: resetAccess.temporary,
  });
  const changed = await api("adminLogin", {
    email: testLogin.email,
    password: newPassword,
  });
  await api("studio", { org: second }, changed);
  await api("adminLogout", {}, changed);
  console.log(
    "Identity multi-company, suspension, Google permission, reset and direct RLS passed",
  );
  await api("revoke", { id: invited }, admin);
  await api("studio", { org: second }, owner, 403);
  await api("adminLogout", {}, owner);
  // Simulate an unusable access JWT while retaining the authorized device's refresh token.
  const stale = admin.replace(/=[^|%]+/, "=expired");
  admin = await api("studio", { org }, stale);
  assert.equal(typeof admin, "string");
  // Legacy credentials predate the administrative audit. Do not generate any audit events.
  const legacy = randomUUID();
  sql(
    `insert into public.sbo_clients(organization_id,id,name,agent_id) values('${org}','${legacy}','Historical',null);`,
  );
  await service
    .rpc("sbo_reset", {
      org,
      customer: legacy,
      link: randomBytes(32).toString("hex"),
      pin: "123456",
    })
    .throwOnError();
  const historical = (await api("studio", { org }, admin)).clients.find(
    (c) => c.id === legacy,
  );
  assert.equal(historical.hasAccess, true);
  assert.ok(
    !JSON.stringify(historical).match(/pin_hash|link_digest|token_digest/),
  );
  for (const role of ["staff", "agent"]) {
    sql(
      `update public.sbo_memberships set role='${role}' where user_id='${uid}'`,
    );
    const limited = await api("studio", { org, actor: uid }, admin);
    assert.equal(limited.role, role);
    assert.ok(limited.clients.every((c) => !("hasAccess" in c)));
    await api("reset", { org, id: randomUUID() }, admin, 403);
  }
  sql(`update public.sbo_memberships set role='owner' where user_id='${uid}'`);
  sql(`delete from sbo_private.sbo_customer_credentials where organization_id='${org}' and client_id='${legacy}';
    delete from public.sbo_clients where organization_id='${org}' and id='${legacy}';`);
  console.log(
    "Historical credentials without audit and staff/agent isolation passed",
  );
  const studio = () => api("studio", { org }, admin);
  await api("brand", { org, color: "#227755" }, admin);
  await api("studio", { org: randomUUID() }, admin, 403);
  const save = (table, values) => api("save", { org, table, values }, admin);
  await save("clients", { name: "Demo", email: "buyer@example.invalid" });
  await save("brands", {name:"Fonte",producer:"Monteluce"});
  await save("categories", { name: "Test" });
  const state = await studio();
  assert.equal(state.clients[0].hasAccess, false);
  await save("categories", {
    name: "Acque",
    parent_id: state.categories[0].id,
  });
  const child = (await studio()).categories.find((c) => c.name === "Acque");
  await save("products", {
    name: "Demo",
    category_id: child.id,
    base_price: 10,
    sku: "BAR-1",
    vat: 22,
    min_qty: 1,
    multiple: 2,
    unit: "pz",
    packaging: "Box",
  });
  const beforeRotation = await api("reset",{org,id:state.clients[0].id},admin);
  const oldDelivery={org,id:state.clients[0].id,link:beforeRotation.link};
  const oldPreview=await api("customerMail",oldDelivery,admin);
  const credentials = await api(
    "reset",
    { org, id: state.clients[0].id },
    admin,
  );
  await api("customerMail",oldDelivery,admin,403);
  await api("customerMail",{...oldDelivery,confirm:oldPreview.reference},admin,403);
  const handoff = { org, id: state.clients[0].id, link: credentials.link };
  await api("customerMail", { ...handoff, org: second }, admin, 403);
  const draft = await api("customerMail", handoff, admin);
  assert.ok(
    draft.html.includes(credentials.link) &&
      !draft.html.includes(">" + credentials.pin + "<"),
  );
  await api("customerMail", { ...handoff, confirm: "stale" }, admin, 403);
  assert.equal(
    (await api("customerMail", { ...handoff, confirm: draft.reference }, admin))
      .simulated,
    true,
  );
  await api("customerMail",{...handoff,confirm:draft.reference},admin,403);
  const {data:mailLog,error:logError}=await service.from("sbo_audit").select("*").match({
    organization_id:org,target:handoff.id,operation:"customer.link.simulated"});
  assert.ifError(logError);
  assert.equal(mailLog.length,1);
  assert.ok(!JSON.stringify(mailLog).includes(credentials.link));
  assert.equal((await studio()).clients[0].hasAccess, true);
  const session = await api("login", { ...credentials, remember: true });
  const portal = await api("portal", {}, session);
  assert.equal(portal.color, "#227755");
  const p = portal.products[0];
  const maker=state.brands[0].id;
  assert.equal(await api("assignBrands",{org,ids:[p.id],brand:maker},admin),1);
  const filtered=await api("shop",{brand:maker,q:"monteluce",categoryPath:"Test / Acque"},session);
  assert.equal(filtered.count,1);
  assert.equal(filtered.groups[0].count,1);
  assert.equal(filtered.rows[0].brand,"Fonte");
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
    409,
  );
  assert.equal((await studio()).products.length, 1);
  await api("import", { org, mode: "update", rows: [more] }, admin, 409);
  const unknown={org,rows:[{...more,brand:"unknown"}]};
  assert.equal((await api("preview",unknown,admin))[0].error,"brand");
  await api("import",unknown,admin,422);
  await api("import", { org, rows: [{...more,brand:"fonte"}] }, admin);
  const update = { org, mode: "update", rows: [{ ...more, base_price: 3 }] };
  await api("preview", update, admin);
  const price = async () =>
    (await api("catalog", { org, q: "BAR-2" }, admin)).rows[0].base_price;
  assert.equal(await price(), 1);
  await api("import", update, admin);
  assert.equal(await price(), 3);
  assert.equal((await api("catalog",{org,q:"BAR-2"},admin)).rows[0].brand_id,maker);
  const productIds=(await studio()).products.map(row=>row.id);
  assert.equal(await api("assignBrands",{org,ids:productIds,brand:null},admin),2);
  assert.equal(await api("assignBrands",{org,ids:[p.id],brand:maker},admin),1);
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
  await api("history", {}, "", 403);
  const history = (await studio()).orders;
  assert.equal(history.length, 1);
  assert.equal(history[0].total, 24.4);
  assert.equal(history[0].net, 20);
  assert.equal(history[0].tax, 4.4);
  await api("status", { org, id: ids[0], status: "delivered" }, admin, 403);
  await api(
    "status",
    { org, id: ids[0], from: "preparing", status: "confirmed" },
    admin,
    403,
  );
  const saved = await api(
    "status",
    { org, id: ids[0], from: "submitted", status: "confirmed" },
    admin,
  );
  assert.equal(saved.status, "confirmed");
  assert.equal(
    (await api("history", {}, session)).orders[0].status,
    "confirmed",
  );
  assert.equal(
    (
      await service
        .from("sbo_orders")
        .select("status")
        .match({ organization_id: org, id: ids[0] })
        .single()
        .throwOnError()
    ).data.status,
    "confirmed",
  );
  assert.equal(
    (await api("portal", {}, session)).orders[0].status,
    "confirmed",
  );
  assert.equal((await api("simulate", { org }, admin)).length, 4);
  assert.equal((await api("simulate", { org }, admin)).length, 0);
  const queue = await api("outbox", { org, command: "list" }, admin);
  assert.equal(queue.live, false);
  assert.equal(queue.automatic,false);
  const mailItem = queue.messages.find((m) => m.event === "confirmed");
  const request = { org, id: mailItem.id, command: "preview" };
  const preview = await api("outbox", request, admin);
  assert.match(preview.reference,/^[a-f0-9]{64}$/);
  assert.equal(
    Buffer.from(preview.document, "base64").subarray(0, 4).toString(),
    "%PDF",
  );
  await api("outbox", { ...request, org: second }, admin, 403);
  await api("outbox", { ...request, command: "send" }, admin, 403);
  await api("outbox", { ...request, command: "simulate" }, admin);
  const cancel = { org, id: ids[0], status: "cancelled" };
  await api("status", { ...cancel, reason: "  " }, admin, 403);
  await api("status", { ...cancel, reason: "Synthetic" }, admin);
  assert.equal(
    (await api("portal", {}, session)).orders[0].cancellation_reason,
    "Synthetic",
  );
  const fulfilled = await api(
    "checkout",
    { ...order, key: randomUUID() },
    session,
  );
  for (const status of ["confirmed", "preparing", "delivered"])
    await api("status", { org, id: fulfilled, status }, admin);
  assert.equal(
    (await api("portal", {}, session)).orders.find((o) => o.id === fulfilled)
      .status,
    "delivered",
  );
  await api(
    "status",
    { org, id: fulfilled, status: "cancelled", reason: "Synthetic" },
    admin,
    403,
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
  if (process.argv.includes("--browser"))
    assert.equal((await api("catalog", {org}, admin)).count, 602);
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
  if (altId) await service.auth.admin.deleteUser(altId);
  if (extra) await service.auth.admin.deleteUser(extra);
  if (second) {
    sql(
      `delete from public.sbo_memberships where organization_id='${second}';delete from public.sbo_organizations where id='${second}';`,
    );
    if (invited) await service.auth.admin.deleteUser(invited);
  }
  if (uid) {
    sql(
      "begin;" +
        ["lines", "orders", "products", "brands", "categories", "clients", "memberships"]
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
