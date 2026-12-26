# MIXR API

> **Git policy — never auto-commit or auto-push.** Leave your work in the working tree.
> Run `git commit`, `git push`, `gh pr create`, or `scripts/push_all.sh` **only when the user
> explicitly asks in that turn**. Approval for an earlier change does not carry forward, and
> finishing a task is not permission to commit it. Stay on the current branch; do not create
> feature branches for code changes.

Backend API for MIXR -- AI-powered cocktail recipe generation. Takes a user's equipment,
ingredients, and mood; generates a recipe via an LLM; persists recipes, ratings, favorites.

## Stack

- **TypeScript on Bun** (ESM). Package manager is **Bun only** — never npm/yarn/pnpm.
- **Hono** web framework; **Drizzle ORM** on **PostgreSQL** (schema `mixr`).
- **Firebase Admin** auth; **OpenAI**-compatible LLM; **Zod** validation.
- Private `@sudobility/*` deps come from GitHub Packages (`.npmrc`); `bun install` needs a
  GitHub token with `read:packages`.

## Commands

```bash
bun run dev          # dev server, hot reload, port 6174
bun run start        # run from src; build / start:prod for the bundled dist/
bun run test:unit    # unit tests (vitest) — THIS is CI's test run. (`bun run test` does NOT exist)
bun run test:db      # DB + integration suites; manual only, needs external services (see Testing)
bun run lint         # eslint src
bun run typecheck    # tsc --noEmit
bun run format       # prettier --write src
bun run db:generate  # generate migrations from schema
bun run db:migrate   # apply migrations (src/db/migrate.ts)
bun run db:seed      # seed equipment (26), ingredients (91), moods (8)
bun run db:studio    # Drizzle Studio
```

## Layout

```
src/
├── index.ts                  # entry: startup banner + Bun server export (port, fetch)
├── app.ts                    # Hono app: middleware chain, MCP mount, route mounting (exports `app`)
├── config/
│   ├── env.ts                # env loading + Zod validation (see gotchas)
│   └── firebase.ts           # Firebase Admin init; isFirebaseEnabled, verifyFirebaseIdToken
├── db/
│   ├── index.ts              # Drizzle instance + postgres connection
│   ├── schema.ts             # 11 tables (mixr schema) + relations
│   ├── migrate.ts, seed.ts
├── mcp/
│   ├── index.ts              # MCP server wiring (createMcpService, OAuth store)
│   ├── consent.ts            # resolveConsent(): which approval page (web app, or dev fallbacks)
│   └── tools/                # one ToolSpec per route, a file per route file
├── middleware/
│   ├── auth.ts               # requireAuth / optionalAuth (dev mock user: dev-user-123)
│   ├── errorHandler.ts       # global onError handler
│   └── subscription.ts       # RevenueCat helper (null when REVENUECAT_API_KEY unset)
├── routes/                   # equipment, ingredients, moods, recipes, users, subscriptions
├── services/
│   ├── recipeGenerator.ts    # OpenAI/LM Studio call (gpt-4, or qwen-32b-everything on LM Studio)
│   └── recipeParser.ts       # pure: buildRecipePrompt, parseRecipeResponse, extractJson
└── validation/schemas.ts     # Zod request schemas
tests/unit/                   # errorHandler, recipeGenerator, validation, placeholder, mcp-coverage (5 files, 62 tests)
tests/mcp.db.test.ts          # MCP end to end, in-process, local DB only (test:db)
skills/                       # SKILL.md files shipped in GET /mcp/plugin.zip
drizzle/migrations/           # generated SQL (+ custom 0003_mcp_oauth_tables)
```

Shared/response types come from `@sudobility/mixr_types` (there is no local `src/types`).

## Architecture notes

