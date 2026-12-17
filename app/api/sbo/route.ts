import {
  identity,
  finish,
  audit,
  activateTemporary,
  requestLink,
} from "./identity";
import { controlCenter, names } from "./control";
import { authDelivery } from "./delivery";
import { handoff } from "./handoff";
import { nextStates } from "../../model";
import { validateProduct } from "../../catalog";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { randomBytes, randomInt, createHash } from "node:crypto";

const url = process.env.SBO_SUPABASE_URL ?? "http://127.0.0.1:58421";
const localDatabase = url === "http://127.0.0.1:58421";
const isolatedDatabase = url === "https://cnwoqciqawlxfaakckfs.supabase.co";
const emailEnabled = localDatabase || isolatedDatabase;
const allowedOrigins = localDatabase
  ? ["http://localhost:3000", "http://127.0.0.1:3000", "http://127.0.0.1:31876"]
  : [process.env.SBO_APP_ORIGIN].filter(
      (value): value is string => !!value && /^https:\/\/[^/]+$/.test(value),
    );
const random = () => randomBytes(32).toString("hex");
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const ok = (data: unknown) =>
  Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
const denied = () => new Response(null, { status: 403 });
const auth = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};
const tables = [
  "brands",
  "categories",
  "products",
  "clients",
  "price_lists",
  "prices",
  "discounts",
  "orders",
] as const;

