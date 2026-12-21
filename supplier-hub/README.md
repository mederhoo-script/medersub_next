# MederSub Supplier Hub

Backend-only supplier integration workspace. It is isolated from the retail application and intentionally contains no customer-facing UI.

## Initial foundation
- Central registry for researched suppliers and infrastructure leads.
- Server-only environment configuration for credentials.
- Protected admin endpoint reporting configuration readiness without exposing secrets.
- Protected read-only connectivity probe with origin validation, timeout and sanitised responses.
- Public health and supplier metadata endpoints.

## Registry scope
Existing suppliers: Inlomax and SMEAPI.
API candidates: Plustive, DataResell, Teledeus, VTpass, VTU.ng, Bigisub, RapidBills, WiseSub, MELE DATA, Nellobyte, Ringo, Billam and CoralPay.
Enterprise/infrastructure leads: MTN Business Gift-a-Byte, Airtel Business Data Bucket, Glo Bulk Data, Eudor, Interconnect Clearinghouse Nigeria, Nitroswitch and Kadick Integrated.

Registry membership does not mean an integration is implemented, a commercial account is approved, or that a provider is an upstream supplier to another company.

## Secrets
Copy .env.example to .env.local locally. Never commit .env.local. Supplier credentials must remain server-side and must never use NEXT_PUBLIC_ variables. In deployment, store them as encrypted/sensitive environment variables. SUPPLIER_HUB_ADMIN_KEY protects administrative endpoints and is sent in x-supplier-admin-key.

Each generic API probe uses PREFIX_API_BASE_URL, PREFIX_API_KEY and PREFIX_PROBE_PATH. Probe paths must be documented read-only GET endpoints. The initial generic probe uses Bearer authentication; providers with other authentication schemes need dedicated adapters after their official docs are reviewed. Never probe purchase endpoints.

## Endpoints
- GET / — service metadata.
- GET /api/health — health check.
- GET /api/providers — supplier catalogue; no secrets.
- GET /api/admin/providers — protected configuration readiness report.
- POST /api/admin/providers/:provider/probe — protected read-only connectivity probe.

## Deliberate limits
This foundation does not execute purchases, debit wallets, hold customer funds, or automatically fail over. Those require provider-specific adapters, a durable ledger, idempotency, reconciliation and verified webhooks. These features will not be simulated using generic HTTP calls.

Enterprise products and VAS infrastructure leads may require contracts, approved use cases, dedicated connectivity or licensing. They remain research entries until access and permitted use are verified.

## Deployment
Deploy this folder as a separate Vercel project using the existing medersub_next Git repository and set Root Directory to supplier-hub. This isolates it from the retail Medersub deployment.