- Middleware chain (`src/app.ts`): `logger()` → `prettyJSON()` → MCP router → `cors()` →
  `onError(errorHandler)` → routes. CORS origin is `CORS_ORIGINS` split on commas, else `'*'`.
  The MCP router is mounted before `cors()` on purpose: `/mcp`, `/oauth/*` and `/.well-known/oauth-*`
  set their own open CORS headers and must not get the API's allowlist.
- Routes are per-file Hono sub-apps mounted under `/api/*`. **Subscriptions mount at
  `/api/v1/users`** (note the `v1`), everything else under `/api/<name>`.
- Response shape: the canonical `BaseResponse<T>` `{ success, data?, error?, timestamp }` from
  `@sudobility/types` (via `successResponse`/`errorResponse`). `MixrApiResponse<T>` is now an alias
  of `BaseResponse<T>`; the old `count` field was dropped.
- Auth: `requireAuth` sets `c.get('user')` (`AuthUser` = uid/email/emailVerified). **When Firebase
  is not configured (`isFirebaseEnabled` false), auth is bypassed with a mock user `dev-user-123`** —
  so protected routes work locally with no token. In `users.ts`, auth is applied via
  `app.use('/me/*', requireAuth)`, not inline per route. Both middlewares verify tokens through
  one function in `middleware/auth.ts`, which also accepts MCP access tokens (see MCP server).
- LLM: if `LLM_STUDIO_ENDPOINT` is set, the OpenAI client points there with a dummy key and model
  `qwen-32b-everything`; otherwise it uses `OPENAI_API_KEY` and `gpt-4`.

## MCP server (keep in sync with the API)

This API serves its own MCP server at `/mcp` (`@sudobility/mcp_service`), wired in
`src/mcp/index.ts` and mounted in `src/app.ts`. Each tool wraps one route and calls it
in-process with the caller's credential, so a tool can never do more than the route allows.

**Whenever a route is added, changed, or removed, update the MCP server in the same change:**

- New route: add a tool for it in `src/mcp/tools/` (the file named after the route file).
- Changed path, parameters, body, or behavior: update the tool's `route`, `input`, and
  `description` (the Zod request schemas are in `src/validation/schemas.ts`; tool inputs mirror them).
- Removed route: remove its tool.
- If the change affects how the API is used, update `skills/*/SKILL.md` too; those files are
  what users download from `GET /mcp/plugin.zip`.

`bun run test:unit` enforces this: `tests/unit/mcp-coverage.test.ts` fails when a route has no
tool or a tool names a route that no longer exists. A route may be listed in that test's
`ignore` only with a comment saying why (it is empty today).

Other facts:

