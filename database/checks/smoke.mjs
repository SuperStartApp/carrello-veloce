const origin =
  process.argv[2] === "--after-release"
    ? "https://orders.superstart.it"
    : "http://127.0.0.1:3000";
for (const action of [
  "admin",
  "authMode",
  "control",
  "studio",
  "portal",
  "directory",
]) {
  const page = action === "admin";
  const r = await fetch(origin + (page ? "/admin" : "/api/sbo"), {
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
    ...(page
      ? {}
      : {
          method: "POST",
          headers: { origin, "content-type": "application/json" },
          body: JSON.stringify({ action }),
        }),
  });
  console.log(action, r.status);
  if (r.status !== (page || action === "authMode" ? 200 : 403))
    process.exitCode = 1;
}
