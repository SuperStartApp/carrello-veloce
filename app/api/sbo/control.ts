import type { SupabaseClient } from "@supabase/supabase-js";
import { simulateResend } from "./mail";

type Input = {
  action: string;
  org: string;
  name: string;
  slug: string;
  brand_color: string;
  logo_url?: string;
  demo: boolean;
  active: boolean;
  email: string;
  role: string;
  id: string;
};
export async function controlCenter(
  db: SupabaseClient,
  backend: SupabaseClient,
  user: string,
  b: Input,
) {
  const { data: operator } = await db
    .from("sbo_operators")
    .select("user_id")
    .eq("user_id", user)
    .maybeSingle()
    .throwOnError();
  if (!operator) throw Error();
  const orgs = backend.from("sbo_organizations");
  const team = backend.from("sbo_memberships");
  if (b.action === "control") {
    const { data } = await orgs
      .select("id,name,slug,brand_color,logo_url,active,demo")
      .order("name")
      .throwOnError();
    const { data: members } = await team
      .select("organization_id,user_id,role,active")
      .throwOnError();
    return {
      orgs: data,
      role: "operator",
      members: await names(backend, members),
    };
  }
  if (b.action === "company") {
    const values = {
      name: b.name.trim(),
      slug: b.slug.trim(),
      brand_color: b.brand_color,
      logo_url: b.logo_url || null,
      demo: b.demo === true,
    };
    if (!b.org)
      return (await orgs.insert(values).select("id").single().throwOnError())
        .data;
    return (
      await orgs
        .update(values)
        .eq("id", b.org)
        .select("id")
        .single()
        .throwOnError()
    ).data;
  }
  await orgs.select("id").eq("id", b.org).single().throwOnError();
  if (b.action === "activation" && typeof b.active === "boolean") {
    await orgs.update({ active: b.active }).eq("id", b.org).throwOnError();
    return true;
  }
  if (b.action === "simulate") {
    const { data } = await backend
      .rpc("sbo_simulate", { org: b.org })
      .throwOnError();
    return simulateResend(b.org, data);
  }
  if (!["owner", "admin", "staff", "agent"].includes(b.role)) throw Error();
  if (b.action === "member" && typeof b.active === "boolean") {
    await team
      .update({ role: b.role, active: b.active })
      .eq("organization_id", b.org)
      .eq("user_id", b.id)
      .select("user_id")
      .single()
      .throwOnError();
    return true;
  }
  if (b.action !== "invite") throw Error();
  const email = b.email.trim().toLowerCase();
  if (!/^[a-z0-9._+-]+@example\.invalid$/.test(email)) throw Error();
  let id: string | undefined;
  for (let page = 1; !id; page++) {
    const { data, error } = await backend.auth.admin.listUsers({
      page,
      perPage: 100,
    });
    if (error) throw error;
    id = data.users.find((u) => u.email === email)?.id;
    if (data.users.length < 100) break;
  }
  if (!id) {
    const { data, error } = await backend.auth.admin.inviteUserByEmail(email);
    if (error || !data.user) throw Error();
    id = data.user.id;
  }
  await team
    .insert({ organization_id: b.org, user_id: id, role: b.role })
    .throwOnError();
  return true;
}
export async function names(
  backend: SupabaseClient,
  members: { user_id: string }[],
) {
  return Promise.all(
    members.map(async (m) => {
      const { data } = await backend.auth.admin.getUserById(m.user_id);
      return { ...m, email: data.user?.email ?? m.user_id };
    }),
  );
}