- Sign-in is OAuth (`/oauth/*`, `/.well-known/oauth-*`). The MCP client sends the user to the
  web app (`../mixr`) at `<APP_URL>/oauth/authorize`, which approves with the user's Firebase ID
  token (`@sudobility/mcp_pages` there). `src/mcp/consent.ts` picks the target: `APP_URL` if set;
  else `https://mixr.app` in production; else (dev/test) the package's built-in page at
  `/oauth/consent` when `FIREBASE_WEB_API_KEY` is set; else `http://localhost:6173` (the web app's
  dev server), so a bare dev/test boot never throws. The built-in page signs in with the Firebase
  web SDK (email/password and Google, the web app's methods); Google there is a popup, so it
  needs the API's own domain under Firebase Authorized domains. Production never uses it.
- The issued access token (`mcpat_...`) is accepted by `requireAuth`/`optionalAuth` as that user:
  `src/middleware/auth.ts` wraps `verifyFirebaseIdToken` with `mcp.wrapVerifyIdToken`.
  `src/mcp/index.ts` must keep passing the *unwrapped* `verifyFirebaseIdToken` to
  `auth.oauth.verifyIdToken`, so an MCP token cannot approve new connections. Middleware reads
  only `uid`, `email`, `email_verified` from the decoded token; a wrapped MCP token has
  `firebase.sign_in_provider: "mcp"` and no other Firebase claims.
- OAuth state lives in `mixr.mcp_oauth_{clients,requests,tokens}`, created by the custom
  migration `drizzle/migrations/0003_mcp_oauth_tables.sql` (`mcpOAuthDdl({ schema: 'mixr' })`).
  The tables are deliberately NOT in `src/db/schema.ts` and `meta/0003_snapshot.json` equals
  0002's, so `db:generate` neither creates nor drops them. Do not `drizzle-kit push`: it would
  see them as unknown tables. Nothing creates them at boot; run `bun run db:migrate`.
- `GET /mcp/plugin.zip` zips `skills/` with an MCP config; `GET /mcp/info` describes it. Set
  `API_URL` in production so both carry the public origin. The Docker image must contain
  `skills/`: `.dockerignore` excludes `*.md` and re-includes `skills/**`; keep that exception.
- `@sudobility/mcp_service` must be in vitest `server.deps.inline` (both configs).

## Database

PostgreSQL, schema `mixr`. 11 tables: `equipment`, `ingredients`, `moods`, `users`
(PK = Firebase UID), `user_preferences` (equipment/ingredient id arrays), `recipes`,
`recipe_ingredients`, `recipe_steps`, `recipe_equipment` (joins), `recipe_ratings`
(1–5 stars, unique per user+recipe), `user_favorites`. See `src/db/schema.ts`.

## Environment

Required: `DATABASE_URL`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
Optional: `OPENAI_API_KEY`, `LLM_STUDIO_ENDPOINT`, `REVENUECAT_API_KEY`, `PORT` (6174),
`NODE_ENV`, `CORS_ORIGINS`, `TEST_DATABASE_URL`, `API_URL` (public origin, for MCP/OAuth URLs), `APP_URL` (web app origin,
for the MCP approval page), `FIREBASE_WEB_API_KEY` / `FIREBASE_WEB_AUTH_DOMAIN` /
`FIREBASE_WEB_APP_ID` (public Firebase web config for the dev-only built-in approval page; new
optional vars must be added to both the schema and
`loadEnv()` in `src/config/env.ts`). Copy `.env.example` → `.env`. Full list in README.

**Load priority is `process.env` > `.env.local` > `.env`** (environment wins over files). It used
to be reversed, which let a committed file silently override an exported variable and defeated the
test DB guard (the guard sets `DATABASE_URL` in `process.env`, which `.env` then replaced). Do not
flip it back. `src/config/env.ts` derives its root from `import.meta.url`, not `import.meta.dir`:
the latter is Bun-only and is `undefined` under Node, which is what vitest runs on.

## Testing

- **One runner, two configs.** `bun run test:unit` (`vitest.config.ts`) excludes `**/*.db.test.ts`
  (5 files, 62 tests), never touches a database; this is what CI runs. `bun run test:db`
  (`vitest.db.config.ts`) collects only `*.db.test.ts` and is **manual, never run in CI**.
- **`TEST_DATABASE_URL`, not `DATABASE_URL`.** `tests/setup.db.ts` requires host be exactly
  `localhost` (`127.0.0.1` refused). `tests/setup.ts` deletes `DATABASE_URL` outright.
- **The db suite needs external services.** `src/integration.db.test.ts` expects the API on
  `:6174` — use `./run-integration-tests.sh`, which starts one — and `src/llm-studio.db.test.ts`
  expects LM Studio on `:1234`. Failures without those are environmental, not regressions.
  `tests/mcp.db.test.ts` needs neither: it runs the app in-process with Firebase mocked, and
  applies the migrations to the test database first.

## Docker / CI

`Dockerfile` (`oven/bun:latest`, non-root, port 6174, `/health` healthcheck) needs the
`GH_PACKAGES_TOKEN` build-arg for private packages. `.github/workflows/ci-cd.yml` delegates to a
shared reusable workflow: tests on `develop`, Docker Hub publish on `main` (npm publish skipped).
