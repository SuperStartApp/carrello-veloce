# SuPeR Business Orders — Foundation

Status: Foundation accepted for development only. Business Experience 2.0 extends ed396c4. Current rules and tests are in ../DATABASE.md and ../STATUS.md. This document preserves the initial audit.
Product: multi-company B2B ordering, mobile-first, no invoicing or payment processing in MVP.

## Non-negotiable environment boundaries
- Keep main and existing production deployment unchanged until explicit release approval.
- The legacy Supabase project is shared with operational Todde applications. Do not query business records, modify, delete or migrate Todde tables, roles, functions, storage, Auth configuration or shared settings.
- New objects use sbo_ prefix; prefer a dedicated non-exposed schema for private credentials and sessions. No production DDL before isolated tests, dependency review and backup/recovery plan.
- Existing vb_ tables remain untouched until a separate retirement decision. Do not import real legacy customers or credentials into demo.
- Repository is public: never commit secrets, customer data or live credentials. Preview must not expose legacy routes or inherit production database access.

## Audit baseline
The seven legacy tables have RLS disabled. Customer portal fetches client record and PIN before validating it in browser; admin layout does not enforce authentication. Orders and lines are inserted separately; totals are supplied by browser. Category discounts are configured at parent level but checkout looks up immediate category. Product-specific price table exists but checkout does not use it. These are release blockers, not reasons to remove the simple customer experience.

## Architecture decisions (proposed)
- Control Center operators, owners, administrators, collaborators and agents sign in with verified email and password. Require server-side authorization and live session checks, explicit operator grants or tenant memberships, rate limiting, email password recovery and optional persistence on authorized devices. MFA is deferred to a future decision. No authenticator setup in this phase.
- Customers keep personal opaque link + six-digit PIN. Server-side verification with slow password hash, rate limiting, revocable scoped sessions, secure HttpOnly cookies and no PIN retrieval. Reset rather than reveal.
- Every tenant-owned record has organization ID; composite foreign keys prevent cross-tenant references. RLS and explicit grants; no access solely on the basis of an authenticated role. Customer requests use validated server-side sessions and narrow operations.
- Product overrides take precedence. Otherwise apply nearest category discount followed by customer-wide discount. Show net price, per-line VAT and gross total. Server computes totals and checks quoted conditions. One transaction creates the order, snapshots and simulated notification event. Preserve scoped idempotency across reloads.
- Demo uses synthetic data and separate environment, with no email delivery to real recipients.
- Resend payload preparation and transactional queue in simulation only. No outbound delivery or changes to shared Auth SMTP.

## Delivery gates
1. Inspect legacy constraints, grants and dependencies using read-only metadata; define threat model.
2. Build schema and authorization tests in isolated PostgreSQL/Supabase environment.
3. Build supplier studio and customer session, catalog, pricing and atomic checkout.
4. Verify cross-tenant denial, unauthenticated denial, PIN throttling/revocation, price tampering, duplicate submission and rollback.
5. Demo, branding, PWA and transactional notifications.
6. Review production migration and deployment separately.

No implementation, migration, production deployment or tests claimed by this document.

## Review 2.1

The local demo extends 1188bc2 with review.sql. See README.md for the Windows workflow. Keep customer-specific pricing authoritative on the server. Stored basket prices only support comparisons. Cancellation reasons are customer-visible and required for new cancellations.
