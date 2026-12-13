# BEEVO

WhatsApp-first online-store builder for Indian small businesses, independent sellers, creators and Instagram sellers. Each seller owns an independent storefront at `beevo.in/your-store`; customers order through WhatsApp.

**Phase 1 (this repo state):** complete product foundation, design system, and marketing website. Backend (auth, store, catalogue, payments) arrives in Phases 2–5 — see `MEMORY.md`.

## Quick start
```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests (Vitest)
npm run build      # production build
npm run test:e2e   # Playwright (builds + starts automatically)
```

## Docs
- `MEMORY.md` — project memory & phase status
- `DEPLOYMENT.md` — Vercel deployment
- `docs/beevo/` — RESEARCH, ARCHITECTURE, DATABASE_SCHEMA, API_CONTRACTS, SECURITY, QA_MATRIX, DESIGN_SPEC, ASSET_MANIFEST
- `supabase/migrations/001_initial_schema.sql` — initial schema (apply in Phase 2)
- `.env.example` — environment variables

## Fixed rules
- Plans: ₹299/1mo, ₹799/3mo, ₹2,499/12mo (integer paise: 29900/79900/249900). No free plan/trial. Manual renewal.
- Exactly one default storefront theme. Razorpay for subscriptions only. Orders via WhatsApp handoff (customer presses send).
