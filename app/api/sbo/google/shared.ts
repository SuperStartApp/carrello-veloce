import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export async function oauthClient() {
  const origin = process.env.SBO_APP_ORIGIN;
  if (process.env.SBO_SUPABASE_URL!=="https://cnwoqciqawlxfaakckfs.supabase.co" || process.env.SBO_GOOGLE_ENABLED !== "true" || !origin || !/^https:\/\/[^/]+$/.test(origin)) throw new Error("OAuth unavailable");
  const jar = await cookies();
  const client = createClient(process.env.SBO_SUPABASE_URL!, process.env.SBO_ANON_KEY!, {
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: false, detectSessionInUrl: false,
      storageKey: "sbo-oauth",
      storage: {
        getItem: (key: string) => key.endsWith("-code-verifier") ? jar.get("__Host-sbo-pkce")?.value ?? null : null,
        setItem: (key: string, value: string) => { if (key.endsWith("-code-verifier")) jar.set("__Host-sbo-pkce", value, {httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:600}); },
        removeItem: (key: string) => { if (key.endsWith("-code-verifier")) jar.set("__Host-sbo-pkce","",{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:0}); },
      }
    }
  });
  return { client, origin, jar };
}
