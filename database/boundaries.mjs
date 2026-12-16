import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
for (const root of [
  "app",
  "database/drafts",
  "database/migrations",
  "database/rollback",
  "public",
]) {
  for (const path of readdirSync(root, { recursive: true })) {
    if (!/\.(tsx?|js|sql)$/.test(path)) continue;
    const source = readFileSync(join(root, path), "utf8");
    assert.doesNotMatch(
      root === "app" && path.replaceAll("\\", "/").startsWith("api/sbo/")
        ? source.replaceAll(
            '"https://cnwoqciqawlxfaakckfs.supabase.co"',
            '"approved-sbo-url"',
          )
        : source,
      /\bvb_|todde|NEXT_PUBLIC_SUPABASE|\.supabase\.co\b/i,
      path,
    );
  }
}
console.log("No legacy references in application, public JS or SQL drafts");
