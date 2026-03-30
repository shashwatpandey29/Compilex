# Deploy CompileX on Free Tier (Vercel + Render + MongoDB)

Updated: 2026-03-30

## Target architecture
- Frontend: Vercel
- Backend/API: Render web service
- Persistence: MongoDB Atlas free tier

## 1) Create MongoDB Atlas free cluster
1. Create an Atlas M0 free cluster.
2. Create database user credentials.
3. Add network access (for quick start: allow all, then tighten later).
4. Copy connection string to `MONGODB_URI`.
5. Use `MONGODB_DB=compilex` (or your preferred database name).

## 2) Deploy backend to Render
1. Create a new Render web service from this repo.
2. Use:
   - Build: `npm install && npm run build`
   - Start: `npm run start`
3. Add backend environment variables:
   - `NODE_ENV=production`
   - `PORT=10000`
   - `COMPILEX_API_KEY=<strong-random-value>`
   - `OPENAI_API_KEY=...` (optional but required for OpenAI provider)
   - `GOOGLE_API_KEY=...` (optional)
   - `OPENROUTER_API_KEY=...` (optional)
   - `MONGODB_URI=...`
   - `MONGODB_DB=compilex`
   - `FRONTEND_ORIGIN=https://<your-vercel-domain>`
4. Deploy and confirm:
   - `GET https://<render-domain>/api/runtime/status`
   - Should return `storage.aiAudit: "mongodb"` when Mongo vars are set.

## 3) Deploy frontend to Vercel
1. Create Vercel project from the same repo.
2. Add frontend environment variable:
   - `NEXT_PUBLIC_API_BASE_URL=https://<render-domain>`
3. Deploy.
4. Confirm frontend calls Render backend endpoints.

## 4) CORS and API key behavior
- Backend API includes CORS middleware for `/api/*` routes.
- `FRONTEND_ORIGIN` controls allowed origin (falls back to `*` if unset).
- AI routes require `x-api-key` header matching `COMPILEX_API_KEY`.

## 5) Quick verification checklist
1. IDE can load workspace tree and run files from Vercel UI.
2. Terminal panel connects from Vercel UI to Render backend.
3. AI panel can run `check/fix/optimize/tests/codegen`.
4. `GET /api/integrations/usage` returns data.
5. MongoDB collection `ai_audit_events` receives records.

## 6) Free tier caveats
- Render free tier may sleep after inactivity; first request can be cold.
- Atlas M0 has limits on throughput and storage.
- In-memory rate limiter is per backend instance and resets on restart.
