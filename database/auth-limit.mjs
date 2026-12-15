// Isolated smoke test against the local Auth gateway. Single synthetic identity.
import { createClient } from "@supabase/supabase-js";
import { randomUUID, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
const url = "http://127.0.0.1:58421";
const auth = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};
const backend = createClient(url, process.env.SBO_SERVICE_KEY, { auth });
const local = createClient(url, process.env.SBO_ANON_KEY, { auth });
const login = {
  email: randomUUID() + "@example.invalid",
  password: randomBytes(24).toString("hex"),
};
const { data, error } = await backend.auth.admin.createUser({
  ...login,
  email_confirm: true,
});
if (error) throw error;
try {
  const before = await local.auth.signInWithPassword(login);
  assert.ok(before.data.session, "local sign-in unavailable");
  const invalid = { ...login, password: randomBytes(24).toString("hex") };
  for (let n = 0; n < 5; n++) {
    const result = await local.auth.signInWithPassword(invalid);
    assert.ok(result.error && !result.data.session);
  }
  const blocked = await local.auth.signInWithPassword(login);
  assert.ok(blocked.error && !blocked.data.session, "direct login not blocked");
  console.log(
    "Direct Auth blocked a correct password after five synthetic failures",
    blocked.error.status,
  );
} finally {
  const cleanup = await backend.auth.admin.deleteUser(data.user.id);
  if (cleanup.error) throw cleanup.error;
}
