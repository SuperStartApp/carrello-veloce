// Windows Docker Desktop. Never address a remote daemon or unrelated container.
import http from "node:http";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const network = "sbo-review-loopback";
// The CLI injects Kong's declarative config after creation. Stream it between
// the two local containers without writing the secret-bearing archive to disk.
function transferKong(old, id, file) {
  return new Promise((resolve, reject) => {
    const socketPath = "//./pipe/docker_engine";
    http
      .get(
        {
          socketPath,
          path: "/containers/" + old + "/archive?path=/home/kong/" + file,
        },
        (res) => {
          if (res.statusCode !== 200) return reject(Error("Kong source"));
          const put = http.request(
            {
              socketPath,
              path:
                "/containers/" +
                id +
                "/archive?path=/home/kong&copyUIDGID=true",
              method: "PUT",
              headers: { "Content-Type": "application/x-tar" },
            },
            (out) => {
              out.resume();
              if (out.statusCode !== 200)
                return reject(Error("Kong destination"));
              resolve();
            },
          );
          put.on("error", reject);
          res.pipe(put);
        },
      )
      .on("error", reject);
  });
}
function docker(method, path, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        socketPath: "//./pipe/docker_engine",
        method,
        path: "/containers/" + path,
        headers: { "Content-Type": "application/json" },
      },
      (r) => {
        let raw = "";
        r.on("data", (chunk) => (raw += chunk));
        r.on("end", () => {
          if (r.statusCode >= 300)
            return reject(
              Error(
                "Docker " +
                  method +
                  " " +
                  path.split("?")[0] +
                  " " +
                  r.statusCode,
              ),
            );
          resolve(raw ? JSON.parse(raw) : null);
        });
      },
    );
    req.on("error", reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
}
const plans = [];
for (const [service, port] of [
  ["db", 58422],
  ["inbucket", 58424],
  ["kong", 58421],
]) {
  const name = "supabase_" + service + "_sbo-foundation-local";
  const c = await docker("GET", name + "/json");
  assert.equal(c.HostConfig.NetworkMode, network);
  assert.equal(c.Name, "/" + name);
  const ports = Object.values(c.HostConfig.PortBindings).flat();
  assert.equal(ports.length, 1);
  assert.equal(Number(ports[0].HostPort), port);
  if (ports[0].HostIp === "127.0.0.1") continue;
  if (service === "db")
    assert(
      c.Mounts.some(
        (m) =>
          m.Type === "volume" &&
          m.Destination === "/var/lib/postgresql/data" &&
          m.Name.includes("sbo-foundation-local"),
      ),
    );
  ports[0].HostIp = "127.0.0.1";
  const { Config, HostConfig } = c;
  const aliases = c.NetworkSettings.Networks[network].Aliases;
  plans.push({
    name,
    config: {
      ...Config,
      HostConfig,
      NetworkingConfig: {
        EndpointsConfig: { [network]: { Aliases: aliases } },
      },
    },
  });
}
const restore = [];
try {
  for (const { name, config } of plans) {
    const old = name + "-before-loopback-" + Date.now();
    await docker("POST", name + "/stop?t=30");
    restore.push(() => docker("POST", name + "/start"));
    await docker("POST", name + "/rename?name=" + old);
    restore.push(() => docker("POST", old + "/rename?name=" + name));
    const created = await docker("POST", "create?name=" + name, config);
    restore.push(async () => {
      const c = await docker("GET", created.Id + "/json");
      if (c.State.Running) await docker("POST", created.Id + "/stop?t=30");
      await docker(
        "POST",
        created.Id + "/rename?name=" + name + "-failed-" + Date.now(),
      );
    });
    if (name === "supabase_kong_sbo-foundation-local")
      for (const file of [
        "kong.yml",
        "custom_nginx.template",
        "localhost.crt",
        "localhost.key",
      ])
        await transferKong(old, created.Id, file);
    await docker("POST", name + "/start");
    for (let i = 0; i < 45; i++) {
      await delay(1000);
      const c = await docker("GET", name + "/json");
      if (!c.State.Running) throw Error("Not running " + name);
      if (!c.State.Health || c.State.Health.Status === "healthy") break;
      if (i === 44) throw Error("Health check " + name);
    }
    console.log(name, "restricted");
  }
} catch (e) {
  for (const step of restore.reverse()) await step();
  throw e;
}
