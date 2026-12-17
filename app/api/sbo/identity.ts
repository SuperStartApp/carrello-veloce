import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { outbox } from "./mail";

type Input = {
  action: string;
  org: string;
  id: string;
  email: string;
  first: string;
  last: string;
  role: string;
  active: boolean;
  temporary: boolean;
  verifiedDelivery?: boolean;
  google: boolean;
  command: string;
};
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const roles = ["admin", "staff", "agent"];
export async function audit(
  s: SupabaseClient,
  actor: string,
  operation: string,
  target?: string,
  org?: string,
) {
  await s
    .from("sbo_audit")
    .insert({
      actor,
      operation,
      target: target || null,
      organization_id: org || null,
    })
    .throwOnError();
}
const lifetime = 24 * 60 * 60 * 1000;
const expiry = () => new Date(Date.now() + lifetime).toISOString();
async function findUser(s: SupabaseClient, email: string) {
  for (let page = 1; ; page++) {
    const { data, error } = await s.auth.admin.listUsers({
      page,
      perPage: 100,
    });
    if (error) throw error;
    const user = data.users.find((u) => u.email?.toLowerCase() === email);
    if (user || data.users.length < 100) return user;
  }
}
export async function allowed(
  s: SupabaseClient,
  action: string,
  email: string,
) {
  const { data } = await s
    .rpc("sbo_attempt", { key_hash: hash(action + ":" + email) })
    .throwOnError();
  return data === true;
}
export async function requestLink(
  s: SupabaseClient,
  client: SupabaseClient,
  email: string,
  reissue: boolean,
) {
  const user = await findUser(s, email);
  if (!user) return;
  const { data: a } = await s
    .from("sbo_accounts")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle()
    .throwOnError();
  if (a?.suspended) return;
  if (a?.pending) {
    if (!reissue || Date.parse(a.expires_at) > Date.now()) return;
    const now = new Date().toISOString();
    await s
      .from("sbo_accounts")
      .update({
        version: randomUUID(),
        temporary_digest: null,
        expires_at: expiry(),
        revoked_before: now,
      })
      .match({
        user_id: user.id,
        version: a.version,
        pending: true,
        suspended: false,
      })
      .select("user_id")
      .single()
      .throwOnError();
    const { error } = await client.auth.resetPasswordForEmail(email);
    if (error) {
      await s
        .from("sbo_accounts")
        .update({ expires_at: now })
        .match({ user_id: user.id, revoked_before: now, pending: true })
        .throwOnError();
      return;
    }
    await audit(s, user.id, "activation.reissued", user.id);
  } else if (!reissue && user.email_confirmed_at) {
    const { data: member } = await s
      .from("sbo_memberships")
      .select("user_id")
      .match({ user_id: user.id, active: true })
      .limit(1)
      .throwOnError();
    const { data: operator } = await s
      .from("sbo_operators")
      .select("user_id")
      .match({ user_id: user.id, active: true })
      .maybeSingle()
      .throwOnError();
    if (member.length || operator) {
      const {error}=await client.auth.resetPasswordForEmail(email);
      if(!error)await audit(s,user.id,"recovery.requested",user.id);
    }
  }
}
export async function activateTemporary(
  s: SupabaseClient,
  email: string,
  temporary: string,
  password: string,
) {
  if (
    !/^[A-Za-z0-9_-]{32}$/.test(temporary) ||
    temporary === password ||
    !(await allowed(s, "temporary", email))
  )
    throw Error();
  const user = await findUser(s, email);
  if (!user) throw Error();
  const { data: a } = await s
    .from("sbo_accounts")
    .select("*")
    .eq("user_id", user.id)
    .single()
    .throwOnError();
  if (
    !a.pending ||
    a.suspended ||
    !a.temporary_digest ||
    Date.parse(a.expires_at) <= Date.now() ||
    !timingSafeEqual(
      Buffer.from(hash(temporary)),
      Buffer.from(a.temporary_digest),
    )
  )
    throw Error();
  // Atomically consume before touching Auth. Keep RLS closed until the password is saved.
  const version = randomUUID();
  await s
    .from("sbo_accounts")
    .update({
      version,
      temporary_digest: hash(randomBytes(32).toString("hex")),
    })
    .match({
      user_id: user.id,
      pending: true,
      suspended: false,
      version: a.version,
    })
    .gt("expires_at", new Date().toISOString())
    .select("user_id")
    .single()
    .throwOnError();
  const { error } = await s.auth.admin.updateUserById(user.id, {
    password,
    email_confirm: true,
  });
  if (error) throw error;
  await unlock(s, user.id, version);
  await audit(s, user.id, "activated.temporary", user.id);
}
async function unlock(s: SupabaseClient, uid: string, version: string) {
  await s
    .from("sbo_accounts")
    .update({
      pending: false,
      expires_at: null,
      temporary_digest: null,
      version: randomUUID(),
      revoked_before: new Date().toISOString(),
    })
    .match({ user_id: uid, version, suspended: false })
    .select("user_id")
    .single()
    .throwOnError();
}
export async function finish(
  s: SupabaseClient,
  client: SupabaseClient,
  uid: string,
  password: string,
  invite: boolean,
  sent?: string,
) {
  const { data: a } = await s
    .from("sbo_accounts")
    .select("*")
    .eq("user_id", uid)
    .maybeSingle()
    .throwOnError();
  if (
    a?.suspended ||
    a?.temporary_digest ||
    (a?.pending && Date.parse(a.expires_at) <= Date.now())
  )
    throw Error();
  if (invite && (!a?.pending || a.revoked_before)) throw Error();
  if (!invite && a?.pending && !a.revoked_before) throw Error();
  if (
    !invite &&
    a?.revoked_before &&
    (!sent || Date.parse(sent) < Date.parse(a.revoked_before))
  )
    throw Error();
  const { error } = await client.auth.updateUser({ password });
  if (error) throw error;
  if (a) await unlock(s, uid, a.version);
  await audit(s, uid, a?.pending ? "activated.link" : "recovered", uid);
}
export async function identity(
  db: SupabaseClient,
  s: SupabaseClient,
  actor: string,
  b: Input,
  authMail: boolean,
) {
  const { data: op } = await db
    .from("sbo_operators")
    .select("user_id")
    .eq("user_id", actor)
    .maybeSingle()
    .throwOnError();
  const team = s.from("sbo_memberships");
  const accounts = () => s.from("sbo_accounts");
  const org = b.org || undefined;
  const ownerMode = b.action.startsWith("team");
  if (ownerMode) {
    if (!org) throw Error();
    await db
      .from("sbo_memberships")
      .select("user_id")
      .match({
        user_id: actor,
        organization_id: org,
        role: "owner",
        active: true,
      })
      .single()
      .throwOnError();
  } else if (!op) throw Error();
  if (b.action === "rename") {
    const first = typeof b.first === "string" ? b.first.trim() : "";
    const last = typeof b.last === "string" ? b.last.trim() : "";
    if (!first || !last || first.length > 80 || last.length > 80) throw Error();
    await accounts()
      .update({ first_name: first, last_name: last })
      .eq("user_id", b.id)
      .select("user_id")
      .single()
      .throwOnError();
    await audit(s, actor, "profile.rename", b.id);
    return true;
  }
  if (b.action === "outbox") return outbox(s, actor, b);
  if (b.action === "directory" || b.action === "teamList") {
    const query = team.select("organization_id,user_id,role,active");
    const { data: members } = await (
      ownerMode ? query.eq("organization_id", org) : query
    ).throwOnError();
    const { data: operators } = ownerMode
      ? { data: [] }
      : await s.from("sbo_operators").select("user_id,active").throwOnError();
    const { data: history } = ownerMode
      ? { data: [] }
      : await s
          .from("sbo_audit")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100)
          .throwOnError();
    const ids = [...new Set([...members, ...operators].map((m) => m.user_id))];
    const { data: profiles } = await accounts()
      .select(
        "user_id,first_name,last_name,google_enabled,suspended,pending,expires_at",
      )
      .in("user_id", ids)
      .throwOnError();
    const users = await Promise.all(
      ids.map(async (id) => {
        const {
          data: { user },
        } = await s.auth.admin.getUserById(id);
        const profile = profiles.find((a) => a.user_id === id);
        return {
          id,
          email: user?.email,
          first: profile?.first_name,
          last: profile?.last_name,
          verified: !!user?.email_confirmed_at,
          lastLogin: ownerMode ? undefined : user?.last_sign_in_at,
          google: ownerMode ? undefined : profile?.google_enabled,
          operator: operators.some((o) => o.user_id === id && o.active),
          status: profile?.suspended
            ? "suspended"
            : profile?.pending
              ? Date.parse(profile.expires_at) < Date.now()
                ? "expired"
                : "pending"
              : "active",
          memberships: members.filter((m) => m.user_id === id),
        };
      }),
    );
    return { users, history, actor, authMail };
  }
  if (b.action === "teamChange" || b.action === "member") {
    if (
      !org ||
      typeof b.active !== "boolean" ||
      b.id === actor ||
      !(ownerMode ? roles : [...roles, "owner"]).includes(b.role)
    )
      throw Error();
    const q = team
      .update({ active: b.active, role: b.role })
      .match({ organization_id: org, user_id: b.id });
    await (ownerMode ? q.neq("role", "owner") : q)
      .select("user_id")
      .single()
      .throwOnError();
    await audit(s, actor, "membership." + b.role + "." + b.active, b.id, org);
    return true;
  }
  if (["provision", "teamInvite", "invite"].includes(b.action)) {
    if (!org || !(ownerMode ? roles : [...roles, "owner"]).includes(b.role))
      throw Error();
    await s
      .from("sbo_organizations")
      .select("id")
      .eq("id", org)
      .eq("active", true)
      .single()
      .throwOnError();
    const email = b.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      throw Error();
    let uid = (await findUser(s, email))?.id ?? "";
    const newInvite = !uid && (ownerMode || b.temporary !== true);
    let temporary: string | undefined;
    if (!uid) {
      const offline = !ownerMode && b.temporary === true;
      if (offline ? b.verifiedDelivery !== true : !authMail) throw Error();
      const first = String(b.first ?? "")
          .trim()
          .slice(0, 80),
        last = String(b.last ?? "")
          .trim()
          .slice(0, 80);
      if (b.action !== "invite" && (!first || !last)) throw Error();
      const { data, error } = offline
        ? await s.auth.admin.createUser({ email, email_confirm: false })
        : await s.auth.admin.inviteUserByEmail(email);
      if (error || !data.user) throw Error();
      uid = data.user.id;
      temporary =
        !ownerMode && b.temporary === true
          ? randomBytes(24).toString("base64url")
          : undefined;
      await accounts()
        .insert({
          user_id: uid,
          first_name: first,
          last_name: last,
          google_enabled: !ownerMode && b.google === true,
          pending: true,
          expires_at: expiry(),
          temporary_digest: temporary ? hash(temporary) : null,
        })
        .throwOnError();
    } else {
      // Never grant a pending or unverified Auth-only identity implicit activation.
      const {
        data: { user },
      } = await s.auth.admin.getUserById(uid);
      if (!user?.email_confirmed_at || uid === actor) throw Error();
      const { data: existing } = await accounts()
        .select("pending,suspended")
        .eq("user_id", uid)
        .maybeSingle()
        .throwOnError();
      if (existing?.pending || existing?.suspended) throw Error();
    }
    await team
      .insert({ organization_id: org, user_id: uid, role: b.role })
      .throwOnError();
    if(newInvite)await audit(s,actor,"invite.requested",uid,org);
    await audit(
      s,
      actor,
      (temporary ? "verified-delivery." : "assign.") + b.role,
      uid,
      org,
    );
    return { temporary };
  }
  if (!b.id || b.id === actor) throw Error();
  const {
    data: { user },
  } = await s.auth.admin.getUserById(b.id);
  if (!user?.email) throw Error();
  const { data: known } = await s
    .from("sbo_memberships")
    .select("user_id")
    .eq("user_id", b.id)
    .limit(1)
    .throwOnError();
  if (!known.length)
    await s
      .from("sbo_operators")
      .select("user_id")
      .eq("user_id", b.id)
      .single()
      .throwOnError();
  const now = new Date().toISOString();
  let temporary: string | undefined;
  if (b.action === "operator" && typeof b.active === "boolean") {
    await accounts()
      .upsert({ user_id: b.id, revoked_before: now, version: randomUUID() })
      .throwOnError();
    await s
      .from("sbo_operators")
      .upsert({ user_id: b.id, active: b.active })
      .throwOnError();
  } else {
    const patch: Record<string, unknown> = {
      user_id: b.id,
      revoked_before: now,
      version: randomUUID(),
    };
    if (b.action === "resetAccount") {
      if (
        (!authMail && b.temporary !== true) ||
        (b.temporary === true &&
          !user.email_confirmed_at &&
          b.verifiedDelivery !== true) ||
        !(await allowed(s, "resetAccount", user.email))
      )
        throw Error();
      temporary =
        b.temporary === true
          ? randomBytes(24).toString("base64url")
          : undefined;
      Object.assign(patch, {
        pending: true,
        expires_at: expiry(),
        temporary_digest: temporary ? hash(temporary) : null,
      });
    } else if (b.action === "google" && typeof b.active === "boolean")
      patch.google_enabled = b.active;
    else if (b.action === "suspend" && typeof b.active === "boolean")
      patch.suspended = b.active;
    else if (b.action !== "revoke") throw Error();
    await accounts().upsert(patch).throwOnError();
  }
  await audit(
    s,
    actor,
    b.action + (typeof b.active === "boolean" ? "." + b.active : ""),
    b.id,
  );
  if (b.action === "resetAccount" && temporary && user.email_confirmed_at) {
    // Rotate the provider recovery token without sending any email.
    const { error } = await s.auth.admin.generateLink({
      type: "recovery",
      email: user.email,
    });
    if (error) throw error;
  }
  if (b.action === "resetAccount" && !temporary) {
    const { error } = await s.auth.resetPasswordForEmail(user.email);
    if (error) throw error;
  }
  return { temporary };
}
