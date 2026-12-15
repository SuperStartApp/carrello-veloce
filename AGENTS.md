<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## SBO Foundation

- Work only on review/sbo-foundation. No merge, production deploy, remote migration, linking, Todde or vb_ changes.
- Keep all data synthetic and use only sbo-foundation-local. Never commit keys, local CLI state, personal links or credentials.
- Read docs/FOUNDATION.md, DATABASE.md and STATUS.md before changing authorization or pricing. Preserve tenant foreign keys, explicit grants, RLS and server-side checkout.
- Run the SQL and HTTP suites in README.md, typecheck, lint and build. Record what actually ran and keep the status and roadmap current.
