import { oauthClient } from "../shared";
export async function GET(req: Request) {
  try {
    const {client, origin, jar} = await oauthClient();
    const target = new URL(req.url).searchParams.get("area") === "control" ? "/control" : "/admin";
    jar.set("__Host-sbo-return",target,{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:600});
    const {data,error} = await client.auth.signInWithOAuth({provider:"google", options:{redirectTo:origin+"/api/sbo/google/callback",skipBrowserRedirect:true,queryParams:{prompt:"select_account"}}});
    if(error || !data.url) throw new Error("OAuth");
    return Response.redirect(data.url,303);
  } catch { return new Response("Accesso Google non disponibile",{status:503,headers:{"Cache-Control":"no-store"}}); }
}