export async function POST(req: Request) {
  if (
    !allowedOrigins.includes(req.headers.get("origin") ?? "") ||
    req.headers.get("content-type") !== "application/json"
  )
    return denied();
  try {
    const body = await req.json();
    if (!emailEnabled) return denied();
    const authMail =
      localDatabase || authDelivery();
    if (!authMail && ["recover", "reissue"].includes(body.action))
      return denied();
    if (body.action === "authMode")
      return ok({
        email: true,
        recovery: authMail,
        google: !localDatabase,
        enabled: !localDatabase && process.env.SBO_GOOGLE_ENABLED === "true",
      });
    const jar = await cookies();
    const save = (name: string, value: string, maxAge?: number) =>
      jar.set(name, value, {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/",
        maxAge,
      });
    const backend = createClient(url, process.env.SBO_SERVICE_KEY!, { auth });
    const token = digest(jar.get("__Host-sbo")?.value ?? "");
    if (body.action === "login") {
      const secret = random();
      if (
        typeof body.link !== "string" ||
        !/^[a-f0-9]{64}$/.test(body.link) ||
        typeof body.pin !== "string" ||
        !/^\d{6}$/.test(body.pin)
      )
        return denied();
      const { data } = await backend.rpc("sbo_login", {
        link: digest(body.link),
        pin: body.pin,
        remember: body.remember === true,
        token: digest(secret),
      });
      if (data !== true) return denied();
      save("__Host-sbo", secret, body.remember === true ? 2592000 : undefined);
      return ok(true);
    }
    if (body.action === "logout") {
      await backend.rpc("sbo_logout", { token }).throwOnError();
      save("__Host-sbo", "", 0);
      return ok(true);
    }
    if (body.action === "shopCategories") {
      const { data } = await backend
        .rpc("sbo_shop_categories", { token })
        .throwOnError();
      return ok(data);
    }
    if (body.action === "shop") {
      const { data } = await backend
        .rpc("sbo_catalog_page", {
          brand_filter: String(body.brand ?? "").slice(0, 40),
          token,
          term: String(body.q ?? "")
            .trim()
            .slice(0, 120),
          pg: body.page ?? 0,
          subset: body.subset ?? null,
          basket: body.basket ?? [],
          category_path: String(body.categoryPath ?? "").slice(0, 2048),
        })
        .throwOnError();
      return ok(data);
    }
    if (
      body.action === "history" ||
      body.action === "portal" ||
      body.action === "checkout"
    ) {
      const checkout = body.action === "checkout";
      if (checkout && (!body.key || !Array.isArray(body.items)))
        return denied();
      const { data } = await backend
        .rpc(
          "sbo_portal",
          checkout
            ? { token, request_key: body.key, items: body.items }
            : { token },
        )
        .throwOnError();
      if (body.action === "history")
        return ok({ scope: data.scope, orders: data.orders });
      return ok(data);
    }
    const key = process.env.SBO_ANON_KEY!;
    const client = createClient(url, key, { auth });
    const persistent = 30 * 24 * 60 * 60;
    const storeSession = (
      session: { access_token: string; refresh_token: string },
      remember: boolean,
    ) => {
      save(
        "__Host-studio",
        remember
          ? session.access_token + "|" + session.refresh_token
          : session.access_token,
        remember ? persistent : undefined,
      );
    };
    if (body.action === "temporary") {
      if (
        typeof body.email !== "string" ||
        body.email.length > 254 ||
        typeof body.password !== "string" ||
        body.password.length < 12 ||
        typeof body.temporary !== "string"
      )
        return denied();
      await activateTemporary(
        backend,
        body.email.trim().toLowerCase(),
        body.temporary,
        body.password,
      );
      save("__Host-studio", "", 0);
      return ok(true);
    }
    if (["adminLogin", "recover", "reissue"].includes(body.action)) {
      if (typeof body.email !== "string" || body.email.length > 254)
        return denied();
      const email = body.email.trim().toLowerCase();
      const key_hash = digest(body.action + ":" + email);
      const attempt = await backend
        .rpc("sbo_attempt", { key_hash })
        .throwOnError();
      if (body.action !== "adminLogin") {
        if (attempt.data)
          await requestLink(
            backend,
            client,
            email,
            body.action === "reissue",
          ).catch(() => undefined);
        return ok(true);
      }
      if (!attempt.data || typeof body.password !== "string") return denied();
      const { data } = await client.auth.signInWithPassword({
        email,
        password: body.password,
      });
      if (!data.session || !data.user?.email_confirmed_at) return denied();
      {
        const scoped = createClient(url, key, {
          auth,
          global: {
            headers: { Authorization: "Bearer " + data.session.access_token },
          },
        });
        const [operator, membership] = await Promise.all([
          scoped
            .from("sbo_operators")
            .select("user_id")
            .eq("user_id", data.user.id)
            .maybeSingle()
            .throwOnError(),
          scoped
            .from("sbo_memberships")
            .select("user_id")
            .eq("user_id", data.user.id)
            .eq("active", true)
            .limit(1)
            .throwOnError(),
        ]);
        if (!operator.data && !membership.data.length) {
          await client.auth.signOut({ scope: "local" });
          return denied();
        }
      }
      await backend
        .rpc("sbo_attempt", { key_hash, clear_bucket: true })
        .throwOnError();
      storeSession(data.session, body.remember === true);
      return ok(true);
    }
    if (body.action === "password") {
      if (
        typeof body.password !== "string" ||
        body.password.length < 12 ||
        typeof body.hash !== "string" ||
        !/^[:a-zA-Z0-9_-]{32,128}$/.test(body.hash)
      )
        return denied();
      const { data } = await client.auth.verifyOtp({
        token_hash: body.hash,
        type: body.invite === true ? "invite" : "recovery",
      });
      if (!data.session || !data.user?.email_confirmed_at) return denied();
      try {
        await finish(
          backend,
          client,
          data.user.id,
          body.password,
          body.invite === true,
          data.user.recovery_sent_at,
        );
      } finally {
        const logout = await client.auth.signOut({ scope: "global" });
        save("__Host-studio", "", 0);
        if (logout.error) throw logout.error;
      }
      return ok(true);
    }
    const [access, refresh] = (jar.get("__Host-studio")?.value ?? "").split(
      "|",
    );
    if (!access) return denied();
    let jwt = access;
    let {
      data: { user },
    } = await client.auth.getUser(jwt);
    if (!user && refresh) {
      const { data } = await client.auth.refreshSession({
        refresh_token: refresh,
      });
      if (!data.session) return denied();
      storeSession(data.session, true);
      jwt = data.session.access_token;
      user = data.user;
    }
    if (!user) return denied();
    if (body.action === "adminLogout") {
      const { error } = await backend.auth.admin.signOut(jwt, "local");
      save("__Host-studio", "", 0);
      return error ? denied() : ok(true);
    }
    const db = createClient(url, key, {
      auth,
      global: { headers: { Authorization: "Bearer " + jwt } },
    });
    if (body.action === "areas") {
      const [op, companies] = await Promise.all([
        db
          .from("sbo_operators")
          .select("user_id")
          .eq("user_id", user.id)
          .eq("active", true)
          .maybeSingle()
          .throwOnError(),
        db.from("sbo_organizations").select("id").limit(1).throwOnError(),
      ]);
      if (!op.data && !companies.data.length) return denied();
      return ok({ control: !!op.data, studio: !!companies.data.length });
    }
    if (
      [
        "rename",
        "directory",
        "provision",
        "invite",
        "member",
        "teamList",
        "teamInvite",
        "teamChange",
        "google",
        "operator",
        "suspend",
        "resetAccount",
        "revoke",
        "outbox",
      ].includes(body.action)
    )
      return ok(await identity(db, backend, user.id, body, authMail));
    if (
      ["control", "company", "activation", "simulate"].includes(body.action)
    ) {
      const result = await controlCenter(db, backend, user.id, body);
      if (body.action !== "control")
        await audit(
          backend,
          user.id,
          body.action,
          undefined,
          body.org ||
            (typeof result === "object" && "id" in result
              ? result.id
              : undefined),
        );
      return ok(result);
    }
    const { data: orgs } = await db
      .from("sbo_organizations")
      .select("id,name,brand_color,logo_url")
      .order("name")
      .throwOnError();
    const org = body.org ?? orgs[0]?.id;
    if (!org || !orgs.some((o) => o.id === org)) return denied();
    const { data: member } = await db
      .from("sbo_memberships")
      .select("role")
      .eq("organization_id", org)
      .eq("user_id", user.id)
      .eq("active", true)
      .single()
      .throwOnError();
    if (!member) return denied();
    if (body.action === "exportOrders") {
      const ids: unknown = body.ids;
      if (
        !Array.isArray(ids) ||
        !ids.length ||
        ids.length > 100 ||
        new Set(ids).size !== ids.length ||
        ids.some(
          (id) =>
            typeof id !== "string" ||
            !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id),
        )
      )
        return denied();
      const { data } = await db
        .from("sbo_orders")
        .select("*,lines:sbo_lines(*)")
        .eq("organization_id", org)
        .in("id", ids)
        .throwOnError();
      if (data.length !== ids.length) return denied();
      return ok(data);
    }
    if (member.role === "agent") {
      if (body.action === "agentCatalog") {
        const { data } = await db
          .rpc("sbo_agent_catalog", {
            org,
            customer: body.customer,
            term: String(body.q ?? "")
              .trim()
              .slice(0, 120),
            pg: body.page ?? 0,
          })
          .throwOnError();
        return ok(data);
      }
      if (body.action !== "studio") return denied();
      const clients = [],
        orders = [];
      for (let offset = 0; ; offset += 500) {
        const { data } = await db
          .from("sbo_clients")
          .select(
            "id,name,address,contact,phone,email,active,discount,list_id,agent_id",
          )
          .eq("organization_id", org)
          .eq("agent_id", user.id)
          .order("id")
          .range(offset, offset + 499)
          .throwOnError();
        clients.push(...data);
        if (data.length < 500) break;
      }
      for (let offset = 0; ; offset += 500) {
        const { data } = await db
          .from("sbo_orders")
          .select("*,lines:sbo_lines(*)")
          .eq("organization_id", org)
          .order("id")
          .range(offset, offset + 499)
          .throwOnError();
        orders.push(...data);
        if (data.length < 500) break;
      }
      return ok({
        orgs,
        org,
        role: "agent",
        orders,
        products: [],
        clients,
        categories: [],
        agents: [],
        price_lists: [],
        discounts: [],
        prices: [],
      });
    }
    if (body.action === "catalog") {
      const { data } = await db
        .rpc("sbo_search", {
          org,
          term: String(body.q ?? "")
            .trim()
            .slice(0, 120),
          cat: body.cat || null,
          stock: body.stock ?? "",
          pg: body.page ?? 0,
          lim: body.limit ?? 12,
        })
        .throwOnError();
      return ok(data);
    }
    if (body.action === "studio") {
      const agents = await backend
        .from("sbo_memberships")
        .select("user_id")
        .eq("organization_id", org)
        .eq("role", "agent")
        .eq("active", true)
        .throwOnError();
      const results = await Promise.all(
        tables.map(async (table) => {
          if (table === "products") {
            const { data } = await db
              .rpc("sbo_search", {
                org,
                term: "",
                cat: null,
                stock: "",
                pg: 0,
                lim: 12,
              })
              .throwOnError();
            return [table, data.rows];
          }
          const rows = [];
          for (let offset = 0; ; offset += 500) {
            const { data } = await db
              .from("sbo_" + table)
              .select(table === "orders" ? "*,lines:sbo_lines(*)" : "*")
              .eq("organization_id", org)
              .order(
                table === "discounts"
                  ? "list_id"
                  : table === "prices"
                    ? "client_id"
                    : "id",
              )
              .order(
                table === "discounts"
                  ? "category_id"
                  : table === "prices"
                    ? "product_id"
                    : "organization_id",
              )
              .range(offset, offset + 499)
              .throwOnError();
            rows.push(...data);
            if (data.length < 500) break;
          }
          if (table === "clients" && ["owner", "admin"].includes(member.role)) {
            for (let i = 0; i < rows.length; i += 500) {
              const batch = rows.slice(i, i + 500) as unknown as {
                id: string;
                hasAccess?: boolean;
              }[];
              const flags = await backend.rpc("sbo_access_flags", {
                org,
                actor: user.id,
                customers: batch.map((c) => c.id),
              });
              // Missing or incomplete data must never imply that credentials are absent.
              if (!flags.error) {
                for (const c of batch) {
                  const value = flags.data?.[c.id];
                  if (typeof value === "boolean") c.hasAccess = value;
                }
              }
            }
          }
          return [table, rows];
        }),
      );
      return ok({
        orgs,
        org,
        role: member.role,
        agents: await names(backend, agents.data),
        ...Object.fromEntries(results),
      });
    }
    if (body.action === "status") {
      if (!["owner", "admin", "staff"].includes(member.role)) return denied();
      const match = { organization_id: org, id: body.id };
      const readOrder = async () =>
        (
          await db
            .from("sbo_orders")
            .select("id,status,cancellation_reason")
            .match(match)
            .single()
            .throwOnError()
        ).data;
      const current = await readOrder();
      if (
        (body.from !== undefined && body.from !== current.status) ||
        !nextStates[current.status]?.includes(body.status)
      )
        return denied();
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (body.status === "cancelled" && (!reason || reason.length > 500))
        return denied();
      await db
        .from("sbo_orders")
        .update({
          status: body.status,
          ...(body.status === "cancelled"
            ? { cancellation_reason: reason }
            : {}),
        })
        .match(match)
        .eq("status", current.status)
        .select("id,status")
        .single()
        .throwOnError();
      const saved = await readOrder();
      if (
        saved.status !== body.status ||
        (body.status === "cancelled" && saved.cancellation_reason !== reason)
      )
        return denied();
      return ok(saved);
    }
    if (!["admin", "owner"].includes(member.role)) return denied();
    if (body.action === "assignBrands") {
      if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length > 500) return denied();
      const {data} = await db.rpc("sbo_assign_brands", {org, ids:body.ids, brand:body.brand || null}).throwOnError();
      return ok(data);
    }
    if (body.action === "import" || body.action === "preview") {
      if (
        !Array.isArray(body.rows) ||
        !body.rows.length ||
        body.rows.length > 500
      )
        return denied();
      const rows = body.rows.map((r: Record<string, unknown>) => ({
        ...validateProduct(r),
        organization_id: org,
      }));
      const { data, error } = await db.rpc("sbo_import_catalog", {
          org,
          batch: rows,
          mode: body.mode ?? "insert",
          preview: body.action === "preview",
        });
      if (error) {
        const failures: Record<string, [string, number]> = {
          "57014": ["timeout", 504], "55P03": ["busy", 409],
          "23505": ["sku", 409], P0002: ["sku", 409],
          "23503": ["category", 409], "42501": ["denied", 403],
          "23514": ["invalid", 422], "23502": ["invalid", 422],
        };
        const [reason, status] = failures[error.code] ??
          (error.code?.startsWith("22") ? ["invalid", 422] : ["unknown", 502]);
        return Response.json({reason}, {status});
      }
      return ok(data);
    }
    if (body.action === "brand" && member.role === "owner") {
      await db
        .from("sbo_organizations")
        .update({ brand_color: body.color, logo_url: body.logo_url })
        .eq("id", org)
        .select("id")
        .single()
        .throwOnError();
      return ok(true);
    }
    if (body.action === "customerMail") {
      return ok(
        await handoff(
          db,
          backend,
          user.id,
          org,
          body.id,
          body.link,
          body.confirm,
          localDatabase,
        ),
      );
    }
    if (body.action === "reset" || body.action === "resetPin") {
      await db
        .from("sbo_clients")
        .select("id")
        .match({ id: body.id, organization_id: org, active: true })
        .single()
        .throwOnError();
      const link = body.action === "reset" ? random() : null,
        pin = randomInt(1000000).toString().padStart(6, "0");
      await backend
        .rpc("sbo_reset", {
          org,
          customer: body.id,
          link: link ? digest(link) : null,
          pin,
        })
        .throwOnError();
      await audit(backend, user.id, "customer." + body.action, body.id, org);
      return ok({ link, pin });
    }
    if (
      body.action === "save" &&
      tables.includes(body.table) &&
      body.table !== "orders"
    ) {
      const table = db.from("sbo_" + body.table);
      const values = { ...body.values };
      delete values.organization_id;
      delete values.id;
      if (body.id)
        await table
          .update(values)
          .eq("organization_id", org)
          .eq("id", body.id)
          .select("id")
          .single()
          .throwOnError();
      else if (["discounts", "prices"].includes(body.table)) {
        const { discount, price, ...filter } = values;
        const match = { ...filter, organization_id: org };
        const { data } = await table
          .select("*")
          .match(match)
          .maybeSingle()
          .throwOnError();
        if (data)
          await table
            .update(body.table === "prices" ? { price } : { discount })
            .match(match)
            .throwOnError();
        else
          await table
            .insert({ ...values, organization_id: org })
            .throwOnError();
      } else if (body.table === "clients") {
        const { data: created } = await table
          .insert({ ...values, organization_id: org })
          .select("id")
          .single()
          .throwOnError();
        await audit(backend, user.id, "customer.created", created.id, org);
      } else
        await table.insert({ ...values, organization_id: org }).throwOnError();
      if (
        body.table === "clients" &&
        body.id &&
        typeof values.active === "boolean"
      )
        await audit(
          backend,
          user.id,
          values.active ? "customer.resume" : "customer.suspend",
          body.id,
          org,
        );
      return ok(true);
    }
    return denied();
  } catch {
    return denied();
  }
}
