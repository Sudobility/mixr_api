/**
 * The Hono app: middleware chain, route mounting, MCP server. No listener is
 * started here (that is `src/index.ts`), so tests can import the app.
 */
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { prettyJSON } from 'hono/pretty-json';
import { errorHandler } from './middleware/errorHandler';
import { env } from './config/env';
import {
  successResponse,
  errorResponse,
  type ApiInfoResponse,
  type BaseResponse,
  type HealthResponse,
} from '@sudobility/types';
import type { MixrErrorResponse } from '@sudobility/mixr_types';
import { mcp, setMcpAppFetch } from './mcp';

// Import routes
import equipmentRoutes from './routes/equipment';
import ingredientsRoutes from './routes/ingredients';
import moodsRoutes from './routes/moods';
import recipesRoutes from './routes/recipes';
import usersRoutes from './routes/users';
import subscriptionsRoutes from './routes/subscriptions';

export const app = new Hono();

// Middleware
app.use('*', logger());
app.use('*', prettyJSON());

// The MCP server: /mcp, its OAuth endpoints (/oauth/*, /.well-known/oauth-*)
// and the plugin download. Mounted BEFORE the API's CORS policy on purpose:
// these paths answer cross-origin with their own CORS headers (MCP clients
// are not in CORS_ORIGINS and send headers the policy below does not allow).
// Tools call back into this same app.
app.route('/', mcp.router);
setMcpAppFetch((request, bun) => app.fetch(request, bun));

// CORS: use CORS_ORIGINS env var in production, '*' in development
const corsOrigin = env.CORS_ORIGINS
  ? env.CORS_ORIGINS.split(',').map(o => o.trim())
  : '*';
app.use(
  '*',
  cors({
    origin: corsOrigin,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

// Error handling
app.onError(errorHandler);

// Service info
app.get('/', c => {
  return c.json<ApiInfoResponse>({
    name: 'MIXR API',
    version: '0.0.1',
    status: 'ok',
  });
});

// Health check
app.get('/health', c => {
  return c.json<BaseResponse<HealthResponse>>(
    successResponse({ status: 'healthy', version: '0.0.1' })
  );
});

// API Routes
app.route('/api/equipment', equipmentRoutes);
app.route('/api/ingredients', ingredientsRoutes);
app.route('/api/moods', moodsRoutes);
app.route('/api/recipes', recipesRoutes);
app.route('/api/users', usersRoutes);
app.route('/api/v1/users', subscriptionsRoutes);

// 404 handler
app.notFound(c => {
  return c.json<MixrErrorResponse>(errorResponse('Route not found'), 404);
});
