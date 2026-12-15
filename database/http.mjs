import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHmac } from "node:crypto";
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
const demo = process.argv.includes("--demo");
if (demo && !process.stdout.isTTY) throw Error("Interactive terminal required");
const service = createClient(url, process.env.SBO_SERVICE_KEY);
const client = createClient(url, process.env.SBO_ANON_KEY);
const org = randomUUID(),
  email = org + "@example.invalid",
  password = randomBytes(30).toString("hex");
function totp(secret) {
  const bits = [...secret.replace(/=+$/, "")]
    .map((c) =>
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
        .indexOf(c)
        .toString(2)
        .padStart(5, "0"),
    )
    .join("");
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac(
    "sha1",
    Buffer.from(bits.match(/.{8}/g).map((s) => parseInt(s, 2))),
  )
    .update(counter)
    .digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1000000).padStart(
    6,
    "0",
  );
}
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
let uid;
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
 insert into public.sbo_memberships(organization_id,user_id,role) values('${org}','${uid}','owner');commit;`);
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  const { data: f, error } = await client.auth.mfa.enroll({
    factorType: "totp",
  });
  if (error) throw error;
  const verified = await client.auth.mfa.challengeAndVerify({
    factorId: f.id,
    code: totp(f.totp.secret),
  });
  if (verified.error) throw verified.error;
  await delay(31000 - (Date.now() % 30000));
  const admin = await api("adminLogin", {
    email,
    password,
    code: totp(f.totp.secret),
  });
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
    packaging: "Box",
  });
  const credentials = await api(
    "reset",
    { org, id: state.clients[0].id },
    admin,
  );
  const session = await api("login", credentials);
  const portal = await api("portal", {}, session);
  assert.equal(portal.color, "#227755");
  const p = portal.products[0];
  const order = { key: randomUUID(), items: [{ id: p.id, quantity: 2 }] };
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
  assert.equal(history[0].total, 20);
  await api("status", { org, id: ids[0], status: "processed" }, admin);
  assert.equal(
    (await api("portal", {}, session)).orders[0].status,
    "processed",
  );
  await api("logout", {}, session);
  await api("portal", {}, session, 403);
  await api("adminLogout", {}, admin);
  await api("studio", {}, admin, 403);
  console.log("SBO HTTP assertions passed");
  if (demo) {
    console.log(
      "Local demo only. Enter the TOTP key in your authenticator. Never share this output.",
    );
    console.log({ email, password, totpKey: f.totp.secret });
    uid = undefined;
  }
} finally {
  server.kill();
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
