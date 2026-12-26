-- OAuth state for the MCP server (@sudobility/mcp_service): registered clients,
-- authorization requests, issued tokens. Custom migration (drizzle-kit generate
-- --custom): these tables are owned by the package, not by src/db/schema.ts, so
-- the snapshot is unchanged and drizzle-kit never diffs them.
-- The statements are mcpOAuthDdl({ schema: 'mixr' }) verbatim; all idempotent.
CREATE TABLE IF NOT EXISTS "mixr"."mcp_oauth_clients" (
  client_id TEXT PRIMARY KEY,
  client_name TEXT,
  client_uri TEXT,
  redirect_uris TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mixr"."mcp_oauth_requests" (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  state TEXT,
  scope TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  resource TEXT,
  status TEXT NOT NULL,
  user_id TEXT,
  user_email TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  code_hash TEXT,
  code_expires_at BIGINT,
  grant_id TEXT,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mcp_oauth_requests_code_hash_idx" ON "mixr"."mcp_oauth_requests" (code_hash) WHERE code_hash IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mixr"."mcp_oauth_tokens" (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  grant_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_email TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  scope TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  revoked_at BIGINT,
  rotated_at BIGINT
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mcp_oauth_tokens_grant_idx" ON "mixr"."mcp_oauth_tokens" (grant_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mcp_oauth_tokens_user_idx" ON "mixr"."mcp_oauth_tokens" (user_id);
