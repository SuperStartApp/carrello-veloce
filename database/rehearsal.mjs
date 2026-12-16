// Windows Docker Desktop. No remote writes. Only --production enables the source reader.
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const remote = process.argv.includes("--production");
const profile = join(process.env.APPDATA, "postgresql", "sbo_preflight");
const file = (p) => readFileSync("database/" + p + ".sql", "utf8");
const sha = (b) => createHash("sha256").update(b).digest("hex");
const tables = [
  "organizations",
  "memberships",
  "operators",
  "profiles",
  "clients",
  "categories",
  "products",
  "prices",
  "price_lists",
  "discounts",
  "orders",
  "lines",
]
  .map((n) => "public.sbo_" + n)
  .concat(
    [
      "customer_credentials",
      "customer_sessions",
      "attempts",
      "mail",
      "order_counters",
    ].map((n) => "sbo_private.sbo_" + n),
  );
const image = "public.ecr.aws/supabase/postgres:17.12.0.000";
const name = "sbo-rehearsal-" + randomUUID();
let stage = "setup",
  running = false;
function run(cmd, args, input) {
  const r = spawnSync(cmd, args, {
    input,
    windowsHide: true,
    maxBuffer: 256 * 1024 * 1024,
    timeout: 240000,
  });
  if (r.status !== 0)
    throw Error(
      remote
        ? "Command failed"
        : r.stderr?.toString().slice(-600) ||
            r.error?.message ||
            "Command failed",
    );
  return r.stdout;
}
const docker = (args, input) =>
  run("docker", ["--host", "npipe:////./pipe/docker_engine", ...args], input);
const exec = (args, input) => docker(["exec", "-i", name, ...args], input);
const sql = (db, s) =>
  exec(
    [
      "psql",
      "-XqAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-h",
      "/scratch",
      "-U",
      "postgres",
      "-d",
      db,
    ],
    s,
  )
    .toString()
    .trim();
const seal = (bytes, mode) =>
  run(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $b=[IO.MemoryStream]::new();[Console]::OpenStandardInput().CopyTo($b);$data=[Security.Cryptography.ProtectedData]::" +
        mode +
        "($b.ToArray(),$null,'CurrentUser');[Console]::OpenStandardOutput().Write($data,0,$data.Length)",
    ],
    bytes,
  );
const reference = ["foundation", "business", "review", "ux"]
  .map((p) => file("drafts/" + p))
  .join("\n");
const manifest = file("checks/identity-definitions");
const auth = `create schema extensions; create extension pgcrypto schema extensions;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,not_after timestamptz);
create table auth.identities(user_id uuid,provider text,identity_data jsonb);
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
grant usage on schema auth,extensions to authenticated,anon,service_role;`;
const counts =
  "select json_build_array(" +
  tables.map((t) => "(select count(*) from " + t + ")").join(",") +
  ");";
const sumSql = tables
  .map(
    (t) =>
      "select count(*),md5(coalesce(string_agg(md5(to_jsonb(x)::text),'' order by md5(to_jsonb(x)::text)),'')) from " +
      t +
      " x;",
  )
  .join("\n");
const values = () => sql("restored", sumSql);
const host = "aws-1-eu-west-1.pooler.supabase.com";
function source(args, input) {
  if (!remote)
    return exec(
      [
        args[0],
        "-h",
        "/scratch",
        "-U",
        "sbo_preflight",
        "-d",
        "postgres",
        ...args.slice(1),
      ],
      input,
    );
  // Use only reviewed connection parameters. Never pass a password as a command argument.
  return docker(
    [
      "run",
      "--rm",
      "--pull",
      "never",
      "-i",
      "--read-only",
      "--tmpfs",
      "/tmp:rw,mode=1777",
      "--user",
      "postgres",
      "--mount",
      "type=bind,source=" + profile + ",target=/profile,readonly",
      "--entrypoint",
      "/bin/sh",
      image,
      "-ec",
      'umask 077; cp /profile/pgpass.conf /tmp/pgpass; chmod 600 /tmp/pgpass; export PGSERVICEFILE=/profile/pg_service.conf PGSERVICE=sbo_preflight PGPASSFILE=/tmp/pgpass PGSSLROOTCERT=/profile/root.crt; exec "$@"',
      "sbo",
      ...args,
    ],
    input,
  );
}
const read = (s) =>
  source(["psql", "-XqAtw", "-v", "ON_ERROR_STOP=1"], s).toString().trim();
