import { readFileSync } from "node:fs";
const site = "https://orders.superstart.it";
const expected = {
  site_url: site,
  mailer_otp_exp: 86400,
  external_google_enabled: true,
  external_email_enabled: true,
  smtp_host: "smtp.resend.com",
  ...Object.fromEntries(
    ["invite", "recovery"].map((k) => [
      "mailer_templates_" + k + "_content",
      readFileSync("supabase/" + k + ".html", "utf8"),
    ]),
  ),
};
const normalize = (v) =>
  typeof v === "string" ? v.replaceAll("\r\n", "\n").trim() : v;
const callback = site + "/api/sbo/google/callback";
function issues(c) {
  const bad = Object.keys(expected).filter(
    (k) => normalize(c[k]) !== normalize(expected[k]),
  );
  if (
    !String(c.uri_allow_list)
      .split(",")
      .map((s) => s.trim())
      .includes(callback)
  )
    bad.push("uri_allow_list");
  for (const k of [
    "rate_limit_email_sent",
    "rate_limit_verify",
    "rate_limit_token_refresh",
  ])
    if (!(Number(c[k]) > 0)) bad.push(k);
  return bad;
}
if (process.argv[2] === "--self-test") {
  const fixture = {
    ...expected,
    uri_allow_list: callback,
    rate_limit_email_sent: 2,
    rate_limit_verify: 10,
    rate_limit_token_refresh: 10,
  };
  if (
    issues(fixture).length ||
    issues({
      ...fixture,
      mailer_otp_exp: 3600,
      mailer_templates_invite_content: "",
      rate_limit_verify: 0,
    }).length !== 3
  )
    throw Error("Fixture failure");
  console.log("Auth checker synthetic cases OK");
} else {
  const token = process.env.SBO_SUPABASE_ACCESS_TOKEN;
  if (!token) throw Error("Missing read-only Management API authorization");
  const response = await fetch(
    "https://api.supabase.com/v1/projects/cnwoqciqawlxfaakckfs/config/auth",
    {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok) throw Error("Auth GET " + response.status);
  const bad = issues(await response.json());
  console.log("Auth settings requiring review", bad);
  if (bad.length) process.exitCode = 1;
}
