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
  throw Error();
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