try {
  if (remote) {
    stage = "read-only profile";
    const settings = readFileSync(join(profile, "pg_service.conf"), "utf8")
      .replaceAll("\r", "")
      .trim();
    const login = "sbo_preflight.cnwoqciqawlxfaakckfs";
    if (
      settings !==
      [
        "[sbo_preflight]",
        "host=" + host,
        "port=5432",
        "dbname=postgres",
        "user=" + login,
        "sslmode=verify-full",
        "connect_timeout=10",
        "application_name=sbo_preflight",
        "options=-c default_transaction_read_only=on -c lock_timeout=5000 -c statement_timeout=120000",
      ].join("\n")
    )
      throw Error("Profile mismatch");
    if (
      !existsSync(join(profile, "root.crt")) ||
      !readFileSync(join(profile, "pgpass.conf"), "utf8")
        .split(/\r?\n/)
        .some(
          (line) =>
            line.startsWith(host + ":5432:postgres:" + login + ":") &&
            !line.endsWith(":"),
        )
    )
      throw Error("Missing TLS certificate or password");
  }
  stage = "networkless container";
  docker([
    "run",
    "--rm",
    "--pull",
    "never",
    "--network",
    "none",
    "--name",
    name,
    "-d",
    "--user",
    "postgres",
    "--tmpfs",
    "/scratch:rw,mode=1777",
    "--entrypoint",
    "/bin/sh",
    image,
    "-c",
    "sleep 900",
  ]);
  running = true;
  exec([
    "initdb",
    "--no-locale",
    "-E",
    "UTF8",
    "-U",
    "postgres",
    "-D",
    "/scratch/pg",
  ]);
  exec([
    "pg_ctl",
    "-D",
    "/scratch/pg",
    "-o",
    "-k /scratch -c listen_addresses=",
    "-l",
    "/scratch/postgres.log",
    "start",
  ]);
  stage = "reference schema";
  sql(
    "postgres",
    "create role anon;create role authenticated;create role service_role bypassrls;create role supabase_auth_admin;create database restored;",
  );
  sql("postgres", auth + "\n" + reference);
  const baseline = sql("postgres", manifest);
  if (!remote) {
    sql("postgres", file("drafts/pilot-demo-data"));
    const setup = file("checks/preflight-create");
    const mustFail = (fn, reason) => {
      try {
        fn();
      } catch (e) {
        if (e.message.includes(reason)) return;
        throw e;
      }
      throw Error("Unexpected success " + reason);
    };
    sql(
      "postgres",
      "create table public.unrelated(id int); grant select on public.unrelated to public;",
    );
    mustFail(() => sql("postgres", setup), "Unexpected effective privileges");
    sql("postgres", "revoke select on public.unrelated from public;");
    sql("postgres", setup);
    mustFail(() => sql("postgres", setup), "existing role");
    mustFail(() => read("select * from public.unrelated"), "permission denied");
    mustFail(() => read("select * from auth.users"), "permission denied");
    mustFail(
      () =>
        read(
          "set default_transaction_read_only=off; delete from public.sbo_orders where false;",
        ),
      "permission denied",
    );
    console.log(
      "PUBLIC exposure, duplicate setup, unrelated reads and writes rejected",
    );
    if (read(sumSql) !== sql("postgres", sumSql))
      throw Error("Filtered backup");
  }
  stage = "privilege and definition comparison";
  if (
    read(
      "select current_user='sbo_preflight' and current_setting('transaction_read_only')='on' and not rolbypassrls and not rolinherit and rolconnlimit=1 and not rolreplication and not has_schema_privilege('public','CREATE') and not has_schema_privilege('sbo_private','CREATE') and not exists(select from pg_auth_members where member=pg_roles.oid) and not rolsuper and not rolcreaterole and not rolcreatedb and not pg_has_role(current_user,'pg_read_all_data','MEMBER') and not pg_has_role(current_user,'pg_write_all_data','MEMBER') and not exists(select from pg_tables t where t.schemaname in ('public','sbo_private') and left(tablename,4)='sbo_' and (not has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') or has_any_column_privilege(format('%I.%I',schemaname,tablename),'INSERT,UPDATE') or has_table_privilege(format('%I.%I',schemaname,tablename),'DELETE,TRUNCATE,TRIGGER,REFERENCES'))) from pg_roles where rolname=current_user;",
    ) !== "t"
  )
    throw Error("Unsafe source");
  function permanentManifest() {
    const policies =
      read(`begin read only; set local timezone='UTC'; set local search_path=pg_catalog;
      select n.nspname||'.'||c.relname from pg_policy p join pg_class c on c.oid=p.polrelid
      join pg_namespace n on n.oid=c.relnamespace join pg_roles r on r.rolname=current_user
      where polname='sbo_preflight_read' and polroles=array[r.oid] and polpermissive and polcmd='r'
      and r.rolvaliduntil>clock_timestamp()+interval '10 minutes' and r.rolvaliduntil<=clock_timestamp()+interval '24 hours'
      and pg_get_expr(polqual,polrelid)=format('(statement_timestamp() < %L::timestamp with time zone)',r.rolvaliduntil);
      commit;`);
    if (policies.split("\n").sort().join() !== [...tables].sort().join())
      throw Error("Policy mismatch " + policies);
    const skip = new Set(
      tables.map((t) => "policy " + t + ".sbo_preflight_read"),
    );
    return read(manifest)
      .split("\n")
      .filter((l) => !skip.has(l.split("|")[0]))
      .join("\n");
  }
  const actual = permanentManifest();
  if (!baseline || baseline !== actual) {
    const wanted = new Set(baseline.split("\n"));
    const returned = new Set(actual.split("\n"));
    console.log(
      "Different definitions or ACLs",
      actual.split("\n").filter((l) => !wanted.has(l)).length,
      "Missing or changed",
      baseline
        .split("\n")
        .filter((l) => !returned.has(l))
        .map((l) => l.split("|")[0])
        .slice(0, 20),
    );
    throw Error("Source differs from reference");
  }
  console.log("Reference checks", baseline.split("\n").length);
  if (remote) {
    const expected = JSON.parse(
      readFileSync(join(profile, "expected-counts.json"), "utf8")
        .trim()
        .replace(/^\uFEFF/, ""),
    );
    if (JSON.stringify(expected) !== JSON.stringify(JSON.parse(read(counts))))
      throw Error("DBA counts differ");
  } else {
    const [expected, confirmed] = sql(
      "postgres",
      file("checks/preflight-counts"),
    ).split("\n");
    if (expected !== read(counts) || confirmed !== "f")
      throw Error("Independent counts mismatch");
  }
  stage = "SBO archive";
  const snapshot = source([
    "pg_dump",
    "-w",
    "-Fc",
    "--data-only",
    "--enable-row-security",
    "--no-blobs",
    "--no-owner",
    "--no-privileges",
    "--lock-wait-timeout=5s",
    "--strict-names",
    ...tables.flatMap((t) => ["-t", t]),
  ]);
  if (
    snapshot.subarray(0, 5).toString() !== "PGDMP" ||
    permanentManifest() !== baseline
  )
    throw Error("Invalid dump or schema drift");
  const packageBytes = Buffer.from(
    JSON.stringify({
      reference,
      baseline,
      sha256: sha(snapshot),
      data: snapshot.toString("base64"),
      tables,
      origin: remote ? "cnwoqciqawlxfaakckfs" : "synthetic",
    }),
  );
  const dir = join(process.env.LOCALAPPDATA, "SBO-Review-21", "release");
  mkdirSync(dir, { recursive: true });
  const path = join(
    dir,
    (remote ? "production" : "synthetic") + "-" + Date.now() + ".dpapi",
  );
  writeFileSync(path, seal(packageBytes, "Protect"), { flag: "wx" });
  stage = "decrypt and restore";
  const plain = seal(readFileSync(path), "Unprotect");
  if (!packageBytes.equals(plain)) throw Error("Archive mismatch");
  const saved = JSON.parse(plain.toString());
  const dump = Buffer.from(saved.data, "base64");
  if (sha(dump) !== saved.sha256) throw Error("Checksum");
  sql("restored", auth + "\n" + saved.reference);
  exec(
    [
      "pg_restore",
      "-h",
      "/scratch",
      "-U",
      "postgres",
      "-d",
      "restored",
      "--data-only",
      "--disable-triggers",
      "--single-transaction",
      "--exit-on-error",
    ],
    dump,
  );
  sql(
    "restored",
    "insert into auth.users(id) select user_id from public.sbo_memberships union select user_id from public.sbo_operators union select user_id from public.sbo_profiles;",
  );
  if (values() !== read(sumSql))
    throw Error("Source data drift or restore mismatch");
  if (
    sql("restored", manifest) !== saved.baseline ||
    sql("restored", counts) !== read(counts)
  )
    throw Error("Restore mismatch or source changed");
  console.log(
    "Encrypted archive, restore, table counts and privileges verified",
    saved.origin,
  );
  const before = values();
  if (!remote) {
    sql("postgres", file("checks/preflight-revoke"));
    if (
      sql("postgres", manifest) !== baseline ||
      sql("postgres", "select to_regrole('sbo_preflight') is null") !== "t"
    )
      throw Error("Cleanup failure");
    console.log("Scoped RLS dump, owner comparison and cleanup OK");
  }
  if (!remote) {
    // Rollback must refuse to discard operational changes.
    sql(
      "postgres",
      `insert into auth.users(id,email_confirmed_at) values ('${randomUUID()}',now()),('${randomUUID()}',now());
      insert into public.sbo_operators(user_id) select id from auth.users;`,
    );
    if (!sql("postgres", file("checks/preflight-counts")).endsWith("\nt"))
      throw Error("Operator verification failed");
    const original = operators("postgres");
    sql("postgres", file("migrations/20261216_identity"));
    verifyOperators("postgres", original);
    console.log("Both synthetic operators preserved");
    sql(
      "postgres",
      "insert into auth.users(id) values ('00000000-0000-4000-a000-000000000001'); insert into public.sbo_accounts(user_id,suspended) values ('00000000-0000-4000-a000-000000000001',true);",
    );
    let refused = false;
    try {
      sql("postgres", file("rollback/20261216_identity"));
    } catch (e) {
      refused = e.message.includes("Live identity or mail changes");
    }
    if (!refused) throw Error("Rollback guard failure");
    console.log("Unsafe rollback refused");
  }
  const up = file("migrations/20261216_identity");
  function operators(db) {
    return sql(
      db,
      "select user_id from public.sbo_operators where active order by user_id",
    );
  }
  function verifyOperators(db, expected) {
    if (
      expected.split("\n").length !== 2 ||
      operators(db) !== expected ||
      sql(
        db,
        "select count(*) from public.sbo_operators o join public.sbo_accounts a using(user_id) where o.active and not a.pending and not a.suspended",
      ) !== "2"
    )
      throw Error("Operator preservation failed");
  }
  const originalOperators = operators("restored");
  stage = "migration and rollback";
  sql("restored", up);
  if (remote) verifyOperators("restored", originalOperators);
  sql("restored", file("rollback/20261216_identity"));
  const reverted = sql("restored", manifest);
  if (reverted !== baseline) {
    const current = new Set(reverted.split("\n"));
    console.error(
      "Schema differences",
      baseline
        .split("\n")
        .filter((l) => !current.has(l))
        .map((l) => l.split("|")[0])
        .slice(0, 12),
    );
    throw Error("Rollback schema mismatch");
  }
  if (before !== values()) throw Error("Rollback changed data");
  sql("restored", up);
  if (remote) verifyOperators("restored", originalOperators);
  stage = "post-migration checks";
  const results = sql("restored", file("checks/identity-post")).split("\n");
  if (results.length !== 9 || results.some((row) => !row.endsWith("|t")))
    throw Error("Post checks failed");
  console.log("Post checks 9/9");
  if (!remote) {
    sql("restored", file("test"));
    const primary = randomUUID(),
      candidate = randomUUID();
    sql(
      "restored",
      `insert into auth.users(id,email_confirmed_at) values ('${primary}',now()),('${candidate}',now());
      insert into public.sbo_operators(user_id) values ('${primary}');
      insert into public.sbo_memberships(organization_id,user_id,role) select id,'${candidate}','staff' from public.sbo_organizations limit 1;`,
    );
    const check = (id) =>
      sql(
        "restored",
        `\\set primary_id ${primary}
\\set candidate_id ${id}
${file("checks/second-operator")}`,
      );
    if (check(candidate) !== "t|t|t|t|f" || !check(primary).startsWith("f|"))
      throw Error("Operator checks failed");
    console.log("Operator eligibility and duplicate rejection OK");
  }
  console.log(
    "Migration, rollback, fingerprints and reapplication OK",
    remote ? "Auth placeholders only" : "synthetic RLS suite passed",
  );
} catch (e) {
  console.error(
    "Stopped at",
    stage,
    remote ? "Check protected local prerequisites" : e.message,
  );
  process.exitCode = 1;
} finally {
  if (running) docker(["stop", "-t", "2", name]);
}
