<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## SBO Foundation

- Business Experience 2.0 extends ed396c4 with database/drafts/business.sql after foundation.sql. Never replay the DDL on an initialized stack. Keep SBO Mail simulation-only and invitations local to Mailpit. Run database/boundaries.mjs, database/auth-limit.mjs and database/http.mjs --browser against the local build.

- Work only on review/sbo-ux-recovery. No merge, production deploy, remote migration, linking, Todde or vb_ changes.
- Keep all data synthetic and use only sbo-foundation-local. Never commit keys, local CLI state, personal links or credentials.
- Read docs/FOUNDATION.md, DATABASE.md and STATUS.md before changing authorization or pricing. Preserve tenant foreign keys, explicit grants, RLS and server-side checkout.
- Run the SQL and HTTP suites in README.md, typecheck, lint and build. Record what actually ran and keep the status and roadmap current.

- Use email/password for Control Center and company users. No mandatory MFA, authenticator setup or TOTP in this phase. Keep customer links and six-digit PINs, server-side verification, throttling, revocation and RLS. Test password recovery only with local Mailpit.
- For review 2.1 apply database/drafts/review.sql once after business.sql. Keep the local Docker stack and app loopback-only. Use database/demo.ps1 Seed for the persistent demo. Access is for a private interactive Windows terminal only. Never capture or publish its output.
- For 3.0 read docs/RELEASE-3.md first. Use the local loopback overrides in demo.ps1 for tests. Keep Auth on Mailpit and real delivery disabled. Never run migration or rollback against a shared project.
