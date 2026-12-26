# Dum Darbar — Hyderabadi Biryani Co-op

A multiplayer 2.5D isometric Hyderabadi Biryani game built with **React 19, TypeScript, Vite, PixiJS v8, Tailwind CSS v4, Web Audio API, and Supabase** (Anonymous Auth, Edge Functions, Postgres RLS, Atomic RPCs, and Realtime private channels).

## Local Development

```bash
npm install
cp .env.example .env.local
# Fill VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (publishable key only!)
npm run dev
```

## Production Build & Tests

```bash
npm test
npm run build
```

## Public Deployment

### Option 1: Vercel (Recommended)
1. Push this repo to GitHub.
2. Import the repo at https://vercel.com/new (Framework Preset: **Vite**).
3. Add Environment Variables:
   - `VITE_SUPABASE_URL` = your Supabase project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = your `sb_publishable_...` key
4. Deploy! `vercel.json` is already configured so invite links (`/join/CHAR-7K`) and shop URLs (`/shop/<id>`) work cleanly on reload.

### Option 2: Cloudflare Pages or Netlify
- Build command: `npm run build`
- Publish directory: `dist`
- `public/_redirects` is pre-configured for SPA routing on Netlify & Cloudflare Pages.

### Supabase Post-Deploy Checklist
- Ensure **Allow anonymous sign-ins** is ON under `Authentication → Providers → Anonymous`.
- Add your production domain to `Authentication → URL Configuration → Site URL` & `Redirect URLs`.
- All Edge Functions (`create-shop`, `join-shop`, `rotate-passkey`, `start-rush`, `tick-orders`) are already live with `verify_jwt: true`.
- Never place `service_role` or secret keys in frontend env vars.
