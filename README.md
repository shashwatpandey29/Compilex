# CompileX

CompileX is a multi-language compiler and AI-powered IDE with:
- Antigravity landing experience with language icicles
- Browser IDE powered by Monaco
- Real runtime execution for TypeScript, JavaScript, and Python
- Interactive terminal panel powered by xterm
- Multi-provider AI backend (OpenAI, Gemini, OpenRouter) with failover

## Routes

- `/` landing page
- `/landing` alternate landing route
- `/ide` IDE workspace

## Local development

1. Install dependencies:
   - `npm install`
2. Configure environment:
   - `copy .env.example .env.local`
   - set `COMPILEX_API_KEY` and at least one provider key
   - optional: set `MONGODB_URI` for persistent audit/usage storage
2. Start development server:
   - `npm run dev`
3. Build production bundle:
   - `npm run build`
4. Run production server:
   - `npm run start`

## Deploy to Vercel

1. Push this project to GitHub.
2. Import the repository in Vercel.
3. Framework preset: Next.js.
4. Build command: `npm run build`.
5. Install command: `npm install`.
6. Output directory: `.next`.

### Vercel CLI option

1. Install CLI:
   - `npm i -g vercel`
2. Login:
   - `vercel login`
3. Deploy preview:
   - `vercel`
4. Deploy production:
   - `vercel --prod`

## Deploy as split services (recommended for your target)

- Frontend: Vercel
- Backend/API: Render
- Persistence: MongoDB Atlas free tier

Use the full guide in `DEPLOYMENT_RENDER_VERCEL_MONGODB.md`.

Minimum env setup:

1. On Render backend:
   - `COMPILEX_API_KEY`
   - AI provider keys (OpenAI/Gemini/OpenRouter as needed)
   - `MONGODB_URI`, `MONGODB_DB`
   - `FRONTEND_ORIGIN=https://<your-vercel-domain>`
2. On Vercel frontend:
   - `NEXT_PUBLIC_API_BASE_URL=https://<your-render-domain>`

## Deploy with Docker

1. Build image:
   - `docker build -t compilex .`
2. Run container:
   - `docker run -p 3000:3000 compilex`
3. Open app at `http://localhost:3000`.

## Runtime notes

- API execution endpoint: `/api/execute`
- Terminal endpoints: `/api/terminal/session/*`
- Enabled real runtimes: TypeScript, JavaScript, Python
- Go and Rust are currently simulated in IDE run output

## AI API (Phase 1)

All AI routes require `x-api-key: <COMPILEX_API_KEY>`.

- `GET /api/ai/models`
- `POST /api/ai/chat`
- `POST /api/ai/check`
- `POST /api/ai/fix`
- `POST /api/ai/optimize`
- `POST /api/ai/generate-tests`
- `POST /api/ai/codegen`
- `GET /api/integrations/audit`
- `GET /api/integrations/usage`

Provider routing order is:
1. OpenAI (primary)
2. Gemini (secondary)
3. OpenRouter (fallback)

See `AI_IMPLEMENTATION_STATUS.md` for payload examples and next milestones.

## AI Troubleshooting

- If AI requests return `503` with provider configuration hints:
   - ensure keys are set in `.env.local` (not `.env.example`)
   - restart the Next.js server after changing env values
- If AI requests return `502`:
   - open AI panel and click `Load Providers` to verify configured providers
   - check provider-specific key validity and billing/quotas
- Use `GET /api/runtime/status` to confirm backend is healthy and storage mode.

### Local fallback behavior

- In non-production mode, server routes now fallback to values from `.env.example` when direct env vars are missing.
- This allows quick local testing when keys are only present in `.env.example`.
- Production still requires real environment variables from the deployment platform.
