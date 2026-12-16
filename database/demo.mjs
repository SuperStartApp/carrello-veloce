import { createClient } from "@supabase/supabase-js";
import { createHmac, createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { families, buyers } from "./assortment.mjs";
import assert from "node:assert/strict";
const action = process.argv[2];
const seed = process.env.SBO_REVIEW_SEED;
if (!seed || seed.length < 40) throw Error("Use demo.ps1");
delete process.env.SBO_REVIEW_SEED;
const key = (name) => createHmac("sha256", seed).update(name).digest("hex");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const id = (s) =>
  digest("review21-" + s)
    .slice(0, 32)
    .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
const org = id("distribution");
const slug = "super-distribuzione-review-21";
const title = "SuPeR Distribuzione — Beverage & Food Service";
const users = ["control", "owner", "agent", "agent2", "admin", "staff"].map(
  (role) => ({
    email: role + "-" + key(role).slice(0, 10) + "@example.invalid",
    password: key("pw-" + role).slice(0, 20),
  }),
);
const link = key("customer");
const pin = String(parseInt(key("pin").slice(0, 10), 16) % 1000000).padStart(
  6,
  "0",
);
const buyerPin = (i) =>
  String(parseInt(key("pin" + i).slice(0, 10), 16) % 1000000).padStart(6, "0");
const base = "http://127.0.0.1:3000";
function sql(input) {
  const r = spawnSync(
    "docker",
    [
      "exec",
      "-i",
      "supabase_db_sbo-foundation-local",
      "psql",
      "-X",
      "-qAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      "postgres",
    ],
    { input, encoding: "utf8", windowsHide: true },
  );
  if (r.status !== 0)
    throw Error(
      "SQL: " +
        (r.stderr.match(/ERROR:  [^\r\n]*/)?.[0] ?? "not available").replace(
          /[A-Za-z0-9._+-]+@\S+|[\da-f-]{20,}/gi,
          "…",
        ),
    );
  return r.stdout.trim();
}
async function seedData() {
  const backend = createClient(
    "http://127.0.0.1:58421",
    process.env.SBO_SERVICE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const marker = key("instance").slice(0, 16);
  const existing = sql(
    `select id from public.sbo_organizations where slug='${slug}' or id='${org}'`,
  );
  if (existing && existing !== org) throw Error("Demo conflict");
  const ids = [];
  for (const account of users) {
    let uid = sql(
      `select id from auth.users where email='${account.email}' and raw_app_meta_data->>'sbo_demo'='${marker}'`,
    );
    if (!uid) {
      if (existing && ids.length < 4)
        throw Error("Demo belongs to a different seed");
      const { data, error } = await backend.auth.admin.createUser({
        ...account,
        email_confirm: true,
        app_metadata: { sbo_demo: marker },
      });
      if (error) throw Error("Auth provisioning");
      uid = data.user.id;
    }
    assert.match(uid, /^[a-f0-9-]{36}$/);
    ids.push(uid);
  }
  const products = families.flatMap(([, packaging, unit, price, items], g) =>
    items.split("|").map((name, i) => {
      const n = 10 * g + i + 1;
      return {
        id: id("product" + n),
        category_id: id("family" + g),
        sku: "SD-" + String(n).padStart(3, "0"),
        name,
        packaging,
        unit,
        min_qty: n % 9 === 0 ? 5 : 1,
        multiple: n % 9 === 0 ? 3 : n % 7 === 0 ? 2 : 1,
        base_price: (price + i * 0.37).toFixed(2),
        vat: g < 7 ? 22 : g === 10 ? 4 : 10,
        available: n % 19 !== 0,
        on_request: n % 19 !== 0 && (n % 11 === 0 || n === 2),
      };
    }),
  );
  assert.equal(products.length, 150);
  const categories = ["Beverage", "Food Service"]
    .map((name, i) => ({ name, id: id("root" + i), position: i }))
    .concat(
      families.map(([name], i) => ({
        name,
        id: id("family" + i),
        parent_id: id("root" + (i < 8 ? 0 : 1)),
        position: i,
      })),
    );
  const lists = ["Bar & Caffetterie", "Ristorazione", "Hotel & Catering"].map(
    (name, i) => ({ name, id: id("list" + i) }),
  );
  const clients = buyers.map((name, i) => ({
    id: id("client" + i),
    name,
    agent_id: ids[2 + (i % 2)],
    list_id: lists[i % 3].id,
    discount: i % 4,
    contact: "Referente demo " + (i + 1),
    email: "cliente" + i + "@example.invalid",
    address: "Viale Dimostrativo " + (i + 1),
  }));
  const discounts = lists.flatMap((l, i) =>
    [0, 1].map((n) => ({
      list_id: l.id,
      category_id: id("root" + n),
      discount: 4 + 2 * i + n,
    })),
  );
  const prices = clients.flatMap((c, i) =>
    [0, 1].map((n) => ({
      client_id: c.id,
      product_id: products[i * 10 + n].id,
      price: (Number(products[i * 10 + n].base_price) * 0.78).toFixed(2),
    })),
  );
  const insert = (table, rows) =>
    `insert into public.sbo_${table} select (jsonb_populate_record(null::public.sbo_${table},x||jsonb_build_object('organization_id','${org}'::text))).* from jsonb_array_elements($demo$${JSON.stringify(rows)}$demo$::jsonb) x;`;
  const statements = `
 begin;
 select pg_advisory_xact_lock(212101);
 do $seed$
 declare customer uuid; ord uuid; sample int;
 begin
 if exists(select from public.sbo_organizations where id='${org}') then return; end if;
 insert into public.sbo_organizations(id,slug,name,demo,brand_color) values('${org}','${slug}','${title}',true,'#D71938');
 insert into public.sbo_operators(user_id) values('${ids[0]}');
 insert into public.sbo_memberships(organization_id,user_id,role) values
 ('${org}','${ids[1]}','owner'),('${org}','${ids[2]}','agent'),('${org}','${ids[3]}','agent');
 ${insert("categories", categories)}
 ${insert("price_lists", lists)}
 ${insert("products", products)}
 ${insert(
   "clients",
   clients.map((c) => ({
     ...c,
     active: true,
     created_at: new Date().toISOString(),
   })),
 )}
 ${insert("discounts", discounts)}
 ${insert("prices", prices)}
 for customer in select id from public.sbo_clients where organization_id='${org}' loop
 for sample in 0..4 loop
 ord:=gen_random_uuid();
 with selected as (
 select p.*,((p.min_qty+p.multiple-1)/p.multiple+1)*p.multiple as qty
 from sbo_private.sbo_catalog('${org}',customer) p order by md5(p.id::text||customer::text||case when sample<2 then '0' else sample::text end) limit 4
 ), created as (
 insert into public.sbo_orders(organization_id,id,client_id,client_name,request_id,cart,net,tax,total,created_at)
 select '${org}',ord,customer,(select name from public.sbo_clients where id=customer),gen_random_uuid(),
 jsonb_agg(jsonb_build_object('id',id,'quantity',qty,'quote',quote)),sum(price*qty),sum(round(price*qty*vat/100,2)),
 sum(price*qty+round(price*qty*vat/100,2)),now()-sample*interval '1 day'-random()*interval '10 hours' from selected returning id
 )
 insert into public.sbo_lines(organization_id,order_id,product_id,name,sku,unit,packaging,quantity,unit_price,vat,on_request)
 select '${org}',created.id,p.id,p.name,p.sku,p.unit,p.packaging,p.qty,p.price,p.vat,p.on_request from selected p cross join created;
 if sample=4 then update public.sbo_orders set status='cancelled',cancellation_reason='Richiesta di modifica della consegna' where id=ord;
 elsif sample>0 then
 update public.sbo_orders set status='confirmed' where id=ord;
 if sample>=2 then update public.sbo_orders set status='preparing' where id=ord; end if;
 if sample=3 then update public.sbo_orders set status='delivered' where id=ord; end if;
 end if;
 end loop;
 end loop;
 end $seed$;
 commit;`;
  sql(statements);
  sql(`insert into public.sbo_memberships(organization_id,user_id,role) values
 ('${org}','${ids[4]}','admin'),('${org}','${ids[5]}','staff') on conflict do nothing;`);
  for (let i = 1; i < clients.length; i++) {
    const customer = clients[i].id;
    if (
      sql(
        `select count(*) from public.sbo_clients c where c.id='${customer}' and c.organization_id='${org}' and not exists(select from sbo_private.sbo_customer_credentials k where k.organization_id=c.organization_id and k.client_id=c.id)`,
      ) === "1"
    ) {
      await backend
        .rpc("sbo_reset", {
          org,
          customer,
          link: digest(key("customer" + i)),
          pin: buyerPin(i),
        })
        .throwOnError();
    }
  }
  if (
    sql(
      `select count(*) from sbo_private.sbo_customer_credentials where organization_id='${org}' and client_id='${clients[0].id}'`,
    ) === "0"
  ) {
    await backend
      .rpc("sbo_reset", {
        org,
        customer: clients[0].id,
        link: digest(link),
        pin,
      })
      .throwOnError();
  }
  console.log(
    "Demo",
    existing ? "already present" : "created",
    sql(
      ["products", "clients", "price_lists", "orders"]
        .map(
          (t) =>
            `select '${t}='||count(*) from public.sbo_${t} where organization_id='${org}'`,
        )
        .join(";"),
    ),
  );
}

async function check() {
  async function api(action, values = {}, cookie = "") {
    const res = await fetch(base + "/api/sbo", {
      method: "POST",
      headers: { origin: base, "content-type": "application/json", cookie },
      body: JSON.stringify({ action, ...values }),
    });
    if (!res.ok) throw Error(action + " " + res.status);
    return res.headers.get("set-cookie")?.split(";")[0] ?? res.json();
  }
  const seen = new Set();
  for (let i = 0; i < users.length; i++) {
    const session = await api("adminLogin", users[i]);
    try {
      if (!i)
        assert.ok(
          (await api("control", {}, session)).orgs.some((x) => x.id === org),
        );
      else {
        const data = await api("studio", { org }, session);
        assert.equal(
          data.role,
          ["control", "owner", "agent", "agent", "admin", "staff"][i],
        );
        if (i === 2 || i === 3) {
          assert.ok(data.clients.length > 0);
          for (const c of data.clients) {
            assert.ok(!seen.has(c.id));
            seen.add(c.id);
          }
        } else assert.ok(data.clients.length >= 10);
        if (i === 1) {
          const page = await api("catalog", { org, page: 1 }, session);
          assert.ok(page.count >= 150);
          assert.equal(page.rows.length, 12);
        }
      }
    } finally {
      await api("adminLogout", {}, session);
    }
    console.log(
      ["Control", "Owner", "Agent", "Agent 2", "Admin", "Staff"][i],
      "OK",
    );
  }
  for (let i = 1; i < buyers.length; i++) {
    const customer = await api("login", {
      link: key("customer" + i),
      pin: buyerPin(i),
    });
    try {
      const portal = await api("portal", {}, customer);
      assert.ok(portal.scope);
      assert.ok(portal.orders.every((o) => o.client_name === buyers[i]));
      await api("studio", {}, customer).then(
        () => {
          throw Error("Unexpected access");
        },
        (err) => assert.equal(err.message, "studio 403"),
      );
    } finally {
      await api("logout", {}, customer);
    }
  }
  console.log("Additional buyers OK");
  const session = await api("login", { link, pin });
  try {
    const portal = await api("portal", {}, session);
    assert.equal(new Set(portal.orders.map((x) => x.status)).size, 5);
    const page = await api("shop", { q: "SD-002" }, session);
    assert.equal(page.count, 1);
    assert.ok(page.rows[0].on_request);
  } finally {
    await api("logout", {}, session);
  }
  console.log("Customer OK");
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    page.setDefaultTimeout(9000);
    await page.goto(base + "/#" + link);
    await page.locator("[name=pin]").fill(pin);
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await click("Accedi");
    await page.locator(".product").nth(11).waitFor();
    await page.getByText(title, { exact: true }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await click("→");
    await page.locator(".pager").filter({ hasText: "2 /" }).waitFor();
    await page.getByRole("searchbox").fill("SD-002");
    await page
      .getByText(/Su richiesta.*da confermare/)
      .first()
      .waitFor();
    await page.locator(".product").nth(1).waitFor({ state: "detached" });
    await click("Esci");
    await page.locator("[name=pin]").waitFor();
    console.log("Demo mobile OK");
  } finally {
    await browser.close();
  }
}
try {
  if (action === "Seed") await seedData();
  else if (action === "Check") await check();
  else if (action === "Access" && process.stdout.isTTY) {
    console.log(
      title,
      "\nUsa profili browser diversi o esci prima di cambiare ruolo.",
    );
    for (const [i, name] of [
      "Control Center",
      "Titolare",
      "Agente",
      "Agente 2",
      "Amministratore",
      "Collaboratore",
    ].entries())
      console.log(
        "\n" + name,
        base + (i ? "/admin" : "/control"),
        "\nEmail",
        users[i].email,
        "\nPassword",
        users[i].password,
      );
    for (let i = 1; i < buyers.length; i++)
      console.log(
        "\nCliente",
        buyers[i],
        "\n" + base + "/#" + key("customer" + i),
        "\nPIN",
        buyerPin(i),
      );
    console.log(
      "\nCliente",
      buyers[0],
      "\n" + base + "/#" + link,
      "\nPIN",
      pin,
      "\nChiudi questa finestra al termine.",
    );
  } else throw Error("Private terminal required");
} catch (err) {
  console.error(
    /^(SQL:|Demo |Auth |\w+ \d{3}$)/.test(err.message)
      ? err.message
      : (err.code ?? "Demo error"),
  );
  process.exitCode = 1;
}
