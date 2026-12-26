/**
 * MIXR's MCP server, served by this API at `/mcp` (@sudobility/mcp_service).
 * Every tool wraps one route and calls it in-process with the caller's
 * credential, so the MCP surface is the REST API, nothing more.
 *
 * KEEP THE TOOLS IN SYNC WITH THE ROUTES: `tests/unit/mcp-coverage.test.ts`
 * fails when a route has no tool or a tool names a route that is gone.
 *
 * Sign-in is OAuth. The approval page is the web app's `/oauth/authorize`
 * (`APP_URL`, see `./consent`); it approves with the user's Firebase ID token.
 */
import { resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import {
  createMcpService,
  createPgOAuthStore,
  createToolRegistry,
  drizzleRunner,
  type AppFetch,
} from '@sudobility/mcp_service';
import pkg from '../../package.json' with { type: 'json' };
import { env } from '../config/env';
import { verifyFirebaseIdToken } from '../config/firebase';
import { db } from '../db';
import { PRODUCTION_APP_URL, resolveConsent } from './consent';
import { allTools } from './tools';

/** The OAuth tables live in the API's own pg schema (migration 0003). */
export const MCP_OAUTH_SCHEMA = 'mixr';

export const mcpTools = createToolRegistry('MIXR API').addAll(allTools);

export const mcpOAuthStore = createPgOAuthStore({
  run: drizzleRunner(db, sql),
  schema: MCP_OAUTH_SCHEMA,
});

let appFetch: AppFetch | undefined;

/** Called once by `src/app.ts` with the root app's fetch. */
export function setMcpAppFetch(fetch: AppFetch): void {
  appFetch = fetch;
}

export const mcp = createMcpService({
  name: 'mixr',
  title: 'MIXR',
  version: pkg.version,
  description:
    "MIXR generates cocktail recipes with AI from the equipment and ingredients a user has and the mood they are in. These tools browse the equipment, ingredient and mood catalogs, generate and read recipes, rate and favorite them, and manage the signed-in user's profile and saved bar.",
  instructions:
    'To make a drink: list_moods, list_equipment and list_ingredients give the ids that generate_recipe takes. ' +
    "get_preferences is the user's saved bar; generate_recipe falls back to it when equipment_ids or ingredient_ids is omitted, so for a returning user only mood_id is needed. " +
    'generate_recipe runs an LLM and saves a new public recipe on every call: call it once per request and use get_recipe, list_my_recipes or list_favorites to read recipes back. ' +
    'update_preferences replaces both lists in full. All ids are integers except the user id (get_current_user).',
  fetch: () => {
    if (!appFetch) throw new Error('MCP: app fetch not set');
    return appFetch;
  },
  tools: mcpTools,
  publicUrl: env.API_URL,
  auth: {
    oauth: {
      store: mcpOAuthStore,
      // The ORIGINAL verifier: approving a connection takes a real Firebase
      // login. Never pass the wrapped one from src/middleware/auth.ts here,
      // or an MCP token could approve new connections.
      verifyIdToken: verifyFirebaseIdToken,
      // The web app's /oauth/authorize page; see ./consent for the fallbacks.
      ...resolveConsent(env),
    },
  },
  plugin: {
    description:
      'MIXR cocktail recipes: generate drinks from what is in your bar and your mood, and manage your recipes, ratings and favorites from Claude.',
    author: { name: 'Sudobility', email: 'support@sudobility.com' },
    homepage: PRODUCTION_APP_URL,
    license: pkg.license,
    skillsDir: resolve(process.cwd(), 'skills'),
  },
});
