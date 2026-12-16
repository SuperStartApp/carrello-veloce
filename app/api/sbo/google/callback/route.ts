import { createClient } from "@supabase/supabase-js";
import { oauthClient } from "../shared";
export async function GET(req: Request) {
  try {
    const { client, origin, jar } = await oauthClient();
    const target =
      jar.get("__Host-sbo-return")?.value === "/control"
        ? "/control"
        : "/admin";
    jar.set("__Host-sbo-return", "", {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    const fail = () => Response.redirect(origin + target + "?auth=denied", 303);
    const code = new URL(req.url).searchParams.get("code");
    if (!code || !jar.get("__Host-sbo-pkce")) return fail();
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (
      error ||
      !data.session ||
      !data.user?.email_confirmed_at ||
      !data.user.identities?.some((i) => i.provider === "google")
    )
      return fail();
    const scoped = createClient(
      process.env.SBO_SUPABASE_URL!,
      process.env.SBO_ANON_KEY!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          headers: { Authorization: "Bearer " + data.session.access_token },
        },
      },
    );
    const [operator, member] = await Promise.all([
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
    if (!operator.data && !member.data.length) {
      await client.auth.signOut({ scope: "local" });
      return fail();
    }
    jar.set("__Host-studio", data.session.access_token, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
    });
    return Response.redirect(
      origin +
        (!operator.data ? "/admin" : !member.data.length ? "/control" : target),
      303,
    );
  } catch {
    return new Response("Accesso non riuscito", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
